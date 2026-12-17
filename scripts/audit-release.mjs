import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const dist = join(root, 'dist')
const base = '/loraSys'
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
  'en/writing/index.html',
  'en/writing/language/zh-CN/index.html',
  'en/writing/language/en-US/index.html',
  'en/now/index.html',
  'en/about/index.html',
  'en/contact/index.html',
  'en/search/index.html',
  'en/resume/index.html',
  'en/projects/zhihu-threads/index.html',
  '404.html',
  'rss.xml',
  'robots.txt',
  'sitemap-index.xml'
]

if (!existsSync(dist)) failures.push('dist/ does not exist; run the production build first')

for (const output of required) {
  if (!existsSync(join(dist, output))) failures.push(`missing required output: ${output}`)
}
for (const slug of labSlugs) {
  const output = `lab/${slug}/index.html`
  if (!existsSync(join(dist, output))) failures.push(`missing required output: ${output}`)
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

const textExtensions = new Set(['.html', '.xml', '.txt', '.webmanifest', '.css', '.js'])
const assetPattern = /(?:href|src|content)=["']([^"']+)["']/g
const htmlTagText = (value = '') => value.replace(/<[^>]*>/g, '').trim()
const attributeValue = (tag, name) =>
  tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1]?.trim() ?? ''

for (const file of files.filter((path) => textExtensions.has(extname(path)))) {
  const source = readFileSync(file, 'utf8')
  const label = relative(dist, file)

  if (source.includes(`${base}${base}`)) failures.push(`${label}: duplicated Pages base path`)
  if (
    ['.html', '.xml', '.webmanifest'].includes(extname(file)) &&
    /=["']undefined(?:["'])/.test(source)
  )
    failures.push(`${label}: undefined HTML attribute`)

  if (extname(file) !== '.html') continue

  const title = source.match(/<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i)?.[1]
  if (!htmlTagText(title)) failures.push(`${label}: missing document title`)

  const descriptionTag = [...source.matchAll(/<meta\b[^>]*>/gi)]
    .map(([tag]) => tag)
    .find((tag) => attributeValue(tag, 'name').toLowerCase() === 'description')
  if (!descriptionTag || !attributeValue(descriptionTag, 'content')) {
    failures.push(`${label}: missing meta description`)
  }

  const h1Count = [...source.matchAll(/<h1\b/gi)].length
  if (h1Count !== 1) failures.push(`${label}: expected exactly one h1, found ${h1Count}`)

  for (const match of source.matchAll(assetPattern)) {
    const url = match[1]
    if (
      !url.startsWith(`${base}/`) ||
      url.startsWith(`${base}/writing/`) ||
      url.startsWith(`${base}/work/`) ||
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
  for (const retired of ['lab/index.html', 'archives']) {
    if (existsSync(join(dist, retired))) failures.push(`retired output still exists: ${retired}`)
  }
  for (const [file, requiredText] of [
    ['work/index.html', 'id="experiments"'],
    ['en/work/index.html', 'id="experiments"'],
    ['work/index.html', 'data-experiment'],
    ['en/work/index.html', 'data-experiment'],
    ...labSlugs.map((slug) => [
      'work/index.html',
      `href="${base}/lab/${slug}"`
    ]),
    ...labSlugs.map((slug) => [
      'en/work/index.html',
      `href="${base}/lab/${slug}"`
    ]),
    ['writing/index.html', `${base}/rss.xml`],
    ['en/writing/index.html', `${base}/rss.xml`],
    ['about/index.html', `${base}/resume`],
    ['about/index.html', `${base}/contact`],
    ['en/about/index.html', `${base}/en/resume`],
    ['en/about/index.html', `${base}/en/contact`]
  ]) {
    if (!readFileSync(join(dist, file), 'utf8').includes(requiredText)) {
      failures.push(`${file}: missing required new feature evidence ${requiredText}`)
    }
  }
  for (const file of files.filter((file) => file.endsWith('.html'))) {
    const body = readFileSync(file, 'utf8')
    if (/href=["'](?:\/loraSys)?\/(?:archives(?:\/|["'#?])|lab(?:\/index\.html)?\/?(?:["'#?]))/.test(body)) {
      failures.push(`${relative(dist, file)}: retired list link remains`)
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
