import { musicLabels, musicTracks as tracks } from '@/data/music'

import type { VinylTurntableHandle } from './vinyl-turntable-3d'

interface SpotifyPlaybackPayload {
  position?: number
  duration?: number
  isPaused?: boolean
}

type SpotifyController = {
  loadUri: (uri: string) => void
  play: () => void
  pause: () => void
  addListener: {
    (event: 'playback_update', callback: (event: { data: SpotifyPlaybackPayload }) => void): void
    (event: 'ready', callback: () => void): void
  }
  destroy: () => void
}

declare global {
  interface Window {
    SpotifyIframeApi?: {
      createController: (
        target: HTMLElement,
        options: {
          uri?: string
          width?: string | number
          height?: string | number
          theme?: string
        },
        callback: (controller: SpotifyController) => void
      ) => void
    }
    onSpotifyIframeApiReady?: (api: unknown) => void
  }
}

let spotifyApiPromise: Promise<void> | null = null

const loadSpotifyApi = (): Promise<void> => {
  if (window.SpotifyIframeApi) return Promise.resolve()
  if (spotifyApiPromise) return spotifyApiPromise
  spotifyApiPromise = new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      spotifyApiPromise = null
      reject(new Error('Spotify API timeout'))
    }, 8000)
    window.onSpotifyIframeApiReady = (api: unknown) => {
      window.clearTimeout(timeout)
      window.SpotifyIframeApi = api as typeof window.SpotifyIframeApi
      resolve()
    }
    const script = document.createElement('script')
    script.src = 'https://open.spotify.com/embed/iframe-api/v1'
    script.async = true
    script.onerror = () => {
      window.clearTimeout(timeout)
      spotifyApiPromise = null
      reject(new Error('Spotify API failed'))
    }
    document.head.append(script)
  })
  return spotifyApiPromise
}

async function createSpotifyController(
  mount: HTMLElement,
  initialUri: string,
  onPlaybackUpdate: (event: { data: SpotifyPlaybackPayload }) => void
): Promise<SpotifyController> {
  await loadSpotifyApi()
  const controller = await new Promise<SpotifyController>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Spotify embed ready timeout')), 12000)
    window.SpotifyIframeApi!.createController(
      mount,
      { uri: initialUri, width: '100%', height: 152, theme: 'dark' },
      (controller) => {
        controller.addListener('ready', () => {
          window.clearTimeout(timer)
          resolve(controller)
        })
      }
    )
  })
  controller.addListener('playback_update', onPlaybackUpdate)
  return controller
}

export function initMusicPlayer(root: HTMLElement): void {
  const labels = musicLabels(root.dataset.locale === 'en-US' ? 'en-US' : 'zh-CN')
  const host = root.querySelector<HTMLElement>('[data-player-host]')!
  const mount = host.querySelector<HTMLElement>('[data-player-mount]')!
  const link = root.querySelector<HTMLAnchorElement>('[data-track-link]')!
  const posterLabel = root.querySelector<HTMLImageElement>('[data-poster-label]')!
  const scene = root.querySelector<HTMLElement>('[data-turntable-scene]')!
  const hit = root.querySelector<HTMLButtonElement>('[data-turntable-hit]')!
  const toggle = root.querySelector<HTMLButtonElement>('[data-music-toggle]')!
  const toggleIcon = root.querySelector<HTMLElement>('[data-music-toggle-icon]')!
  const prev = root.querySelector<HTMLButtonElement>('[data-music-prev]')!
  const next = root.querySelector<HTMLButtonElement>('[data-music-next]')!
  const embedToggle = root.querySelector<HTMLButtonElement>('[data-embed-toggle]')!
  const status = root.querySelector<HTMLElement>('[data-music-status]')!
  const feedback = root.querySelector<HTMLElement>('[data-turntable-feedback]')!
  const switchButtons = root.querySelectorAll<HTMLButtonElement>('.track-switcher button')

  let active = 0
  let playing = false
  let request: 'idle' | 'pending' | 'failed' = 'idle'
  let expanded = false
  let loadedUri = ''
  let disposed = false
  let controller: SpotifyController | null = null
  let controllerPromise: Promise<SpotifyController> | null = null
  let turntable: VinylTurntableHandle | null = null
  let progress: { positionMs: number; durationMs: number } | null = null
  let turntableState: 'idle' | 'loading' | 'ready' | 'error' = 'idle'
  const reducedMotionQuery = matchMedia('(prefers-reduced-motion: reduce)')

  const TOGGLE_ICON_PATHS = {
    play: 'M8 5.5L19 12L8 18.5Z',
    pause:
      'M9 5.5a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-3 0V7A1.5 1.5 0 0 1 9 5.5Zm6 0a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-3 0V7A1.5 1.5 0 0 1 15 5.5Z'
  } as const

  const setToggleIcon = (name: 'play' | 'pause') => {
    toggleIcon.setAttribute('data-icon', name)
    const path = toggleIcon.querySelector('path')
    if (path) path.setAttribute('d', TOGGLE_ICON_PATHS[name])
  }

  const syncEmbed = () => {
    const showEmbed = expanded && playing
    host.dataset.expanded = String(showEmbed)
    host.setAttribute('aria-hidden', String(!showEmbed))
    embedToggle.setAttribute('aria-expanded', String(showEmbed))
    const embedFrame = host.querySelector<HTMLIFrameElement>('iframe')
    if (embedFrame) {
      embedFrame.title = `Spotify · ${tracks[active].name}`
      embedFrame.tabIndex = showEmbed ? 0 : -1
      // Spotify cannot start playback in a display:none iframe; hide it visually instead.
      embedFrame.style.visibility = showEmbed ? 'visible' : 'hidden'
      embedFrame.style.opacity = showEmbed ? '1' : '0'
      embedFrame.style.pointerEvents = showEmbed ? '' : 'none'
    }
  }

  // Spotify replaces the mount node with its iframe after the API is ready.
  const embedObserver = new MutationObserver(syncEmbed)
  embedObserver.observe(host, { childList: true, subtree: true })

  const labelButton = (button: HTMLButtonElement, label: string) => {
    button.setAttribute('aria-label', label)
    button.title = label
  }
  const syncUi = () => {
    root.dataset.expanded = String(expanded)
    labelButton(embedToggle, expanded ? labels.collapse : labels.expand)
    labelButton(toggle, playing ? labels.togglePause : labels.togglePlay)
    labelButton(hit, playing ? labels.hitPause : labels.hitPlay)
    setToggleIcon(playing ? 'pause' : 'play')
    status.textContent = request === 'failed'
      ? labels.playerError
      : playing ? labels.playing : request === 'pending' ? labels.preparing : labels.paused
    syncEmbed()
  }

  const onPlayback = ({ data }: { data: SpotifyPlaybackPayload }) => {
    if (disposed) return
    const positionMs = Math.max(0, data?.position ?? 0)
    const durationMs = Math.max(0, data?.duration ?? 0)
    // Spotify can keep isPaused=false at the end of a track.
    const next = data?.isPaused === false && !(durationMs > 0 && positionMs >= durationMs)
    if (playing !== next || request !== 'idle') {
      request = 'idle'
      playing = next
      root.dataset.playing = String(playing)
      syncUi()
      if (playing) turntable?.play()
      else turntable?.pause()
    }
    progress = { positionMs, durationMs }
    root.style.setProperty('--vinyl-phase', (positionMs / 1000).toFixed(3))
    root.style.setProperty(
      '--vinyl-progress',
      (durationMs > 0 ? Math.min(1, positionMs / durationMs) : 0).toFixed(4)
    )
    turntable?.syncPlayback(positionMs, durationMs, playing)
  }

  const handlePlayerError = () => {
    if (disposed) return
    request = 'failed'
    syncUi()
  }

  const ensureController = () => {
    if (!controllerPromise) {
      const initialUri = tracks[active].uri
      controllerPromise = createSpotifyController(mount, initialUri, onPlayback)
        .then((player) => {
          if (disposed) {
            player.destroy()
            throw new Error('Player disposed')
          }
          controller = player
          loadedUri = initialUri
          syncEmbed()
          return player
        })
        .catch((error) => {
          controllerPromise = null
          throw error
        })
    }
    return controllerPromise
  }

  const requestPlay = async () => {
    if (disposed) return
    request = 'pending'
    syncUi()
    const { uri } = tracks[active]
    try {
      const player = await ensureController()
      if (disposed || uri !== tracks[active].uri) return
      if (loadedUri !== uri) {
        player.loadUri(uri)
        loadedUri = uri
      }
      player.play()
    } catch {
      handlePlayerError()
    }
  }

  const togglePlay = () => {
    if (!playing) return void requestPlay()
    try {
      controller?.pause()
    } catch {
      handlePlayerError()
    }
  }

  const selectTrack = (index: number) => {
    const target = (index + tracks.length) % tracks.length
    if (target === active && playing) return
    if (target !== active) {
      active = target
      link.href = tracks[active].sourceHref
      posterLabel.src = tracks[active].image
      switchButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === active)))
      turntable?.selectTrack(active)
      progress = null
      root.style.setProperty('--vinyl-phase', '0')
      root.style.setProperty('--vinyl-progress', '0')
    }
    void requestPlay()
  }

  const setTurntableState = (next: typeof turntableState) => {
    turntableState = next
    scene.dataset.webgl = String(next === 'ready')
    feedback.dataset.state = next
    feedback.textContent = next === 'error' ? labels.failed : next === 'loading' ? labels.loading : ''
  }

  const failTurntable = () => {
    turntable?.dispose()
    turntable = null
    setTurntableState('error')
  }

  const ensureTurntable = async () => {
    if (turntableState !== 'idle' || disposed) return
    if (window.matchMedia('(max-width: 768px)').matches) return
    setTurntableState('loading')
    try {
      const { mountVinylTurntable } = await import('./vinyl-turntable-3d')
      if (disposed) return
      turntable = mountVinylTurntable(scene, {
        reducedMotion: reducedMotionQuery.matches,
        initialTrack: active,
        onReady: () => {
          if (disposed || !turntable) return
          setTurntableState('ready')
          if (progress) turntable.syncPlayback(progress.positionMs, progress.durationMs, playing)
          if (playing) turntable.play()
        },
        onLoadError: failTurntable
      })
      if (!turntable) return failTurntable()
      turntable.setActive(expanded)
      const canvas = scene.querySelector('canvas')
      canvas?.addEventListener(
        'webglcontextlost',
        (event) => {
          event.preventDefault()
          failTurntable()
        },
        { once: true }
      )
    } catch {
      failTurntable()
    }
  }

  const onReducedMotion = () => turntable?.setReducedMotion(reducedMotionQuery.matches)
  reducedMotionQuery.addEventListener('change', onReducedMotion)

  toggle.addEventListener('click', togglePlay)
  hit.addEventListener('click', togglePlay)
  prev.addEventListener('click', () => selectTrack(active - 1))
  next.addEventListener('click', () => selectTrack(active + 1))
  switchButtons.forEach((button, index) => {
    button.addEventListener('click', () => selectTrack(index))
  })

  embedToggle.addEventListener('click', () => {
    expanded = !expanded
    syncUi()
    turntable?.setActive(expanded)
    if (expanded) {
      void ensureTurntable()
      void ensureController().catch(() => {
        if (!playing) handlePlayerError()
      })
    }
  })

  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return
    disposed = true
    reducedMotionQuery.removeEventListener('change', onReducedMotion)
    embedObserver.disconnect()
    controller?.destroy()
    controller = null
    controllerPromise = null
    turntable?.dispose()
    turntable = null
  })
  window.addEventListener('pageshow', (event: PageTransitionEvent) => {
    if (!event.persisted || disposed) return
    syncUi()
    if (expanded) void ensureTurntable()
  })

  syncUi()
}
