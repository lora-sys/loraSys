import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

import { evalCases, gameWorks } from '../src/data/games.ts'
import { reviews } from '../src/data/benchmark.ts'
import { score, standings, weights } from '../src/lib/games/benchmark.ts'
import {
  buildEvalPage,
  buildWorkPage,
  indexEvalModelViews
} from '../src/lib/games/catalog.ts'
import { PlayerController } from '../src/lib/games/player-controller.ts'
import { initialPlayerState, playerReducer } from '../src/lib/games/player-state.ts'
import {
  playHref,
  readPlaySlug,
  targetForPlaySlug,
  withPlaySlug,
  withoutPlaySlug,
  workSlugForTarget
} from '../src/lib/games/play-link.ts'

const root = process.cwd()

const publicFile = (sitePath) => join(root, 'public', sitePath.replace(/^\//, ''))

const fixtureModel = (id, name) => ({
  id,
  name,
  runtimePath: `/games/runtime/evals/fixture/${id}/index.html`,
  screenshots: {
    desktop: `/images/games/fixture-${id}-desktop.webp`,
    mobile: `/images/games/fixture-${id}-mobile.webp`
  },
  shotStage: {
    'zh-CN': `${name} 画面`,
    'en-US': `${name} screenshot`
  },
  source: {
    sha256: '0'.repeat(64),
    hostingAdaptation: { 'zh-CN': 'fixture', 'en-US': 'fixture' }
  }
})

const fixtureCase = (id, models, kind = 'game') => ({
  id,
  kind,
  title: `夹具 ${id}`,
  titleEn: `Fixture ${id}`,
  summary: { 'zh-CN': `${id} 摘要`, 'en-US': `${id} summary` },
  promptParagraphs: ['第一段', '第二段'],
  models
})

test('benchmark scores only comparable runs and ranks equal displayed totals together', () => {
  assert.equal(score([4, 3, 2, 1, 0]), 62.5)
  assert.equal(score([0, 0, 0, 0, 0]), 0)
  const models = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id, name: id }))
  const cases = Array.from({ length: 10 }, (_, id) => ({ id: String(id), models }))
  const full = { grades: [4, 4, 4, 4, 4] }
  const samples = Object.fromEntries(cases.map(({ id }) => [id, {
    results: {
      a: id === '0' ? { grades: [3, 4, 4, 4, 4] } : full,
      b: id === '0' ? { grades: [4, 4, 4, 2, 4] } : full,
      c: { grades: [0, 0, 0, 0, 0] },
      d: id === '0' ? { excluded: { 'zh-CN': '设备不同', 'en-US': 'Different device' } } : full
    }
  }]))
  const rows = standings(cases, samples)
  assert.deepEqual(rows.map(row => row.total), [99.3, 99.3, 0, null, null])
  assert.deepEqual(rows.map(row => row.rank), [1, 1, 3, null, null])
  assert.equal(rows[3].points[0], null)
  assert.equal(rows[3].count, 9)
  assert.equal(rows[4].count, 0)
  assert.ok(rows[4].means.every(mean => mean === null))
})

test('recorded measurements match the hosted build, rubric and both languages', () => {
  for (const [caseId, review] of Object.entries(reviews)) {
    const item = evalCases.find(item => item.id === caseId)
    for (const [id, result] of Object.entries(review.results)) {
      const model = item.models.find(model => model.id === id)
      assert.ok(model)
      if ('excluded' in result) continue
      const actual = createHash('sha256').update(readFileSync(publicFile(model.runtimePath))).digest('hex')
      assert.equal(actual.slice(0, 12), result.version)
      assert.equal(result.grades.length, weights.length)
      assert.ok(result.grades.every(grade => Number.isInteger(grade) && grade >= 0 && grade <= 4))
      assert.equal(result.grades[3], 2 + Number(result.minTarget >= 24) + Number(result.maxTarget >= 44))
      assert.equal(result.grades[4], 2 + Number(result.loadMs <= 3000) + Number(result.loadMs <= 1500))
      for (const lang of ['zh-CN', 'en-US']) {
        assert.ok(review.task[lang].trim())
        assert.ok(result.observation[lang].trim())
      }
    }
  }
  const { cases } = buildEvalPage('/loraSys/', 'zh-CN')
  const rows = standings(cases, reviews)
  assert.equal(rows.filter(row => row.count === 5).length, 3)
  assert.deepEqual(rows.map(row => [row.name,row.total]), [
    ['GPT 6.3 Astra',98], ['DeepSeek V4.1 Flash',95.8], ['Claude Sonnet 5.6',94.3]
  ])
})

test('game works and eval cases use stable unique ids linked to existing artifacts', () => {
  const workIds = gameWorks.map((work) => work.id)
  assert.equal(new Set(workIds).size, workIds.length)
  assert.ok(gameWorks.find((work) => work.id === 'skybound-campaign'))
  assert.equal(
    gameWorks.find((work) => work.id === 'skybound-campaign')?.title,
    'SKYBOUND · 云海救援'
  )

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

  const workPage = buildWorkPage('/loraSys', 'zh-CN')
  const evalPage = buildEvalPage('/loraSys', 'zh-CN')
  const catalog = { ...workPage.catalog, ...evalPage.catalog }
  const modelViews = indexEvalModelViews(evalPage.cases)
  assert.ok(modelViews['overloaded-delivery']?.['claude-sonnet-5-6'])
  assert.equal(modelViews['overloaded-delivery']?.['missing'], undefined)
  assert.equal(Object.keys(catalog).length, workIds.length + models.length)
  assert.equal(workPage.works.length, workIds.length)
  assert.equal(evalPage.cases.length, evalCases.length)
  assert.equal(
    catalog['work:skybound-campaign']?.src.startsWith('/loraSys/games/runtime/'),
    true
  )
  assert.equal(
    catalog['eval:overloaded-delivery:gpt-6-3-astra']?.src,
    '/loraSys/games/runtime/evals/overloaded-delivery/gpt-6-3-astra/index.html'
  )
  for (const [id, target] of Object.entries(catalog)) {
    assert.equal(target.id, id)
    assert.ok(target.src.startsWith('/loraSys/games/runtime/'))
    assert.doesNotMatch(target.src, /(?:file:|127\.0\.0\.1|localhost|\/Users\/)/)
    assert.ok(existsSync(publicFile(target.src.replace('/loraSys', ''))), target.src)
  }
  for (const work of workPage.works) {
    assert.equal(work.targetId, `work:${work.id}`)
    assert.ok(work.desktop.startsWith('/loraSys/images/games/'))
    assert.ok(work.mobile.startsWith('/loraSys/images/games/'))
  }
  for (const item of evalPage.cases) {
    assert.equal(item.defaultModel, item.models[0])
    for (const model of item.models) {
      assert.equal(model.targetId, `eval:${item.id}:${model.id}`)
      assert.ok(model.desktop.startsWith('/loraSys/images/games/'))
      assert.ok(model.mobile.startsWith('/loraSys/images/games/'))
    }
  }

  const screenshots = [
    ...gameWorks.flatMap((work) => [work.screenshots.desktop, work.screenshots.mobile]),
    ...models.flatMap(({ model }) => [model.screenshots.desktop, model.screenshots.mobile])
  ]
  assert.equal(screenshots.length, 2 * (workIds.length + models.length))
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
  const { cases } = buildEvalPage('/loraSys', 'zh-CN')
  const byId = Object.fromEntries(cases.map((item) => [item.id, item]))
  const expected = ['GPT 6.3 Astra', 'Claude Sonnet 5.6', 'DeepSeek V4.1 Flash']
  for (const id of [
    'overloaded-delivery',
    'ten-second-clone',
    'echo-field',
    'reverse-mini-golf',
    'obsidian'
  ]) {
    const item = byId[id]
    assert.ok(item)
    assert.equal(item.multiple, true)
    assert.deepEqual(
      item.models.map((model) => model.name),
      expected
    )
    assert.equal(item.defaultModel.name, 'GPT 6.3 Astra')
  }
  assert.equal(byId['ten-second-clone'].promptParagraphs.length, 3)
  assert.equal(byId['echo-field'].kind, 'site')
  assert.equal(byId['reverse-mini-golf'].promptParagraphs.length, 3)
  assert.equal(byId['obsidian'].kind, 'site')
})

// test-quality: allow text-artifact - ModelEvalIndex is an Astro markup/style artifact whose collapsed details contract must stay out of layout and focus order
test('model evaluation hides collapsed case bodies until expanded', () => {
  const source = readFileSync(
    new URL('../src/components/games/ModelEvalIndex.astro', import.meta.url),
    'utf8'
  )
  assert.match(source, /<details\b[^>]*\bclass='eval-case'[^>]*\bopen=\{caseIndex === 0\}/)
  assert.match(source, /details:not\(\[open\]\)\s*>\s*\.eval-body\s*\{\s*display:\s*none;?\s*\}/)
  assert.match(source, /\{item\.multiple \? \(/)
  assert.match(source, /data-single-model=\{item\.id\}/)
  assert.match(source, /paragraphs\.join\('\\n\\n'\)/)
})

test('prompts belong to cases and keep their paragraphs', () => {
  const { cases } = buildEvalPage('/loraSys', 'zh-CN')
  for (const item of evalCases) {
    const view = cases.find((entry) => entry.id === item.id)
    assert.ok(view)
    assert.equal(view.promptParagraphs, item.promptParagraphs)
    assert.equal(view.promptParagraphs.length, item.kind === 'site' ? 2 : 3)
    const promptText = view.promptParagraphs.join('\n\n')
    assert.ok(promptText.includes(item.title))
    assert.equal(promptText.split('\n\n').length, view.promptParagraphs.length)
    assert.equal('promptParagraphs' in item.models[0], false)
  }
  const promptText = (id) =>
    evalCases.find((item) => item.id === id)?.promptParagraphs.join('\n\n') ?? ''
  assert.ok(promptText('reverse-mini-golf').includes('AI 球手'))
  assert.ok(promptText('ten-second-clone').includes('十秒'))
  assert.ok(promptText('echo-field').includes('三步'))
  assert.ok(promptText('obsidian').includes('爆炸视图'))
  assert.equal(promptText('missing'), '')
})

test('subpath resources resolve under the deployment base without double slashes', () => {
  const workPage = buildWorkPage('/loraSys/', 'en-US')
  assert.equal(workPage.works.length, gameWorks.length)
  const island = workPage.catalog['work:island-golf']
  assert.equal(island.src, '/loraSys/games/runtime/island-golf/index.html')
  assert.equal(island.title, 'Reverse Mini Golf · Nine Islands 2.0')
  assert.equal(workPage.works.find((work) => work.id === 'island-golf').title, island.title)
  assert.equal(gameWorks.find((work) => work.id === 'island-golf').source.sha256,
    'a3c7f8254237757c6cf8112c18d5bb71d383366a7b8053e80404b296c22eb335')
  assert.ok(
    Object.values(workPage.catalog).every((target) => target.src.startsWith('/loraSys/games/runtime/'))
  )
  assert.ok(workPage.works.every((work) => work.desktop.startsWith('/loraSys/images/games/')))
  assert.ok(workPage.works.every((work) => work.mobile.startsWith('/loraSys/images/games/')))
  assert.doesNotMatch(workPage.works[0].desktop, /\/\/images/)
  assert.doesNotMatch(Object.values(workPage.catalog)[0].src, /\/\/games/)

  const evalPage = buildEvalPage('/loraSys/', 'en-US')
  assert.equal(Object.keys(evalPage.catalog).length, 15)
  assert.equal(
    evalPage.catalog['eval:overloaded-delivery:gpt-6-3-astra']?.src,
    '/loraSys/games/runtime/evals/overloaded-delivery/gpt-6-3-astra/index.html'
  )
  assert.ok(
    Object.values(evalPage.catalog).every((target) => target.src.startsWith('/loraSys/games/runtime/'))
  )
  assert.ok(
    evalPage.cases.every((item) =>
      item.models.every((model) => model.desktop.startsWith('/loraSys/images/games/'))
    )
  )

  const rootWork = buildWorkPage('', 'zh-CN')
  assert.equal(rootWork.works[0].desktop, '/images/games/skybound-campaign-desktop.webp')
  assert.equal(rootWork.catalog['work:skybound-campaign']?.src, '/games/runtime/skybound-campaign/index.html')
  const rootEval = buildEvalPage('', 'zh-CN')
  assert.equal(
    rootEval.catalog['eval:obsidian:deepseek-v4-1-flash']?.src,
    '/games/runtime/evals/obsidian/deepseek-v4-1-flash/index.html'
  )
  const relative = fixtureCase('relative', [
    {
      ...fixtureModel('relative-model', 'Relative Model'),
      runtimePath: 'games/runtime/evals/relative/relative-model/index.html',
      screenshots: {
        desktop: 'images/games/relative-desktop.webp',
        mobile: 'images/games/relative-mobile.webp'
      }
    }
  ])
  const slashPage = buildEvalPage('/', 'zh-CN', [relative])
  assert.equal(
    slashPage.catalog['eval:relative:relative-model']?.src,
    '/games/runtime/evals/relative/relative-model/index.html'
  )
  assert.equal(slashPage.cases[0].models[0].desktop, '/images/games/relative-desktop.webp')
  assert.equal(slashPage.cases[0].models[0].mobile, '/images/games/relative-mobile.webp')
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
  const explicitTrigger = { focus: () => calls.push('explicit.focus') }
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
    focusElement: (element) =>
      calls.push(
        element === trigger
          ? 'focus:trigger'
          : element === explicitTrigger
            ? 'focus:explicit'
            : 'focus:none'
      ),
    onChange: (state) => calls.push(`state:${state.status}`),
    loadTimeoutMs: 100
  }
  const targets = options.targets ?? {
    'work:a': { id: 'work:a', src: '/games/runtime/a/index.html', title: 'A', subtitle: 'Work' }
  }
  const controller = new PlayerController(env, targets)
  return {
    controller,
    calls,
    trigger,
    explicitTrigger,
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

test('player restores focus to the clicked play link passed to open', () => {
  const harness = createHarness()
  const { controller, calls, explicitTrigger } = harness
  controller.open('work:a', explicitTrigger)
  assert.equal(calls.includes('enterFullscreen'), true)
  controller.close()
  assert.equal(calls.at(-1), 'focus:explicit')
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

test('player restores from a shared play link in viewport mode without pushing history', async () => {
  const harness = createHarness()
  const { controller, calls } = harness
  controller.restore('work:a')
  assert.equal(controller.getState().status, 'loading')
  assert.equal(controller.getState().mode, 'viewport')
  assert.equal(calls.includes('enterFullscreen'), false)
  assert.equal(calls.includes('pushHistory:work:a'), false)
  await flush()
  harness.fireLoad()
  assert.equal(controller.getState().status, 'ready')

  controller.handleEscape()
  assert.equal(controller.getState().status, 'closed')
  assert.equal(calls.includes('stepBackHistory'), false)
  assert.ok(calls.includes('frame.remove'))
  assert.ok(calls.includes('scrollTo:420'))
  assert.equal(calls.at(-1), 'focus:trigger')

  controller.restore('missing')
  assert.equal(controller.getState().status, 'closed')
})

test('play links preserve unrelated URL parts and resolve only registered work slugs', () => {
  const zh = buildWorkPage('/loraSys', 'zh-CN')
  const en = buildWorkPage('/loraSys', 'en-US')
  const slug = gameWorks[0].id
  const href = `https://example.test/loraSys/games?view=compact&play=old#play`

  assert.equal(readPlaySlug(href), 'old')
  assert.equal(
    withPlaySlug(href, slug),
    `/loraSys/games?view=compact&play=${slug}#play`
  )
  assert.equal(
    withoutPlaySlug(`https://example.test/loraSys/games?view=compact&play=${slug}#play`),
    '/loraSys/games?view=compact#play'
  )
  assert.equal(readPlaySlug('https://example.test/loraSys/games'), null)
  assert.equal(playHref('/loraSys/games', slug), `/loraSys/games?play=${slug}`)
  assert.equal(playHref('/loraSys/en/games', slug), `/loraSys/en/games?play=${slug}`)
  assert.equal(playHref('/games', slug), `/games?play=${slug}`)
  assert.equal(
    playHref('/loraSys/games?view=compact#top', slug),
    `/loraSys/games?view=compact&play=${slug}#top`
  )
  assert.equal(targetForPlaySlug(zh.catalog, slug), `work:${slug}`)
  assert.equal(targetForPlaySlug(en.catalog, slug), `work:${slug}`)
  assert.equal(targetForPlaySlug(zh.catalog, 'missing-work'), null)
  assert.equal(targetForPlaySlug(zh.catalog, 'https://example.com/game'), null)
  assert.equal(targetForPlaySlug(zh.catalog, '../skybound-campaign'), null)
  assert.equal(targetForPlaySlug(zh.catalog, null), null)
  assert.equal(workSlugForTarget(`work:${slug}`), slug)
  assert.equal(workSlugForTarget('eval:fixture:first-model'), null)
})

test('view builders handle a single-model fixture without leaking unrelated models', () => {
  const single = fixtureCase('single', [fixtureModel('only-model', 'Only Model')])
  const pair = fixtureCase(
    'pair',
    [fixtureModel('first-model', 'First Model'), fixtureModel('second-model', 'Second Model')],
    'site'
  )
  const zh = buildEvalPage('/loraSys', 'zh-CN', [single, pair])
  const en = buildEvalPage('/loraSys', 'en-US', [single, pair])

  const singleView = zh.cases.find((item) => item.id === 'single')
  assert.ok(singleView)
  assert.equal(singleView.multiple, false)
  assert.equal(singleView.models.length, 1)
  assert.equal(singleView.defaultModel.id, 'only-model')
  assert.equal(Object.keys(zh.catalog).length, 3)

  const views = indexEvalModelViews(zh.cases)
  assert.deepEqual(Object.keys(views.single), ['only-model'])
  assert.equal(views.single['unrelated-model'], undefined)
  assert.equal(views['missing-case'], undefined)
  assert.equal(views.pair['first-model'].targetId, 'eval:pair:first-model')
  assert.notEqual(views.pair['first-model'].desktop, views.pair['second-model'].desktop)
  assert.notEqual(views.pair['first-model'].mobile, views.pair['second-model'].mobile)
  assert.notEqual(views.pair['first-model'].alt, views.pair['second-model'].alt)
  assert.notEqual(views.pair['first-model'].targetId, views.pair['second-model'].targetId)

  const pairView = zh.cases.find((item) => item.id === 'pair')
  assert.ok(pairView)
  assert.equal(pairView.multiple, true)
  assert.equal(pairView.defaultModel.id, 'first-model')
  assert.equal(pairView.models[1].stage, 'Second Model 画面')

  const enPair = en.cases.find((item) => item.id === 'pair')
  assert.ok(enPair)
  assert.equal(enPair.title, 'Fixture pair')
  assert.equal(enPair.summary, 'pair summary')
  assert.equal(enPair.defaultModel.alt, 'Fixture pair · First Model page screenshot')
  assert.equal(en.catalog['eval:pair:first-model'].subtitle, 'Website evaluation build')
  assert.equal(zh.catalog['eval:pair:first-model'].subtitle, '网站评测版本')
  assert.equal(zh.catalog['eval:single:only-model'].title, '夹具 single · Only Model')
})

test('player releases the previous model target before opening another and ignores missing targets', async () => {
  const targets = {
    'eval:fixture:first-model': {
      id: 'eval:fixture:first-model',
      src: '/games/runtime/evals/fixture/first-model/index.html',
      title: 'Fixture · First Model',
      subtitle: '模型评测版本'
    },
    'eval:fixture:second-model': {
      id: 'eval:fixture:second-model',
      src: '/games/runtime/evals/fixture/second-model/index.html',
      title: 'Fixture · Second Model',
      subtitle: '模型评测版本'
    }
  }
  const harness = createHarness({ targets })
  const { controller, calls } = harness

  controller.open('eval:fixture:missing-model')
  assert.equal(controller.getState().status, 'closed')
  assert.equal(calls.some((call) => call.startsWith('mount:')), false)

  controller.open('eval:fixture:first-model')
  await flush()
  harness.fireLoad()
  assert.equal(controller.getState().status, 'ready')
  assert.equal(controller.getState().targetId, 'eval:fixture:first-model')
  assert.ok(calls.includes('mount:/games/runtime/evals/fixture/first-model/index.html'))

  const beforeClose = calls.length
  controller.close()
  assert.equal(controller.getState().status, 'closed')
  assert.ok(calls.slice(beforeClose).includes('frame.remove'))
  assert.ok(calls.slice(beforeClose).includes('scrollTo:420'))
  assert.equal(calls.at(-1), 'focus:trigger')

  controller.open('eval:fixture:second-model')
  await flush()
  harness.fireLoad()
  assert.equal(controller.getState().status, 'ready')
  assert.equal(controller.getState().targetId, 'eval:fixture:second-model')
  const secondMount = calls.indexOf('mount:/games/runtime/evals/fixture/second-model/index.html')
  assert.ok(secondMount > calls.indexOf('frame.remove'))
  assert.ok(secondMount >= 0)

  controller.close()
  harness.fireLoad()
  assert.equal(controller.getState().status, 'closed')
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
