import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const dist = join(root, 'dist')
const origin = 'https://lora-sys.github.io'
const base = '/loraSys'
const failures = []
const coreRoutes = [
  '',
  'about',
  'work',
  'writing',
  'now',
  'map',
  'lab',
  'contact',
  'resume',
  'en',
  'en/about',
  'en/work',
  'en/writing',
  'en/now',
  'en/map',
  'en/lab',
  'en/contact',
  'en/resume'
]

const files = []
const walk = (directory) => {
  if (!existsSync(directory)) return
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry)
    if (statSync(path).isDirectory()) walk(path)
    else if (extname(path) === '.html') files.push(path)
  }
}
walk(dist)

const attribute = (tag, name) =>
  tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1]?.trim() ?? ''
const text = (value = '') => value.replace(/<[^>]*>/g, '').trim()

for (const file of files) {
  const source = readFileSync(file, 'utf8')
  const label = relative(dist, file)
  const title = source.match(/<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i)?.[1] ?? ''
  const metaTags = [...source.matchAll(/<meta\b[^>]*>/gi)].map(([tag]) => tag)
  const description = metaTags.find((tag) => attribute(tag, 'name') === 'description')
  const robots = metaTags.find((tag) => attribute(tag, 'name') === 'robots')
  const canonical = source.match(/<link\b[^>]*rel=["']canonical["'][^>]*>/i)?.[0] ?? ''
  const canonicalHref = attribute(canonical, 'href')
  const ogTitle = metaTags.find((tag) => attribute(tag, 'property') === 'og:title')
  const twitterTitle = metaTags.find(
    (tag) =>
      attribute(tag, 'name') === 'twitter:title' || attribute(tag, 'property') === 'twitter:title'
  )
  const jsonLd = [
    ...source.matchAll(
      /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
    )
  ]

  if (!text(title) || text(title).length > 90) failures.push(`${label}: title missing or too long`)
  if (!description || !attribute(description, 'content'))
    failures.push(`${label}: missing description`)
  if (!canonicalHref.startsWith(`${origin}/`))
    failures.push(`${label}: canonical must be absolute on-site`)
  const robotsContent = robots ? attribute(robots, 'content') : ''
  const indexable =
    /(?:^|,)\s*index(?:\s|,|$)/i.test(robotsContent) && !/noindex/i.test(robotsContent)
  if (!indexable) {
    if (
      coreRoutes.some(
        (route) => label === `${route}/index.html` || (route === '' && label === 'index.html')
      )
    )
      failures.push(`${label}: core route must be indexable`)
  }
  const noindex = /noindex/i.test(robotsContent)
  if (!noindex) {
    if (!ogTitle || !attribute(ogTitle, 'content'))
      failures.push(`${label}: missing Open Graph title`)
    if (!twitterTitle || !attribute(twitterTitle, 'content'))
      failures.push(`${label}: missing Twitter title`)
    if (jsonLd.length < 2) failures.push(`${label}: expected structured data`)
  }
  for (const [, block] of jsonLd) {
    try {
      JSON.parse(block)
    } catch {
      failures.push(`${label}: invalid JSON-LD`)
    }
  }
}

for (const route of coreRoutes) {
  const file = join(dist, route, 'index.html')
  if (!existsSync(file)) failures.push(`missing core route: ${route || '/'}`)
}

const llms = existsSync(join(dist, 'llms.txt')) ? readFileSync(join(dist, 'llms.txt'), 'utf8') : ''
const llmsFull = existsSync(join(dist, 'llms-full.txt'))
  ? readFileSync(join(dist, 'llms-full.txt'), 'utf8')
  : ''
const robots = existsSync(join(dist, 'robots.txt'))
  ? readFileSync(join(dist, 'robots.txt'), 'utf8')
  : ''
const sitemap = existsSync(join(dist, 'sitemap-0.xml'))
  ? readFileSync(join(dist, 'sitemap-0.xml'), 'utf8')
  : ''

if (!llms.includes(`${origin}${base}/map`)) failures.push('llms.txt: missing map route')
if (!llms.includes(`${origin}${base}/llms-full.txt`))
  failures.push('llms.txt: missing full brief link')
for (const route of coreRoutes) {
  const url = `${origin}${base}${route ? `/${route}` : ''}`
  if (!llms.includes(url)) failures.push(`llms.txt: missing core route ${route || '/'}`)
}
if (!llmsFull.includes('## Identity') || !llmsFull.includes('## Featured projects'))
  failures.push('llms-full.txt: missing identity or project facts')
if (!robots.includes('Sitemap:')) failures.push('robots.txt: missing sitemap declaration')
if (!sitemap.includes(`${origin}${base}/map`) || !sitemap.includes(`${origin}${base}/en/map`))
  failures.push('sitemap: missing map routes')
for (const route of coreRoutes) {
  const url = `${origin}${base}${route ? `/${route}` : ''}`
  if (!sitemap.includes(url)) failures.push(`sitemap: missing core route ${route || '/'}`)
}

if (failures.length) {
  console.error('SEO/GEO audit failed:')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exit(1)
}
console.log(
  `SEO/GEO audit passed for ${files.length} HTML files and ${coreRoutes.length} core routes.`
)
