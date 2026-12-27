import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  POSTCARD_NOTE_LIMIT,
  POSTCARD_STORAGE_KEY,
  addPostcardRecord,
  createPostcardRecord,
  developProgress,
  developVisuals,
  formatPostcardDate,
  parsePostcardCollection,
  periodForDate,
  postcardExportNote,
  postcardInitial,
  postcardPalettes,
  readCollection,
  removePostcardRecord,
  sanitizePostcardNote,
  savePostcardCollection,
  writeCollection
} from '../src/lib/experiences/postcard.ts'
import {
  TRACE_STORAGE_KEY,
  buildReceiptLines,
  clearTrace,
  createTraceState,
  getTraceStorage,
  hasReachedReadingThreshold,
  isArticlePath,
  markArticleRead,
  markTrackPlayed,
  normalizeTracePath,
  parseTrace,
  readTrace,
  recordPageView,
  statusWithStorageFailure,
  traceSummary,
  writeTrace
} from '../src/lib/experiences/visit-trace.ts'
import {
  clampSplit,
  layerTransform,
  readCssTokens,
  tonearmAngleAt,
  tonearmTip,
  turntableGeometry,
  xrayLayers,
  xrayMarkers
} from '../src/lib/experiences/xray.ts'
import {
  applyCompanyAction,
  companyNextAction,
  createCompanyState,
  createEmergenceState,
  createGlassboxState,
  createTarotState,
  createZhihuState,
  drawTarot,
  experimentMeta,
  flipTarot,
  glassboxSteps,
  isZhihuSolved,
  placeZhihuClue,
  removeZhihuClue,
  selectGlassboxStep,
  setTarotSimplified,
  shuffleTarot,
  stepGlassbox,
  summarizeEmergence,
  tarotCardAt,
  tarotDeck,
  voteEmergence,
  zhihuCorrectOrder
} from '../src/lib/experiences/lab-experiments.ts'
import {
  ATMO_STORAGE_KEY,
  atmosphereVars,
  createAtmoState,
  parseAtmosphere,
  phaseForDate,
  readAtmosphere,
  resolveAtmosphere,
  writeAtmosphere
} from '../src/lib/experiences/atmosphere.ts'
import {
  buildRewindPeriods,
  knobAngle,
  monthLabel,
  monthOf,
  stepRewindIndex
} from '../src/lib/experiences/rewind.ts'

const memoryStorage = () => {
  const map = new Map()
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key)
  }
}

const brokenStorage = {
  getItem: () => {
    throw new Error('blocked')
  },
  setItem: () => {
    throw new Error('blocked')
  },
  removeItem: () => {
    throw new Error('blocked')
  }
}

test('postcard period boundaries follow local hours', () => {
  const at = (hour) => new Date(2026, 11, 27, hour, 0, 0)
  assert.equal(periodForDate(at(4)), 'night')
  assert.equal(periodForDate(at(5)), 'morning')
  assert.equal(periodForDate(at(10)), 'morning')
  assert.equal(periodForDate(at(11)), 'noon')
  assert.equal(periodForDate(at(14)), 'noon')
  assert.equal(periodForDate(at(15)), 'dusk')
  assert.equal(periodForDate(at(18)), 'dusk')
  assert.equal(periodForDate(at(19)), 'night')
})

test('postcard develop progress maps the 25-minute clock and only finishes at zero', () => {
  assert.equal(developProgress(1500), 0)
  assert.equal(developProgress(750), 0.5)
  assert.equal(developProgress(0), 1)
  assert.equal(developProgress(-10), 1)
  assert.equal(developProgress(Number.NaN), 0)
  const early = developVisuals(0.1)
  const late = developVisuals(0.9)
  assert.ok(late.wash > early.wash)
  assert.ok(late.detail > early.detail)
  assert.ok(late.pencil < early.pencil)
  assert.equal(developVisuals(0.99).postmark, false)
  assert.equal(developVisuals(1).postmark, true)
  assert.equal(developVisuals(0.5, true).boatX, 501)
  assert.notEqual(developVisuals(0.5, false).boatX, 501)
})

test('postcard palettes change the scene by start period', () => {
  assert.notEqual(postcardPalettes.morning['--pc-sun'], postcardPalettes.night['--pc-sun'])
  assert.notEqual(postcardPalettes.dusk['--pc-sea-2'], postcardPalettes.noon['--pc-sea-2'])
  for (const palette of Object.values(postcardPalettes)) {
    assert.ok(palette['--pc-frame'])
    assert.ok(palette['--pc-sky-1'])
  }
})

test('postcard notes and collection survive storage round trips and reject bad data', () => {
  assert.equal(sanitizePostcardNote('  hello\n\tworld  '), 'hello world')
  assert.equal(sanitizePostcardNote('x'.repeat(120)).length, 60)
  assert.deepEqual(parsePostcardCollection('not json'), [])
  assert.deepEqual(parsePostcardCollection(JSON.stringify([{ id: 1 }])), [])
  const storage = memoryStorage()
  const record = createPostcardRecord('dusk', '2026-12-27', '  等渡轮  ', new Date(2026, 11, 27, 12))
  assert.equal(record.note, '等渡轮')
  let items = addPostcardRecord([], record)
  assert.equal(writeCollection(storage, items), true)
  const loaded = readCollection(storage)
  assert.equal(loaded.ok, true)
  assert.equal(loaded.items.length, 1)
  assert.equal(loaded.items[0].period, 'dusk')
  assert.equal(loaded.items[0].note, '等渡轮')
  items = removePostcardRecord(items, record.id)
  assert.equal(items.length, 0)
  assert.equal(writeCollection(brokenStorage, [record]), false)
  assert.equal(readCollection(null).ok, false)
  assert.equal(formatPostcardDate(new Date(2026, 0, 5)), '2026-01-05')
  assert.ok(storage.getItem(POSTCARD_STORAGE_KEY) !== undefined)
})

test('visit trace keeps only clean paths and excludes search and contact', () => {
  assert.equal(normalizeTracePath('/work?q=secret#top'), '/work')
  assert.equal(normalizeTracePath('/blog/foo/'), '/blog/foo')
  assert.equal(normalizeTracePath('/search?q=private'), null)
  assert.equal(normalizeTracePath('/search'), null)
  assert.equal(normalizeTracePath('/contact'), null)
  assert.equal(normalizeTracePath('https://example.com/x'), null)
})

test('visit trace aggregates pages per tab and separates reading from playback', () => {
  let state = createTraceState(1000)
  state = recordPageView(state, '/now?secret=1', '近况')
  state = recordPageView(state, '/now', '近况')
  state = recordPageView(state, '/work', '作品')
  state = recordPageView(state, '/search?q=hidden', '搜索')
  assert.deepEqual(traceSummary(state), {
    pageViews: 3,
    distinctPages: 2,
    articlesRead: 0,
    tracksPlayed: 0
  })
  assert.equal(isArticlePath('/blog/agent-review-evidence-independent-history'), true)
  assert.equal(isArticlePath('/en/writing/agent-review-evidence-independent-history-en'), true)
  assert.equal(isArticlePath('/writing/2'), false)
  state = markArticleRead(state, '/work')
  assert.equal(state.articlesRead.length, 0)
  state = markArticleRead(state, '/blog/some-note')
  state = markArticleRead(state, '/blog/some-note')
  state = markTrackPlayed(state, 'Alone Again (Naturally)')
  state = markTrackPlayed(state, 'Alone Again (Naturally)')
  assert.deepEqual(traceSummary(state), {
    pageViews: 3,
    distinctPages: 2,
    articlesRead: 1,
    tracksPlayed: 1
  })
  const zh = buildReceiptLines(state, 'zh-CN')
  const values = Object.fromEntries(zh.map((line) => [line.label, line.value]))
  assert.match(values['浏览页面'], /3 次 \/ 2 页/)
  assert.match(values['读完文章'], /1 篇/)
  assert.match(values['实际播放音乐'], /1 首/)
  const empty = buildReceiptLines(createTraceState(), 'zh-CN')
  const emptyValues = Object.fromEntries(empty.map((line) => [line.label, line.value]))
  assert.match(emptyValues['读完文章'], /0 篇/)
  assert.match(emptyValues['实际播放音乐'], /0 首/)
})

test('visit trace storage failures are reported and data round trips', () => {
  const storage = memoryStorage()
  let state = recordPageView(createTraceState(), '/lab', '实验室')
  assert.equal(writeTrace(storage, state), true)
  const loaded = readTrace(storage)
  assert.equal(loaded.ok, true)
  assert.equal(loaded.state.pages[0].path, '/lab')
  assert.equal(parseTrace('{bad'), null)
  assert.equal(readTrace(brokenStorage).ok, false)
  assert.equal(writeTrace(null, state), false)
  assert.equal(clearTrace(brokenStorage), false)
  assert.equal(clearTrace(storage), true)
  assert.equal(storage.getItem(TRACE_STORAGE_KEY), null)
  assert.equal(getTraceStorage(undefined), null)
})

test('xray layer split, tonearm geometry, markers and tokens stay grounded', () => {
  assert.equal(clampSplit(-5), 0)
  assert.equal(clampSplit(150), 100)
  assert.equal(clampSplit(Number.NaN), 0)
  assert.deepEqual(layerTransform(2, 0), { x: 0, y: 0, rotate: 0 })
  const bg = layerTransform(0, 100)
  const fg = layerTransform(xrayLayers.length - 1, 100)
  assert.ok(bg.x < 0 && fg.x > 0)
  assert.equal(xrayLayers.length, 5)
  const rest = tonearmTip(0)
  assert.ok(Math.abs(rest.x - turntableGeometry.restPoint.x) < 0.02)
  assert.ok(Math.abs(rest.z - turntableGeometry.restPoint.z) < 0.02)
  const play = tonearmTip(1)
  const distance = Math.hypot(
    play.x - turntableGeometry.discRest.x,
    play.z - turntableGeometry.discRest.z
  )
  assert.ok(distance < turntableGeometry.discRadius)
  assert.ok(tonearmAngleAt(1) < tonearmAngleAt(0))
  assert.equal(xrayMarkers.length, 2)
  assert.deepEqual(xrayMarkers[0].iconAnchor, [24, 60])
  const tokens = readCssTokens(
    { getPropertyValue: (name) => (name === '--type-body' ? ' 1rem ' : '') },
    ['--type-body', '--missing']
  )
  assert.deepEqual(tokens, { '--type-body': '1rem', '--missing': '' })
})

test('emergence voting toggles stances and summarizes disagreements', () => {
  let state = createEmergenceState()
  state = voteEmergence(state, 'claim-evidence', 'agree')
  state = voteEmergence(state, 'claim-vote', 'disagree')
  state = voteEmergence(state, 'claim-gap', 'missing')
  state = voteEmergence(state, 'unknown', 'agree')
  assert.deepEqual(summarizeEmergence(state), { total: 3, agree: 1, disagree: 1, missing: 1 })
  state = voteEmergence(state, 'claim-vote', 'disagree')
  assert.equal(summarizeEmergence(state).total, 2)
  state = voteEmergence(state, 'claim-vote', 'agree')
  assert.equal(summarizeEmergence(state).agree, 2)
})

test('glassbox timeline steps stay in range', () => {
  let state = createGlassboxState()
  assert.equal(state.index, 0)
  state = stepGlassbox(state, -1)
  assert.equal(state.index, 0)
  state = stepGlassbox(state, 99)
  assert.equal(state.index, glassboxSteps.length - 1)
  state = selectGlassboxStep(2)
  assert.equal(state.index, 2)
  assert.equal(selectGlassboxStep(99).index, glassboxSteps.length - 1)
})

test('company workflow only advances generate to review to revise', () => {
  let state = createCompanyState()
  assert.equal(companyNextAction(state.stage), 'generate')
  state = applyCompanyAction(state, 'review')
  assert.equal(state.stage, 'empty')
  state = applyCompanyAction(state, 'generate')
  assert.equal(state.stage, 'draft')
  assert.equal(state.version, 1)
  state = applyCompanyAction(state, 'revise')
  assert.equal(state.stage, 'draft')
  state = applyCompanyAction(state, 'review')
  assert.equal(state.stage, 'reviewed')
  state = applyCompanyAction(state, 'revise')
  assert.equal(state.stage, 'revised')
  assert.equal(state.version, 2)
  assert.equal(companyNextAction(state.stage), null)
  assert.equal(state.log.length, 3)
})

test('tarot shuffle is deterministic, draw and flip work, simplified is independent', () => {
  const initial = createTarotState()
  assert.equal(initial.order.length, tarotDeck.length)
  const shuffled = shuffleTarot(initial, 42)
  const again = shuffleTarot(initial, 42)
  assert.deepEqual(shuffled.order, again.order)
  assert.deepEqual([...shuffled.order].sort(), [...initial.order].sort())
  let state = drawTarot(shuffled)
  assert.equal(state.drawn, 1)
  assert.equal(state.flipped[0], true)
  state = flipTarot(state, 0)
  assert.equal(state.flipped[0], false)
  assert.equal(flipTarot(state, 3).flipped[3], false)
  assert.equal(tarotCardAt(state, 0)?.id, state.order[0])
  assert.equal(setTarotSimplified(state, true).simplified, true)
  let full = createTarotState()
  for (let i = 0; i < tarotDeck.length + 2; i++) full = drawTarot(full)
  assert.equal(full.drawn, tarotDeck.length)
})

test('zhihu clues restore only in the real workflow order', () => {
  let wrong = createZhihuState()
  for (const id of [...zhihuCorrectOrder].reverse()) wrong = placeZhihuClue(wrong, id)
  assert.equal(wrong.placed.length, zhihuCorrectOrder.length)
  assert.equal(isZhihuSolved(wrong), false)
  let state = createZhihuState()
  for (const id of zhihuCorrectOrder) state = placeZhihuClue(state, id)
  assert.equal(isZhihuSolved(state), true)
  state = removeZhihuClue(state, zhihuCorrectOrder[2])
  assert.equal(isZhihuSolved(state), false)
  state = placeZhihuClue(state, zhihuCorrectOrder[2])
  assert.equal(isZhihuSolved(state), false)
  state = createZhihuState()
  for (const id of zhihuCorrectOrder) state = placeZhihuClue(state, id)
  state = placeZhihuClue(state, 'missing')
  assert.equal(state.placed.length, zhihuCorrectOrder.length)
})

test('atmosphere resolves local phases, manual override, off, and dark softening', () => {
  const at = (hour) => new Date(2026, 11, 27, hour, 0, 0)
  assert.equal(phaseForDate(at(6)), 'morning')
  assert.equal(phaseForDate(at(12)), 'noon')
  assert.equal(phaseForDate(at(17)), 'dusk')
  assert.equal(phaseForDate(at(23)), 'night')
  const state = createAtmoState(at(17))
  assert.equal(resolveAtmosphere(state, at(17)).phase, 'dusk')
  assert.equal(resolveAtmosphere({ ...state, mode: 'manual', manualPhase: 'noon' }, at(17)).phase, 'noon')
  assert.equal(resolveAtmosphere({ ...state, mode: 'off' }, at(17)).active, false)
  const light = atmosphereVars('dusk', false, false)
  const dark = atmosphereVars('dusk', true, false)
  assert.ok(Number(dark['--atmo-light-o']) < Number(light['--atmo-light-o']))
  assert.equal(light['--atmo-rain-o'], '0')
  assert.ok(Number(atmosphereVars('dusk', false, true)['--atmo-rain-o']) > 0)
  const parsed = parseAtmosphere(JSON.stringify({ mode: 'manual', manualPhase: 'night', rain: true }), at(9))
  assert.deepEqual(parsed, { mode: 'manual', manualPhase: 'night', rain: true })
  assert.equal(parseAtmosphere('oops', at(9)).mode, 'auto')
  const storage = memoryStorage()
  assert.equal(writeAtmosphere(storage, parsed), true)
  assert.equal(readAtmosphere(storage).state.rain, true)
  assert.equal(readAtmosphere(brokenStorage).ok, false)
  assert.ok(storage.getItem(ATMO_STORAGE_KEY))
})

test('visit trace strips encoded separators and rejects encoded sensitive paths', () => {
  assert.equal(normalizeTracePath('/search%3Fq=secret'), null)
  assert.equal(normalizeTracePath('/contact%23phone'), null)
  assert.equal(normalizeTracePath('/work%3Fq=secret%23frag'), '/work')
  assert.equal(normalizeTracePath('/blog/some-note%3Futm=1'), '/blog/some-note')
  assert.equal(normalizeTracePath('/bad%E0%A4%A'), null)
})

test('visit trace decodes double-encoded separators before stripping', () => {
  assert.equal(normalizeTracePath('/search%253Fq=secret'), null)
  assert.equal(normalizeTracePath('/contact%2523phone'), null)
  assert.equal(normalizeTracePath('/work%25253Fq=secret'), '/work')
  assert.equal(normalizeTracePath('/blog/some-note%2523frag'), '/blog/some-note')
  assert.equal(normalizeTracePath('/search%2525253Fq=secret'), null)
  assert.equal(normalizeTracePath('/work%2525252525252525253Fq=secret'), null)
})

test('reading progress starts only at the 60 percent threshold', () => {
  assert.equal(hasReachedReadingThreshold(0, 3000, 1000), false)
  assert.equal(hasReachedReadingThreshold(1199, 3000, 1000), false)
  assert.equal(hasReachedReadingThreshold(1200, 3000, 1000), true)
  assert.equal(hasReachedReadingThreshold(0, 800, 900), true)
})

test('storage failure status stays visible and is not overwritten', () => {
  assert.equal(statusWithStorageFailure('已保存', true, '存储不可用'), '已保存')
  assert.equal(statusWithStorageFailure('已保存', false, '存储不可用'), '已保存 · 存储不可用')
  assert.equal(statusWithStorageFailure('存储不可用', false, '存储不可用'), '存储不可用')
  assert.equal(statusWithStorageFailure('', false, '存储不可用'), '存储不可用')
})

test('postcard collection write failure keeps previous items', () => {
  const previous = [createPostcardRecord('dusk', '2026-12-27', '旧明信片')]
  const next = [createPostcardRecord('night', '2026-12-27', '新明信片'), ...previous]
  const failed = savePostcardCollection(brokenStorage, previous, next)
  assert.equal(failed.ok, false)
  assert.deepEqual(failed.items, previous)
  const noStorage = savePostcardCollection(null, previous, next)
  assert.equal(noStorage.ok, false)
  assert.deepEqual(noStorage.items, previous)
  const ok = savePostcardCollection(memoryStorage(), previous, next)
  assert.equal(ok.ok, true)
  assert.deepEqual(ok.items, next)
})

test('postcard export keeps a full 60-character note', () => {
  const note = '渡'.repeat(60)
  assert.equal(postcardExportNote(note), note)
  assert.equal(postcardExportNote(note).length, POSTCARD_NOTE_LIMIT)
  assert.equal(postcardExportNote(`${note}超出`).length, POSTCARD_NOTE_LIMIT)
})

test('postcard client initial picks local date and period from the runtime date', () => {
  assert.deepEqual(postcardInitial(new Date(2026, 11, 27, 18, 30)), {
    period: 'dusk',
    date: '2026-12-27'
  })
  assert.deepEqual(postcardInitial(new Date(2026, 0, 5, 8, 0)), {
    period: 'morning',
    date: '2026-01-05'
  })
})

test('english lab source link points to the english work route', () => {
  assert.equal(experimentMeta.glassbox.sourceHref['zh-CN'], '/work#Glassbox-Agent-Harness')
  assert.equal(experimentMeta.glassbox.sourceHref['en-US'], '/en/work#Glassbox-Agent-Harness')
})

test('rewind periods come only from real dated records and state gaps', () => {
  const periods = buildRewindPeriods({
    locale: 'zh-CN',
    timeline: [
      {
        date: '2026-12-22',
        title: { 'zh-CN': '完成站点清理', 'en-US': 'Site cleanup' },
        description: { 'zh-CN': '说明', 'en-US': 'Detail' },
        links: []
      }
    ],
    articles: [
      { id: 'post-a', title: 'Post A', date: '2026-09-18', language: 'zh-CN' }
    ],
    projects: [
      {
        repository: 'Glassbox-Agent-Harness',
        title: 'Glassbox',
        pushedAt: '2026-12-21T08:00:00Z',
        url: 'https://github.com/lora-sys/Glassbox-Agent-Harness'
      },
      {
        repository: 'bad',
        title: 'Bad date',
        pushedAt: 'not-a-date',
        url: 'https://example.com'
      }
    ]
  })
  assert.deepEqual(
    periods.map((period) => period.month),
    ['2026-12', '2026-09']
  )
  const december = periods[0]
  assert.equal(december.timeline.length, 1)
  assert.equal(december.projects.length, 1)
  assert.equal(december.projects[0].href, '/work')
  assert.equal(december.projects[0].href.includes('#'), false)
  assert.equal(december.projects[0].href.includes(december.projects[0].repository), false)
  assert.equal(december.articles.length, 0)
  assert.equal(december.total, 2)
  assert.deepEqual(
    december.gaps.map((gap) => gap.kind),
    ['articles']
  )
  const september = periods[1]
  assert.equal(september.articles[0].href, '/blog/post-a')
  assert.deepEqual(
    september.gaps.map((gap) => gap.kind),
    ['timeline', 'projects']
  )
  assert.equal(monthOf('2026-13-01'), null)
  assert.equal(stepRewindIndex(0, 1, 3), 1)
  assert.equal(stepRewindIndex(2, 1, 3), 2)
  assert.equal(stepRewindIndex(0, -1, 3), 0)
  assert.ok(knobAngle(0, 3) > knobAngle(2, 3))
  assert.equal(knobAngle(0, 1), 0)
  assert.equal(monthLabel('2026-12', 'zh-CN').includes('2026'), true)
})

test('rewind project links use the localized work page without fake fragments', () => {
  const input = {
    timeline: [],
    articles: [],
    projects: [
      {
        repository: 'Glassbox-Agent-Harness',
        title: 'Glassbox',
        pushedAt: '2026-12-21T08:00:00Z',
        url: 'https://github.com/lora-sys/Glassbox-Agent-Harness'
      }
    ]
  }
  const zh = buildRewindPeriods({ ...input, locale: 'zh-CN' })
  const en = buildRewindPeriods({ ...input, locale: 'en-US' })
  assert.equal(zh[0].projects[0].href, '/work')
  assert.equal(en[0].projects[0].href, '/en/work')
  for (const href of [zh[0].projects[0].href, en[0].projects[0].href]) {
    assert.equal(href.includes('#'), false)
    assert.equal(href.includes('Glassbox-Agent-Harness'), false)
  }
})
