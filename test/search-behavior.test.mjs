import assert from 'node:assert/strict'
import { test } from 'node:test'

import { resolvePaletteShortcut } from '../src/components/search/palette-shortcuts.ts'
import { mountSiteSearch } from '../src/components/search/search-mount.ts'

const baseContext = {
  editable: false,
  paletteOpen: false,
  otherDialogOpen: false,
  hasVisibleSearchInput: false
}

const keyEvent = (key, overrides = {}) => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  isComposing: false,
  defaultPrevented: false,
  ...overrides
})

test('slash opens the command palette from the page body', () => {
  assert.equal(resolvePaletteShortcut(keyEvent('/'), baseContext), 'toggle')
})

test('slash focuses a visible search input on the search page', () => {
  assert.equal(
    resolvePaletteShortcut(keyEvent('/'), { ...baseContext, hasVisibleSearchInput: true }),
    'focus-search'
  )
})

test('slash stays inert while typing or while a dialog is open', () => {
  assert.equal(resolvePaletteShortcut(keyEvent('/'), { ...baseContext, editable: true }), null)
  assert.equal(resolvePaletteShortcut(keyEvent('/'), { ...baseContext, paletteOpen: true }), null)
  assert.equal(resolvePaletteShortcut(keyEvent('/'), { ...baseContext, otherDialogOpen: true }), null)
})

test('modified slash does not steal browser shortcuts', () => {
  assert.equal(resolvePaletteShortcut(keyEvent('/', { metaKey: true }), baseContext), null)
  assert.equal(resolvePaletteShortcut(keyEvent('/', { ctrlKey: true }), baseContext), null)
  assert.equal(resolvePaletteShortcut(keyEvent('/', { altKey: true }), baseContext), null)
})

test('command K keeps toggling the palette and respects editable targets', () => {
  assert.equal(resolvePaletteShortcut(keyEvent('k', { metaKey: true }), baseContext), 'toggle')
  assert.equal(resolvePaletteShortcut(keyEvent('k', { ctrlKey: true }), baseContext), 'toggle')
  assert.equal(
    resolvePaletteShortcut(keyEvent('k', { metaKey: true }), { ...baseContext, editable: true }),
    null
  )
  assert.equal(
    resolvePaletteShortcut(keyEvent('k', { metaKey: true }), {
      ...baseContext,
      editable: true,
      paletteOpen: true
    }),
    'toggle'
  )
  assert.equal(
    resolvePaletteShortcut(keyEvent('k', { metaKey: true }), { ...baseContext, otherDialogOpen: true }),
    null
  )
})

test('search input mounts before the index finishes loading', async () => {
  const container = { input: null }
  class FakePagefindUI {
    constructor(options) {
      container.input = { placeholder: options.translations.placeholder }
      this.options = options
    }
    triggerFilters() {}
    triggerSearch() {}
    destroy() {}
  }
  let resolveIndex
  const indexPromise = new Promise((resolve) => {
    resolveIndex = resolve
  })
  let optionsCall = null
  const mounted = mountSiteSearch({
    PagefindUI: FakePagefindUI,
    options: { element: '#site-search', translations: { placeholder: '搜索文章与项目' } },
    baseUrl: '/loraSys/',
    loadIndex: () => indexPromise
  })

  assert.deepEqual(container.input, { placeholder: '搜索文章与项目' })
  assert.ok(mounted.ui instanceof FakePagefindUI)
  let ready = false
  const readyResult = mounted.ready.then((filters) => {
    ready = true
    return filters
  })
  await Promise.resolve()
  assert.equal(ready, false)

  resolveIndex({
    options: async (config) => {
      optionsCall = config
    },
    filters: async () => ({ 'search-kind': ['project'] })
  })
  assert.deepEqual(await readyResult, { 'search-kind': ['project'] })
  assert.deepEqual(optionsCall, { baseUrl: '/loraSys/' })
  assert.equal(ready, true)
})

test('search index failure rejects the ready promise for the error message', async () => {
  class FakePagefindUI {
    triggerFilters() {}
    triggerSearch() {}
    destroy() {}
  }
  const mounted = mountSiteSearch({
    PagefindUI: FakePagefindUI,
    options: { element: '#site-search' },
    baseUrl: '/loraSys/',
    loadIndex: () => Promise.reject(new Error('missing index'))
  })
  await assert.rejects(mounted.ready, /missing index/)
})
