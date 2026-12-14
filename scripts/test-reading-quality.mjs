import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { assertSearchPagination } from './lib/search-regressions.mjs'

const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE
    ? pathToFileURL(path.resolve(process.env.PLAYWRIGHT_MODULE)).href
    : 'playwright'
)
const dist = path.resolve(process.argv[2] ?? 'dist')
const output = path.resolve(
  process.env.SITE_TEST_OUTPUT ?? path.join(os.tmpdir(), 'lorasys-reading-quality')
)
await mkdir(output, { recursive: true })
const report = {
  startedAt: new Date().toISOString(),
  mode: process.env.SITE_TEST_URL ? 'published-site' : 'production-build',
  checks: [],
  measurements: [],
  screenshots: [],
  searches: [],
  htmlHashes: {}
}
const failures = []
const contentDirectory = path.resolve(import.meta.dirname, '../src/content/blog')
const translatedEditions = []
for (const file of await readdir(contentDirectory)) {
  if (!/\.mdx?$/.test(file)) continue
  const source = await readFile(path.join(contentDirectory, file), 'utf8')
  const header = source.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? ''
  const original = header.match(/^translationOf:\s*['"]?([^'"\s]+)['"]?\s*$/m)?.[1]
  if (!original || /^draft:\s*true\s*$/m.test(header)) continue
  assert.match(header, /^language:\s*['"]?en-US['"]?\s*$/m, `${file}: English translation metadata`)
  translatedEditions.push({
    id: file.replace(/\.mdx?$/, ''),
    original,
    svg: /-en\.svg/.test(source),
    html: /<InteractiveHtml\b/.test(source),
    video: /<MediaVideo\b/.test(source)
  })
}
translatedEditions.sort((left, right) => left.id.localeCompare(right.id))
assert.ok(translatedEditions.length, 'Read real translationOf metadata from the tested checkout')
const baselineOriginals = new Set([
  'agent-credential-boundary-vault-broker',
  'agent-tool-search-mcp-ard',
  'free-vision-skill',
  'hermes-minimax-media',
  'hermes-stepfun-imagegen',
  'kitaru-agent-regression-testing'
])
const representativeIds = new Set(
  translatedEditions
    .filter((edition) => baselineOriginals.has(edition.original))
    .map((edition) => edition.id)
)
for (const kind of ['svg', 'html', 'video']) {
  const representative = translatedEditions.find(
    (edition) => edition[kind] && !baselineOriginals.has(edition.original)
  )
  if (representative) representativeIds.add(representative.id)
}
report.translationCoverage = {
  source: 'Published translationOf fields in the tested checkout',
  fullDesktopIds: translatedEditions.map((edition) => edition.id),
  matrixRepresentativeIds: [...representativeIds],
  completed: []
}
let server
let site

if (process.env.SITE_TEST_URL) {
  site = new URL(process.env.SITE_TEST_URL)
  assert.equal(site.protocol, 'https:', 'Published-site checks must use HTTPS')
} else {
  const home = await readFile(path.join(dist, 'index.html'), 'utf8')
  const tag = home.match(/<link\b[^>]*rel=["']canonical["'][^>]*>/)?.[0]
  const href = tag?.match(/href=["']([^"']+)/)?.[1]
  assert.ok(href, 'Build needs a canonical homepage URL')
  const base = `${new URL(href).pathname.replace(/\/$/, '')}/`
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.wasm': 'application/wasm',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.webp': 'image/webp',
    '.avif': 'image/avif',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.pdf': 'application/pdf',
    '.xml': 'application/xml',
    '.ico': 'image/x-icon'
  }
  server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost')
      if (url.pathname === base.slice(0, -1) && base !== '/') {
        response.writeHead(302, { Location: `${base}${url.search}` })
        response.end()
        return
      }
      if (!url.pathname.startsWith(base)) {
        response.writeHead(404)
        response.end()
        return
      }
      let file = path.resolve(dist, decodeURIComponent(url.pathname.slice(base.length)))
      if (file !== dist && !file.startsWith(`${dist}${path.sep}`)) {
        response.writeHead(403)
        response.end()
        return
      }
      let info
      try {
        info = await stat(file)
      } catch {
        file += '.html'
        info = await stat(file)
      }
      if (info.isDirectory()) file = path.join(file, 'index.html')
      response.writeHead(200, {
        'Content-Type': mime[path.extname(file)] ?? 'application/octet-stream'
      })
      response.end(await readFile(file))
    } catch {
      response.writeHead(404)
      response.end('Not found')
    }
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  site = new URL(`http://127.0.0.1:${server.address().port}${base}`)
}
site.pathname = `${site.pathname.replace(/\/$/, '')}/`
report.site = site.href
const base = site.pathname
const browser = await chromium.launch({ headless: true, channel: 'chromium' })
const save = () =>
  writeFile(path.join(output, 'reading-quality.json'), JSON.stringify(report, null, 2))
const text = (html, attr) => html.match(new RegExp(`${attr}=["']([^"']+)`))?.[1]

async function check(name, page, fn) {
  try {
    await fn()
    report.checks.push({ name, passed: true })
    console.log(`PASS ${name}`)
  } catch (error) {
    failures.push(name)
    report.checks.push({ name, passed: false, error: String(error.stack ?? error) })
    console.error(`FAIL ${name}: ${error.message}`)
    const filename = `FAIL-${name.replace(/[^a-z0-9]+/gi, '-')}.png`
    try {
      await page.screenshot({
        path: path.join(output, filename),
        animations: 'disabled',
        timeout: 10000
      })
      report.screenshots.push(filename)
    } catch {}
  }
  await save()
}

try {
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 390, height: 844 }
  ]) {
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const label = `${viewport.width}-${reducedMotion}`
      const context = await browser.newContext({ viewport, reducedMotion, colorScheme: 'light' })
      // This runner only reads public pages or local build output. It cannot submit forms.
      await context.route('**/*', (route) => {
        const request = route.request()
        return ['GET', 'HEAD'].includes(request.method()) ? route.continue() : route.abort()
      })
      const page = await context.newPage()
      page.setDefaultTimeout(12000)
      page.setDefaultNavigationTimeout(30000)
      const pageErrors = []
      page.on('pageerror', (error) => pageErrors.push(error.message))
      const open = async (route = '') => {
        const response = await page.goto(new URL(route, site).href, { waitUntil: 'load' })
        assert.equal(response?.status(), 200, route)
        report.htmlHashes[route || '/'] = createHash('sha256')
          .update(await response.body())
          .digest('hex')
        await page.evaluate(() => document.fonts.ready)
      }
      const capture = async (name) => {
        await page.waitForFunction(
          () =>
            [...document.images]
              .filter((image) => {
                const r = image.getBoundingClientRect()
                return r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0
              })
              .every((image) => image.complete),
          null,
          { timeout: 12000 }
        )
        const filename = `${label}-${name}.png`
        await page.screenshot({
          path: path.join(output, filename),
          animations: 'disabled',
          timeout: 12000
        })
        report.screenshots.push(filename)
      }

      for (const route of ['work', 'en/work']) {
        await check(
          `${label} ${route} shows first project title without scrolling`,
          page,
          async () => {
            await open(route)
            const card = page.locator('.work-page [data-project-card]').first()
            await page.waitForFunction(
              () => {
                const card = document.querySelector('.work-page [data-project-card]')
                return card && Number(getComputedStyle(card).opacity) === 1
              },
              null,
              { timeout: 12000 }
            )
            const heading = card.locator('.project-heading h3')
            const box = await heading.boundingBox()
            const cardBox = await card.boundingBox()
            assert.ok(box && cardBox, 'Project heading must have rendered bounds')
            report.measurements.push({
              label,
              route,
              cardY: cardBox.y,
              titleY: box.y,
              titleBottom: box.y + box.height,
              viewportHeight: viewport.height
            })
            assert.ok(
              box.y >= 0 && box.y + box.height <= viewport.height,
              `First project title below fold: ${JSON.stringify(box)}`
            )
            assert.ok(cardBox.y < viewport.height / 2, `First card starts too low: ${cardBox.y}`)
            assert.equal(
              await page.evaluate(() => scrollY),
              0,
              'Test must not scroll to make the title pass'
            )
            const overflow = await page.evaluate(() => ({
              width: document.documentElement.scrollWidth,
              viewport: innerWidth,
              elements: [...document.querySelectorAll('main *')]
                .filter((element) => element.getBoundingClientRect().right > innerWidth + 1)
                .slice(0, 8)
                .map((element) => ({
                  tag: element.tagName,
                  class: element.className,
                  right: element.getBoundingClientRect().right
                }))
            }))
            assert.ok(
              overflow.width <= overflow.viewport + 1,
              `No page overflow: ${JSON.stringify(overflow)}`
            )
            await capture(route.replace('/', '-') + '-light')
          }
        )
      }

      await check(`${label} Chinese homepage keeps recent Chinese originals`, page, async () => {
        await open('')
        const links = page.locator('#writing .writing-item a[href]')
        assert.ok((await links.count()) > 0 && (await links.count()) <= 3)
        for (const link of await links.all()) {
          const href = await link.getAttribute('href')
          const response = await context.request.get(new URL(href, site).href)
          assert.equal(response.status(), 200)
          assert.match(await response.text(), /<html lang="zh-CN"/)
        }
      })

      await check(
        `${label} English homepage links to English editions with accurate labels`,
        page,
        async () => {
          await open('en/')
          const entries = page.locator('#writing .writing-item')
          assert.ok((await entries.count()) <= 3)
          assert.ok((await entries.count()) > 0)
          assert.equal(await page.locator('#writing h3:not([lang="en-US"])').count(), 0)
          for (const entry of await entries.all()) {
            const href = await entry.locator('h3 a').getAttribute('href')
            const response = await context.request.get(new URL(href, site).href)
            assert.equal(response.status(), 200)
            const html = await response.text()
            assert.match(html, /<html lang="en-US"/)
            const translated = html.includes(
              'Translated from the original article; source publication date retained'
            )
            assert.equal(
              (await entry.locator('.article-language').textContent()).trim(),
              translated ? 'English translation' : 'English original'
            )
          }
        }
      )

      await check(
        `${label} English writing archive lists and filters the canonical article collection`,
        page,
        async () => {
          await open('en/writing')
          const sitemapIndex = await context.request.get(new URL('sitemap-index.xml', site).href)
          assert.equal(sitemapIndex.status(), 200, 'Sitemap index should be available')
          const sitemapPaths = [
            ...(await sitemapIndex.text()).matchAll(/<loc>([^<]+)<\/loc>/g)
          ].map((match) => new URL(match[1]).pathname)
          const canonicalArticles = new Set()
          for (const sitemapPath of sitemapPaths) {
            const response = await context.request.get(new URL(sitemapPath, site).href)
            assert.equal(response.status(), 200, `Article sitemap should load: ${sitemapPath}`)
            const xml = await response.text()
            for (const match of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
              const pathname = new URL(match[1]).pathname
              const article = pathname.match(/\/blog\/([^/]+)\/?$/)
              if (article && article[1] !== 'language' && !/^\d+$/.test(article[1]))
                canonicalArticles.add(article[1])
            }
          }
          assert.ok(canonicalArticles.size > 0, 'Canonical article sitemap should contain articles')

          const articleLinks = page.locator('[data-article] a[href]')
          const allLinks = await articleLinks.evaluateAll((items) =>
            items
              .map((item) => item.href)
              .filter((href) => /\/blog\/[^/?#]+\/?$/.test(new URL(href).pathname))
          )
          const archiveArticles = new Set(
            allLinks
              .map((href) => new URL(href).pathname.match(/\/blog\/([^/]+)\/?$/)?.[1])
              .filter(Boolean)
          )
          assert.deepEqual(
            [...archiveArticles].sort(),
            [...canonicalArticles].sort(),
            'English archive must link to every canonical article exactly by ID'
          )

          const filter = page.locator('#language-filter')
          assert.notEqual(
            await filter.getAttribute('data-writing-language'),
            null,
            'Language filter should expose its stable selector'
          )
          assert.ok(
            await page.getByLabel(/language/i).count(),
            'Language filter must have an accessible label'
          )
          const chinese = page
            .locator('.publication-list [data-article][data-language="zh-CN"]')
            .first()
          const english = page
            .locator('[data-article]')
            .filter({ has: page.locator('a[href*="/blog/newtube"]') })
            .first()
          await chinese.waitFor({ state: 'hidden' })
          assert.equal(
            await filter.inputValue(),
            'en-US',
            'English archive defaults to real English editions'
          )
          assert.equal(
            await page.locator('.featured:visible').getAttribute('data-language'),
            'en-US',
            'Featured note uses its English edition'
          )
          await english.waitFor({ state: 'visible' })
          await filter.selectOption('all')
          assert.equal(await chinese.isVisible(), true, 'Explicit All exposes every language')

          const options = await filter
            .locator('option')
            .evaluateAll((items) =>
              items.map((item) => ({ value: item.value, label: item.textContent.trim() }))
            )
          const englishIndex = options.findIndex((item) => /english/i.test(item.label))
          assert.ok(englishIndex >= 0, 'Filter should offer an English option')
          const currentValue = await filter.inputValue()
          let currentIndex = options.findIndex((item) => item.value === currentValue)
          assert.ok(currentIndex >= 0, 'Default filter value should match an option')
          if (process.platform === 'darwin') {
            // macOS Chromium routes native select navigation through the OS popup, which headless key input cannot commit.
            await filter.selectOption(options[englishIndex].value)
          } else {
            await filter.focus()
            while (currentIndex !== englishIndex) {
              const key = currentIndex < englishIndex ? 'ArrowDown' : 'ArrowUp'
              await filter.press(key)
              currentIndex += key === 'ArrowDown' ? 1 : -1
            }
          }
          assert.equal(
            await filter.inputValue(),
            options[englishIndex].value,
            process.platform === 'darwin'
              ? 'Selection should choose English'
              : 'Keyboard should select English'
          )
          assert.equal(
            await english.isVisible(),
            true,
            'English filter should keep an English article visible'
          )
          assert.equal(
            await chinese.isVisible(),
            false,
            'English filter should hide the latest Chinese article'
          )

          const allIndex = options.findIndex((item) => /all|全部/i.test(item.label))
          assert.ok(allIndex >= 0, 'Filter should offer a reset to all articles')
          await filter.selectOption(options[allIndex].value)
          assert.equal(
            await chinese.isVisible(),
            true,
            'Reset should restore the latest Chinese article'
          )
          assert.ok(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            'Writing archive must not cause horizontal overflow'
          )
          await capture('writing-en-archive')
          await filter.selectOption('en-US')
          const projectsLink = page
            .locator('.type-filter a')
            .filter({ hasText: 'Projects & practice' })
          assert.equal(
            new URL(await projectsLink.getAttribute('href'), page.url()).searchParams.get(
              'language'
            ),
            'en-US',
            'Type links retain the selected language'
          )
          await page.locator('.writing-taxonomy summary').press('Enter')
          await projectsLink.click()
          await page.waitForURL(
            (url) =>
              url.pathname.replace(/\/$/, '').endsWith('/en/writing/type/projects') &&
              url.searchParams.get('language') === 'en-US'
          )
          const waitForEnglish = () =>
            page.waitForFunction(() => {
              const filter = document.querySelector('#language-filter')
              return (
                filter instanceof HTMLSelectElement &&
                !filter.disabled &&
                filter.value === 'en-US' &&
                [...document.querySelectorAll('[data-article][data-language="zh-CN"]')].every(
                  (article) => article instanceof HTMLElement && article.hidden
                )
              )
            })
          // A visible server-rendered select can precede the deferred language script.
          // Await the selected state, not an arbitrary delay or a weaker assertion.
          await waitForEnglish()
          assert.equal(
            await page.locator('#language-filter').inputValue(),
            'en-US',
            'Changing type keeps the selected language'
          )
          assert.equal(
            await page.locator('[data-article][data-language="zh-CN"]:visible').count(),
            0
          )
          await page.goBack()
          assert.equal(new URL(page.url()).searchParams.get('language'), 'en-US')
          await waitForEnglish()
          await page.goForward()
          assert.equal(new URL(page.url()).searchParams.get('language'), 'en-US')
          await waitForEnglish()
        }
      )

      await check(
        `${label} writing types and topics share classification across locales`,
        page,
        async () => {
          await open('en/writing')
          const types = await page
            .locator('[data-article]')
            .evaluateAll((items) => items.map((item) => item.dataset.contentType))
          assert.ok(
            types.length > 0 &&
              types.every((type) => ['projects', 'guides'].includes(type)),
            'Every article has a visible canonical type'
          )
          for (const type of ['projects', 'guides']) {
            await open(`en/writing/type/${type}`)
            const classified = await page
              .locator('[data-article]')
              .evaluateAll((items) => items.map((item) => item.dataset.contentType))
            assert.equal(classified.length, types.filter((value) => value === type).length)
            assert.ok(classified.every((value) => value === type))
            await open(`writing/type/${type}`)
            assert.ok(
              await page.locator(`.type-filter a[aria-current="page"][href$="/${type}"]`).count()
            )
            assert.ok(
              (
                await page
                  .locator('[data-article]')
                  .evaluateAll((items) => items.map((item) => item.dataset.contentType))
              ).every((value) => value === type)
            )
          }
          await open('en/writing/topic/multi-agent?language=en-US')
          await page.waitForFunction(() => {
            const filter = document.querySelector('#language-filter')
            return (
              filter instanceof HTMLSelectElement && !filter.disabled && filter.value === 'en-US'
            )
          })
          const topicEnglishCount = await page.locator('[data-article]:visible').count()
          assert.equal(
            (await page.locator('#article-count').textContent()).trim(),
            `${topicEnglishCount} ${topicEnglishCount === 1 ? 'article' : 'articles'} across all sections`,
            'Filtered counts use the correct singular or plural'
          )
          await open('writing/type/projects')
          assert.equal(
            await page.locator('.language-filter').count(),
            0,
            'Category pages list both languages, so they carry no language filter'
          )
          await open('writing')
          const languageTargets = await page
            .locator('.language-filter a')
            .evaluateAll((items) => items.map((item) => item.getAttribute('href')))
          assert.ok(languageTargets.some((href) => href.endsWith('/writing')))
          assert.ok(languageTargets.some((href) => href.endsWith('/writing/language/zh-CN')))
          assert.ok(languageTargets.some((href) => href.endsWith('/en/writing')))
          await open('writing/topic/security')
          const summary = page.locator('.writing-taxonomy summary')
          assert.equal(
            await page.locator('.writing-taxonomy details').getAttribute('open'),
            null,
            'Selected topics remain collapsed so articles stay near the top'
          )
          assert.match(await page.locator('[data-writing-selection]').textContent(), /安全/)
          assert.equal(await page.locator('[data-writing-reset]').isVisible(), true)
          await summary.press('Enter')
          assert.notEqual(
            await page.locator('.writing-taxonomy details').getAttribute('open'),
            null,
            'Keyboard opens the taxonomy'
          )
          await summary.press('Enter')
          assert.equal(
            await page.locator('.writing-taxonomy details').getAttribute('open'),
            null,
            'Keyboard collapses the taxonomy'
          )
          assert.ok(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
          )
          await capture('writing-taxonomy')
        }
      )

      await check(`${label} filtered writing keeps the first article in view`, page, async () => {
        for (const route of ['writing/topic/security', 'en/writing/topic/security']) {
          await open(route)
          assert.equal(await page.locator('.writing-taxonomy details').getAttribute('open'), null)
          assert.equal(await page.locator('[data-writing-selection]').isVisible(), true)
          assert.equal(await page.locator('[data-writing-reset]').isVisible(), true)
          const firstTitle = page
            .locator(route.startsWith('en/') ? '[data-article]:visible :is(h2,h3)' : '.post-link')
            .first()
          const box = await firstTitle.boundingBox()
          assert.ok(
            box && box.y >= 0 && box.y < viewport.height,
            `${route}: first article must start in the first viewport: ${JSON.stringify(box)}`
          )
          assert.equal(await page.evaluate(() => scrollY), 0)
          await capture(
            route.startsWith('en/') ? 'writing-en-compact-category' : 'writing-zh-compact-category'
          )
        }
      })

      await check(
        `${label} reviewed article covers load without duplicate body covers`,
        page,
        async () => {
          const visuals = JSON.parse(await readFile('content-sync/blog-visuals.json', 'utf8'))
          const entries = visuals.entries
          for (const entry of entries) {
            await open(`blog/${entry.slug}`)
            const hero = page.locator('.article-hero-image img')
            assert.equal(await hero.count(), 1, `${entry.slug}: one hero`)
            await hero.scrollIntoViewIfNeeded()
            await page.waitForFunction(() => {
              const image = document.querySelector('.article-hero-image img')
              return image?.complete && image.naturalWidth > 0
            })
            assert.equal(await hero.getAttribute('alt'), entry.alt)
            assert.equal(
              await page.locator('.prose img[src*="lora-explainer-v2"]').count(),
              0,
              'Cover must not be duplicated in article body'
            )
            assert.ok(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
              entry.slug
            )
            await capture(`cover-${entry.slug}`)
          }
        }
      )

      await check(
        `${label} bilingual search filters the complete index before pagination`,
        page,
        async () => {
          for (const route of ['search', 'en/search']) {
            report.searches.push(await assertSearchPagination(page, base, open, route))
          }
          await capture('search-filtered-pagination')
        }
      )

      await check(`${label} search UI returns canonical articles only`, page, async () => {
        // All-content relevance ranking may put five archives before any article.
        // Exercise the real article filter rather than assuming a fixed first-page mix.
        await open('search?type=article')
        await page
          .locator('[data-search-type="article"]:not([disabled])[aria-pressed="true"]')
          .waitFor({ state: 'visible' })
        const input = page.locator('.pagefind-ui__search-input')
        await input.fill('Harness')
        await page.locator('.pagefind-ui__result-link').first().waitFor({ state: 'visible' })
        const links = await page
          .locator('.pagefind-ui__result-link')
          .evaluateAll((items) =>
            items.map((item) => ({ title: item.textContent, href: item.href }))
          )
        assert.ok(
          links.some((item) => item.href.includes('/blog/')),
          'Search must retain matching articles'
        )
        assert.ok(
          links.every((item) => /\/blog\/[^/]+\/?$/.test(new URL(item.href).pathname)),
          'Article filter must return canonical article destinations only'
        )
        assert.ok(
          links.every((item) => !/\/en\/writing\/[^/?#]+/.test(new URL(item.href).pathname)),
          'Search must not show legacy duplicates'
        )
        // The UI includes section links for a page. Check page-level uniqueness in the index.
        const indexed = await page.evaluate(async (base) => {
          const pagefind = await import(`${location.origin}${base}pagefind/pagefind.js`)
          const result = await pagefind.search('Harness')
          return Promise.all(
            result.results.map(async (item) => {
              const data = await item.data()
              return { title: data.meta.title, href: new URL(data.url, location.origin).href }
            })
          )
        }, base)
        assert.ok(indexed.length > 0, 'Page-level search must contain results')
        const urls = indexed.map((item) => new URL(item.href).pathname)
        assert.ok(
          urls.some((url) => /\/blog\/[^/]+\/?$/.test(url)),
          'Complete unfiltered index must retain matching articles'
        )
        assert.equal(new Set(urls).size, urls.length, 'Index must not repeat a page')
        assert.ok(
          urls.every((url) => !/\/en\/writing\/[^/]+/.test(url)),
          'Index must exclude legacy article aliases'
        )
        report.searches.push({ label, indexed, links })
        await capture('search')
        const article = page.locator('.pagefind-ui__result-link').first()
        await article.click()
        assert.ok(
          new URL(page.url()).pathname.startsWith(base),
          'Search destination keeps the deployment base'
        )
      })

      await check(`${label} old article link preserves query and section`, page, async () => {
        await open('blog/agent-credential-boundary-vault-broker')
        const section = await page.locator('h2[id]').first().getAttribute('id')
        assert.ok(section, 'Original article needs a real section')
        const hash = `#${encodeURIComponent(section)}`
        await page.goto(
          new URL(
            `en/writing/agent-credential-boundary-vault-broker?source=legacy${hash}`,
            site
          ).href,
          { waitUntil: 'load' }
        )
        await page.waitForURL(
          (url) =>
            url.pathname.replace(/\/$/, '') ===
            `${base}blog/agent-credential-boundary-vault-broker`
        )
        assert.equal(new URL(page.url()).searchParams.get('source'), 'legacy')
        assert.equal(decodeURIComponent(new URL(page.url()).hash.slice(1)), section)
        const englishAlternate = page.locator('link[rel="alternate"][hreflang="en-US"]')
        assert.equal(
          await englishAlternate.count(),
          1,
          'The original now has a real English translation'
        )
        assert.equal(
          new URL(await englishAlternate.getAttribute('href')).pathname,
          `${base}blog/agent-credential-boundary-vault-broker-en`,
          'Alternate points to the real translation, never the legacy alias'
        )
        await capture('legacy-link')
      })

      await check(
        `${label} translations retain keyboard switches and readable media`,
        page,
        async () => {
          const editions =
            viewport.width === 1440 && reducedMotion === 'no-preference'
              ? translatedEditions
              : translatedEditions.filter((edition) => representativeIds.has(edition.id))
          await open('en/writing?language=en-US')
          await page.locator('#language-filter:not([disabled])').waitFor()
          for (const edition of editions) {
            assert.equal(
              await page
                .locator('[data-article]:visible')
                .filter({ has: page.locator(`a[href="${base}blog/${edition.id}"]`) })
                .count(),
              1,
              `${edition.original}: discoverable English edition`
            )
          }
          for (const edition of editions) {
            await open(`blog/${edition.id}`)
            assert.equal(await page.locator('html').getAttribute('lang'), 'en-US')
            assert.equal(
              await page.locator('.site-header .locale-toggle').getAttribute('href'),
              `${base}blog/${edition.original}`
            )
            assert.ok(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
              `${edition.original}: no horizontal overflow`
            )
            const images = page.locator('.article-hero-image img, #content img')
            const imageCount = await images.count()
            for (let index = 0; index < imageCount; index++) {
              const image = images.nth(index)
              await image.scrollIntoViewIfNeeded()
              // Lazy image selection can invalidate decode() while scrolling; wait for the actual load state.
              await page
                .waitForFunction((imageIndex) => {
                  const element = document.querySelectorAll(
                    '.article-hero-image img, #content img'
                  )[imageIndex]
                  return (
                    element instanceof HTMLImageElement &&
                    element.complete &&
                    element.naturalWidth > 0
                  )
                }, index)
                .catch((error) => {
                  throw new Error(
                    `${edition.original}: image ${index} did not load: ${error.message}`
                  )
                })
              assert.ok(
                await image.evaluate((element) => element.complete && element.naturalWidth > 0),
                `${edition.original}: article image loads`
              )
            }
            const frames = page.locator('#content [data-interactive-html] iframe')
            const frameCount = await frames.count()
            for (const frameElement of await frames.all()) {
              await frameElement.scrollIntoViewIfNeeded()
              assert.equal(await frameElement.getAttribute('sandbox'), 'allow-scripts')
              const frameHandle = await frameElement.elementHandle()
              assert.ok(frameHandle, `${edition.id}: embedded frame element exists`)
              const frame = await frameHandle.contentFrame()
              assert.ok(frame, `${edition.id}: embedded frame exists`)
              await frame.locator('html[lang="en-US"]').waitFor()
              await frame.waitForFunction(() => document.readyState === 'complete')
              assert.equal(
                await frame.locator('html').getAttribute('lang'),
                'en-US',
                `${edition.id}: interactive labels are English`
              )
              for (const [controlIndex, control] of (
                await frame.locator('[role="tab"], .filter').all()
              ).entries()) {
                await control.focus()
                await control.press('Enter')
                const active =
                  (await control.getAttribute('aria-selected')) ??
                  (await control.getAttribute('aria-pressed'))
                const label = (await control.textContent()).trim() || `control ${controlIndex}`
                assert.equal(active, 'true', `${edition.id}: ${label} responds`)
              }
            }
            const videos = page.locator('#content [data-media-video] video')
            const videoCount = await videos.count()
            for (const video of await videos.all()) {
              await video.scrollIntoViewIfNeeded()
              await video.evaluate((element) => element.load())
              await page.waitForFunction(
                (element) =>
                  element instanceof HTMLVideoElement && element.readyState >= 1 && !element.error,
                await video.elementHandle()
              )
            }
            await page.locator('.article-translation-link a').press('Enter')
            await page.waitForURL(
              (url) => url.pathname.replace(/\/$/, '') === `${base}blog/${edition.original}`
            )
            assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN')
            await page.locator('.article-translation-link a').press('Enter')
            await page.waitForURL(
              (url) => url.pathname.replace(/\/$/, '') === `${base}blog/${edition.id}`
            )
            assert.equal(await page.locator('html').getAttribute('lang'), 'en-US')
            report.translationCoverage.completed.push({
              id: edition.id,
              original: edition.original,
              label,
              images: imageCount,
              interactiveFrames: frameCount,
              videos: videoCount
            })
            await save()
          }
          await capture('translation-round-trip')
        }
      )

      await check(`${label} web resume is primary and PDF stays optional`, page, async () => {
        for (const route of ['', 'en']) {
          await open(route)
          const resumeHref = route === 'en' ? `${base}en/resume` : `${base}resume`
          const primary = page.locator(`.home-about a[href="${resumeHref}"]`).first()
          await primary.waitFor({ state: 'visible' })
          assert.ok((await primary.getAttribute('href')).startsWith(resumeHref))
          assert.equal(
            await page.locator('[data-resume-pdf][src]').count(),
            0,
            'Homepage must not preload a PDF'
          )
          await primary.click()
          await page.waitForURL((url) => url.pathname.replace(/\/$/, '') === resumeHref)
          assert.equal(
            await page.locator('dialog[open]').count(),
            0,
            'Primary action must not open a PDF modal'
          )
          await page.locator('#resume-title').waitFor({ state: 'visible' })
          if (viewport.width === 390) {
            const font = await page
              .locator('.resume-summary')
              .first()
              .evaluate((element) => parseFloat(getComputedStyle(element).fontSize))
            assert.ok(font >= 16, `Mobile web resume text must be at least 16px, got ${font}`)
          }
          assert.ok(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
          )
          await capture(route === 'en' ? 'resume-en-web' : 'resume-zh-web')
        }
        const previews = page.locator('[data-resume-preview]')
        assert.equal(await previews.count(), 2, 'Keep both English PDF entrances')
        const dialogIds = await page
          .locator('dialog[data-resume-dialog]')
          .evaluateAll((elements) => elements.map((element) => element.id))
        assert.equal(new Set(dialogIds).size, dialogIds.length, 'Dialog IDs must be unique')
        for (let i = 0; i < 2; i += 1) {
          const preview = previews.nth(i)
          assert.match(await preview.locator('.resume-pdf-language').innerText(), /Chinese/)
          const trigger = preview.locator('[data-resume-trigger]')
          const dialog = preview.locator('[data-resume-dialog]')
          const frame = preview.locator('[data-resume-pdf]')
          assert.equal(await trigger.getAttribute('aria-controls'), await dialog.getAttribute('id'))
          assert.equal(
            await frame.getAttribute('src'),
            null,
            'PDF should remain lazy before opening'
          )
          await trigger.press('Enter')
          await dialog.waitFor({ state: 'visible' })
          assert.equal(await page.locator('dialog[open]').count(), 1)
          assert.equal(await frame.getAttribute('src'), `${base}resume.pdf#view=FitH`)
          if (i === 0) await preview.locator('[data-resume-close]').click()
          else await page.keyboard.press('Escape')
          await dialog.waitFor({ state: 'hidden' })
          assert.ok(await trigger.evaluate((element) => element === document.activeElement))
        }
      })

      await check(`${label} MDX reading surfaces render and stay responsive`, page, async () => {
        await open('blog/free-vision-skill')
        const tableShell = page.locator('[data-mdx-table]').first()
        await tableShell.waitFor({ state: 'visible' })
        assert.ok(
          (await page.locator('[data-mdx-table]').count()) >= 1,
          'Markdown tables should use the MDX table renderer'
        )
        const chart = page.locator('[data-mdx-chart]').first()
        await chart.waitFor({ state: 'visible' })
        const points = chart.locator('[data-chart-point]')
        assert.ok((await points.count()) >= 2, 'DataChart needs interactive points')
        await page.evaluate(() => {
          window.__chartFocusTrace = []
          for (const type of [
            'focusin',
            'focusout',
            'pointerover',
            'pointerenter',
            'pointermove',
            'click'
          ]) {
            document.addEventListener(
              type,
              (event) => {
                const point = event.target?.closest?.('[data-chart-point]')
                if (point)
                  window.__chartFocusTrace.push({
                    type,
                    label: point.getAttribute('data-label'),
                    pressed: point.getAttribute('aria-pressed'),
                    x: event.clientX,
                    y: event.clientY
                  })
              },
              true
            )
          }
        })
        // pointerenter on a bar activates it, so a pointer left resting over a
        // different bar steals the active state after navigation. Park the
        // pointer away from the chart to test keyboard focus in isolation.
        await page.mouse.move(0, 0)
        await points.nth(1).focus()
        const chartFocusState = await points.nth(1).getAttribute('aria-pressed')
        assert.equal(
          chartFocusState,
          'true',
          `DataChart focus state: ${JSON.stringify(
            await page.evaluate(() => ({
              activeElement: document.activeElement?.outerHTML,
              chartReady: document
                .querySelector('[data-mdx-chart]')
                ?.getAttribute('data-chart-ready'),
              scrollY,
              trace: window.__chartFocusTrace
            }))
          )}`
        )
        const selected = (await chart.locator('[data-chart-readout]').innerText()).trim()
        assert.ok(selected.length > 0, 'DataChart readout should update on keyboard focus')
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          'MDX page must not create page-level horizontal overflow'
        )
        await chart.scrollIntoViewIfNeeded()
        await capture('mdx-free-vision')

        await open('blog/newtube')
        const mermaidSource = page
          .locator('[data-language="mermaid"] pre code, code.language-mermaid')
          .first()
        await mermaidSource.scrollIntoViewIfNeeded()
        await page
          .locator('.mermaid-diagram svg')
          .first()
          .waitFor({ state: 'visible', timeout: 12000 })
        assert.equal(
          await page.locator('[data-language="mermaid"] pre code, code.language-mermaid').count(),
          0,
          'Rendered Mermaid should replace source code'
        )
        await capture('mdx-newtube')
      })

      await check(`${label} explicit MDX components render on article content`, page, async () => {
        await open('blog/agent-credential-boundary-vault-broker')
        const comparison = page.locator('.mdx-compare-panel').first()
        await comparison.waitFor({ state: 'visible' })
        await comparison.scrollIntoViewIfNeeded()
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
        await capture('mdx-compare-panel')

        await open('blog/agent-tool-search-mcp-ard')
        const process = page.locator('.mdx-process-steps').first()
        await process.waitFor({ state: 'visible' })
        assert.equal(await page.locator('.mdx-process-steps li').count(), 4)
        await process.scrollIntoViewIfNeeded()
        await capture('mdx-process-steps')

      })

      await check(`${label} second MDX component pass stays readable`, page, async () => {
        await open('blog/kitaru-agent-regression-testing')
        const replaySteps = page.locator('.mdx-process-steps').first()
        await replaySteps.waitFor({ state: 'visible' })
        assert.equal(await replaySteps.locator('li').count(), 5)
        await replaySteps.scrollIntoViewIfNeeded()
        await capture('mdx-kitaru-process')

        await open('blog/agent-durable-execution-step-idempotency')
        const trace = page.locator('[data-trace-explorer]').first()
        await trace.waitFor({ state: 'visible' })
        assert.equal(await trace.locator('[data-trace-step]').count(), 4)
        await trace.scrollIntoViewIfNeeded()
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
        await capture('mdx-trace-explorer')
      })

      await check(`${label} interactive MDX comparisons work with keyboard`, page, async () => {
        await open('blog/agent-durable-execution-step-idempotency')
        const trace = page.locator('[data-trace-explorer]').first()
        await trace.waitFor({ state: 'visible' })
        const traceSteps = trace.locator('[data-trace-step]')
        await traceSteps.nth(0).focus()
        await traceSteps.nth(0).press('ArrowRight')
        assert.equal(await traceSteps.nth(1).getAttribute('aria-selected'), 'true')
        assert.equal(await trace.locator('[data-trace-panel]:visible').count(), 1)
        await trace.scrollIntoViewIfNeeded()
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))

        await open('blog/hermes-stepfun-imagegen')
        const billingTabs = page.locator('[data-option-tabs]').first()
        await billingTabs.waitFor({ state: 'visible' })
        const billingButtons = billingTabs.locator('[data-option-tab]')
        assert.equal(await billingButtons.count(), 2)
        await billingButtons.nth(0).focus()
        await billingButtons.nth(0).press('End')
        assert.equal(await billingButtons.nth(1).getAttribute('aria-selected'), 'true')
        await billingTabs.scrollIntoViewIfNeeded()
        await capture('mdx-stepfun-billing')

        await open('blog/hermes-minimax-media')
        await page.locator('.mdx-stat-strip').first().waitFor({ state: 'visible' })
        const mediaCompare = page.locator('.mdx-compare-panel').first()
        await mediaCompare.waitFor({ state: 'visible' })
        await mediaCompare.scrollIntoViewIfNeeded()
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
        await capture('mdx-minimax-compare')
      })

      await check(`${label} no uncaught application errors`, page, async () =>
        assert.deepEqual(pageErrors, [])
      )
      await context.close()
    }
  }

  const context = await browser.newContext()
  const page = await context.newPage()
  await check('all legacy aliases have canonical noindex and no sitemap entry', page, async () => {
    const listing = await context.request.get(new URL('writing', site).href)
    assert.equal(listing.status(), 200)
    const html = await listing.text()
    const slugs = [
      ...new Set(
        [...html.matchAll(/href=["'][^"']*\/blog\/([^/"'#?]+)["']/g)]
          .map((match) => match[1])
          .filter((slug) => !/^\d+$/.test(slug) && slug !== 'language')
      )
    ]
    assert.ok(slugs.length >= 9, `Expected the existing article collection, found ${slugs.length}`)
    const englishListing = await context.request.get(new URL('en/writing', site).href)
    assert.equal(englishListing.status(), 200)
    const englishHtml = await englishListing.text()
    const englishSlugs = [
      ...new Set(
        [...englishHtml.matchAll(/href=["'][^"']*\/blog\/([^/"'#?]+)["']/g)]
          .map((match) => match[1])
          .filter((slug) => !/^\d+$/.test(slug) && slug !== 'language')
      )
    ]
    for (const slug of slugs) {
      const response = await context.request.get(new URL(`en/writing/${slug}`, site).href)
      assert.equal(response.status(), 200, `Keep existing alias ${slug}`)
      const body = await response.text()
      assert.match(body, /noindex/)
      assert.match(body, /data-pagefind-ignore=["']all["']/)
      const canonical = body.match(/<link\b[^>]*rel=["']canonical["'][^>]*>/)?.[0]
      assert.equal(new URL(text(canonical, 'href')).pathname, `${base}blog/${slug}`)
      const original = await context.request.get(new URL(`blog/${slug}`, site).href)
      assert.equal(original.status(), 200)
    }
    const index = await context.request.get(new URL('sitemap-index.xml', site).href)
    assert.equal(index.status(), 200)
    const xml = await index.text()
    const sitemapPaths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (match) => new URL(match[1]).pathname
    )
    assert.ok(sitemapPaths.length, 'Sitemap index must reference a sitemap')
    const sitemapPathnames = new Set()
    const sitemapBase = base.replace(/\/$/, '')
    for (const pathname of sitemapPaths) {
      const response = await context.request.get(new URL(pathname, site).href)
      const sitemap = await response.text()
      assert.equal(response.status(), 200)
      for (const match of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) {
        sitemapPathnames.add(new URL(match[1]).pathname.replace(/\/$/, ''))
      }
    }
    const legacyBlogList = new RegExp(
      `^${sitemapBase}/blog/(?:\\d+|(?:type|topic|series)/[^/]+(?:/\\d+)?|language/[^/]+(?:/\\d+)?)$`
    )
    for (const pathname of sitemapPathnames) {
      assert.ok(
        pathname !== `${sitemapBase}/projects` &&
          pathname !== `${sitemapBase}/blog` &&
          !legacyBlogList.test(pathname),
        `Legacy redirect must not enter sitemap: ${pathname}`
      )
      assert.ok(
        !new RegExp(`^${sitemapBase}/en/writing/[^/]+$`).test(pathname),
        `English article alias must not enter sitemap: ${pathname}`
      )
      assert.ok(
        !new RegExp(`^${sitemapBase}/en/writing/(?:type|topic|series)/[^/]+$`).test(pathname),
        `Filtered English archive must not enter sitemap: ${pathname}`
      )
    }
    for (const route of [
      '/writing/type/projects',
      '/en/writing/language/zh-CN',
      '/en/writing/language/en-US'
    ]) {
      assert.ok(
        sitemapPathnames.has(`${sitemapBase}${route}`),
        `Missing canonical sitemap route: ${route}`
      )
    }
    const expectedBlogPaths = [...new Set([...slugs, ...englishSlugs])]
      .map((slug) => `${sitemapBase}/blog/${slug}`)
      .sort()
    const actualBlogPaths = [...sitemapPathnames]
      .filter((pathname) => pathname.startsWith(`${sitemapBase}/blog/`))
      .sort()
    assert.deepEqual(
      actualBlogPaths,
      expectedBlogPaths,
      'Sitemap must contain exactly the permanent article paths'
    )
    report.aliases = slugs
  })
  await check(
    'legacy writing lists keep noindex redirects and preserve query and hash',
    page,
    async () => {
      const cases = [
        ['blog?from=legacy#archive', 'writing?from=legacy#archive'],
        ['blog/2?from=legacy#archive', 'writing/2?from=legacy#archive'],
        ['blog/type/projects?from=legacy#archive', 'writing/type/projects?from=legacy#archive'],
        ['blog/topic/security?from=legacy#archive', 'writing/topic/security?from=legacy#archive'],
        ['blog/language/zh-CN?from=legacy#archive', 'writing/language/zh-CN?from=legacy#archive'],
        ['blog/language/en-US?from=legacy#archive', 'writing/language/en-US?from=legacy#archive']
      ]
      for (const [legacy, canonical] of cases) {
        const response = await context.request.get(new URL(legacy, site).href)
        assert.equal(response.status(), 200, `Keep existing list alias ${legacy}`)
        const body = await response.text()
        assert.match(body, /noindex/, `${legacy}: legacy list must stay noindex`)
        assert.match(
          body,
          /data-pagefind-ignore=["']all["']/,
          `${legacy}: legacy list must stay out of search`
        )
        assert.doesNotMatch(
          body,
          /<a\b[^>]*href=["'][^"']*\/blog\/[^/"'#?]+["']/,
          `${legacy}: legacy list must not render article links`
        )
        const canonicalTag = [...body.matchAll(/<link\b[^>]*>/g)]
          .map((match) => match[0])
          .find(
            (tag) => /\bid=["']legacy-canonical["']/.test(tag) && /rel=["']canonical["']/.test(tag)
          )
        assert.equal(
          new URL(text(canonicalTag, 'href'), site).pathname,
          new URL(canonical, site).pathname
        )
        assert.match(
          body,
          /location\.replace\s*\([\s\S]*?location\.search\s*\+\s*location\.hash/,
          `${legacy}: redirect must preserve query and hash`
        )
        await page.goto(new URL(legacy, site).href, { waitUntil: 'load' })
        await page.waitForURL(
          (url) => {
            const expected = new URL(canonical, site)
            return (
              url.pathname === expected.pathname &&
              url.search === expected.search &&
              url.hash === expected.hash
            )
          },
          undefined,
          { timeout: 15000 }
        )
      }
      report.legacyWritingLists = cases.map(([legacy, canonical]) => ({ legacy, canonical }))
    }
  )
  await context.close()
  const noJs = await browser.newContext({
    viewport: { width: 320, height: 740 },
    javaScriptEnabled: false
  })
  const noJsPage = await noJs.newPage()
  await check('writing taxonomy has a narrow-screen no-JavaScript fallback', noJsPage, async () => {
    await noJsPage.goto(new URL('writing', site).href)
    await noJsPage.locator('.writing-taxonomy summary').press('Enter')
    await noJsPage.locator('.writing-taxonomy a').filter({ hasText: '学习指南' }).click()
    assert.ok((await noJsPage.locator('.post-card').count()) > 0)
    await noJsPage.locator('.writing-taxonomy summary').press('Enter')
    await noJsPage.locator('.writing-taxonomy a').filter({ hasText: '项目与实践' }).click()
    assert.ok((await noJsPage.locator('.post-card').count()) > 0)
    assert.ok(await noJsPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    await noJsPage.screenshot({
      path: path.join(output, '320-no-js-writing-series.png'),
      animations: 'disabled'
    })
    report.screenshots.push('320-no-js-writing-series.png')
  })
  await check(
    'English archive defaults to English before JavaScript and without it',
    noJsPage,
    async () => {
      await noJsPage.goto(new URL('en/writing', site).href)
      assert.equal(await noJsPage.locator('#language-filter').inputValue(), 'en-US')
      assert.equal(
        await noJsPage.locator('[data-article][data-language="zh-CN"]:visible').count(),
        0
      )
      assert.ok(
        (await noJsPage.locator('[data-article][data-language="en-US"]:visible').count()) > 0
      )
      assert.equal(
        await noJsPage.locator('.featured:visible').getAttribute('data-language'),
        'en-US'
      )
      await noJsPage
        .getByRole('link', { name: 'Browse English articles without JavaScript' })
        .click()
      assert.equal(
        new URL(noJsPage.url()).pathname.replace(/\/$/, ''),
        `${base}en/writing/language/en-US`
      )
      assert.ok((await noJsPage.locator('[data-article]:visible').count()) > 0)
      assert.ok(
        await noJsPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
      )
    }
  )
  await noJs.close()
} finally {
  await browser.close()
  if (server) await new Promise((resolve) => server.close(resolve))
  report.finishedAt = new Date().toISOString()
  report.failures = failures.length
  await save()
}
console.log(
  JSON.stringify({ checks: report.checks.length, failures: failures.length, output }, null, 2)
)
if (failures.length) process.exitCode = 1
