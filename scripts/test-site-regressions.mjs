import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, readdir, stat, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { pathToFileURL } from 'node:url'

// Run against production output. Browser evidence stays outside the source tree.
const dist = path.resolve(process.argv[2] ?? 'dist')
const evidence = path.resolve(process.env.SITE_TEST_OUTPUT ?? path.join(os.tmpdir(), 'lorasys-site-regressions'))
await mkdir(evidence, { recursive: true })
const moduleName = process.env.PLAYWRIGHT_MODULE
const { chromium } = await import(moduleName ? pathToFileURL(path.resolve(moduleName)).href : 'playwright')
const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((match) => [match[1], match[2] ?? match[3]]))
const home = await readFile(path.join(dist, 'index.html'), 'utf8')
const canonicalTag = [...home.matchAll(/<link\b[^>]*>/g)].map(([tag]) => attributes(tag)).find((tag) => tag.rel === 'canonical')
assert.ok(canonicalTag?.href, 'Homepage must declare its canonical URL')
const canonical = new URL(canonicalTag.href)
const base = `${canonical.pathname.replace(/\/$/, '')}/`

async function htmlFiles(directory) {
  const result = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name)
    if (entry.isDirectory()) result.push(...await htmlFiles(file))
    else if (entry.name.endsWith('.html')) result.push(file)
  }
  return result
}

const report = { base, checks: [], screenshots: [] }
const fontPreloads = [...home.matchAll(/<link\b[^>]*>/g)]
  .map(([tag]) => attributes(tag))
  .filter((tag) => tag.rel === 'preload' && tag.as === 'font')
const normalBodyFont = home.match(/@font-face\{font-family:Satoshi-[^;]+;src:url\("([^"]+)"\)[^}]*font-weight:400;font-style:normal;/)
assert.ok(normalBodyFont, 'Body font must define a normal weight-400 face')
assert.equal(fontPreloads.length, 1, 'Preload only the primary body font face to protect the LCP budget')
assert.equal(fontPreloads[0]?.href, normalBodyFont[1], 'The preload must match the normal weight-400 body font')
report.checks.push({ name: 'primary body font preload', passed: true, href: fontPreloads[0].href })
const projectHtml = await readFile(path.join(dist, 'projects/index.html'), 'utf8')
const archiveStart = projectHtml.search(/<details\b[^>]*\bdata-work-archive(?:[\s=>])/i)
assert.ok(archiveStart >= 0, 'Projects page must contain the archive disclosure')
const archivedProjects = projectHtml.slice(archiveStart)
assert.ok(!/<img\b[^>]*loading="eager"/.test(archivedProjects), 'Collapsed project archive must not eagerly load a duplicate hero')
report.checks.push({ name: 'collapsed archive image loading', passed: true })
const errors = []
const files = await htmlFiles(dist)
let alternateCount = 0
for (const file of files) {
  const html = await readFile(file, 'utf8')
  for (const [tag] of html.matchAll(/<link\b[^>]*>/g)) {
    const attrs = attributes(tag)
    if (attrs.rel !== 'alternate' || !attrs.hreflang) continue
    const url = new URL(attrs.href, canonical)
    assert.equal(url.origin, canonical.origin, `Unexpected alternate origin in ${file}`)
    assert.ok(url.pathname === base.slice(0, -1) || url.pathname.startsWith(base), `Alternate loses deployment base in ${file}: ${url.href}`)
    alternateCount += 1
  }
}
report.checks.push({ name: 'language alternate deployment paths', passed: true, pages: files.length, alternates: alternateCount })

const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.avif': 'image/avif', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.pdf': 'application/pdf',
  '.wasm': 'application/wasm', '.xml': 'application/xml', '.ico': 'image/x-icon'
}
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost')
    if (url.pathname === base.slice(0, -1) && base !== '/') {
      response.writeHead(302, { Location: `${base}${url.search}` }); response.end(); return
    }
    if (!url.pathname.startsWith(base)) { response.writeHead(404); response.end(); return }
    let file = path.resolve(dist, decodeURIComponent(url.pathname.slice(base.length)))
    if (file !== dist && !file.startsWith(`${dist}${path.sep}`)) { response.writeHead(403); response.end(); return }
    let info
    try { info = await stat(file) } catch {
      file += '.html'
      info = await stat(file)
    }
    if (info.isDirectory()) file = path.join(file, 'index.html')
    const content = await readFile(file)
    response.writeHead(200, { 'Content-Type': mimeTypes[path.extname(file)] ?? 'application/octet-stream' })
    response.end(content)
  } catch {
    response.writeHead(404); response.end('Not found')
  }
})
await new Promise((resolve, reject) => {
  server.once('error', reject)
  server.listen(0, '127.0.0.1', resolve)
})
const origin = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch({ headless: true })

async function check(name, fn) {
  try {
    await fn()
    report.checks.push({ name, passed: true })
    console.log(`PASS ${name}`)
  } catch (error) {
    report.checks.push({ name, passed: false, error: String(error.stack ?? error) })
    errors.push(`${name}: ${error.message}`)
    console.error(`FAIL ${name}: ${error.message}`)
  }
}

// The shelf renders every item twice around a ring and keeps one JSON inventory for
// the stage, the viewer and the no-JS cards. Tests address items by that inventory.
const shelfItems = (page, id) =>
  page
    .locator(`[data-showcase-id="${id}"] [data-shelf-items]`)
    .evaluate((element) => JSON.parse(element.textContent || '[]'))
const shelfReady = async (page, id) => {
  const shelf = page.locator(`[data-showcase-id="${id}"]`)
  await shelf.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  await page.waitForFunction(
    (shelfId) => {
      const element = document.querySelector(`[data-showcase-id="${shelfId}"]`)
      if (!element?.classList.contains('is-ready')) return false
      const bounds = element.getBoundingClientRect()
      return bounds.top < innerHeight && bounds.bottom > 0
    },
    id
  )
  // The intersection observer pauses the shelf loop; give it a frame to resume.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  return shelf
}
const shelfSettled = (page, id, expected) =>
  page.waitForFunction(
    ([shelfId, index]) => {
      const trigger = document.querySelector(`[data-showcase-id="${shelfId}"] [data-cover-trigger]`)
      return Number(trigger?.dataset.itemIndex) === index && !trigger.classList.contains('is-moving')
    },
    [id, expected]
  )
const shelfIndex = async (page, id, index) => {
  const trigger = page.locator(`[data-showcase-id="${id}"] [data-cover-trigger]`)
  await trigger.focus()
  await page.keyboard.press('Home')
  await shelfSettled(page, id, 0)
  for (let step = 1; step <= index; step += 1) {
    await page.keyboard.press('ArrowRight')
    await shelfSettled(page, id, step)
  }
  return trigger
}

try {
  await check('Collection original links work without JavaScript in both languages', async () => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } })
    try {
      await context.route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
      const page = await context.newPage()
      const expected = [
        'https://www.youtube.com/watch?v=nLdeQHeuHck',
        'https://www.youtube.com/watch?v=Sy7cLG6XHRY',
        'https://open.spotify.com/track/2RGoMak3qjAjMfR0duV2Dp',
        'https://www.bilibili.com/video/BV1oH4y1c7Kk/'
      ]
      for (const route of ['', 'en/']) {
        await page.goto(`${origin}${base}${route}`, { waitUntil: 'load' })
        assert.equal(await page.locator('[data-archive-card]').count(), 16)
        const links = page.locator('[data-media-direct]')
        assert.deepEqual(await links.evaluateAll((elements) => elements.map((element) => element.href)), expected)
        for (const link of await links.all()) {
          await link.scrollIntoViewIfNeeded()
          assert.equal(await link.isVisible(), true)
          assert.equal(await link.getAttribute('target'), '_blank')
          assert.ok((await link.getAttribute('rel')).includes('noopener'))
          assert.equal(await link.evaluate((element) => Boolean(element.parentElement.closest('a'))), false, 'Media links must never nest inside card links')
          assert.ok(await link.getAttribute('aria-label'))
        }
        assert.equal(await page.locator('[data-archive-viewer] iframe[src]').count(), 0)
      }
    } finally { await context.close() }
  })
  await check('Touch shelf keeps native scrolling and tap-to-open in both languages', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    try {
      await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
      const page = await context.newPage()
      page.setDefaultTimeout(12000)
      const cdp = await context.newCDPSession(page)
      const swipe = async (fromX, fromY, toX, toY) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: fromX, y: fromY }] })
        for (let step = 1; step <= 10; step += 1) {
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: fromX + ((toX - fromX) * step) / 10, y: fromY + ((toY - fromY) * step) / 10 }]
          })
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
      for (const route of ['', 'en/']) {
        await page.goto(`${origin}${base}${route}`, { waitUntil: 'load' })
        await page.addStyleTag({ content: 'html { scroll-behavior: auto !important; }' })
        for (const id of ['anime', 'favorites']) {
          const shelf = await shelfReady(page, id)
          const trigger = shelf.locator('[data-cover-trigger]')
          assert.equal(await shelf.locator('[data-shelf]').evaluate((element) => getComputedStyle(element).touchAction), 'pan-y', 'Vertical swipes must keep scrolling the page')
          assert.equal(await trigger.evaluate((element) => getComputedStyle(element).touchAction), 'pan-y', 'A swipe that starts on the cover must reach the shelf')
          assert.equal(await shelf.evaluate((element) => element.classList.contains('is-cursor-on')), false, 'Touch devices keep the native pointer')
          const box = await shelf.locator('[data-shelf-frame]').boundingBox()
          const cx = box.x + box.width / 2
          const cy = box.y + box.height / 2
          // Start on the cover button, where a visitor is most likely to swipe.
          await swipe(cx + 60, cy, cx - 10, cy)
          await page.waitForFunction((shelfId) => Number(document.querySelector(`[data-showcase-id="${shelfId}"] [data-cover-trigger]`).dataset.itemIndex) > 0, id)
          assert.equal(await page.locator('[data-archive-viewer]').evaluate((element) => element.open), false, 'A swipe must not open the viewer')
          const before = await page.evaluate(() => scrollY)
          await swipe(cx, cy - 40, cx, cy - 200)
          await page.waitForFunction((previous) => scrollY > previous, before)
          await trigger.tap()
          const viewer = page.locator('[data-archive-viewer]')
          await viewer.waitFor({ state: 'visible' })
          assert.equal(await viewer.locator('iframe[src]').count(), 0)
          await viewer.locator('[data-viewer-close]').tap()
          await viewer.waitFor({ state: 'hidden' })
          assert.ok(await trigger.evaluate((element) => element === document.activeElement), 'Closing the viewer returns focus to the cover')
        }
      }
    } finally { await context.close() }
  })
  await check('Shelf reserves its height while cover images load late', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
    try {
      await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
      const page = await context.newPage()
      page.setDefaultTimeout(12000)
      const pending = []
      let released = false
      const holdImages = (route) => {
        if (released) return route.continue()
        pending.push(route)
      }
      await page.route('**/images/anime/*', holdImages)
      try {
        // Covers are held open below, so the load event can never fire; the shelf only needs the DOM.
        await page.goto(`${origin}${base}`, { waitUntil: 'domcontentloaded' })
        const shelf = await shelfReady(page, 'anime')
        const frame = shelf.locator('[data-shelf-frame]')
        const before = await frame.boundingBox()
        const loaded = await frame.locator('.cover img').evaluateAll((images) => images.filter((image) => image.complete && image.naturalWidth > 0).length)
        assert.equal(loaded, 0, 'Held covers must still be pending')
        released = true
        await Promise.all(pending.splice(0).map((route) => route.continue()))
        await page.waitForFunction(() => [...document.querySelectorAll('[data-showcase-id="anime"] .cover img')].every((image) => image.complete))
        const after = await frame.boundingBox()
        assert.equal(after.y, before.y, 'Late covers must not shift the section')
        assert.equal(after.height, before.height, 'Late covers must not resize the stage')
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'The shelf cannot create horizontal overflow')
      } finally {
        released = true
        await Promise.all(pending.map((route) => route.abort().catch(() => {})))
        await page.unroute('**/images/anime/*', holdImages)
      }
    } finally { await context.close() }
  })
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const label = `${viewport.width}-${reducedMotion}`
      const context = await browser.newContext({ viewport, reducedMotion })
      // The test never calls production APIs or writes to a published site.
      await context.route('**/*', (route) => {
        const url = new URL(route.request().url())
        return url.origin === origin || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort()
      })
      const page = await context.newPage()
      page.setDefaultTimeout(12000)
      const pageErrors = []
      page.on('pageerror', (error) => pageErrors.push(error.message))
      const open = async (route = '') => {
        const response = await page.goto(`${origin}${base}${route}`, { waitUntil: 'load' })
        assert.equal(response?.status(), 200, `Route must load: ${route}`)
        // Keep actionability checks deterministic when the site uses smooth scrolling
        // together with scroll-linked transforms. The interaction assertions below
        // still exercise the same controls and focus behavior.
        await page.addStyleTag({ content: 'html { scroll-behavior: auto !important; }' })
      }
      const capture = async (name) => {
        const filename = `${label}-${name}.png`
        await page.screenshot({ path: path.join(evidence, filename), fullPage: false, animations: 'disabled' })
        report.screenshots.push(filename)
      }

      await check(`${label}: search navigation and mobile keyboard menu`, async () => {
        await open()
        const search = page.locator('.header-tools .search-link')
        await search.waitFor({ state: 'visible' })
        if (viewport.width < 900) {
          const bounds = await search.boundingBox()
          assert.ok(bounds.width >= 44 && bounds.height >= 44, 'Mobile search needs a 44px target')
          const menu = page.locator('[data-menu-toggle]')
          await menu.press('Enter')
          await page.locator('[data-mobile-nav]').waitFor({ state: 'visible' })
          await page.keyboard.press('Escape')
          await page.locator('[data-mobile-nav]').waitFor({ state: 'hidden' })
          assert.ok(await menu.evaluate((element) => element === document.activeElement), 'Escape should return menu focus')
        }
        await capture('home')
        await search.click()
        await page.waitForURL((url) => url.pathname.replace(/\/$/, '') === `${base}search`)
        assert.ok(await page.locator('h1').count(), 'Search destination should contain a heading')
      })

      if (viewport.width >= 900) {
        await check(`${label}: an open header menu does not trigger the home stage`, async () => {
          await open()
          const stage = page.locator('[data-home-stage]')
          const toggle = page.locator('[data-more-toggle]')
          const menu = page.locator('[data-more-nav]')
          await toggle.press('Enter')
          await menu.waitFor({ state: 'visible' })
          const box = await menu.boundingBox()
          await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
          await page.mouse.wheel(0, 240)
          assert.equal(await toggle.getAttribute('aria-expanded'), 'true', 'Wheel input keeps the header menu open')
          assert.equal(await stage.getAttribute('data-state'), 'hero', 'Header menu wheel input does not dive into the desktop')
          await page.keyboard.press('Escape')
          await menu.waitFor({ state: 'hidden' })
        })
      }

      await check(`${label}: home stage is bounded, pausable and motion safe`, async () => {
        await open()
        const stage = page.locator('[data-home-stage]')
        const toggle = page.locator('[data-stage-toggle]')
        await stage.waitFor({ state: 'visible' })
        await page.waitForFunction(() => {
          const image = document.querySelector('[data-stage-cutout]')
          return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0
        })
        const metrics = await stage.evaluate((element) => {
          const bounds = element.getBoundingClientRect()
          return {
            bottom: bounds.bottom,
            innerHeight: window.innerHeight,
            wordmark: element.querySelector('[data-stage-wordmark]')?.getBoundingClientRect().width ?? 0,
            cutout: element.querySelector('[data-stage-cutout]')?.getBoundingClientRect().width ?? 0,
            overflow: document.documentElement.scrollWidth - innerWidth,
            running: element.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running').length
          }
        })
        assert.ok(metrics.overflow <= 1, 'Stage cannot create horizontal overflow')
        assert.ok(metrics.bottom <= metrics.innerHeight + 1, 'Stage must end inside the first viewport')
        assert.ok(metrics.wordmark > 0 && metrics.cutout > 0, 'Wordmark and cutout must render')
        if (reducedMotion === 'reduce') {
          assert.equal(await toggle.isVisible(), false)
          assert.equal(await stage.getAttribute('data-motion'), 'static')
          assert.equal(metrics.running, 0, 'No animation or transition runs when motion is disabled')
        } else if (viewport.width <= 900) {
          assert.equal(await toggle.isVisible(), false)
          assert.equal(await stage.getAttribute('data-motion'), 'active')
        } else {
          await toggle.waitFor({ state: 'visible' })
          await toggle.press('Enter')
          assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
          assert.equal(await stage.getAttribute('data-motion'), 'static')
          await page.reload()
          assert.equal(await toggle.getAttribute('aria-pressed'), 'true', 'Pause survives navigation')
          await toggle.press('Enter')
          assert.equal(await stage.getAttribute('data-motion'), 'active')
        }
        await open()
        await capture('home-stage')
      })

      await check(`${label}: stage opens a playful desktop and invites further exploration`, async () => {
        await open()
        const stage = page.locator('[data-home-stage]')
        const settle = () => page.waitForFunction(() => document.querySelector('[data-home-stage]')?.getAttribute('aria-busy') === 'false')
        await settle()
        assert.equal(
          await stage.locator('[data-stage-badge]').evaluate((element) => getComputedStyle(element).animationName),
          reducedMotion === 'reduce' ? 'none' : 'badge-sway',
          'Engineer badge sways only when motion is enabled'
        )
        assert.equal(
          await stage.locator('[data-stage-laptop]').evaluate((element) => element.inert),
          true,
          'Hidden desktop is excluded from initial tab order'
        )
        await stage.locator('[data-stage-badge]').focus()
        for (let index = 0; index < 8; index += 1) await page.keyboard.press('Tab')
        assert.equal(
          await page.evaluate(() => Boolean(document.activeElement?.closest('[data-stage-laptop]'))),
          false,
          'Tab never reaches an invisible desktop control'
        )
        await stage.locator('[data-stage-badge]').press('Enter')
        assert.equal(await stage.locator('[data-stage-badge-bubble]').evaluate((element) => element.classList.contains('is-visible')), true, 'Badge click gives visible feedback')
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.waitForFunction(() => window.scrollY === 0)
        const box = await stage.boundingBox()
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await page.mouse.wheel(0, 240)
        await page.waitForFunction(() => document.querySelector('[data-home-stage]')?.getAttribute('data-state') === 'case')
        await settle()
        assert.equal(await page.evaluate(() => scrollY), 0, 'Stage captures forward wheel input at the top')
        assert.equal(await stage.locator('[data-stage-case]').count(), 0, 'Stage contains no project case content')
        assert.equal(await stage.locator('[data-stage-screen] a').count(), 0, 'Desktop contains no project links')
        assert.equal(
          await page.evaluate(() => document.activeElement?.hasAttribute('data-stage-explore')),
          true,
          'Desktop opens with focus on its primary action'
        )
        for (const toy of ['star', 'heart', 'plane']) {
          await page.keyboard.press('Tab')
          assert.equal(
            await page.evaluate(() => document.activeElement?.getAttribute('data-stage-toy')),
            toy,
            `Forward Tab reaches the ${toy} desktop control`
          )
        }
        assert.equal(await stage.locator('[data-stage-badge]').evaluate((element) => getComputedStyle(element).visibility), 'hidden', 'Hero badge exits before the desktop')
        await stage.locator('[data-stage-toy="star"]').press('Enter')
        assert.ok((await stage.locator('[data-stage-toast]').textContent())?.length > 0, 'Toy click gives text feedback')
        if (!reducedMotion && viewport.width <= 900) {
          const toggle = stage.locator('[data-stage-toggle]')
          await toggle.waitFor({ state: 'visible' })
          await toggle.press('Enter')
          assert.equal(await stage.getAttribute('data-motion'), 'static', 'Touch users can pause desktop motion')
          assert.equal(
            await stage.locator('[data-stage-toy="star"]').evaluate((element) => getComputedStyle(element).animationName),
            'none',
            'Pause stops the continuous desktop toy animation'
          )
          await toggle.press('Enter')
          assert.equal(await stage.getAttribute('data-motion'), 'active', 'Touch users can resume desktop motion')
        }
        await stage.locator('[data-stage-case-ui] [data-stage-back]').click()
        await settle()
        assert.equal(await stage.getAttribute('data-state'), 'hero', 'Studio button returns to the hero')
        assert.equal(
          await stage.locator('[data-stage-laptop]').evaluate((element) => element.inert),
          true,
          'Hidden desktop is excluded from tab order after returning'
        )
        await page.keyboard.press('ArrowDown')
        await settle()
        assert.equal(await stage.getAttribute('data-state'), 'case')
        await page.keyboard.press('Escape')
        await settle()
        assert.equal(await stage.getAttribute('data-state'), 'hero', 'Escape returns to the hero')
        await page.keyboard.press('ArrowDown')
        await settle()
        assert.equal(await stage.getAttribute('data-state'), 'case')
        await stage.locator('[data-stage-explore]').click()
        await page.waitForFunction(() => scrollY > 100)
        assert.equal(await stage.getAttribute('data-state'), 'hero', 'Explore releases the stage')
        assert.equal(await page.evaluate(() => document.activeElement?.id), 'work', 'Explore moves focus to the work section')
        await open()
        await settle()
        await page.keyboard.press('ArrowDown')
        await settle()
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await page.mouse.wheel(0, 240)
        await page.waitForFunction(() => document.activeElement?.id === 'work' && Math.abs(document.querySelector('#work').getBoundingClientRect().top - 24) < 2)
        assert.equal(await stage.getAttribute('data-state'), 'hero', 'Forward wheel releases the desktop')
      })

      if (viewport.width === 1440 && reducedMotion === 'no-preference') {
        await check(`${label}: homepage, Now, and featured writing retain content provenance`, async () => {
          await open()
          const workEvidence = page.locator('#work .section-meta')
          assert.equal(await workEvidence.locator('[data-evidence-kind="verified"]').count(), 1, 'Selected work should retain its evidence label')
          const syncedAt = await workEvidence.locator('time').getAttribute('datetime')
          assert.match(syncedAt ?? '', /^\d{4}-\d{2}-\d{2}$/, 'Selected work should expose its snapshot date')
          assert.ok(Number.isFinite(Date.parse(syncedAt)), 'Snapshot date must be valid')
          assert.equal(await page.locator('#writing .section-meta [data-evidence-kind="field-note"]').count(), 1, 'Writing should keep its distinct evidence label')

          await open('now')
          assert.equal(await page.locator('[data-freshness-status]').count(), 1)
          assert.equal(await page.locator('[data-information-origin="human"]').count(), 1)
          assert.equal(await page.locator('[data-information-origin="automatic"]').count(), 2)

          await open('blog')
          assert.ok(await page.locator('.related-context').count() > 0, 'Featured writing should surface related projects when curated links exist')
        })
      }

      await check(`${label}: homepage keyboard section navigation`, async () => {
        await open()
        for (const id of ['work', 'writing']) {
          const link = page.locator(`[data-stage-tags] a[href$="#${id}"]`)
          await link.press('Enter')
          await page.waitForURL((url) => url.hash === `#${id}`)
          await page.waitForFunction((sectionId) => {
            const heading = document.querySelector(`#${sectionId} h2`)
            const header = document.querySelector('[data-site-header]')
            if (!heading || !header) return false
            const bounds = heading.getBoundingClientRect()
            return bounds.top >= header.getBoundingClientRect().bottom && bounds.top < innerHeight
          }, id)
        }
      })

      await check(`${label}: lead project card and keyboard project navigation`, async () => {
        await open()
        const stage = page.locator('#work .lead-project-stage')
        assert.equal(await stage.locator('[data-project-card]').count(), 1, 'Lead project should contain one project card')
        await stage.scrollIntoViewIfNeeded()
        const projectLink = stage.locator('[data-interaction="project_website"]')
        const repository = await projectLink.getAttribute('data-destination')
        assert.ok(repository, 'Lead project link should identify its repository')
        assert.equal(await projectLink.getAttribute('href'), `${base}projects#${repository}`)
        const source = stage.locator('[data-interaction="project_source"]')
        assert.equal(new URL(await source.getAttribute('href')).hostname, 'github.com')
        assert.equal(await source.getAttribute('target'), '_blank')
        assert.match(await source.getAttribute('rel'), /(?:^|\s)noopener(?:\s|$)/)
        await projectLink.press('Enter')
        await page.waitForURL((url) => url.hash === `#${repository}` && url.pathname.replace(/\/$/, '') === `${base}projects`)
        const target = page.locator(`[id="${repository}"]`)
        assert.equal(await target.count(), 1, 'Lead project destination must be unique')
        await target.waitFor({ state: 'visible' })
        await page.waitForFunction((id) => {
          const target = document.getElementById(id)
          if (!target) return false
          const bounds = target.getBoundingClientRect()
          return bounds.top >= 0 && bounds.top < innerHeight && bounds.bottom > 0
        }, repository)
      })

      await check(`${label}: Anime Archive opens and returns from its keyboard-accessible viewer`, async () => {
        await open()
        const shelf = await shelfReady(page, 'anime')
        const trigger = shelf.locator('[data-cover-trigger]')
        const items = await shelfItems(page, 'anime')
        const startIndex = Number(await trigger.getAttribute('data-item-index'))
        assert.equal(startIndex, Math.floor(items.length / 2), 'The shelf should open on its middle item')
        assert.equal(await trigger.getAttribute('aria-haspopup'), 'dialog')
        await trigger.press('Enter')
        const viewer = page.locator('[data-archive-viewer]')
        await viewer.waitFor({ state: 'visible' })
        assert.equal(await viewer.evaluate((element) => element.open), true)
        assert.ok(await viewer.locator('[data-viewer-close]').evaluate((element) => element === document.activeElement), 'Opening the viewer should focus its close button')
        assert.ok(await viewer.locator('[data-viewer-image]').getAttribute('alt'), 'Archive poster needs alt text')
        assert.equal(await viewer.locator('[data-viewer-image]').evaluate((element) => getComputedStyle(element).objectFit), 'contain', 'Archive posters should remain uncropped')
        // This item's remote poster is blocked here, so the sheet must show the same local fallback as the shelf.
        await page.waitForFunction(() => {
          const image = document.querySelector('[data-archive-viewer] [data-viewer-image]')
          return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0
        }, null, { timeout: 8000 })
        assert.equal(await viewer.locator('[data-viewer-status]').getAttribute('role'), 'status')
        assert.equal(await viewer.locator('.viewer-artwork').count(), 1, 'Archive viewer needs a dedicated artwork panel around the uncropped poster')
        assert.equal(await viewer.getAttribute('aria-labelledby'), 'archive-viewer-title', 'Archive dialog must be named by its visible title')
        assert.equal(await viewer.locator('[data-viewer-detail]').getAttribute('href'), items[startIndex].href, 'Viewer details should retain the shelf item destination')
        assert.equal(await viewer.locator('[data-viewer-source]').textContent(), `作品资料：${new URL(items[startIndex].href).hostname}`, 'Chinese visitors should see the actual details hostname')
        assert.doesNotMatch(await viewer.innerText(), /Local archive (?:asset|artwork)|detail source is the linked title page/, 'Internal archive metadata must not appear in the viewer')
        assert.equal(await viewer.locator('[data-viewer-prev]').isDisabled(), false)
        assert.equal(await viewer.locator('[data-viewer-next]').isDisabled(), false)
        if (reducedMotion === 'reduce') {
          assert.equal(await viewer.evaluate((element) => getComputedStyle(element).clipPath), 'none', 'Reduced motion opens the sheet without its clip animation')
        }
        const initial = await viewer.locator('[data-viewer-count]').textContent()
        await page.keyboard.press('ArrowRight')
        assert.notEqual(await viewer.locator('[data-viewer-count]').textContent(), initial, 'Arrow navigation should change the archive item')
        assert.equal(await viewer.locator('[data-viewer-title]').textContent(), items[startIndex + 1].name)
        await page.keyboard.press('ArrowLeft')
        assert.equal(await viewer.locator('[data-viewer-count]').textContent(), initial, 'Left arrow should return to the previous item')
        assert.equal(await viewer.locator('[data-viewer-title]').textContent(), items[startIndex].name)
        await page.keyboard.press('ArrowRight')
        await page.keyboard.press('Escape')
        await viewer.waitFor({ state: 'hidden' })
        assert.ok(await trigger.evaluate((element) => element === document.activeElement), 'Closing the viewer should restore focus to the cover')
        await shelfSettled(page, 'anime', startIndex + 1)
        if (reducedMotion === 'reduce') {
          assert.equal(await shelf.evaluate((element) => element.classList.contains('is-cursor-on')), false, 'Reduced motion disables the custom cursor')
        }
      })

      await check(`${label}: archive shelf follows drag, arrows, keyboard and the year ruler`, async () => {
        for (const route of ['', 'en/']) {
          await open(route)
          for (const [id, count] of [['anime', 11], ['favorites', 5]]) {
            const shelf = await shelfReady(page, id)
            const trigger = shelf.locator('[data-cover-trigger]')
            const items = await shelfItems(page, id)
            assert.equal(items.length, count)
            const start = Math.floor(count / 2)
            assert.equal(Number(await trigger.getAttribute('data-item-index')), start)
            assert.equal(await shelf.locator('[data-tape]').count(), count * 2, 'Every item is rendered twice so the ring never shows a gap')
            const activeTapes = await shelf.locator('[data-tape]').evaluateAll(
              (tapes, active) => tapes.filter((tape) => getComputedStyle(tape).visibility !== 'hidden' && Number(tape.dataset.v) % active.count === active.index).length,
              { count, index: start }
            )
            assert.equal(activeTapes, 1, 'The active tape appears exactly once; its ring duplicate stays hidden')
            const openCovers = await shelf.locator('[data-tape]').evaluateAll((tapes) =>
              tapes
                .filter((tape) => getComputedStyle(tape).visibility !== 'hidden')
                .map((tape) => Number(getComputedStyle(tape.querySelector('.cover')).opacity))
            )
            assert.equal(openCovers.filter((opacity) => opacity > 0.5).length, 1, 'Only the active tape shows a front cover, so both arcs read as spines')
            const visibleFilms = await shelf.locator('[data-tape]').evaluateAll((tapes, filmCount) =>
              tapes
                .filter((tape) => getComputedStyle(tape).visibility !== 'hidden')
                .map((tape) => Number(tape.dataset.v) % filmCount), count)
            assert.equal(visibleFilms.length, count, 'Every film keeps one slot on the shelf')
            assert.equal(new Set(visibleFilms).size, count, 'No film appears twice on the shelf')
            const timeline = shelf.locator('[data-shelf-timeline]')
            assert.equal(await timeline.getAttribute('role'), 'slider')
            assert.equal(await timeline.getAttribute('aria-valuemin'), String(items[0].year))
            assert.equal(await timeline.getAttribute('aria-valuemax'), String(items[count - 1].year))
            assert.equal(await timeline.getAttribute('aria-valuenow'), String(items[start].year))
            assert.equal(await timeline.getAttribute('aria-valuetext'), `${items[start].name} · ${items[start].year}`)
            assert.match(await shelf.locator('[data-shelf-status]').textContent(), new RegExp(`(?:第 ${start + 1} 项，共 ${count} 项|item ${start + 1} of ${count})`))

            await shelf.locator('[data-shelf-next]').click()
            await shelfSettled(page, id, start + 1)
            // The caption swaps after the shelf settles; wait for the mask slide to finish.
            await page.waitForFunction(([shelfId, title]) => document.querySelector(`[data-showcase-id="${shelfId}"] [data-caption-title]`).textContent === title, [id, items[start + 1].name])
            await shelf.locator('[data-shelf-prev]').click()
            await shelfSettled(page, id, start)

            await trigger.focus()
            await page.keyboard.press('Home')
            await shelfSettled(page, id, 0)
            const rulerHome = await shelf.locator('[data-shelf-timeline]').boundingBox()
            for (let index = 1; index < count; index += 1) {
              await page.keyboard.press('ArrowRight')
              await shelfSettled(page, id, index)
            }
            // The caption swaps after the shelf settles; measure the ruler with the final caption in place.
            await page.waitForFunction(([shelfId, title]) => document.querySelector(`[data-showcase-id="${shelfId}"] [data-caption-title]`).textContent === title, [id, items[count - 1].name])
            const rulerEnd = await shelf.locator('[data-shelf-timeline]').boundingBox()
            assert.equal(rulerEnd.y, rulerHome.y, 'A long caption must not push the year ruler while stepping')
            assert.equal(rulerEnd.height, rulerHome.height)
            await page.keyboard.press('End')
            await shelfSettled(page, id, count - 1)
            assert.ok(await trigger.evaluate((element) => element === document.activeElement), 'Stepping the shelf keeps keyboard focus in place')

            const track = shelf.locator('[data-timeline-track]')
            const ruler = await track.boundingBox()
            await page.mouse.click(ruler.x + 2, ruler.y + ruler.height / 2)
            await shelfSettled(page, id, 0)
            await page.mouse.click(ruler.x + ruler.width - 2, ruler.y + ruler.height / 2)
            await shelfSettled(page, id, count - 1)

            await page.keyboard.press('Home')
            await shelfSettled(page, id, 0)
            // One spine step is 0.169H wide plus a 0.035H gap; three steps must land on the third item.
            const frame = shelf.locator('[data-shelf-frame]')
            const box = await frame.boundingBox()
            const step = (await shelf.locator('[data-shelf-probe]').boundingBox()).height * 0.204
            const cx = box.x + box.width / 2
            const cy = box.y + box.height / 2
            const from = cx + Math.min(260, box.width * 0.4)
            await page.mouse.move(from, cy)
            await page.mouse.down()
            for (let n = 1; n <= 12; n += 1) await page.mouse.move(from - (step * 3 * n) / 12, cy)
            await page.mouse.up()
            await shelfSettled(page, id, 3)
            assert.equal(await page.locator('[data-archive-viewer]').evaluate((element) => element.open), false, 'A drag must not open the viewer')
            // A drag that starts on the cover must not open it either.
            await page.mouse.move(cx, cy)
            await page.mouse.down()
            for (let n = 1; n <= 12; n += 1) await page.mouse.move(cx + (step * 2 * n) / 12, cy)
            await page.mouse.up()
            await shelfSettled(page, id, 1)
            assert.equal(await page.locator('[data-archive-viewer]').evaluate((element) => element.open), false, 'A drag that starts on the cover must not open the viewer')

            await page.mouse.move(cx, cy)
            const before = await page.evaluate(() => scrollY)
            await page.mouse.wheel(0, 240)
            const scrolled = await page.waitForFunction((previous) => scrollY !== previous, before, { timeout: 1500 }).then(() => true, () => false)
            if (!scrolled) {
              await page.mouse.wheel(0, -240)
              await page.waitForFunction((previous) => scrollY !== previous, before)
            }
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'The shelf cannot create horizontal overflow')
            if (viewport.width === 1440 && reducedMotion === 'no-preference' && route === '') await capture(`${id}-shelf`)
          }
        }
      })

      await check(`${label}: shelf cursor stays visible on scroll entry and move entry`, async () => {
        if (reducedMotion !== 'no-preference' || viewport.width <= 900) return
        await open()
        const eager = await page
          .locator('[data-showcase-id="anime"]')
          .evaluate((element) => element.classList.contains('is-ready'))
        assert.equal(eager, false, 'Below-fold archive must not initialize before it approaches the viewport')
        for (const id of ['anime', 'favorites']) {
          const shelf = await shelfReady(page, id)
          const box = await shelf.boundingBox()
          // Move entry: ring shows at the pointer and the native cursor hides only with it.
          await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
          await page.waitForFunction(
            (shelfId) =>
              document
                .querySelector(`[data-showcase-id="${shelfId}"] .shelf-cursor`)
                ?.classList.contains('is-on'),
            id
          )
          const onEnter = await shelf.evaluate((element) => ({
            active: element.classList.contains('is-cursor-active'),
            cursor: getComputedStyle(element).cursor
          }))
          assert.ok(onEnter.active && onEnter.cursor === 'none', 'Move entry shows the ring and hides the native cursor together')
          // Leave: native cursor comes back.
          await page.mouse.move(8, 8)
          await page.waitForFunction(
            (shelfId) =>
              !document
                .querySelector(`[data-showcase-id="${shelfId}"]`)
                ?.classList.contains('is-cursor-active'),
            id,
            { timeout: 2000 }
          )
          // Scroll entry: park the pointer at viewport center, then scroll the shelf under it.
          await page.mouse.move(viewport.width / 2, viewport.height / 2)
          await shelf.evaluate((element) => element.scrollIntoView({ block: 'center' }))
          await page.waitForFunction(
            (shelfId) => {
              const shelf = document.querySelector(`[data-showcase-id="${shelfId}"]`)
              if (!shelf) return false
              const ringOn = shelf.querySelector('.shelf-cursor')?.classList.contains('is-on')
              return ringOn ? getComputedStyle(shelf).cursor === 'none' : getComputedStyle(shelf).cursor !== 'none'
            },
            id,
            { timeout: 2500 }
          )
          const afterScroll = await shelf.evaluate((element) => ({
            active: element.classList.contains('is-cursor-active'),
            cursor: getComputedStyle(element).cursor,
            ringOn: element.querySelector('.shelf-cursor')?.classList.contains('is-on') ?? false
          }))
          assert.ok(
            afterScroll.ringOn ? afterScroll.cursor === 'none' : afterScroll.cursor !== 'none',
            'Scroll entry never hides the native cursor without showing the ring'
          )
        }
      })

      await check(`${label}: official trailer stays optional and never outlives its archive item`, async () => {
        await open()
        const items = await shelfItems(page, 'anime')
        const videoIndex = items.findIndex((item, index) => item.video?.id && index + 1 < items.length && !items[index + 1].video)
        assert.ok(videoIndex >= 0, 'Archive should provide a verified trailer followed by a poster-only item to exercise media changes')
        await shelfReady(page, 'anime')
        const trigger = await shelfIndex(page, 'anime', videoIndex)
        await trigger.click()
        const viewer = page.locator('[data-archive-viewer]')
        await viewer.waitFor({ state: 'visible' })
        const player = viewer.locator('[data-viewer-player]')
        const playButton = viewer.locator('[data-viewer-play]')
        // The viewer retains an empty iframe and only assigns its source on request.
        assert.equal(await player.getAttribute('src'), null, 'Archive viewer must not load media before activation')
        assert.equal(await player.isVisible(), false)
        assert.equal(await playButton.isVisible(), true, 'A verified trailer must offer an explicit play control')
        await viewer.locator('[data-viewer-next]').click()
        assert.equal(await playButton.isVisible(), false, 'Items without a verified video must hide the trailer control')
        assert.equal(await viewer.locator('[data-viewer-media]').isVisible(), false)
        assert.equal(await viewer.evaluate((element) => element.classList.contains('is-text-only')), true, 'A media-less sheet marks itself text-only')
        const posterHeight = await viewer.locator('[data-viewer-image]').evaluate((element) => parseFloat(getComputedStyle(element).height))
        assert.ok(posterHeight <= 200, `A media-less sheet drops the poster to a compact strip (got ${posterHeight}px)`)
        assert.equal(await player.getAttribute('src'), null)
        await viewer.locator('[data-viewer-prev]').click()
        assert.equal(await viewer.evaluate((element) => element.classList.contains('is-text-only')), false, 'Returning to a media item restores the top-aligned sheet')
        await playButton.click()
        await player.waitFor({ state: 'visible' })
        assert.equal(await player.getAttribute('src'), `https://www.youtube.com/embed/${items[videoIndex].video.id}?autoplay=0&rel=0`)
        assert.equal(await viewer.locator('iframe[src]').count(), 1, 'Only one player may be active')
        assert.equal(await playButton.isVisible(), false)
        await viewer.locator('[data-viewer-next]').click()
        assert.equal(await player.getAttribute('src'), null, 'Changing archive items must unload the previous player')
        assert.equal(await player.isVisible(), false)
        await viewer.locator('[data-viewer-prev]').click()
        await playButton.click()
        await player.waitFor({ state: 'visible' })
        assert.ok(await player.getAttribute('src'), 'Replaying the trailer should load it again')
        await viewer.locator('[data-viewer-close]').click()
        await viewer.waitFor({ state: 'hidden' })
        await page.waitForFunction(() => {
          const player = document.querySelector('[data-archive-viewer] [data-viewer-player]')
          return player instanceof HTMLIFrameElement && !player.hasAttribute('src') && player.hidden
        })
        assert.equal(await viewer.locator('iframe[src], audio, video').count(), 0, 'Closing the viewer must leave no loaded player behind')
        assert.ok(await trigger.evaluate((element) => element === document.activeElement), 'Closing the viewer should restore focus after video playback')
      })

      await check(`${label}: collection media sources and external-only Bilibili`, async () => {
        await open()
        const favorites = await shelfReady(page, 'favorites')
        const items = await shelfItems(page, 'favorites')
        assert.equal(items.length, 5, 'All five favorites must remain')
        assert.ok(await favorites.locator('img[src$="/images/favorites/bitcoin-mark.webp"]').count() > 0, 'Bitcoin must use the corrected BTC illustration')
        const viewer = page.locator('[data-archive-viewer]')
        const trigger = await shelfIndex(page, 'favorites', items.findIndex((item) => item.video?.provider === 'bilibili'))
        await trigger.click()
        await viewer.waitFor({ state: 'visible' })
        assert.equal(await viewer.locator('[data-viewer-original]').getAttribute('href'), 'https://www.bilibili.com/video/BV1oH4y1c7Kk/')
        assert.equal(await viewer.locator('[data-viewer-play]').isVisible(), false, 'Bilibili must remain external-only without the new frame host')
        assert.equal(await viewer.locator('iframe[src]').count(), 0)
        assert.equal(await viewer.locator('[data-media-checked]').textContent(), '2026-10-02')
        assert.ok((await viewer.locator('[data-media-source]').textContent()).includes('Game Science'))
        await viewer.locator('[data-viewer-close]').click()
        await viewer.waitFor({ state: 'hidden' })
        await shelfIndex(page, 'favorites', items.findIndex((item) => item.spotify))
        await trigger.click()
        await viewer.waitFor({ state: 'visible' })
        assert.equal(await viewer.locator('[data-viewer-original]').getAttribute('href'), 'https://open.spotify.com/track/2RGoMak3qjAjMfR0duV2Dp')
        assert.equal(await viewer.locator('iframe[src]').count(), 0, 'Spotify must also wait for activation')
        await viewer.locator('[data-viewer-play]').click()
        assert.ok((await viewer.locator('[data-viewer-player]').getAttribute('src')).startsWith('https://open.spotify.com/embed/track/'))
        await viewer.locator('[data-viewer-stop]').click()
        assert.equal(await viewer.locator('iframe[src]').count(), 0, 'Stop must unload the player')
        assert.equal(await viewer.locator('[data-viewer-play]').isVisible(), true)
        await viewer.locator('[data-viewer-close]').click()
        await viewer.waitFor({ state: 'hidden' })
      })

      await check(`${label}: English media dialog repeat activation Tab and history`, async () => {
        await open('en/')
        const items = await shelfItems(page, 'anime')
        const trailerIndex = items.findIndex((item) => item.video?.provider === 'youtube' && item.video.embed !== false)
        assert.ok(trailerIndex >= 0 && trailerIndex + 1 < items.length, 'English archive needs an embedded trailer with a following item')
        await shelfReady(page, 'anime')
        const trigger = await shelfIndex(page, 'anime', trailerIndex)
        const viewer = page.locator('[data-archive-viewer]')
        const initialOverflow = await page.evaluate(() => document.documentElement.style.overflow)
        await trigger.evaluate((element) => { element.click(); element.click() })
        await viewer.waitFor({ state: 'visible' })
        assert.equal(await viewer.locator('[data-viewer-play]').textContent(), 'Load YouTube player')
        assert.match(await viewer.locator('[data-media-title]').textContent(), /official trailer/)
        assert.equal(await viewer.locator('[data-media-source]').textContent(), `${items[trailerIndex].video.sourceLabel} · ${items[trailerIndex].video.uploader}`)
        assert.equal(await viewer.locator('[data-viewer-source]').textContent(), `Title details: ${new URL(items[trailerIndex].href).hostname}`, 'English visitors should see a localized details source')
        assert.doesNotMatch(await viewer.innerText(), /Local archive (?:asset|artwork)|detail source is the linked title page/, 'English media UI must not expose internal archive metadata')
        assert.equal(await viewer.locator('iframe[src]').count(), 0)
        await viewer.locator('[data-viewer-close]').focus()
        await page.keyboard.press('Shift+Tab')
        assert.ok(await viewer.locator('[data-viewer-next]').evaluate((element) => element === document.activeElement), 'Shift+Tab from the first control must wrap to the last enabled visible control')
        await page.keyboard.press('Tab')
        assert.ok(await viewer.locator('[data-viewer-close]').evaluate((element) => element === document.activeElement), 'Tab from the last control must wrap to Close')
        for (let n = 0; n < 14; n++) {
          await page.keyboard.press('Tab')
          assert.ok(await viewer.evaluate((element) => element.contains(document.activeElement)), 'Tab must stay inside the modal')
        }
        await page.keyboard.press('Escape')
        await viewer.waitFor({ state: 'hidden' })
        assert.equal(await page.evaluate(() => document.documentElement.style.overflow), initialOverflow, 'Repeated activation must not leave scroll locked')
        assert.ok(await trigger.evaluate((element) => element === document.activeElement))

        // Repeated close requests collapse into one clean close; the next session starts from scratch.
        await trigger.click()
        await viewer.waitFor({ state: 'visible' })
        await viewer.locator('[data-viewer-play]').click()
        assert.equal(await viewer.locator('iframe[src]').count(), 1)
        await viewer.locator('[data-viewer-close]').evaluate((close) => { close.click(); close.click() })
        await viewer.waitFor({ state: 'hidden' })
        assert.equal(await page.evaluate(() => document.documentElement.style.overflow), initialOverflow, 'Repeated close must restore page scroll')
        assert.equal(await viewer.locator('iframe[src], audio, video').count(), 0, 'Repeated close must unload the player')
        assert.ok(await trigger.evaluate((element) => element === document.activeElement), 'Repeated close must restore focus once')
        await trigger.click()
        await viewer.waitFor({ state: 'visible' })
        assert.equal(await viewer.locator('[data-viewer-title]').textContent(), items[trailerIndex].name, 'The reopened session must retain its shelf inventory')
        await viewer.locator('[data-viewer-play]').click()
        assert.equal(await viewer.locator('iframe[src]').count(), 1)
        await viewer.locator('[data-viewer-next]').click()
        assert.equal(await viewer.locator('[data-viewer-title]').textContent(), items[trailerIndex + 1].name)
        assert.equal(await viewer.locator('iframe[src]').count(), 0, 'Changing archive items must unload the player')
        await viewer.locator('[data-viewer-close]').click()
        await viewer.waitFor({ state: 'hidden' })
        assert.equal(await page.evaluate(() => document.documentElement.style.overflow), initialOverflow)
        await trigger.click()
        await viewer.waitFor({ state: 'visible' })
        assert.equal(await viewer.locator('[data-viewer-title]').textContent(), items[trailerIndex + 1].name, 'The shelf stays on the item the viewer last showed')
        await viewer.locator('[data-viewer-prev]').click()
        await viewer.locator('[data-viewer-play]').click()
        assert.equal(await viewer.locator('iframe[src]').count(), 1)
        await page.goto(`${origin}${base}en/work/`, { waitUntil: 'load' })
        await page.goBack({ waitUntil: 'load' })
        assert.equal(await page.locator('[data-archive-viewer]').evaluate((element) => element.open), false, 'Back must not restore a playing modal')
        assert.equal(await page.locator('[data-archive-viewer] iframe[src]').count(), 0)
        assert.notEqual(await page.evaluate(() => document.documentElement.style.overflow), 'hidden')
        await page.goForward({ waitUntil: 'load' })
        assert.ok(page.url().includes('/en/work'))
      })

      await check(`${label}: source labels filtering empty state and browser history`, async () => {
        await open('projects?q=loraSys')
        const archive = page.locator('[data-work-archive]')
        await page.waitForFunction(() => document.querySelector('[data-work-archive]')?.open === true)
        const items = page.locator('[data-project-browser] [data-project-item]:not([hidden])')
        await page.waitForFunction(() => document.querySelectorAll('[data-project-browser] [data-project-item]:not([hidden])').length === 1)
        // Archive rows use content-visibility:auto. Scroll to the result as a reader
        // would before asserting innerText, which excludes skipped offscreen content.
        await items.scrollIntoViewIfNeeded()
        await items.locator('h3').waitFor({ state: 'visible' })
        await page.waitForFunction(() => {
          const result = document.querySelector('[data-project-browser] [data-project-item]:not([hidden])')
          return result instanceof HTMLElement && /loraSys/i.test(result.innerText)
        })
        assert.match(await items.innerText(), /loraSys/i)
        await capture('lorasys-result')
        const labels = await page.locator('[data-source-filter]').allTextContents()
        assert.equal(new Set(labels.map((text) => text.trim())).size, labels.length, 'Source labels must be distinct')
        const search = page.locator('[data-project-search]')
        await search.fill('no-matching-project-4f714a')
        await page.locator('[data-empty-state]').waitFor({ state: 'visible' })
        await page.locator('[data-filter-reset]').click()
        await page.locator('[data-empty-state]').waitFor({ state: 'hidden' })
        const external = page.locator('[data-source-filter="External"]')
        assert.equal((await external.textContent()).trim(), '外部贡献')
        await external.click()
        assert.equal(new URL(page.url()).searchParams.get('source'), 'External')
        const visibleSources = await items.evaluateAll((elements) => elements.map((element) => element.dataset.source))
        assert.ok(visibleSources.length > 0, 'External filter should retain matching contributions')
        assert.ok(visibleSources.every((source) => source === 'External'))
        await page.goBack()
        await page.waitForFunction(() => document.querySelector('[data-source-filter="all"]')?.getAttribute('aria-pressed') === 'true')
        await page.goForward()
        await page.waitForFunction(() => document.querySelector('[data-source-filter="External"]')?.getAttribute('aria-pressed') === 'true')
        assert.equal(await archive.getAttribute('open'), '')
        await capture('filters')
      })

      await check(`${label}: both Hermes article links reveal the target`, async () => {
        for (const repo of ['hermes-minimax-media', 'hermes-stepfun-imagegen']) {
          await open(`blog/${repo}`)
          const link = page.locator(`a[data-interaction="article_project_link"][href$="#${repo}"]`)
          assert.equal(await link.count(), 1, `Article must link to ${repo}`)
          await link.click()
          await page.waitForURL((url) => url.hash === `#${repo}` && url.pathname.replace(/\/$/, '') === `${base}projects`)
          const target = page.locator(`[id="${repo}"]`)
          assert.equal(await target.count(), 1, 'Deep link ID must be unique')
          await target.waitFor({ state: 'visible' })
          await page.waitForFunction((id) => document.activeElement?.id === id, repo)
          assert.ok(await page.locator('[data-work-archive]').evaluate((element) => element.open))
          // A copied link with stale filters must still reveal its explicit target.
          await open(`projects?q=no-matching-project-4f714a#${repo}`)
          await target.waitFor({ state: 'visible' })
          assert.equal(new URL(page.url()).searchParams.get('q'), null)
          await capture(repo)
        }
      })

      await check(`${label}: no uncaught application errors`, async () => assert.deepEqual(pageErrors, []))
      await context.close()
    }
  }
  await check('mobile DPR 1.75: responsive hero sources retain pixel coverage', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.75, isMobile: true, reducedMotion: 'reduce' })
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
    const page = await context.newPage()
    try {
      for (const [route, selectors] of [
        ['', [['[data-stage-cutout]', 768]]],
        ['projects', [['.project-card--lead [data-project-poster]', 640]]],
        ['en/work', [['.project-card--lead [data-project-poster]', 640]]]
      ]) {
        await page.goto(`${origin}${base}${route}`, { waitUntil: 'load' })
        await page.evaluate(() => document.fonts.ready)
        for (const [selector, maximumWidth] of selectors) {
          const image = page.locator(selector).first()
          await image.scrollIntoViewIfNeeded()
          await page.waitForFunction(selector => {
            const image = document.querySelector(selector)
            return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0
          }, selector)
          const measurement = await image.evaluate(image => {
            const selected = image.srcset.split(',').map(candidate => candidate.trim().split(/\s+/)).find(([url]) => new URL(url, location.href).href === image.currentSrc)
            return { currentSrc: image.currentSrc, selectedWidth: selected ? Number.parseInt(selected[1], 10) : 0, renderedWidth: image.getBoundingClientRect().width, dpr: devicePixelRatio, sizes: image.sizes }
          })
          assert.ok(measurement.selectedWidth >= Math.ceil(measurement.renderedWidth * measurement.dpr), `${route} ${selector}: source must cover rendered pixels at the emulated DPR: ${JSON.stringify(measurement)}`)
          assert.ok(measurement.selectedWidth <= maximumWidth, `${route} ${selector}: select the closer responsive candidate: ${JSON.stringify(measurement)}`)
          report.checks.push({ name: `${route || 'home'} ${selector}: responsive source`, passed: true, measurement })
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${route}: image sizing must not cause overflow`)
        const filename = `412-dpr175-${route.replaceAll('/', '-') || 'home'}-responsive-source.png`
        await page.screenshot({ path: path.join(evidence, filename), animations: 'disabled' })
        report.screenshots.push(filename)
      }
    } finally { await context.close() }
  })
} finally {
  await browser.close()
  await new Promise((resolve) => server.close(resolve))
  await writeFile(path.join(evidence, 'report.json'), JSON.stringify(report, null, 2))
}
console.log(JSON.stringify({ checks: report.checks.length, failures: errors.length, evidence }, null, 2))
if (errors.length) process.exitCode = 1
