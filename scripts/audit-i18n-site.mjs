import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const dist = path.resolve(process.argv[2] || 'dist')
const output = path.resolve(process.env.SITE_TEST_OUTPUT || '/tmp/lorasys-locale-audit')
await mkdir(output, { recursive: true })
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright'
)
const report = {
  startedAt: new Date().toISOString(),
  checks: [],
  routes: [],
  screenshots: [],
  accessibility: [],
  network: [],
  languageCandidates: []
}
let server
const canonical = process.env.SITE_TEST_URL || 'https://lora-sys.github.io/loraSys/'
const deployment = new URL(canonical)
const base = `${deployment.pathname.replace(/\/$/, '')}/`
let site = deployment.href
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.pdf': 'application/pdf',
  '.xml': 'application/xml'
}
if (!process.env.SITE_TEST_URL) {
  server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost')
      if (url.pathname === base.slice(0, -1)) {
        res.writeHead(302, { Location: `${base}${url.search}` })
        res.end()
        return
      }
      if (!url.pathname.startsWith(base)) {
        res.writeHead(404)
        res.end()
        return
      }
      let file = path.resolve(dist, decodeURIComponent(url.pathname.slice(base.length)))
      if (file !== dist && !file.startsWith(`${dist}${path.sep}`)) {
        res.writeHead(403)
        res.end()
        return
      }
      const info = await stat(file)
      if (info.isDirectory()) file = path.join(file, 'index.html')
      const body = await readFile(file)
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' })
      res.end(body)
    } catch {
      res.writeHead(404)
      res.end('Not found')
    }
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  site = `http://127.0.0.1:${server.address().port}${base}`
}
report.site = site
const browser = await chromium.launch({ headless: true, channel: 'chromium' })
const save = () => writeFile(path.join(output, 'audit.json'), JSON.stringify(report, null, 2))
async function check(name, fn) {
  try {
    await fn()
    report.checks.push({ name, passed: true })
    console.log('PASS', name)
  } catch (error) {
    report.checks.push({ name, passed: false, error: String(error.stack) })
    console.error('FAIL', name, error.message)
  }
  await save()
}
const keyRoutes = [
  '',
  'en/',
  'work/',
  'en/work/',
  'projects/zhihu-threads/',
  'en/projects/zhihu-threads/',
  'contact/',
  'en/contact/',
  'about/',
  'en/about/',
  'writing/',
  'en/writing/',
  'writing/type/projects/',
  'writing/topic/security/',
  'writing/language/zh-CN/',
  'writing/language/en-US/',
  'now/',
  'en/now/',
  'resume/',
  'en/resume/',
  'lab/emergence-collaboration-protocol/',
  'lab/moss-agent-capabilities/',
  'lab/ai-company-os-feedback-loops/',
  'lab/tarot-three-dimensional-cards/',
  'terms/',
  'terms/privacy-policy/',
  'search/',
  'en/search/',
  'blog/ai-engineering-harness/',
  'blog/wishlive/',
  'blog/type/projects/',
  'writing/language/en-US/'
]
const uiLeaks =
  /^(Selected Work|Case guide|views|comments|BUILDING|Building|Maintained|Archived|View case|Visit website|Contribution PR|Source|Story|Search content|Content Directory|Content Graph|Theme Roadmap|Table of Contents|Back|Author|Published at|Copyright|No matching content entries\.|Copy exploration receipt|Reset filters)$/i
try {
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 }
  ]) {
    const context = await browser.newContext({
      viewport,
      reducedMotion: 'reduce',
      colorScheme: 'light'
    })
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (!['GET', 'HEAD'].includes(route.request().method())) return route.abort()
      return url.origin === new URL(site).origin || ['data:', 'blob:'].includes(url.protocol)
        ? route.continue()
        : route.abort()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(15000)
    const errors = []
    const cspErrors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      const value = message.text()
      if (
        /content security policy|violates the following content security policy directive|refused to (load|execute|connect|frame)/i.test(
          value
        )
      )
        cspErrors.push(value)
    })
    async function open(route = '') {
      const response = await page.goto(new URL(route, site).href, { waitUntil: 'load' })
      assert.equal(response.status(), 200)
      await page.evaluate(() => document.fonts.ready)
      return response
    }
    async function capture(name) {
      const file = `${viewport.width}-${name}.png`
      await page.screenshot({ path: path.join(output, file), animations: 'disabled' })
      report.screenshots.push(file)
    }
    const routes =
      viewport.width === 768
        ? keyRoutes.filter((route) =>
            [
              '',
              'work/',
              'en/work/',
              'projects/zhihu-threads/',
              'en/projects/zhihu-threads/',
              'search/',
              'en/search/'
            ].includes(route)
          )
        : keyRoutes
    for (const route of routes) {
      const legacy = route.startsWith('blog/type/') || route.startsWith('blog/language/')
      if (legacy) {
        await check(`${viewport.width}: legacy HTML ${route}`, async () => {
          const response = await context.request.get(new URL(route, site).href)
          assert.equal(response.status(), 200, `${route}: keep the legacy list entry`)
          const body = await response.text()
          assert.match(body, /noindex/, `${route}: legacy list must stay noindex`)
          assert.match(
            body,
            /data-pagefind-ignore=["']all["']/,
            `${route}: legacy list must stay out of search`
          )
          assert.match(
            body,
            /location\.replace\s*\([\s\S]*?location\.search\s*\+\s*location\.hash/,
            `${route}: redirect must preserve query and hash`
          )
        })
      }
      await check(`${viewport.width}: route ${route || 'home'}`, async () => {
        let response
        if (legacy) {
          const target = route.replace(/^blog/, 'writing')
          const url = new URL(route, site)
          url.searchParams.set('audit', 'legacy')
          url.hash = 'archive'
          response = await page.goto(url.href, { waitUntil: 'load' })
          assert.equal(response.status(), 200)
          await page.waitForURL(
            (current) => current.pathname.replace(/\/$/, '') === new URL(target, site).pathname.replace(/\/$/, '')
          )
          assert.equal(new URL(page.url()).searchParams.get('audit'), 'legacy')
          assert.equal(new URL(page.url()).hash, '#archive')
        } else {
          response = await open(route)
        }
        const expected = route.startsWith('en/') || route === 'blog/wishlive/' ? 'en' : 'zh'
        const info = await page.evaluate(() => {
          const nodes = [...document.querySelectorAll('body *')].filter(
            (el) =>
              !el.closest('script,style,pre,code,svg,iframe') &&
              !el.children.length &&
              el.textContent.trim()
          )
          const visible = nodes.filter((el) => {
            const r = el.getBoundingClientRect()
            return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'
          })
          const ids = [...document.querySelectorAll('[id]')].map((el) => el.id)
          return {
            lang: document.documentElement.lang,
            overflow: document.documentElement.scrollWidth - innerWidth,
            h1: document.querySelectorAll('h1').length,
            duplicateIds: ids.filter((id, i) => ids.indexOf(id) !== i),
            text: visible.map((el) => ({
              text: el.textContent.trim(),
              lang: el.closest('[lang]')?.getAttribute('lang')
            })),
            ui: [
              ...document.querySelectorAll(
                'button,summary,.eyebrow,.project-source,.project-actions a,.directory-kind,.node-meta span,.post-meta span'
              )
            ]
              .filter((el) => el.getBoundingClientRect().height > 0)
              .map((el) => el.textContent.trim())
          }
        })
        report.routes.push({
          route,
          viewport,
          lang: info.lang,
          overflow: info.overflow,
          duplicateIds: info.duplicateIds,
          sha256: createHash('sha256')
            .update(legacy ? Buffer.from(await page.content()) : await response.body())
            .digest('hex')
        })
        assert.ok(info.lang.startsWith(expected), `Expected ${expected} language, got ${info.lang}`)
        assert.ok(info.overflow <= 1, `Page horizontal overflow ${info.overflow}px`)
        assert.equal(info.h1, 1, 'Each page needs one main heading')
        assert.deepEqual(info.duplicateIds, [], 'Duplicate IDs')
        if (expected === 'zh')
          assert.deepEqual(
            info.ui.filter((text) => uiLeaks.test(text)),
            [],
            'Untranslated interface labels'
          )
        if (expected === 'en') {
          const leaks = info.text.filter(
            (x) => /[\u3400-\u9fff]/.test(x.text) && !x.lang?.startsWith('zh')
          )
          report.languageCandidates.push({ route, viewport: viewport.width, candidates: leaks })
          assert.deepEqual(leaks, [], 'Unmarked Chinese prose in English interface')
        }
        if (viewport.width !== 768 || ['work/', 'en/work/'].includes(route))
          await capture((route || 'home').replaceAll('/', '-'))
        if (
          process.env.AXE_PATH &&
          viewport.width !== 768 &&
          [
            '',
            'work/',
            'en/work/',
            'projects/zhihu-threads/',
            'en/projects/zhihu-threads/',
            'search/',
            'en/search/',
            'contact/',
            'en/contact/'
          ].includes(route)
        ) {
          await page.addScriptTag({ path: process.env.AXE_PATH })
          const axe = await page.evaluate(async () =>
            window.axe.run(document, {
              runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] }
            })
          )
          report.accessibility.push({
            route,
            viewport: viewport.width,
            violations: axe.violations.map((v) => ({
              id: v.id,
              impact: v.impact,
              description: v.description,
              nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary }))
            }))
          })
          assert.equal(
            axe.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).length,
            0,
            'Serious accessibility violations'
          )
        }
      })
    }
    if (viewport.width === 1440)
      await check(`${viewport.width}: curated English project set stays localized`, async () => {
        await open('en/work/')
        const cards = page.locator('[data-project-card]')
        const descriptions = await cards.locator('.project-body > p').allTextContents()
        assert.equal(
          await cards.count(),
          6,
          'English work page should keep the six curated public projects'
        )
        assert.equal(descriptions.filter((x) => /[\u3400-\u9fff]/.test(x)).length, 0)
        const titles = await cards.locator('.project-heading h3').allTextContents()
        for (const expected of [
          'Glassbox',
          'Zhihu Threads',
          'Lora Skills',
          'AgentArena',
          'TrustOps',
          'MossGuard'
        ])
          assert.ok(titles.includes(expected), `Missing curated project: ${expected}`)
        const link = page.locator('a[href$="/en/projects/zhihu-threads"]').first()
        await link.click()
        await page.locator('[data-zhihu-case]').waitFor()
        assert.ok(page.url().includes('/en/projects/zhihu-threads'))
      })
    await check(`${viewport.width}: clipboard success and failure feedback`, async () => {
      await open('projects/zhihu-threads/')
      await page.evaluate(() =>
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async (value) => {
              window.__copied = value
            }
          }
        })
      )
      const copy = page.locator('[data-copy-action]').first()
      await copy.locator('button').click()
      await page.waitForFunction(
        () =>
          document.querySelector('[data-copy-action]')?.getAttribute('data-copy-state') ===
          'success'
      )
      assert.ok((await copy.innerText()).includes('已复制'))
      await page.evaluate(() =>
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async () => {
              throw new Error('test denied')
            }
          }
        })
      )
      await copy.locator('button').click()
      await page.waitForFunction(
        () =>
          document.querySelector('[data-copy-action]')?.getAttribute('data-copy-state') === 'error'
      )
      assert.ok((await copy.innerText()).includes('无法自动复制'))
      assert.ok((await copy.innerText()).includes('/projects/zhihu-threads'))
      await capture('clipboard-fallback')
    })
    await check(`${viewport.width}: locale search, slash shortcut and results`, async () => {
      for (const lang of ['', 'en/']) {
        await open(`${lang}`)
        await page.keyboard.press('/')
        await page.waitForURL((url) => url.pathname.replace(/\/$/, '') === `${base}${lang}search`)
        const input = page.locator('.pagefind-ui__search-input')
        await input.waitFor({ state: 'visible' })
        await input.fill('Zhihu')
        // Pagefind renders result metadata progressively; the first link may be unrelated.
        await page
          .locator('.pagefind-ui__result-link')
          .filter({ hasText: 'Zhihu' })
          .first()
          .waitFor({ state: 'visible' })
        assert.ok(
          (await page.locator('.pagefind-ui__result-link').allTextContents()).some((s) =>
            s.includes('Zhihu')
          )
        )
        await capture(`${lang ? 'en' : 'zh'}-search-results`)
        const probeTerm = 'qvwxjkpzqvwxjkpzqvwxjkpz'
        await input.fill(probeTerm)
        await page.waitForFunction((term) => {
          const input = document.querySelector('.pagefind-ui__search-input')
          return input?.value === term && Boolean(document.querySelector('.pagefind-ui__results'))
        }, probeTerm)
        const searchState = await page.evaluate(() => ({
          resultCount: document.querySelectorAll('.pagefind-ui__result').length,
          emptyMessage:
            [...document.querySelectorAll('.pagefind-ui__message')]
              .find((message) => getComputedStyle(message).display !== 'none')
              ?.textContent?.trim() ?? null,
          customEmptyPresent: Boolean(document.querySelector('[data-search-empty]')),
          customEmptyVisible: (() => {
            const empty = document.querySelector('[data-search-empty]')
            return Boolean(
              empty && !empty.hasAttribute('hidden') && getComputedStyle(empty).display !== 'none'
            )
          })()
        }))
        if (searchState.resultCount > 0) {
          assert.equal(
            searchState.customEmptyVisible,
            false,
            `Empty state must stay hidden when Pagefind returns results: ${JSON.stringify(searchState)}`
          )
        } else {
          assert.ok(
            searchState.emptyMessage || searchState.customEmptyVisible,
            `The search UI must explain an empty result set: ${JSON.stringify(searchState)}`
          )
          if (searchState.customEmptyPresent) assert.equal(searchState.customEmptyVisible, true)
        }
        await capture(
          `${lang ? 'en' : 'zh'}-${searchState.resultCount === 0 ? 'search-empty' : 'search-fuzzy-results'}`
        )
      }
    })
    await check(`${viewport.width}: experiments, RSS, and about actions are reachable`, async () => {
      for (const route of ['work/', 'en/work/']) {
        await open(route)
        const experiments = page.locator('#experiments [data-experiment]')
        assert.equal(await experiments.count(), 4)
        for (let index = 0; index < 4; index += 1) {
          const record = experiments.nth(index).locator('.experiment-actions a[href*="/lab/"]')
          assert.equal(await record.count(), 1)
          if (route.startsWith('en/')) assert.match(await record.textContent(), /中文/)
        }
        const summary = experiments.first().locator('summary')
        await summary.focus()
        await summary.press('Enter')
        await page.waitForFunction(() => document.querySelector('#experiments details')?.open === true)
        assert.equal(await experiments.first().locator('.experiment-actions a[href^="https://github.com/"]').count(), 1)
        assert.ok(await summary.evaluate((el) => el === document.activeElement))
      }
      for (const route of ['writing/', 'en/writing/']) {
        await open(route)
        const feed = page.locator('a[href$="/rss.xml"]')
        assert.equal(await feed.count(), 1)
        assert.match(await feed.textContent(), /RSS/)
      }
      for (const [route, resume, contact] of [['about/', '/resume', '/contact'], ['en/about/', '/en/resume', '/en/contact']]) {
        await open(route)
        const actions = page.locator('.about-actions, .about-primary-actions').first()
        assert.equal(await actions.locator(`a[href$="${resume}"]`).count(), 1)
        assert.equal(await actions.locator(`a[href$="${contact}"]`).count(), 1)
      }
    })
    await check(`${viewport.width}: project archive searches do not overwrite each other`, async () => {
      await open('work/?q=zhihu-threads')
      await page.locator('[data-content-browser][data-content-ready="true"]').waitFor()
      const input = page.locator('[data-content-browser] [data-content-search]')
      await input.waitFor({ state: 'visible' })
      await input.fill('Harness')
      assert.equal(new URL(page.url()).searchParams.get('q'), 'zhihu-threads')
      await page.waitForURL((url) => url.searchParams.get('content-q') === 'Harness')
      assert.equal(new URL(page.url()).searchParams.get('content-q'), 'Harness')
      await page.locator('[data-content-reset]').click()
      assert.equal(new URL(page.url()).searchParams.get('q'), 'zhihu-threads')
    })
    await check(
      `${viewport.width}: CSP meta is first and browser reports no policy violations`,
      async () => {
        await open('')
        const policy = await page.evaluate(() => {
          const metas = [...document.head.querySelectorAll('meta')]
          const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]')
          return {
            first: metas[0] === csp,
            content: csp?.getAttribute('content') || ''
          }
        })
        assert.equal(policy.first, true, 'CSP must be the first meta element in head')
        for (const required of [
          "default-src 'self'",
          "object-src 'none'",
          'https://giscus.app',
          'https://www.youtube.com',
          'https://open.spotify.com'
        ])
          assert.ok(policy.content.includes(required), `CSP missing ${required}`)
        assert.deepEqual(
          cspErrors,
          [],
          'Browser reported CSP violations during audited interactions'
        )
      }
    )
    await check(`${viewport.width}: no uncaught application exceptions`, async () =>
      assert.deepEqual(errors, [])
    )
    await context.close()
  }
  await check('New illustrations have stable dimensions and no extra font artifacts', async () => {
    if (process.env.SITE_TEST_URL) return
    const paths = ['zh', 'en'].flatMap((lang) => [
      `lora-v3-project-zhihu-threads-${lang}.webp`,
      `lora-v3-zhihu-workflow-${lang}.webp`
    ])
    for (const file of paths) {
      const buffer = await readFile(path.resolve('src/assets/projects', file))
      assert.ok(buffer.length < 180000, `${file} must stay lightweight`)
      assert.equal(buffer.toString('ascii', 8, 12), 'WEBP')
    }
  })
} finally {
  await browser.close()
  if (server) await new Promise((resolve) => server.close(resolve))
  report.completedAt = new Date().toISOString()
  await save()
}
console.log(
  JSON.stringify({
    checks: report.checks.length,
    failures: report.checks.filter((x) => !x.passed).length,
    output
  })
)
if (report.checks.some((x) => !x.passed)) process.exitCode = 1
