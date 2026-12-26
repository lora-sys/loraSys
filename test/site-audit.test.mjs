import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { auditSeoPages, collectHtmlPages } from '../scripts/lib/seo-audit.mjs'
import { coreRoutes, isSiteBaseUrl, isWithinBase, siteBase, siteOrigin } from '../scripts/lib/site.mjs'

test('base path boundary rejects sibling prefixes', () => {
  assert.equal(isWithinBase('/loraSys'), true)
  assert.equal(isWithinBase('/loraSys/work'), true)
  assert.equal(isWithinBase('/loraSys-other'), false)
  assert.equal(isWithinBase('/loraSys-other/work'), false)
  assert.equal(isWithinBase('/loraSysx/work'), false)
  assert.equal(isSiteBaseUrl(`${siteOrigin}${siteBase}/work`), true)
  assert.equal(isSiteBaseUrl(`${siteOrigin}${siteBase}/`), true)
  assert.equal(isSiteBaseUrl(`${siteOrigin}${siteBase}-other/work`), false)
  assert.equal(isSiteBaseUrl('https://example.com/loraSys/work'), false)
})

const pageHtml = (route, { title = 'Fixture page', canonical, ogTitle = true } = {}) => {
  const url = canonical ?? `${siteOrigin}${siteBase}${route ? `/${route}` : '/'}`
  return `<!doctype html><html lang="zh-CN"><head>
<title>${title}</title>
<meta name="description" content="Fixture description">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${url}">
${ogTitle ? '<meta property="og:title" content="Fixture">' : ''}
<meta name="twitter:title" content="Fixture">
<script type="application/ld+json">{"@type":"WebSite"}</script>
<script type="application/ld+json">{"@type":"WebPage"}</script>
</head><body><h1>Fixture</h1></body></html>`
}

async function buildFixture() {
  const dist = await mkdtemp(path.join(os.tmpdir(), 'lorasys-seo-audit-'))
  const urls = coreRoutes.map(
    (route) => `${siteOrigin}${siteBase}${route ? `/${route}` : '/'}`
  )
  for (const route of coreRoutes) {
    const file = path.join(dist, route, 'index.html')
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, pageHtml(route))
  }
  await writeFile(
    path.join(dist, 'llms.txt'),
    `# Fixture\n\n> Summary\n\n${urls.join('\n')}\n${siteOrigin}${siteBase}/llms-full.txt\n`
  )
  await writeFile(
    path.join(dist, 'llms-full.txt'),
    '## Identity\n\n## Featured projects\n\nFixture\n'
  )
  await writeFile(path.join(dist, 'robots.txt'), `Sitemap: ${siteOrigin}${siteBase}/sitemap-index.xml\n`)
  await writeFile(
    path.join(dist, 'sitemap-0.xml'),
    `<urlset>${urls.map((url) => `<url><loc>${url}</loc></url>`).join('')}</urlset>`
  )
  return dist
}

test('SEO audit passes a complete fixture and fails each weakened check', async () => {
  const dist = await buildFixture()
  try {
    const clean = auditSeoPages(collectHtmlPages(dist), dist)
    assert.deepEqual(clean.failures, [])
    assert.equal(clean.htmlCount, coreRoutes.length)

    const aboutFile = path.join(dist, 'about', 'index.html')
    await writeFile(aboutFile, pageHtml('about', { canonical: `${siteOrigin}${siteBase}-other/about` }))
    assert.ok(
      auditSeoPages(collectHtmlPages(dist), dist).failures.some((failure) =>
        failure.includes('canonical must be absolute on-site inside /loraSys')
      )
    )
    await writeFile(aboutFile, pageHtml('about', { ogTitle: false }))
    assert.ok(
      auditSeoPages(collectHtmlPages(dist), dist).failures.some((failure) =>
        failure.includes('missing Open Graph title')
      )
    )
    await writeFile(aboutFile, pageHtml('about', { title: 'x'.repeat(91) }))
    assert.ok(
      auditSeoPages(collectHtmlPages(dist), dist).failures.some((failure) =>
        failure.includes('title exceeds 90 characters')
      )
    )
    await writeFile(aboutFile, pageHtml('about'))
    const sitemap = path.join(dist, 'sitemap-0.xml')
    const sitemapSource = await readFile(sitemap, 'utf8')
    await writeFile(sitemap, sitemapSource.replace(`${siteOrigin}${siteBase}/map`, `${siteOrigin}${siteBase}/gone`))
    assert.ok(
      auditSeoPages(collectHtmlPages(dist), dist).failures.some((failure) =>
        failure.includes('sitemap: missing map routes')
      )
    )
  } finally {
    await rm(dist, { recursive: true, force: true })
  }
})
