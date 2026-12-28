import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

import { evalCases, gameWorks } from '../src/data/games.ts'
import {
  buildPlayerCatalog,
  defaultModel,
  evalTargetId,
  findEvalModel,
  formatPrompt,
  getEvalCase,
  getGameWork,
  hasModelChoice,
  modelTabs,
  promptForCase,
  runtimeSrc,
  workTargetId
} from '../src/lib/games/catalog.ts'
import { PlayerController } from '../src/lib/games/player-controller.ts'
import { initialPlayerState, playerReducer } from '../src/lib/games/player-state.ts'

const root = process.cwd()

const publicFile = (sitePath) => join(root, 'public', sitePath.replace(/^\//, ''))

test('game works and eval cases use stable unique ids linked to existing artifacts', () => {
  const workIds = gameWorks.map((work) => work.id)
  assert.equal(new Set(workIds).size, workIds.length)
  assert.ok(getGameWork('skybound-campaign'))
  assert.equal(getGameWork('skybound-campaign')?.title, 'SKYBOUND · 云海救援')

  assert.equal(evalCases.length, 5)
  const caseIds = evalCases.map((item) => item.id)
  assert.equal(new Set(caseIds).size, caseIds.length)
  assert.deepEqual(
    evalCases.filter((item) => item.kind === 'site').map((item) => item.id),
    ['echo-field', 'obsidian']
  )

  const models = evalCases.flatMap((item) => item.models.map((model) => ({ caseId: item.id, model })))
  assert.equal(models.length, 15)
  assert.equal(models.filter(({ model }) => model.id === 'gpt-6-3-astra').length, 5)
  assert.equal(models.filter(({ model }) => model.id === 'claude-sonnet-5-6').length, 5)
  assert.equal(models.filter(({ model }) => model.id === 'deepseek-v4-1-flash').length, 5)
  assert.equal(
    models.filter(({ model }) => model.id === 'deepseek-v4-1-flash' && model.name === 'DeepSeek V4.1 Flash').length,
    5
  )
  for (const item of evalCases) {
    assert.equal(new Set(item.models.map((model) => model.id)).size, item.models.length)
  }
  assert.ok(findEvalModel('overloaded-delivery', 'claude-sonnet-5-6'))
  assert.equal(findEvalModel('overloaded-delivery', 'missing'), undefined)

  const catalog = buildPlayerCatalog('/loraSys', 'zh-CN')
  assert.equal(Object.keys(catalog).length, workIds.length + models.length)
  assert.equal(catalog[workTargetId('skybound-campaign')]?.src.startsWith('/loraSys/games/runtime/'), true)
  assert.equal(
    catalog[evalTargetId('overloaded-delivery', 'gpt-6-3-astra')]?.src,
    '/loraSys/games/runtime/evals/overloaded-delivery/gpt-6-3-astra/index.html'
  )
  for (const [id, target] of Object.entries(catalog)) {
    assert.equal(target.id, id)
    assert.ok(target.src.startsWith('/loraSys/games/runtime/'))
    assert.doesNotMatch(target.src, /(?:file:|127\.0\.0\.1|localhost|\/Users\/)/)
    assert.ok(existsSync(publicFile(target.src.replace('/loraSys', ''))), target.src)
  }

  const screenshots = [
    ...gameWorks.flatMap((work) => [work.screenshots.desktop, work.screenshots.mobile]),
    ...models.flatMap(({ model }) => [model.screenshots.desktop, model.screenshots.mobile])
  ]
  assert.equal(screenshots.length, 32)
  assert.equal(new Set(screenshots).size, screenshots.length)
  for (const shot of screenshots) {
    const file = publicFile(shot)
    assert.ok(existsSync(file), shot)
    assert.ok(statSync(file).size > 1000, shot)
  }
  assert.equal(
    models.some(({ model }) => model.id === 'skybound-campaign'),
    false
  )
})

test('every evaluation case exposes its model tabs and default model', () => {
  const delivery = getEvalCase('overloaded-delivery')
  assert.ok(delivery)
  assert.equal(hasModelChoice(delivery), true)
  assert.deepEqual(
    modelTabs(delivery).map((model) => model.name),
    ['GPT 6.3 Astra', 'Claude Sonnet 5.6', 'DeepSeek V4.1 Flash']
  )
  assert.equal(defaultModel(delivery).name, 'GPT 6.3 Astra')

  const clone = getEvalCase('ten-second-clone')
  assert.ok(clone)
  assert.equal(hasModelChoice(clone), true)
  assert.deepEqual(
    modelTabs(clone).map((model) => model.name),
    ['GPT 6.3 Astra', 'Claude Sonnet 5.6', 'DeepSeek V4.1 Flash']
  )
  assert.equal(defaultModel(clone).name, 'GPT 6.3 Astra')
  assert.equal(clone.promptParagraphs.length, 3)

  const echo = getEvalCase('echo-field')
  assert.ok(echo)
  assert.equal(hasModelChoice(echo), true)
  assert.deepEqual(
    modelTabs(echo).map((model) => model.name),
    ['GPT 6.3 Astra', 'Claude Sonnet 5.6', 'DeepSeek V4.1 Flash']
  )
  assert.equal(defaultModel(echo).name, 'GPT 6.3 Astra')
  assert.equal(echo.kind, 'site')

  const golf = getEvalCase('reverse-mini-golf')
  assert.ok(golf)
  assert.equal(hasModelChoice(golf), true)
  assert.deepEqual(
    modelTabs(golf).map((model) => model.name),
    ['GPT 6.3 Astra', 'Claude Sonnet 5.6', 'DeepSeek V4.1 Flash']
  )
  assert.equal(defaultModel(golf).name, 'GPT 6.3 Astra')
  assert.equal(golf.promptParagraphs.length, 3)

  const obsidian = getEvalCase('obsidian')
  assert.ok(obsidian)
  assert.equal(hasModelChoice(obsidian), true)
  assert.deepEqual(
    modelTabs(obsidian).map((model) => model.name),
    ['GPT 6.3 Astra', 'Claude Sonnet 5.6', 'DeepSeek V4.1 Flash']
  )
  assert.equal(defaultModel(obsidian).name, 'GPT 6.3 Astra')
  assert.equal(obsidian.kind, 'site')
})

// test-quality: allow text-artifact - ModelEvalIndex is an Astro markup/style artifact whose collapsed details contract must stay out of layout and focus order
test('model evaluation hides collapsed case bodies until expanded', () => {
  const source = readFileSync(
    new URL('../src/components/games/ModelEvalIndex.astro', import.meta.url),
    'utf8'
  )
  assert.match(source, /<details\b[^>]*\bclass='eval-case'[^>]*\bopen=\{caseIndex === 0\}/)
  assert.match(source, /details:not\(\[open\]\)\s*>\s*\.eval-body\s*\{\s*display:\s*none;?\s*\}/)
})

test('prompts belong to cases and keep their paragraphs', () => {
  for (const item of evalCases) {
    const prompt = promptForCase(item.id)
    assert.equal(prompt, item.promptParagraphs)
    assert.equal(prompt.length, item.kind === 'site' ? 2 : 3)
    assert.ok(formatPrompt(prompt).includes(item.title))
    assert.equal(formatPrompt(prompt).split('\n\n').length, prompt.length)
    assert.equal('promptParagraphs' in item.models[0], false)
  }
  assert.ok(formatPrompt(promptForCase('reverse-mini-golf')).includes('AI 球手'))
  assert.ok(formatPrompt(promptForCase('ten-second-clone')).includes('十秒'))
  assert.ok(formatPrompt(promptForCase('echo-field')).includes('三步'))
  assert.ok(formatPrompt(promptForCase('obsidian')).includes('爆炸视图'))
  assert.equal(promptForCase('missing'), undefined)
})

test('subpath resources resolve under the deployment base without double slashes', () => {
  assert.equal(runtimeSrc('/games/runtime/a/index.html', '/loraSys'), '/loraSys/games/runtime/a/index.html')
  assert.equal(runtimeSrc('/games/runtime/a/index.html', '/loraSys/'), '/loraSys/games/runtime/a/index.html')
  assert.equal(runtimeSrc('/games/runtime/a/index.html', ''), '/games/runtime/a/index.html')
  assert.equal(runtimeSrc('games/runtime/a/index.html', '/'), '/games/runtime/a/index.html')
  const catalog = buildPlayerCatalog('/loraSys/', 'en-US', { includeWorks: true, includeEvals: false })
  assert.equal(Object.keys(catalog).length, 1)
  assert.ok(Object.values(catalog).every((target) => target.src.startsWith('/loraSys/games/runtime/')))
})

test('player state machine handles open, fullscreen fallback, load, error, retry, and close', () => {
  let state = initialPlayerState
  state = playerReducer(state, { type: 'loaded' })
  assert.equal(state.status, 'closed')

  state = playerReducer(state, { type: 'open', targetId: 'work:skybound-campaign' })
  assert.deepEqual([state.status, state.mode, state.attempt], ['loading', 'fullscreen', 1])
  state = playerReducer(state, { type: 'fullscreen-denied' })
  assert.equal(state.mode, 'viewport')
  state = playerReducer(state, { type: 'loaded' })
  assert.equal(state.status, 'ready')
  state = playerReducer(state, { type: 'retry' })
  assert.equal(state.status, 'ready')
  state = playerReducer(state, { type: 'close' })
  assert.deepEqual(state, initialPlayerState)

  state = playerReducer(state, {
    type: 'open',
    targetId: 'eval:reverse-mini-golf:claude-sonnet-5-6'
  })
  state = playerReducer(state, { type: 'failed', message: 'load-failed' })
  assert.equal(state.status, 'error')
  state = playerReducer(state, { type: 'retry' })
  assert.deepEqual([state.status, state.attempt, state.error], ['loading', 2, null])
  state = playerReducer(state, { type: 'failed' })
  assert.equal(state.status, 'error')
  state = playerReducer(state, { type: 'open', targetId: 'other' })
  assert.equal(state.targetId, 'eval:reverse-mini-golf:claude-sonnet-5-6')
  state = playerReducer(state, { type: 'close' })
  assert.equal(state.status, 'closed')
})

const flush = async () => {
  await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await Promise.resolve()
}

const createHarness = (options = {}) => {
  const calls = []
  let available = options.available ?? true
  let fullscreen = options.fullscreen ?? true
  let historyTarget = null
  let frameLoad = null
  let frameError = null
  const trigger = { focus: () => calls.push('trigger.focus') }
  const frame = {
    onLoad(handler) {
      frameLoad = handler
    },
    onError(handler) {
      frameError = handler
    },
    remove() {
      calls.push('frame.remove')
    }
  }
  const env = {
    resolveSrc: (target) => target.src,
    checkAvailability: async (url) => {
      calls.push(`check:${url}`)
      return available
    },
    mountFrame: (url) => {
      calls.push(`mount:${url}`)
      return frame
    },
    enterFullscreen: () => {
      calls.push('enterFullscreen')
      return Promise.resolve(fullscreen)
    },
    leaveFullscreen: async () => {
      calls.push('leaveFullscreen')
    },
    pushHistory: (targetId) => {
      calls.push(`pushHistory:${targetId}`)
      historyTarget = targetId
    },
    stepBackHistory: () => {
      calls.push('stepBackHistory')
      historyTarget = null
    },
    historyTargetId: () => historyTarget,
    getScrollY: () => 420,
    scrollToY: (y) => calls.push(`scrollTo:${y}`),
    getActiveElement: () => trigger,
    focusElement: (element) => calls.push(element === trigger ? 'focus:trigger' : 'focus:none'),
    onChange: (state) => calls.push(`state:${state.status}`),
    loadTimeoutMs: 100
  }
  const targets = {
    'work:a': { id: 'work:a', src: '/games/runtime/a/index.html', title: 'A', subtitle: 'Work' }
  }
  const controller = new PlayerController(env, targets)
  return {
    controller,
    calls,
    trigger,
    setAvailable: (value) => {
      available = value
    },
    fireLoad: () => frameLoad?.(),
    fireError: () => frameError?.()
  }
}

test('player loads only after open, requests fullscreen in the same gesture, and unloads on exit', async () => {
  const harness = createHarness()
  const { controller, calls } = harness
  assert.equal(calls.some((call) => call.startsWith('mount:')), false)
  assert.equal(calls.some((call) => call.startsWith('check:')), false)

  controller.open('work:a')
  assert.ok(calls.includes('enterFullscreen'))
  assert.ok(calls.indexOf('enterFullscreen') < calls.indexOf('check:/games/runtime/a/index.html'))
  assert.equal(controller.getState().status, 'loading')
  assert.ok(calls.includes('pushHistory:work:a'))

  await flush()
  assert.ok(calls.includes('mount:/games/runtime/a/index.html'))
  harness.fireLoad()
  assert.equal(controller.getState().status, 'ready')

  controller.handleFullscreenChange(false)
  assert.equal(controller.getState().status, 'closed')
  assert.ok(calls.includes('frame.remove'))
  assert.ok(calls.includes('stepBackHistory'))
  assert.ok(calls.includes('leaveFullscreen'))
  assert.ok(calls.includes('scrollTo:420'))
  assert.equal(calls.at(-1), 'focus:trigger')
})

test('player keeps a viewport fallback when fullscreen is denied and closes on escape', async () => {
  const harness = createHarness({ fullscreen: false })
  const { controller, calls } = harness
  controller.open('work:a')
  await flush()
  assert.equal(controller.getState().mode, 'viewport')
  harness.fireLoad()
  assert.equal(controller.getState().status, 'ready')

  controller.handleEscape()
  assert.equal(controller.getState().status, 'closed')
  assert.ok(calls.includes('frame.remove'))
  assert.ok(calls.includes('scrollTo:420'))
  assert.equal(calls.at(-1), 'focus:trigger')
})

test('player shows failure, retries the same target, and restores state on history back', async () => {
  const harness = createHarness({ available: false })
  const { controller, calls } = harness
  controller.open('work:a')
  await flush()
  assert.equal(controller.getState().status, 'error')
  assert.equal(calls.some((call) => call.startsWith('mount:')), false)

  harness.setAvailable(true)
  controller.retry()
  assert.equal(controller.getState().status, 'loading')
  await flush()
  assert.ok(calls.includes('mount:/games/runtime/a/index.html'))
  harness.fireLoad()
  assert.equal(controller.getState().status, 'ready')

  const before = calls.length
  controller.handleHistoryBack()
  assert.equal(controller.getState().status, 'closed')
  assert.equal(calls.slice(before).includes('stepBackHistory'), false)
  assert.ok(calls.slice(before).includes('frame.remove'))
  assert.ok(calls.slice(before).includes('scrollTo:420'))
  assert.equal(calls.at(-1), 'focus:trigger')

  controller.open('unknown')
  assert.equal(controller.getState().status, 'closed')
})

test('player ignores stale load callbacks after exit and removes failed frames on retry', async () => {
  const harness = createHarness()
  const { controller, calls } = harness
  controller.open('work:a')
  await flush()
  harness.fireError()
  assert.equal(controller.getState().status, 'error')
  controller.retry()
  assert.ok(calls.includes('frame.remove'))
  await flush()
  harness.fireLoad()
  assert.equal(controller.getState().status, 'ready')

  controller.close()
  harness.fireLoad()
  assert.equal(controller.getState().status, 'closed')
  assert.equal(calls.filter((call) => call === 'frame.remove').length, 2)
})

// test-quality: allow text-artifact - hosted game HTML artifacts must stay self-contained and free of local paths
test('hosted game runtimes stay local-only and keep declared provenance', () => {
  const runtimes = [
    ...gameWorks.map((work) => ({
      path: work.runtimePath,
      sha: work.source.sha256,
      verbatim: true
    })),
    ...evalCases.flatMap((item) =>
      item.models.map((model) => ({
        path: model.runtimePath,
        sha: model.source.sha256,
        verbatim:
          model.id === 'gpt-6-3-astra' ||
          (model.id === 'deepseek-v4-1-flash' && item.id !== 'obsidian'),
        packagedSingleFile: item.id === 'obsidian' && model.id === 'deepseek-v4-1-flash'
      }))
    )
  ]
  for (const runtime of runtimes) {
    const file = publicFile(runtime.path)
    const html = readFileSync(file, 'utf8')
    const sha = createHash('sha256').update(html).digest('hex')
    if (runtime.verbatim) assert.equal(sha, runtime.sha, runtime.path)
    else if (runtime.packagedSingleFile) {
      assert.notEqual(sha, runtime.sha, runtime.path)
      assert.match(html, /<script type="module">/, runtime.path)
      assert.doesNotMatch(html, /\/assets\//, runtime.path)
      assert.doesNotMatch(html, /location\.replace\(['"]\.\/dist\/index\.html['"]\)/, runtime.path)
    } else {
      assert.notEqual(sha, runtime.sha, runtime.path)
      assert.match(html, /\.\.\/\.\.\/\.\.\/(?:vendor\/three-r128\.min\.js|fonts\/)/, runtime.path)
    }
    assert.doesNotMatch(html, /<script\b[^>]*\bsrc=["']https?:/i, runtime.path)
    assert.doesNotMatch(html, /<link\b[^>]*\bhref=["']https?:/i, runtime.path)
    // Echo Field's storage guard explains file:// in a block comment; only live markup must stay path-free.
    const liveMarkup = html.replace(/\/\*[\s\S]*?\*\//g, '')
    assert.doesNotMatch(liveMarkup, /(?:file:\/\/|\/Users\/|127\.0\.0\.1|localhost:\d+)/, runtime.path)
  }
  assert.ok(existsSync(publicFile('/games/runtime/vendor/three-r128.min.js')))
  assert.ok(existsSync(publicFile('/games/runtime/fonts/zcool-kuaile.css')))
  assert.ok(existsSync(publicFile('/games/runtime/fonts/echo-noto-sans-sc.css')))
  assert.ok(existsSync(publicFile('/games/runtime/fonts/obsidian-noto-serif-sc.css')))
})
