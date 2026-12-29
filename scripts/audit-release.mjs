import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'

import { auditSeoPages, collectHtmlPages } from './lib/seo-audit.mjs'
import { isWithinBase, siteBase as base, siteOrigin as configuredOrigin } from './lib/site.mjs'

const root = resolve(import.meta.dirname, '..')
const dist = resolve(process.argv[2] || join(root, 'dist'))
const failures = []
const labSource = readFileSync(join(root, 'src/data/lab.ts'), 'utf8')
const labSlugs = [...labSource.matchAll(/slug:\s*'([^']+)'/g)].map((match) => match[1])
if (labSlugs.length !== 4 || new Set(labSlugs).size !== 4) {
  failures.push('lab data: expected exactly four distinct experiment records')
}

const required = [
  'index.html',
  'writing/index.html',
  'work/index.html',
  'lab/index.html',
  'games/index.html',
  'model-eval/index.html',
  'projects/index.html',
  'projects/zhihu-threads/index.html',
  'about/index.html',
  'contact/index.html',
  'now/index.html',
  'search/index.html',
  'resume/index.html',
  'terms/index.html',
  'en/index.html',
  'en/work/index.html',
  'en/lab/index.html',
  'en/games/index.html',
  'en/model-eval/index.html',
  'en/writing/index.html',
  'en/writing/language/zh-CN/index.html',
  'en/writing/language/en-US/index.html',
  'en/now/index.html',
  'en/about/index.html',
  'en/contact/index.html',
  'en/search/index.html',
  'en/resume/index.html',
  'en/projects/zhihu-threads/index.html',
  'games/runtime/skybound-campaign/index.html',
  'games/runtime/island-golf/index.html',
  'games/runtime/evals/overloaded-delivery/gpt-6-3-astra/index.html',
  'games/runtime/evals/overloaded-delivery/claude-sonnet-5-6/index.html',
  'games/runtime/evals/overloaded-delivery/deepseek-v4-1-flash/index.html',
  'games/runtime/evals/reverse-mini-golf/gpt-6-3-astra/index.html',
  'games/runtime/evals/reverse-mini-golf/claude-sonnet-5-6/index.html',
  'games/runtime/evals/reverse-mini-golf/deepseek-v4-1-flash/index.html',
  'games/runtime/evals/ten-second-clone/gpt-6-3-astra/index.html',
  'games/runtime/evals/ten-second-clone/claude-sonnet-5-6/index.html',
  'games/runtime/evals/ten-second-clone/deepseek-v4-1-flash/index.html',
  'games/runtime/evals/echo-field/gpt-6-3-astra/index.html',
  'games/runtime/evals/echo-field/claude-sonnet-5-6/index.html',
  'games/runtime/evals/echo-field/deepseek-v4-1-flash/index.html',
  'games/runtime/evals/obsidian/gpt-6-3-astra/index.html',
  'games/runtime/evals/obsidian/claude-sonnet-5-6/index.html',
  'games/runtime/evals/obsidian/deepseek-v4-1-flash/index.html',
  'games/runtime/vendor/three-r128.min.js',
  '404.html',
  'rss.xml',
  'robots.txt',
  'llms.txt',
  'llms-full.txt',
  'sitemap-index.xml'
]

if (!existsSync(dist)) failures.push('dist/ does not exist; run the production build first')

for (const output of required) {
  if (!existsSync(join(dist, output))) failures.push(`missing required output: ${output}`)
}
for (const slug of labSlugs) {
  for (const output of [`lab/${slug}/index.html`, `en/lab/${slug}/index.html`]) {
    if (!existsSync(join(dist, output))) failures.push(`missing required output: ${output}`)
  }
}

const files = []
const walk = (directory) => {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry)
    if (statSync(path).isDirectory()) walk(path)
    else files.push(path)
  }
}

if (existsSync(dist)) walk(dist)

const htmlPages = existsSync(dist) ? collectHtmlPages(dist) : []
const htmlByFile = new Map(htmlPages.map((page) => [page.file, page]))

const textExtensions = new Set(['.html', '.xml', '.txt', '.webmanifest', '.css', '.js'])
const assetPattern = /(?:href|src|content)=["']([^"']+)["']/g
const attributeValue = (tag, name) =>
  tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1]?.trim() ?? ''

for (const file of files.filter((path) => textExtensions.has(extname(path)))) {
  const source = htmlByFile.get(file)?.source ?? readFileSync(file, 'utf8')
  const label = relative(dist, file)
  // Embedded game runtimes are self-contained apps, not site pages.
  if (label.split('\\').join('/').startsWith('games/runtime/')) continue

  if (source.includes(`${base}${base}`)) failures.push(`${label}: duplicated Pages base path`)
  if (
    ['.html', '.xml', '.webmanifest'].includes(extname(file)) &&
    /=["']undefined(?:["'])/.test(source)
  )
    failures.push(`${label}: undefined HTML attribute`)

  if (extname(file) !== '.html') continue

  const h1Count = [...source.matchAll(/<h1\b/gi)].length
  if (h1Count !== 1) failures.push(`${label}: expected exactly one h1, found ${h1Count}`)

  for (const match of source.matchAll(assetPattern)) {
    const url = match[1]
    if (
      !url.startsWith(`${base}/`) ||
      url.startsWith(`${base}/writing/`) ||
      url.startsWith(`${base}/work/`) ||
      url.startsWith(`${base}/lab`) ||
      url.startsWith(`${base}/about`) ||
      url.startsWith(`${base}/contact`) ||
      url.startsWith(`${base}/now`) ||
      url.startsWith(`${base}/search`) ||
      url.startsWith(`${base}/terms`) ||
      url.startsWith(`${base}/resume`) ||
      url.startsWith(`${base}/en/`) ||
      url.startsWith(`${base}/404`)
    )
      continue

    const clean = url.slice(base.length + 1).split(/[?#]/, 1)[0]
    if (clean && !existsSync(join(dist, clean)))
      failures.push(`${label}: missing local asset ${url}`)
  }
}

if (existsSync(dist)) {
  for (const retired of ['archives']) {
    if (existsSync(join(dist, retired))) failures.push(`retired output still exists: ${retired}`)
  }
  for (const [file, requiredText] of [
    ['work/index.html', 'id="experiments"'],
    ['en/work/index.html', 'id="experiments"'],
    ['work/index.html', 'data-experiment'],
    ['en/work/index.html', 'data-experiment'],
    ...labSlugs.map((slug) => ['work/index.html', `href="${base}/lab/${slug}"`]),
    ...labSlugs.map((slug) => ['en/work/index.html', `href="${base}/en/lab/${slug}"`]),
    ['writing/index.html', `${base}/rss.xml`],
    ['en/writing/index.html', `${base}/rss.xml`],
    ['about/index.html', `${base}/resume`],
    ['about/index.html', `${base}/contact`],
    ['en/about/index.html', `${base}/en/resume`],
    ['en/about/index.html', `${base}/en/contact`],
    ['games/index.html', 'data-player-target'],
    ['games/index.html', `href="${base}/games?play=skybound-campaign"`],
    ['games/index.html', `href="${base}/games?play=island-golf"`],
    ['en/games/index.html', `href="${base}/en/games?play=island-golf"`],
    ['model-eval/index.html', 'Lora Benchmark'],
    ['en/model-eval/index.html', 'Lora Benchmark'],
    ['en/games/index.html', 'data-player-target'],
    ['en/games/index.html', `href="${base}/en/games?play=skybound-campaign"`],
    ['model-eval/index.html', 'data-model-tabs'],
    ['en/model-eval/index.html', 'data-model-tabs']
  ]) {
    if (!readFileSync(join(dist, file), 'utf8').includes(requiredText)) {
      failures.push(`${file}: missing required new feature evidence ${requiredText}`)
    }
  }
  for (const page of htmlPages) {
    const body = page.source
    if (
      /href=["'](?:\/loraSys)?\/(?:archives(?:\/|["'#?])|lab\/index\.html(?:["'#?]))/.test(body)
    ) {
      failures.push(`${page.label}: retired list link remains`)
    }
  }
  const legacyProjects = readFileSync(join(dist, 'projects/index.html'), 'utf8')
  if (!/data-pagefind-ignore=["']all["']/.test(legacyProjects)) {
    failures.push('projects/index.html: legacy redirect must stay out of search')
  }
  if (!/noindex/i.test(legacyProjects))
    failures.push('projects/index.html: legacy redirect must stay noindex')

  const sitemapIndex = readFileSync(join(dist, 'sitemap-index.xml'), 'utf8')
  const sitemapDocuments = [...sitemapIndex.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (match) => match[1]
  )
  if (!sitemapDocuments.length) failures.push('sitemap-index.xml: expected at least one sitemap')

  const sitemapPathnames = new Set()
  for (const documentUrl of sitemapDocuments) {
    const documentPath = new URL(documentUrl).pathname.replace(/\/$/, '')
    const file = join(dist, documentPath.slice(base.length + 1))
    if (!existsSync(file)) {
      failures.push(`sitemap-index.xml: missing sitemap document ${documentPath}`)
      continue
    }
    const source = readFileSync(file, 'utf8')
    for (const match of source.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      sitemapPathnames.add(new URL(match[1]).pathname.replace(/\/$/, ''))
    }
  }

  const articleIds = readdirSync(join(root, 'src/content/blog'))
    .filter((file) => /\.mdx?$/.test(file))
    .map((file) => file.replace(/\.mdx?$/, ''))
    .sort()
  const expectedBlogPaths = new Set(articleIds.map((id) => `${base}/blog/${id}`))
  const legacyBlogList = new RegExp(
    `^${base}/blog/(?:\\d+|(?:type|topic|series)/[^/]+(?:/\\d+)?|language/[^/]+(?:/\\d+)?)$`
  )

  for (const pathname of sitemapPathnames) {
    if (
      pathname === `${base}/projects` ||
      pathname === `${base}/blog` ||
      legacyBlogList.test(pathname) ||
      new RegExp(`^${base}/en/writing/[^/]+$`).test(pathname) ||
      new RegExp(`^${base}/en/writing/(?:type|topic|series)/[^/]+$`).test(pathname)
    ) {
      failures.push(`sitemap: legacy or filtered route must be excluded: ${pathname}`)
    }
  }
  for (const route of [
    '/writing/type/projects',
    '/en/writing/language/zh-CN',
    '/en/writing/language/en-US'
  ]) {
    if (!sitemapPathnames.has(`${base}${route}`))
      failures.push(`sitemap: missing canonical route ${route}`)
  }
  const actualBlogPaths = new Set(
    [...sitemapPathnames].filter((pathname) => pathname.startsWith(`${base}/blog/`))
  )
  for (const pathname of expectedBlogPaths) {
    if (!actualBlogPaths.has(pathname))
      failures.push(`sitemap: missing permanent article ${pathname}`)
  }
  for (const pathname of actualBlogPaths) {
    if (!expectedBlogPaths.has(pathname))
      failures.push(`sitemap: unexpected blog route ${pathname}`)
  }
  console.log(`Canonical sitemap articles: ${actualBlogPaths.size}/${articleIds.length}`)

  const sitemapOrigin = sitemapDocuments.length
    ? new URL(sitemapDocuments[0]).origin
    : configuredOrigin
  if (sitemapOrigin !== configuredOrigin) {
    failures.push(`sitemap: unexpected origin ${sitemapOrigin}`)
  }
  const siteOrigin = configuredOrigin
  const normalizePathname = (pathname) => pathname.replace(/\/$/, '') || '/'
  const urlPathname = (href) => {
    try {
      return normalizePathname(new URL(href).pathname)
    } catch {
      return ''
    }
  }
  const exactUrl = (href) => {
    try {
      const url = new URL(href)
      return `${url.origin}${url.pathname}`
    } catch {
      return ''
    }
  }
  const pagePathname = (file) => {
    const rel = relative(dist, file).split('\\').join('/')
    if (rel === 'index.html') return base
    if (rel.endsWith('/index.html')) return `${base}/${rel.slice(0, -'/index.html'.length)}`
    return `${base}/${rel.replace(/\.html$/, '')}`
  }
  const parseLinkTags = (source) =>
    [...source.matchAll(/<link\b[^>]*>/gi)].map(([tag]) => ({
      tag,
      rel: attributeValue(tag, 'rel').toLowerCase().split(/\s+/).filter(Boolean),
      hreflang: attributeValue(tag, 'hreflang'),
      href: attributeValue(tag, 'href'),
      id: attributeValue(tag, 'id')
    }))
  const robotsMetaTag = (source) =>
    [...source.matchAll(/<meta\b[^>]*>/gi)]
      .map(([tag]) => tag)
      .find((tag) => attributeValue(tag, 'name').toLowerCase() === 'robots')
  const pageIsNoindex = (source) =>
    /noindex/i.test(attributeValue(robotsMetaTag(source) ?? '', 'content'))
  const nodeTypes = (nodes) =>
    new Set(
      nodes.flatMap((node) =>
        Array.isArray(node['@type']) ? node['@type'] : node['@type'] ? [node['@type']] : []
      )
    )

  const seoPages = new Map()
  for (const page of htmlPages) {
    const { label, source, jsonLd } = page
    const pathname = normalizePathname(pagePathname(page.file))
    const links = parseLinkTags(source)
    const canonicals = links.filter((link) => link.rel.includes('canonical'))
    const hreflangs = links.filter((link) => link.hreflang)
    const noindex = pageIsNoindex(source)
    if (page.jsonLdInvalid) failures.push(`${label}: invalid JSON-LD block`)
    const htmlLang = attributeValue(source.match(/<html\b[^>]*>/i)?.[0] ?? '', 'lang')
    seoPages.set(pathname, {
      label,
      pathname,
      canonicals,
      hreflangs,
      noindex,
      jsonLd,
      htmlLang
    })

    if (canonicals.length !== 1) {
      failures.push(`${label}: expected exactly one canonical link, found ${canonicals.length}`)
    } else {
      const canonical = canonicals[0].href
      const canonicalUrl = urlPathname(canonical) ? new URL(canonical) : undefined
      if (!canonicalUrl) {
        failures.push(`${label}: invalid canonical URL ${canonical}`)
      } else {
        if (canonicalUrl.origin !== siteOrigin) {
          failures.push(`${label}: canonical must use ${siteOrigin}: ${canonical}`)
        }
        const canonicalPath = normalizePathname(canonicalUrl.pathname)
        if (!noindex && canonicalUrl.pathname !== pagePathname(page.file)) {
          failures.push(
            `${label}: indexable page canonical must point to itself: ${canonicalUrl.pathname}`
          )
        }
        if (noindex && !isWithinBase(canonicalPath)) {
          failures.push(`${label}: canonical must stay inside ${base}: ${canonicalPath}`)
        }
      }
    }
    if (noindex && hreflangs.length) {
      failures.push(`${label}: noindex page must not declare hreflang`)
    }
  }

  const personIds = new Set()
  const websiteIds = new Set()
  const collectionPages = new Set([
    `${base}/work`,
    `${base}/en/work`,
    `${base}/writing`,
    `${base}/en/writing`,
    `${base}/resume`,
    `${base}/en/resume`
  ])
  for (const page of seoPages.values()) {
    const { label, pathname, canonicals, hreflangs, noindex, jsonLd, htmlLang } = page
    if (noindex) continue
    const types = nodeTypes(jsonLd)
    const person = jsonLd.find((node) => node['@type'] === 'Person')
    const website = jsonLd.find((node) => node['@type'] === 'WebSite')
    const webPage = jsonLd.find((node) => node['@type'] === 'WebPage')
    for (const type of ['WebSite', 'WebPage', 'Person']) {
      if (!types.has(type)) failures.push(`${label}: missing ${type} JSON-LD`)
    }
    if (person) {
      if (!person['@id']) failures.push(`${label}: Person JSON-LD missing @id`)
      else personIds.add(person['@id'])
      if (!Array.isArray(person.sameAs) || person.sameAs.length === 0) {
        failures.push(`${label}: Person JSON-LD missing sameAs`)
      }
      if (!Array.isArray(person.alternateName) || person.alternateName.length === 0) {
        failures.push(`${label}: Person JSON-LD missing alternateName`)
      }
      if (!person.image) failures.push(`${label}: Person JSON-LD missing image`)
    }
    if (website?.['@id']) websiteIds.add(website['@id'])
    if (webPage && website) {
      if (webPage.isPartOf?.['@id'] !== website['@id']) {
        failures.push(`${label}: WebPage isPartOf must reference WebSite @id`)
      }
      if (webPage['@id'] && canonicals.length === 1) {
        if (exactUrl(webPage['@id']) !== exactUrl(canonicals[0].href)) {
          failures.push(`${label}: WebPage @id must match canonical URL`)
        }
      }
    }
    if (pathname === `${base}/about` || pathname === `${base}/en/about`) {
      const profilePage = jsonLd.find((node) => node['@type'] === 'ProfilePage')
      if (!profilePage) {
        failures.push(`${label}: About page missing ProfilePage JSON-LD`)
      } else {
        const entity = profilePage.mainEntity
        if (!entity || entity['@type'] !== 'Person') {
          failures.push(`${label}: ProfilePage mainEntity must be Person`)
        } else {
          if (person && entity['@id'] !== person['@id']) {
            failures.push(`${label}: ProfilePage mainEntity @id must match Person @id`)
          }
          if (!Array.isArray(entity.sameAs) || entity.sameAs.length === 0) {
            failures.push(`${label}: ProfilePage mainEntity missing sameAs`)
          }
          if (!Array.isArray(entity.alternateName) || entity.alternateName.length === 0) {
            failures.push(`${label}: ProfilePage mainEntity missing alternateName`)
          }
        }
      }
    }
    if (collectionPages.has(pathname) && !types.has('CollectionPage')) {
      failures.push(`${label}: collection page missing CollectionPage JSON-LD`)
    }

    const htmlLangValue = htmlLang || 'zh-CN'
    if (!hreflangs.length) {
      failures.push(`${label}: indexable page missing hreflang annotations`)
    } else {
      const seen = new Set()
      for (const link of hreflangs) {
        if (seen.has(link.hreflang)) failures.push(`${label}: duplicate hreflang ${link.hreflang}`)
        seen.add(link.hreflang)
      }
      const self = hreflangs.find((link) => link.hreflang === htmlLangValue)
      if (!self) failures.push(`${label}: missing self hreflang ${htmlLangValue}`)
      else if (canonicals.length === 1 && exactUrl(self.href) !== exactUrl(canonicals[0].href)) {
        failures.push(`${label}: self hreflang must match canonical URL`)
      }
      const xDefault = hreflangs.find((link) => link.hreflang === 'x-default')
      if (!xDefault) {
        failures.push(`${label}: missing x-default hreflang`)
      } else {
        const zh = hreflangs.find((link) => link.hreflang === 'zh-CN')
        const expectedDefault = zh?.href ?? canonicals[0]?.href
        if (expectedDefault && exactUrl(xDefault.href) !== exactUrl(expectedDefault)) {
          failures.push(`${label}: x-default must point to the default-language version`)
        }
      }
      for (const link of hreflangs) {
        if (link.hreflang === htmlLangValue || link.hreflang === 'x-default') continue
        const targetPath = urlPathname(link.href)
        const target = seoPages.get(targetPath)
        if (!target) {
          failures.push(`${label}: hreflang target missing ${targetPath}`)
          continue
        }
        if (target.noindex) {
          failures.push(`${label}: hreflang target is noindex ${targetPath}`)
          continue
        }
        const back = target.hreflangs.find((candidate) => candidate.hreflang === htmlLangValue)
        if (
          !back ||
          (canonicals.length === 1 && exactUrl(back.href) !== exactUrl(canonicals[0].href))
        ) {
          failures.push(`${label}: hreflang is not reciprocal with ${targetPath}`)
        }
      }
    }
  }
  if (personIds.size !== 1) {
    failures.push(
      `Person @id must be consistent across pages: ${[...personIds].join(', ') || 'missing'}`
    )
  }
  if (websiteIds.size !== 1) {
    failures.push(
      `WebSite @id must be consistent across pages: ${[...websiteIds].join(', ') || 'missing'}`
    )
  }

  for (const pathname of expectedBlogPaths) {
    const page = seoPages.get(pathname)
    if (!page) {
      failures.push(`article page missing from HTML output: ${pathname}`)
      continue
    }
    const types = nodeTypes(page.jsonLd)
    if (!types.has('BlogPosting')) failures.push(`${page.label}: missing BlogPosting JSON-LD`)
    if (!types.has('BreadcrumbList')) failures.push(`${page.label}: missing BreadcrumbList JSON-LD`)
    const article = page.jsonLd.find((node) => node['@type'] === 'BlogPosting')
    const person = page.jsonLd.find((node) => node['@type'] === 'Person')
    if (article && person) {
      if (article.author?.['@id'] !== person['@id']) {
        failures.push(`${page.label}: BlogPosting author must reference Person @id`)
      }
      if (article.publisher?.['@id'] !== person['@id']) {
        failures.push(`${page.label}: BlogPosting publisher must reference Person @id`)
      }
    }
  }

  for (const pathname of sitemapPathnames) {
    const page = seoPages.get(pathname)
    if (!page) failures.push(`sitemap: missing HTML output for ${pathname}`)
    else if (page.noindex) failures.push(`sitemap: noindex page must be excluded: ${pathname}`)
  }

  const llmsPath = join(dist, 'llms.txt')
  if (existsSync(llmsPath)) {
    const llms = readFileSync(llmsPath, 'utf8')
    if (!llms.startsWith('# ')) failures.push('llms.txt: missing H1 title')
    if (!/\n>\s/.test(llms)) failures.push('llms.txt: missing blockquote summary')
    if (!llms.includes(`(${siteOrigin}${base})`)) {
      failures.push('llms.txt: home link must match canonical root URL')
    }
    if (!llms.includes(`(${siteOrigin}${base}/en)`)) {
      failures.push('llms.txt: English home link must match canonical URL')
    }
    const llmsBlogPaths = new Set(
      [...llms.matchAll(/\((https?:\/\/[^)]+\/blog\/[^)]+)\)/g)].map((match) =>
        urlPathname(match[1])
      )
    )
    for (const pathname of expectedBlogPaths) {
      if (!llmsBlogPaths.has(pathname)) failures.push(`llms.txt: missing article ${pathname}`)
    }
    for (const pathname of llmsBlogPaths) {
      if (!expectedBlogPaths.has(pathname))
        failures.push(`llms.txt: unexpected blog route ${pathname}`)
    }
  }

  const robotsPath = join(dist, 'robots.txt')
  if (existsSync(robotsPath)) {
    const robots = readFileSync(robotsPath, 'utf8')
    if (!robots.includes(`Sitemap: ${siteOrigin}${base}/sitemap-index.xml`)) {
      failures.push('robots.txt: missing sitemap directive')
    }
    for (const token of ['Google-Extended', 'GPTBot']) {
      if (!robots.includes(`User-agent: ${token}`)) {
        failures.push(`robots.txt: missing explicit ${token} policy`)
      }
    }
    console.warn(
      `robots.txt is generated at ${base}/robots.txt; crawlers read /robots.txt only at the host root (${siteOrigin}/robots.txt).`
    )
  }

  const seoAudit = auditSeoPages(htmlPages, dist)
  failures.push(...seoAudit.failures)
}

if (failures.length) {
  console.error(`Release audit failed (${failures.length})`)
  for (const failure of [...new Set(failures)]) console.error(`- ${failure}`)
  process.exit(1)
}

console.log(
  `Release audit passed: ${files.length} generated files and ${required.length} required outputs`
)

await import('./audit-writing-taxonomy.mjs')
