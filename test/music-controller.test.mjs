import assert from 'node:assert/strict'
import { test } from 'node:test'

import { musicTracks } from '../src/data/music.ts'
import {
  createSpotifyEmbedAuthority,
  initMusicPlayer
} from '../src/lib/music-player-controller.ts'

class FakeElement {
  constructor() {
    this.dataset = {}
    this.attributes = {}
    this.style = {
      vars: {},
      setProperty(name, value) {
        this.vars[name] = value
      },
      getPropertyValue(name) {
        return this.vars[name] ?? ''
      },
      removeProperty(name) {
        delete this.vars[name]
      }
    }
    this.listeners = new Map()
    this.children = new Map()
    this.textContent = ''
    this.title = ''
    this.href = ''
    this.src = ''
    this.alt = ''
    this.tabIndex = 0
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value)
  }
  getAttribute(name) {
    return this.attributes[name]
  }
  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, [])
    this.listeners.get(type).push(handler)
  }
  dispatch(type, event = {}) {
    for (const handler of this.listeners.get(type) ?? []) handler(event)
  }
  querySelector(selector) {
    return this.children.get(selector) ?? null
  }
  querySelectorAll(selector) {
    return this.children.get(selector) ?? []
  }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))
const trackUri = (href) => `spotify:track:${href.match(/track\/([^/?#]+)/)[1]}`

function createDom({ includeIframe = true } = {}) {
  const root = new FakeElement()
  const host = new FakeElement()
  const mount = new FakeElement()
  const iframe = new FakeElement()
  host.children.set('[data-player-mount]', mount)
  if (includeIframe) host.children.set('iframe', iframe)
  const toggleIcon = new FakeElement()
  const iconPath = new FakeElement()
  toggleIcon.children.set('path', iconPath)
  const switcher = new FakeElement()
  const switchButtons = [new FakeElement(), new FakeElement(), new FakeElement()]
  switcher.children.set('button', switchButtons)
  const elements = {
    host,
    mount,
    iframe,
    toggleIcon,
    iconPath,
    switchButtons,
    link: new FakeElement(),
    posterLabel: new FakeElement(),
    scene: new FakeElement(),
    hit: new FakeElement(),
    toggle: new FakeElement(),
    prev: new FakeElement(),
    next: new FakeElement(),
    embedToggle: new FakeElement(),
    status: new FakeElement(),
    feedback: new FakeElement()
  }
  root.dataset.tracks = JSON.stringify(
    musicTracks.map(({ description, ...track }) => ({ ...track, description: description[0] }))
  )
  for (const [selector, element] of [
    ['[data-player-host]', host],
    ['[data-track-link]', elements.link],
    ['[data-poster-label]', elements.posterLabel],
    ['[data-turntable-scene]', elements.scene],
    ['[data-turntable-hit]', elements.hit],
    ['[data-music-toggle]', elements.toggle],
    ['[data-music-toggle-icon]', toggleIcon],
    ['[data-music-prev]', elements.prev],
    ['[data-music-next]', elements.next],
    ['[data-embed-toggle]', elements.embedToggle],
    ['[data-music-status]', elements.status],
    ['[data-turntable-feedback]', elements.feedback],
    ['.track-switcher', switcher]
  ]) {
    root.children.set(selector, element)
  }
  const windowListeners = {}
  globalThis.matchMedia = (query) => ({
    matches: query.includes('max-width: 768px'),
    addEventListener() {}
  })
  globalThis.window = {
    addEventListener(type, handler) {
      windowListeners[type] = handler
    },
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    matchMedia: globalThis.matchMedia
  }
  return { root, windowListeners, ...elements }
}

test('Spotify embed authority forwards only play, resume, pause, loadUri and destroy', async () => {
  const calls = []
  const listeners = {}
  const controller = {
    loadUri: (uri) => calls.push(['loadUri', uri]),
    play: () => calls.push(['play']),
    pause: () => calls.push(['pause']),
    resume: () => calls.push(['resume']),
    destroy: () => calls.push(['destroy']),
    addListener: (event, callback) => {
      listeners[event] = callback
      if (event === 'ready') callback()
    }
  }
  const mount = new FakeElement()
  globalThis.window = {
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    SpotifyIframeApi: {
      createController: (target, options, callback) => {
        calls.push(['create', target, options])
        callback(controller)
      }
    }
  }
  const updates = []
  const bridge = await createSpotifyEmbedAuthority(mount, 'spotify:track:initial', {
    onPlaybackUpdate: (event) => updates.push(event)
  })
  const createCall = calls.find(([name]) => name === 'create')
  assert.equal(createCall[1], mount)
  assert.deepEqual(createCall[2], {
    uri: 'spotify:track:initial',
    width: '100%',
    height: 152,
    theme: 'dark'
  })
  assert.deepEqual(Object.keys(bridge).sort(), ['command', 'destroy', 'loadUri'])
  bridge.command('play')
  bridge.command('resume')
  bridge.command('pause')
  bridge.command('seek')
  bridge.loadUri('spotify:track:next')
  listeners.playback_update({ data: { isPaused: false } })
  bridge.destroy()
  assert.deepEqual(calls.slice(-5), [
    ['play'],
    ['resume'],
    ['pause'],
    ['loadUri', 'spotify:track:next'],
    ['destroy']
  ])
  assert.equal(updates.length, 1)
})

test('music player drives one authority from playback_update and switches tracks with autoplay', async () => {
  const dom = createDom()
  const bridgeCalls = []
  let factoryArgs
  let onPlaybackUpdate
  const bridge = {
    command: (name) => bridgeCalls.push(['command', name]),
    loadUri: (uri) => bridgeCalls.push(['loadUri', uri]),
    destroy: () => bridgeCalls.push(['destroy'])
  }
  initMusicPlayer(dom.root, (mount, uri, options) => {
    factoryArgs = { mount, uri }
    onPlaybackUpdate = options.onPlaybackUpdate
    return Promise.resolve(bridge)
  })

  assert.equal(dom.root.dataset.playing, 'false')
  assert.equal(dom.root.dataset.expanded, 'false')
  assert.equal(dom.link.href, musicTracks[0].sourceHref)
  assert.equal(dom.posterLabel.src, musicTracks[0].image)
  assert.equal(dom.iconPath.getAttribute('d'), 'M8 5.5L19 12L8 18.5Z')
  assert.equal(dom.hit.getAttribute('aria-label'), 'Play turntable')
  assert.equal(dom.hit.title, 'Play turntable')
  assert.equal(dom.toggle.getAttribute('aria-label'), 'Play music')
  assert.equal(dom.toggle.title, 'Play music')

  dom.toggle.dispatch('click')
  assert.equal(dom.root.dataset.playing, 'false')
  assert.equal(dom.status.textContent, 'Preparing player…')
  await tick()
  assert.equal(factoryArgs.mount, dom.mount)
  assert.equal(factoryArgs.uri, trackUri(musicTracks[0].embedHref))
  assert.deepEqual(bridgeCalls, [['command', 'play']])

  onPlaybackUpdate({ data: { isPaused: false, isBuffering: false, duration: 100, position: 10 } })
  assert.equal(dom.root.style.getPropertyValue('--vinyl-phase'), '0.010')
  assert.equal(dom.root.style.getPropertyValue('--vinyl-progress'), '0.1000')
  assert.equal(dom.root.dataset.playing, 'true')
  assert.equal(dom.status.textContent, 'Now spinning')
  assert.equal(dom.iconPath.getAttribute('d'), 'M9 5.5a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-3 0V7A1.5 1.5 0 0 1 9 5.5Zm6 0a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-3 0V7A1.5 1.5 0 0 1 15 5.5Z')
  assert.equal(dom.hit.getAttribute('aria-label'), 'Pause turntable')
  assert.equal(dom.hit.title, 'Pause turntable')
  assert.equal(dom.toggle.getAttribute('aria-label'), 'Pause music')
  assert.equal(dom.toggle.title, 'Pause music')

  dom.embedToggle.dispatch('click')
  assert.equal(dom.root.dataset.expanded, 'true')
  assert.equal(dom.host.dataset.expanded, 'true')
  assert.equal(dom.embedToggle.getAttribute('aria-expanded'), 'true')
  assert.equal(dom.iframe.title, `Spotify · ${musicTracks[0].name}`)

  dom.next.dispatch('click')
  assert.equal(dom.root.style.getPropertyValue('--vinyl-phase'), '0')
  await tick()
  assert.equal(dom.link.href, musicTracks[1].sourceHref)
  assert.equal(dom.posterLabel.src, musicTracks[1].image)
  assert.deepEqual(bridgeCalls.slice(-2), [
    ['loadUri', trackUri(musicTracks[1].embedHref)],
    ['command', 'play']
  ])
  assert.equal(dom.iframe.title, `Spotify · ${musicTracks[1].name}`)

  dom.prev.dispatch('click')
  await tick()
  assert.equal(dom.link.href, musicTracks[0].sourceHref)
  assert.deepEqual(bridgeCalls.slice(-2), [
    ['loadUri', trackUri(musicTracks[0].embedHref)],
    ['command', 'play']
  ])

  onPlaybackUpdate({ data: { isPaused: true, duration: 100, position: 10 } })
  assert.equal(dom.root.dataset.playing, 'false')
  assert.equal(dom.host.dataset.expanded, 'false')
  assert.equal(dom.embedToggle.getAttribute('aria-expanded'), 'false')
  assert.equal(dom.embedToggle.getAttribute('aria-label'), 'Collapse player')
  assert.equal(dom.status.textContent, 'Needle on rest')
  assert.equal(dom.hit.getAttribute('aria-label'), 'Play turntable')
  assert.equal(dom.toggle.getAttribute('aria-label'), 'Play music')

  dom.embedToggle.dispatch('click')
  assert.equal(dom.root.dataset.expanded, 'false')
  assert.equal(dom.embedToggle.getAttribute('aria-label'), 'Expand player')
  dom.embedToggle.dispatch('click')
  assert.equal(dom.root.dataset.expanded, 'true')
  assert.equal(dom.embedToggle.getAttribute('aria-expanded'), 'false')

  onPlaybackUpdate({ data: { isPaused: false, duration: 100, position: 10 } })
  dom.toggle.dispatch('click')
  assert.deepEqual(bridgeCalls.at(-1), ['command', 'pause'])

  dom.windowListeners.pagehide({ persisted: true })
  assert.notEqual(bridgeCalls.at(-1)[0], 'destroy')
  dom.windowListeners.pageshow({ persisted: true })
  assert.equal(dom.root.dataset.playing, 'true')
  assert.equal(dom.embedToggle.getAttribute('aria-expanded'), 'true')
  dom.windowListeners.pagehide({ persisted: false })
  assert.deepEqual(bridgeCalls.at(-1), ['destroy'])
})

test('music player uses the localized Chinese names for both controls', async () => {
  const dom = createDom()
  Object.assign(dom.root.dataset, {
    labelHitPlay: '播放唱机',
    labelHitPause: '暂停唱机',
    labelTogglePlay: '播放音乐',
    labelTogglePause: '暂停音乐'
  })
  let onPlaybackUpdate
  initMusicPlayer(dom.root, (_mount, _uri, options) => {
    onPlaybackUpdate = options.onPlaybackUpdate
    return Promise.resolve({
      command: () => {},
      loadUri: () => {},
      destroy: () => {}
    })
  })
  assert.equal(dom.hit.getAttribute('aria-label'), '播放唱机')
  assert.equal(dom.toggle.getAttribute('aria-label'), '播放音乐')
  dom.toggle.dispatch('click')
  await tick()
  onPlaybackUpdate({ data: { isPaused: false, isBuffering: false, duration: 100, position: 10 } })
  assert.equal(dom.hit.getAttribute('aria-label'), '暂停唱机')
  assert.equal(dom.toggle.getAttribute('aria-label'), '暂停音乐')
  dom.windowListeners.pagehide()
})

test('bridge failure marks the player unavailable', async () => {
  const dom = createDom()
  initMusicPlayer(dom.root, () => Promise.reject(new Error('unavailable')))
  dom.toggle.dispatch('click')
  await tick()
  assert.equal(dom.root.dataset.audioAuthority, 'error')
  assert.equal(dom.status.textContent, 'Player unavailable')
  dom.embedToggle.dispatch('click')
  assert.equal(dom.embedToggle.getAttribute('aria-expanded'), 'false')
  assert.equal(dom.host.dataset.expanded, 'false')
  assert.equal(dom.embedToggle.getAttribute('aria-label'), 'Collapse player')
  dom.embedToggle.dispatch('click')
  assert.equal(dom.embedToggle.getAttribute('aria-label'), 'Expand player')
  assert.equal(dom.embedToggle.getAttribute('aria-expanded'), 'false')
})

test('paused playback hides the embed iframe and resuming shows it again', async () => {
  const dom = createDom()
  let onPlaybackUpdate
  initMusicPlayer(dom.root, (_mount, _uri, options) => {
    onPlaybackUpdate = options.onPlaybackUpdate
    return Promise.resolve({ command: () => {}, loadUri: () => {}, destroy: () => {} })
  })
  dom.embedToggle.dispatch('click')
  assert.equal(dom.iframe.style.visibility, 'hidden')
  onPlaybackUpdate({ data: { isPaused: false, isBuffering: false, duration: 100, position: 10 } })
  assert.equal(dom.root.dataset.playing, 'true')
  assert.equal(dom.host.dataset.expanded, 'true')
  assert.equal(dom.iframe.style.visibility, 'visible')
  onPlaybackUpdate({ data: { isPaused: true, duration: 100, position: 10 } })
  assert.equal(dom.root.dataset.playing, 'false')
  assert.equal(dom.host.dataset.expanded, 'false')
  assert.equal(dom.iframe.style.visibility, 'hidden')
  onPlaybackUpdate({ data: { isPaused: false, isBuffering: false, duration: 100, position: 10 } })
  assert.equal(dom.iframe.style.visibility, 'visible')
  dom.windowListeners.pagehide()
})

test('Spotify iframe gets its accessible title as soon as it enters the host', async () => {
  const observers = []
  globalThis.MutationObserver = class {
    constructor(callback) {
      this.callback = callback
      observers.push(this)
    }
    observe() {}
    disconnect() {}
  }
  try {
    const dom = createDom({ includeIframe: false })
    initMusicPlayer(dom.root, () =>
      Promise.resolve({ command: () => {}, loadUri: () => {}, destroy: () => {} })
    )
    dom.embedToggle.dispatch('click')
    await tick()
    assert.equal(observers.length, 1)
    // Spotify replaces the mount node with its iframe after the controller is ready.
    dom.host.children.delete('[data-player-mount]')
    dom.host.children.set('iframe', dom.iframe)
    observers[0].callback([])
    assert.equal(dom.iframe.title, `Spotify · ${musicTracks[0].name}`)
    assert.equal(dom.iframe.tabIndex, -1)
    assert.equal(dom.iframe.style.visibility, 'hidden')
    dom.windowListeners.pagehide()
  } finally {
    delete globalThis.MutationObserver
  }
})
