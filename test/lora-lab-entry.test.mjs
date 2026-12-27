// test-quality: allow text-artifact - Lora Lab entry and the /room scene are Astro markup/style/script artifacts whose contracts are checked from source, a transpiled script harness, and built layer assets
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const size = async (path) => (await stat(new URL(`../${path}`, import.meta.url))).size
const entry = await read('src/components/home/LoraLabEntry.astro')

test('Lora Lab entry stays one lazy link to the localized room without 3D runtime', () => {
  assert.match(entry, /withBasePath\(en \? '\/en\/room' : '\/room'\)/)
  assert.match(entry, /data-lora-lab-entry/)
  assert.doesNotMatch(entry, /\.glb/)
  assert.doesNotMatch(entry, /<canvas|<video/)
  assert.doesNotMatch(entry, /preview-(?:mobile-)?(?:day|night)\.webp/)
  assert.doesNotMatch(entry, /addEventListener\(\s*['"](?:wheel|touchstart|touchmove|pointerdown)/)
  assert.match(entry, /addEventListener\('scroll', request, \{ passive: true \}\)/)
  assert.match(entry, /loading='lazy'/)
  assert.match(entry, /width='(?:1920|960|480|240)'/)
})

test('Lora Lab layers declare day and night scenes, mask, reduced motion, and no-JS still', () => {
  for (const layer of ['bg', 'mid', 'screen', 'glow', 'fg']) {
    assert.match(entry, new RegExp(`-\\$\\{theme\\.key\\}-${layer}\\.webp`))
  }
  assert.match(entry, /desktop-mask\.png/)
  assert.match(entry, /mobile-mask\.png/)
  assert.match(entry, /lab-scene--night/)
  assert.match(entry, /:global\(html\.dark\) \.lab-scene--day/)
  assert.match(entry, /prefers-reduced-motion: reduce/)
  assert.match(entry, /reduced\.matches/)
  assert.match(entry, /classList\.remove\('is-scroll-ready'\)/)
  assert.match(entry, /Math\.min\(baseK, 1 \/ zoom\)/)
})

test('Lora Lab layer assets exist at desktop and mobile sizes within budget', async () => {
  const files = [
    ['desktop-mask.png', 3840, 2400],
    ['mobile-mask.png', 1920, 2400]
  ]
  for (const theme of ['day', 'night']) {
    for (const layer of ['bg', 'fg', 'glow', 'screen']) {
      files.push([`desktop-${theme}-${layer}.webp`, layer === 'glow' ? 480 : 1920, layer === 'glow' ? 300 : 1200])
      files.push([`mobile-${theme}-${layer}.webp`, layer === 'glow' ? 240 : 960, layer === 'glow' ? 300 : 1200])
    }
    files.push([`desktop-${theme}-mid.webp`, 3840, 2400])
    files.push([`mobile-${theme}-mid.webp`, 1920, 2400])
  }
  let total = 0
  for (const [name] of files) {
    total += await size(`public/room/lab/${name}`)
  }
  assert.ok(total < 1_500_000, `lab assets total ${total} bytes`)
  for (const old of ['preview-day.webp', 'preview-night.webp', 'preview-mobile-day.webp', 'preview-mobile-night.webp']) {
    await assert.rejects(stat(new URL(`../public/room/${old}`, import.meta.url)))
  }
})

const room = await read('src/components/room/RoomPage.astro')
const diorama = await read('src/components/room/DioramaRoom.astro')

test('room night studio renders the approved scene with discoverable object hotspots', async () => {
  const scene = await stat(new URL('../public/room/night-studio.webp', import.meta.url))
  assert.ok(scene.size > 50_000 && scene.size < 300_000, `scene asset ${scene.size} bytes`)
  assert.match(room, /room\/night-studio\.webp/)
  for (const hotspot of ['lamp', 'lora', 'crt', 'mochi', 'manuscript', 'dome']) {
    assert.match(room, new RegExp(`data-hotspot='${hotspot}'`))
  }
  assert.match(room, /from '@\/data\/projects'/)
  assert.match(room, /getCurrentFocusSummary/)
  assert.match(room, /getBlogCollection/)
})

test('glass dome mounts the existing 3D room on demand and keeps its recovery UI', () => {
  assert.match(room, /<DioramaRoom locale=\{locale\} embedded \/>/)
  assert.match(diorama, /data-embedded=\{embedded \? 'true' : 'false'\}/)
  assert.match(diorama, /if \(embedded\) \{\s*root\.addEventListener\('room:open', onOpen\)/)
  assert.match(diorama, /root\.addEventListener\('room:close', onClose\)/)
  assert.match(diorama, /import\('\.\.\/\.\.\/lib\/room\/viewer'\)/)
  assert.match(diorama, /data-room-retry/)
  assert.match(diorama, /data-room-error/)
})

test('room scene keeps bilingual, keyboard, reduced-motion, and safe-link contracts', async () => {
  assert.match(room, /const t = \(zh: string, english: string\)/)
  assert.match(room, /prefers-reduced-motion: reduce/)
  assert.match(room, /aria-label=/)
  assert.match(room, /<noscript>/)
  const blank = room.match(/target='_blank'[^>]*>/g) ?? []
  assert.ok(blank.length > 0, 'expected external links in work panes')
  for (const tag of blank) assert.match(tag, /rel='noopener noreferrer'/)
  assert.match(await read('DESIGN.md'), /public\/room\/night-studio\.webp/)
  assert.match(await read('docs/interaction-matrix.md'), /Room entrance scene/)
})

test('room immersive shell hides site chrome only for the room and keeps fixed controls', () => {
  assert.match(room, /:global\(html:has\(\.studio\)\)/)
  assert.match(room, /:global\(body:has\(\.studio\) \.site-header\)/)
  assert.match(room, /:global\(body:has\(\.studio\) \.site-footer\)/)
  assert.match(room, /:global\(body:has\(\.studio\) \.plum-branch\)/)
  assert.match(room, /\.studio \{\s*--studio-edge:[^}]*position: fixed;/)
  assert.match(room, /max-aspect-ratio: 3 \/ 2/)
  assert.match(room, /centerPan/)
  assert.match(room, /repeat\(2, minmax\(0, 1fr\)\)/)
})

test('room feedback bubble shows one character at a time and clears when any panel opens', async () => {
  const script = room.match(/<script>([\s\S]*?)<\/script>/)?.[1]
  assert.ok(script, 'room page keeps its inline controller script')
  const require = createRequire(import.meta.url)
  const ts = require('typescript')
  const transpiled = ts.transpileModule(script, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }
  }).outputText

  const makeBubble = () => ({ hidden: true, textContent: '' })
  const bubbles = { lora: makeBubble(), mochi: makeBubble() }
  const addListener = (store, type, handler) => {
    if (!store.has(type)) store.set(type, [])
    store.get(type).push(handler)
  }
  const hotspots = ['lamp', 'lora', 'crt', 'mochi', 'manuscript', 'dome'].map((kind) => ({
    dataset: { hotspot: kind },
    listeners: new Map(),
    setAttribute() {},
    addEventListener(type, handler) {
      addListener(this.listeners, type, handler)
    }
  }))
  const roomEvents = []
  const roomStub = { dispatchEvent(event) { roomEvents.push(event.type) } }
  const makeDialog = (name) => ({
    dataset: { dialog: name },
    opened: false,
    open: false,
    listeners: new Map(),
    showModal() {
      this.opened = true
      this.open = true
    },
    close() {
      this.opened = false
      this.open = false
    },
    setAttribute() {},
    addEventListener(type, handler) {
      addListener(this.listeners, type, handler)
    },
    querySelector(selector) {
      return selector === '[data-room]' ? roomStub : null
    }
  })
  const dialogs = {
    crt: makeDialog('crt'),
    manuscript: makeDialog('manuscript'),
    catalog: makeDialog('catalog'),
    dome: makeDialog('dome')
  }
  const root = {
    dataset: {},
    listeners: new Map(),
    addEventListener(type, handler) {
      addListener(this.listeners, type, handler)
    },
    emit(type, event) {
      for (const handler of this.listeners.get(type) ?? []) handler(event)
    },
    querySelector(selector) {
      if (selector === '[data-bubble="lora"]') return bubbles.lora
      if (selector === '[data-bubble="mochi"]') return bubbles.mochi
      const dialogMatch = selector.match(/^dialog\[data-dialog="(.+)"\]$/)
      if (dialogMatch) return dialogs[dialogMatch[1]] ?? null
      return null
    },
    querySelectorAll(selector) {
      if (selector === '[data-hotspot]') return hotspots
      if (selector === 'dialog[data-dialog]') return Object.values(dialogs)
      return []
    }
  }

  const timers = new Map()
  const cleared = []
  let nextTimer = 1
  const fakeWindow = {
    setTimeout(fn, ms) {
      const id = nextTimer++
      timers.set(id, { fn, ms })
      return id
    },
    clearTimeout(id) {
      cleared.push(id)
      timers.delete(id)
    },
    addEventListener() {}
  }
  const fakeDocument = {
    readyState: 'complete',
    querySelectorAll(selector) {
      return selector === '[data-studio]' ? [root] : []
    },
    addEventListener() {}
  }
  const restore = (key, value) => {
    if (value === undefined) delete globalThis[key]
    else globalThis[key] = value
  }
  const previous = {
    document: globalThis.document,
    window: globalThis.window,
    requestAnimationFrame: globalThis.requestAnimationFrame
  }
  globalThis.document = fakeDocument
  globalThis.window = fakeWindow
  globalThis.requestAnimationFrame = (callback) => {
    callback()
    return 1
  }

  try {
    await import(`data:text/javascript;base64,${Buffer.from(transpiled).toString('base64')}`)

    const clickHotspot = (kind) => {
    const hotspot = hotspots.find((item) => item.dataset.hotspot === kind)
    root.emit('click', { target: { closest: (selector) => (selector === '[data-hotspot]' ? hotspot : null) } })
  }
  const clickOpener = (name) => {
    const opener = { dataset: { open: name } }
    root.emit('click', { target: { closest: (selector) => (selector === '[data-open]' ? opener : null) } })
  }
  const bubbleTimers = () => [...timers.entries()].filter(([, timer]) => timer.ms === 5200)

  assert.equal(bubbles.lora.hidden, true)
  assert.equal(bubbles.mochi.hidden, true)

  clickHotspot('lora')
  assert.equal(bubbles.lora.hidden, false)
  assert.equal(bubbles.mochi.hidden, true)
  const [loraTimerId] = bubbleTimers()[0]
  assert.equal(bubbleTimers().length, 1)

  clickHotspot('mochi')
  assert.equal(bubbles.lora.hidden, true)
  assert.equal(bubbles.mochi.hidden, false)
  assert.ok(cleared.includes(loraTimerId), 'switching character clears the previous timer')
  const [mochiTimerId] = bubbleTimers()[0]

  clickHotspot('lora')
  assert.equal(bubbles.lora.hidden, false)
  assert.equal(bubbles.mochi.hidden, true)
  assert.ok(cleared.includes(mochiTimerId), 'switching back clears the other timer')

  for (const panel of ['manuscript', 'crt', 'dome']) {
    clickHotspot('lora')
    assert.equal(bubbles.lora.hidden, false)
    clickHotspot(panel)
    assert.equal(dialogs[panel].opened, true, `${panel} panel opens`)
    assert.equal(bubbles.lora.hidden, true, `${panel} dismisses the Lora bubble`)
    assert.equal(bubbles.mochi.hidden, true, `${panel} dismisses the Mochi bubble`)
    assert.equal(bubbleTimers().length, 0, `${panel} clears the bubble timer`)
  }
  assert.ok(roomEvents.includes('room:open'), 'dome still requests the 3D room on open')

  clickHotspot('mochi')
  clickOpener('catalog')
  assert.equal(dialogs.catalog.opened, true)
  assert.equal(bubbles.mochi.hidden, true)
  assert.equal(bubbleTimers().length, 0)

  clickHotspot('lora')
  const [, expiryTimer] = bubbleTimers()[0]
  expiryTimer.fn()
  assert.equal(bubbles.lora.hidden, true, 'bubble expires after its timeout')
  assert.equal(bubbleTimers().length, 0)
  } finally {
    restore('document', previous.document)
    restore('window', previous.window)
    restore('requestAnimationFrame', previous.requestAnimationFrame)
  }
})

test('room pan-mode feedback bubble is fixed in the viewport with safe side margins', () => {
  const style = room.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? ''
  const css = style.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ')
  const baseRule = css.match(/\.studio__bubble \{([^}]*)\}/)?.[1] ?? ''
  assert.match(baseRule, /position:\s*absolute;/)
  const panStart = css.search(/@media\s*\(max-aspect-ratio:\s*3\s*\/\s*2\)/)
  assert.ok(panStart >= 0, 'room defines a pan-mode media query')
  const panBubbleRule = css.slice(panStart).match(/\.studio__bubble[^{]*\{([^}]*)\}/)?.[1] ?? ''
  assert.match(panBubbleRule, /position:\s*fixed;/)
  assert.match(panBubbleRule, /left:\s*50%;/)
  assert.match(panBubbleRule, /transform:\s*translateX\(-50%\);/)
  assert.match(panBubbleRule, /max-width:\s*calc\(100vw\s*-\s*2\.5rem\);/)
})

test('studio portal keeps the home scroll, restores the entry and suppresses the double entrance', async () => {
  const portal = await read('src/lib/studio-portal.ts')
  const home = await read('src/components/home/Home.astro')
  const appCss = await read('src/assets/styles/app.css')
  const zhRoom = await read('src/pages/room.astro')
  const enRoom = await read('src/pages/en/room.astro')
  const roomPage = await read('src/components/room/RoomPage.astro')
  assert.match(portal, /lorasys:studio-return/)
  assert.match(portal, /lorasys:studio-enter/)
  assert.match(portal, /lorasys:studio-return-go/)
  assert.match(portal, /export const visibleScreenRect/)
  assert.match(portal, /createEnterOverlay/)
  assert.match(portal, /createExitOverlay/)
  assert.match(portal, /createRevealOverlay/)
  assert.match(home, /sessionStorage\.getItem\('lorasys:studio-return-go'\)/)
  assert.match(home, /data-studio-returning/)
  assert.match(zhRoom, /sessionStorage\.getItem\('lorasys:studio-enter'\)/)
  assert.match(enRoom, /sessionStorage\.getItem\('lorasys:studio-enter'\)/)
  assert.match(roomPage, /data-studio-leave/)
  assert.match(roomPage, /createExitOverlay/)
  assert.match(entry, /saveStudioReturn\(progress, window\.scrollY, fractionsOf\(start\), document\.documentElement\.lang\)/)
  assert.match(entry, /restoreReturn\(\)/)
  assert.match(appCss, /html\[data-studio-portal\]::view-transition-old\(\*\)/)
  assert.match(appCss, /html\[data-studio-returning\] #main-container/)
  assert.match(roomPage, /html\[data-studio-portal\]\) \.studio__viewport/)
})

test('mobile reading controls tuck clear of text while staying reachable', async () => {
  const controls = await read('src/components/blog/ArticleBackToTop.astro')
  const post = await read('src/layouts/BlogPost.astro')
  const progress = await read('src/components/blog/ReadingProgress.astro')
  const content = await read('src/layouts/ContentLayout.astro')
  const drawer = content.match(/\n    aside \{([\s\S]*?)\n    \}/)?.[1] ?? ''
  assert.match(drawer, /z-index: 60 !important/)
  assert.match(content, /#sidebar-shade \{\s*z-index: 55;\s*animation: 300ms fade-in;/)
  assert.doesNotMatch(content, /#00000091;z-index:31/)
  assert.match(controls, /TUCK_DELAY = 1600/)
  assert.match(controls, /translateX\(calc\(100% - 0\.625rem\)\)/)
  const actionsBase = controls.match(/\n  \.article-actions \{([\s\S]*?)\n  \}/)?.[1] ?? ''
  assert.ok(actionsBase.trim().length > 0, 'article-actions base rule is present')
  assert.doesNotMatch(actionsBase, /opacity: 0/)
  assert.match(controls, /\.article-actions > :global\(\*:not\(#to-top-btn\)\) \{\s*pointer-events: auto;/)
  assert.match(controls, /\.article-actions\.is-visible #to-top-btn \{\s*opacity: 1;\s*pointer-events: auto;/)
  assert.match(controls, /#to-top-btn \{[^}]*opacity: 0;[^}]*pointer-events: none;/)
  assert.match(controls, /@media \(max-width: 767px\)/)
  assert.match(controls, /addEventListener\('focusin'/)
  assert.match(controls, /sidebar\?\.classList\.contains\('show'\)/)
  assert.match(controls, /env\(safe-area-inset-right\)/)
  assert.match(post, /mobileToc\?\.querySelectorAll<HTMLAnchorElement>\('a\[href\^="#"\]'\)/)
  assert.match(post, /\.article-mobile-toc nav a\[data-current\]/)
  assert.match(progress, /transition: transform 140ms linear/)
  assert.match(progress, /prefers-reduced-motion: no-preference/)
})

test('room Mochi rig uses original cutouts, shared wake state and honest action coverage', async () => {
  const roomPage = await read('src/components/room/RoomPage.astro')
  const state = await read('src/lib/mochi-state.ts')
  const shelf = await read('src/lib/bookshelf-3d.ts')
  assert.match(roomPage, /data-mochi-rig/)
  assert.match(roomPage, /data-mochi-state/)
  for (const layer of ['body', 'head', 'ear-left', 'ear-right', 'tail']) {
    const info = await stat(new URL(`../public/room/mochi/${layer}.webp`, import.meta.url))
    assert.ok(info.size > 1000 && info.size < 20000, `${layer} cutout stays small`)
  }
  assert.match(roomPage, /IDLE_SLEEP = 12000/)
  assert.match(roomPage, /YAWN_AFTER = 3/)
  assert.match(roomPage, /mochi-zzz/)
  assert.match(roomPage, /writeMochiAwake/)
  assert.match(state, /lorasys:mochi-awake/)
  assert.match(shelf, /readMochiAwake\(\)/)
  assert.match(shelf, /writeMochiAwake\(awake\)/)
})

test('cassette shelf adds CSS 3D depth, inertia and viewer extraction without Three.js', async () => {
  const shelf = await read('src/components/lora/ArchiveShelf.astro')
  const showcase = await read('src/components/lora/PersonalShowcase.astro')
  assert.doesNotMatch(shelf, /from 'three'|import\('three'\)/)
  assert.match(shelf, /face edge-top/)
  assert.match(shelf, /face edge-bottom/)
  assert.match(shelf, /spine-reels/)
  assert.match(shelf, /spine-label/)
  assert.match(shelf, /dragTiltTarget/)
  assert.match(shelf, /const fling =/)
  assert.match(shelf, /timeline\.classList\.add\('is-scrubbing'\)/)
  assert.match(shelf, /is-current/)
  assert.match(shelf, /archive-viewer:open/)
  assert.match(shelf, /archive-viewer:close/)
  assert.match(shelf, /is-extracted/)
  assert.match(showcase, /dispatchEvent\(new CustomEvent\('archive-viewer:open'\)\)/)
  assert.match(showcase, /dispatchEvent\(new CustomEvent\('archive-viewer:close'\)\)/)
})

test('article title morph and media viewer keep immediate fallbacks', async () => {
  const layout = await read('src/layouts/BaseLayout.astro')
  const post = await read('src/layouts/BlogPost.astro')
  const viewer = await read('src/components/blog/ArticleMediaViewer.astro')
  const featured = await read('src/components/blog/FeaturedWriting.astro')
  const appCss = await read('src/assets/styles/app.css')
  assert.match(layout, /view-transition-name', 'article-title'/)
  assert.match(layout, /lorasys:last-article/)
  assert.match(layout, /mouse\.metaKey/)
  assert.match(featured, /class='featured-writing'/)
  assert.match(featured, /class='post-link'/)
  const clickGuard = layout.match(/link\.closest\('([^']+)'\)/)?.[1] ?? ''
  const guarded = clickGuard.split(',').map((part) => part.trim())
  for (const selector of ['.writing-item', '.featured-writing', '.post-card', '.related-reading', '#writing']) {
    assert.ok(guarded.includes(selector), `article click guard covers ${selector}`)
  }
  assert.match(post, /lorasys:vt-article/)
  assert.match(appCss, /html\[data-vt-arrive\] #content-header/)
  assert.match(appCss, /::view-transition-group\(article-title\)/)
  assert.match(viewer, /const animateOpen =/)
  assert.match(viewer, /const requestClose =/)
  assert.match(viewer, /reduced\.matches/)
})

test('workflow, theme, icon, press, map, vinyl and shelf material feedback stay wired', async () => {
  const home = await read('src/components/home/Home.astro')
  const bento = await read('src/components/home/bento.ts')
  const homeCss = await read('src/assets/styles/home.css')
  const header = await read('src/components/layout/SiteHeader.astro')
  const appCss = await read('src/assets/styles/app.css')
  const layout = await read('src/layouts/BaseLayout.astro')
  const map = await read('src/components/map/TravelMap.astro')
  const vinyl = await read('src/lib/vinyl-turntable-3d.ts')
  const controller = await read('src/lib/music-player-controller.ts')
  const music = await read('src/components/home/MusicPlayer.astro')
  const bookshelf = await read('src/lib/bookshelf-3d.ts')
  assert.match(home, /work\}#Glassbox-Agent-Harness|glassboxHref = `\$\{work\}#Glassbox-Agent-Harness`/)
  assert.match(home, /示意 · 非真实日志/)
  assert.match(home, /\/blog\/agent-review-evidence-independent-history/)
  assert.match(bento, /spotlight\.dataset\.direction = delta < 0 \? 'prev' : 'next'/)
  assert.match(homeCss, /@keyframes arrive-next/)
  assert.match(homeCss, /@keyframes arrive-prev/)
  assert.match(header, /--theme-vt-x/)
  assert.match(header, /event\.detail === 0/)
  assert.match(appCss, /clip-path: circle\(0px at var\(--theme-vt-x/)
  assert.match(layout, /querySelectorAll<SVGElement>/)
  assert.match(layout, /classList\.add\('is-pressed'\)/)
  assert.match(appCss, /transform-origin: var\(--press-x, 50%\) var\(--press-y, 50%\)/)
  assert.match(map, /drawRouteInk/)
  assert.match(map, /strokeDashoffset/)
  assert.match(vinyl, /TURNTABLE_SPIN_RATE/)
  assert.match(vinyl, /syncPlayback/)
  assert.match(controller, /--vinyl-phase/)
  assert.match(controller, /--vinyl-progress/)
  assert.match(music, /turntable-spin-badge__sheen/)
  assert.match(bookshelf, /spineBodies\[i\]\.rotation\.z = lean \* weight/)
})

test('round 2 lifecycle and label fixes stay wired', async () => {
  const shelf = await read('src/components/lora/ArchiveShelf.astro')
  const showcase = await read('src/components/lora/PersonalShowcase.astro')
  const bookshelf = await read('src/lib/bookshelf-3d.ts')
  const entry = await read('src/components/home/LoraLabEntry.astro')
  const room = await read('src/components/room/RoomPage.astro')
  const controls = await read('src/components/blog/ArticleBackToTop.astro')
  const controller = await read('src/lib/music-player-controller.ts')
  const vinyl = await read('src/lib/vinyl-turntable-3d.ts')
  const visibility = await read('src/lib/phase2/visibility.ts')
  const studioCss = await read('src/assets/styles/studio.css')
  assert.doesNotMatch(shelf, /onWake|viewer\.showModal\(\)/)
  assert.match(shelf, /\(locale \? en : zh === '叫醒 Mochi' \? wakeLabel : zh\)/)
  assert.match(shelf, /:global\(\.shelf-mascot-3d \.bookshelf-3d__pull\)/)
  assert.match(shelf, /min-height: 32px/)
  assert.match(shelf, /if \(event\.persisted\) return/)
  assert.match(bookshelf, /spineBodies\[i\]\.rotation\.z = lean \* weight/)
  assert.match(bookshelf, /window\.addEventListener\('pageshow', onPageShow\)/)
  assert.match(showcase, /if \(!event\.persisted\) closeViewer\(false, false\)/)
  assert.match(entry, /entering = false/)
  assert.match(entry, /markStudioEnter\(\)\n\s+window\.location\.assign\(href\)/)
  assert.match(room, /navigated = true\n\s+window\.clearTimeout\(fallback\)\n\s+portal\?\.cancel\(\)/)
  assert.match(room, /markStudioReturnGo\(\)\n\s+window\.location\.assign\(href\)/)
  assert.match(room, /if \(event\.persisted\) \{\n\s+window\.clearTimeout\(idleTimer\)/)
  assert.match(room, /window\.addEventListener\('pageshow', \(event\) => \{\n\s+if \(!event\.persisted\) return\n\s+active = !document\.hidden/)
  assert.match(controls, /if \(event\.persisted\) \{\n\s+window\.clearTimeout\(timer\)/)
  assert.match(controls, /applyVisibility\(header\.getBoundingClientRect\(\)\.bottom <= 0\)/)
  assert.match(controller, /embedToggle\.setAttribute\('aria-expanded', String\(showEmbed\)\)/)
  assert.match(controller, /if \(event\?\.persisted\) return/)
  assert.match(controller, /window\.addEventListener\('pageshow', \(event: PageTransitionEvent\)/)
  assert.match(vinyl, /const hoverHost = host\.parentElement \?\? host/)
  assert.match(vinyl, /modelRoot\.rotation\.y \+= \(hoverTilt \* 0\.045 - modelRoot\.rotation\.y\) \* 0\.15/)
  assert.match(visibility, /window\.addEventListener\('pageshow', onPageShow\)/)
  assert.match(studioCss, /:not\(:has\(\.home-page, \.writing-index, \.article-info\)\)/)
})
