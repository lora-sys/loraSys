import type { SerializedMusicTrack } from '@/data/music'
import { withBasePath } from '@/i18n/site'

import {
  isPlaybackActive,
  shouldShowEmbed,
  type SpotifyPlaybackPayload
} from './music-playback-state'
import type { VinylTurntableHandle } from './vinyl-turntable-3d'

export type SpotifyEmbedBridge = {
  command: (name: 'play' | 'resume' | 'pause', payload?: Record<string, unknown>) => void
  loadUri: (uri: string) => void
  destroy: () => void
}

type AuthorityController = {
  loadUri: (uri: string) => void
  play: () => void
  pause: () => void
  resume: () => void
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
        callback: (controller: AuthorityController) => void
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

const trackUri = (href: string): string => {
  const match = href.match(/open\.spotify\.com\/embed\/track\/([^/?#]+)/)
  return match ? `spotify:track:${match[1]}` : ''
}

/** One live embed controller is the single audio authority for the turntable. */
export async function createSpotifyEmbedAuthority(
  mount: HTMLElement,
  initialUri: string,
  options: { onPlaybackUpdate: (event: { data: SpotifyPlaybackPayload }) => void }
): Promise<SpotifyEmbedBridge> {
  await loadSpotifyApi()
  const controller = await new Promise<AuthorityController>((resolve, reject) => {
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
  controller.addListener('playback_update', options.onPlaybackUpdate)
  return {
    command: (name) => {
      if (name === 'play') controller.play()
      else if (name === 'resume') controller.resume()
      else if (name === 'pause') controller.pause()
    },
    loadUri: (uri) => controller.loadUri(uri),
    destroy: () => controller.destroy()
  }
}

export function initMusicPlayer(
  root: HTMLElement,
  bridgeFactory = createSpotifyEmbedAuthority
): void {
  const tracks = JSON.parse(root.dataset.tracks ?? '[]') as SerializedMusicTrack[]
  if (!tracks.length) return

  const host = root.querySelector<HTMLElement>('[data-player-host]')
  const mount = host?.querySelector<HTMLElement>('[data-player-mount]') ?? null
  if (!host || !mount) return
  const label = (key: string, fallback: string) => root.dataset[key] ?? fallback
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
  const feedback = root.querySelector<HTMLElement>('[data-turntable-feedback]')
  const switcher = root.querySelector<HTMLElement>('.track-switcher')!
  const switchButtons = Array.from(switcher.querySelectorAll<HTMLButtonElement>('button'))

  let active = 0
  // Spotify playback_update is the only writer of `playing`.
  let playing = false
  let pending = false
  let failed = false
  let expanded = false
  let loadedUri = ''
  let disposed = false
  let authority: SpotifyEmbedBridge | null = null
  let authorityPromise: Promise<SpotifyEmbedBridge> | null = null
  let turntable: VinylTurntableHandle | null = null
  let playbackProgress: { positionMs: number; durationMs: number; playing: boolean } | null = null
  let turntableLoading = false
  let turntableFailed = false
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

  const syncUi = () => {
    root.dataset.playing = String(playing)
    root.dataset.expanded = String(expanded)
    const showEmbed = shouldShowEmbed(expanded, playing)
    host.dataset.expanded = String(showEmbed)
    host.setAttribute('aria-hidden', String(!showEmbed))
    embedToggle.setAttribute('aria-expanded', String(showEmbed))
    const expandLabel = expanded
      ? label('labelCollapse', 'Collapse player')
      : label('labelExpand', 'Expand player')
    embedToggle.setAttribute('aria-label', expandLabel)
    embedToggle.title = expandLabel
    status.textContent = failed
      ? label('labelPlayerError', 'Player unavailable')
      : playing
        ? label('labelPlaying', 'Now spinning')
        : pending
          ? label('labelPreparing', 'Preparing player…')
          : label('labelPaused', 'Needle on rest')
    const toggleLabel = playing
      ? label('labelTogglePause', 'Pause music')
      : label('labelTogglePlay', 'Play music')
    const hitLabel = playing
      ? label('labelHitPause', 'Pause turntable')
      : label('labelHitPlay', 'Play turntable')
    toggle.setAttribute('aria-label', toggleLabel)
    toggle.title = toggleLabel
    hit.setAttribute('aria-label', hitLabel)
    hit.title = hitLabel
    setToggleIcon(playing ? 'pause' : 'play')
    const embedFrame = host.querySelector<HTMLIFrameElement>('iframe')
    if (embedFrame) {
      embedFrame.title = `Spotify · ${tracks[active].name}`
      embedFrame.tabIndex = showEmbed ? 0 : -1
      // Spotify cannot start playback in a display:none iframe; hide it visually instead.
      embedFrame.style.visibility = showEmbed ? 'visible' : 'hidden'
      embedFrame.style.opacity = showEmbed ? '1' : '0'
      embedFrame.style.pointerEvents = showEmbed ? '' : 'none'
    }
    if (feedback) {
      feedback.dataset.state = turntableState
      feedback.textContent =
        turntableState === 'error'
          ? label('labelFailed', '3D turntable unavailable — showing the static poster.')
          : turntableState === 'loading'
            ? label('labelLoading', 'Loading 3D turntable…')
            : ''
    }
  }

  // Spotify replaces the mount node with its iframe after the API is ready.
  const embedObserver =
    typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => syncUi())
  embedObserver?.observe(host, { childList: true, subtree: true })

  const applyPlaying = (next: boolean) => {
    pending = false
    failed = false
    if (next === playing) {
      syncUi()
      return
    }
    playing = next
    syncUi()
    if (playing) turntable?.play()
    else turntable?.pause()
  }

  const syncVinylProgress = (payload: SpotifyPlaybackPayload | null) => {
    if (!payload) {
      playbackProgress = null
      if (typeof root.style?.setProperty === 'function') {
        root.style.setProperty('--vinyl-phase', '0')
        root.style.setProperty('--vinyl-progress', '0')
      }
      turntable?.syncPlayback(null)
      return
    }
    const positionMs = Math.max(0, payload.position ?? 0)
    const durationMs = Math.max(0, payload.duration ?? 0)
    const active = isPlaybackActive(payload)
    playbackProgress = { positionMs, durationMs, playing: active }
    if (typeof root.style?.setProperty === 'function') {
      root.style.setProperty('--vinyl-phase', (positionMs / 1000).toFixed(3))
      root.style.setProperty(
        '--vinyl-progress',
        (durationMs > 0 ? Math.min(1, positionMs / durationMs) : 0).toFixed(4)
      )
    }
    turntable?.syncPlayback(positionMs, durationMs, active)
  }

  const onPlayback = (event: { data: SpotifyPlaybackPayload }) => {
    if (disposed) return
    root.dataset.audioAuthority = 'ready'
    applyPlaying(isPlaybackActive(event.data))
    syncVinylProgress(event.data)
  }

  const handlePlayerError = () => {
    pending = false
    failed = true
    root.dataset.audioAuthority = 'error'
    syncUi()
  }

  const ensureAuthority = () => {
    if (authority) return Promise.resolve(authority)
    if (!authorityPromise) {
      const initialUri = trackUri(tracks[active].embedHref)
      authorityPromise = bridgeFactory(mount, initialUri, { onPlaybackUpdate: onPlayback })
        .then((bridge) => {
          authorityPromise = null
          if (disposed) {
            bridge.destroy()
            throw new Error('Player disposed')
          }
          authority = bridge
          loadedUri = initialUri
          root.dataset.audioAuthority = 'ready'
          syncUi()
          return bridge
        })
        .catch((error) => {
          authorityPromise = null
          delete root.dataset.audioAuthority
          throw error
        })
    }
    return authorityPromise
  }

  const command = (name: 'play' | 'resume' | 'pause') => {
    try {
      authority?.command(name)
    } catch {
      handlePlayerError()
    }
  }

  const requestPlay = (index = active) => {
    if (disposed) return
    failed = false
    pending = true
    syncUi()
    const uri = trackUri(tracks[index].embedHref)
    void ensureAuthority()
      .then((bridge) => {
        if (disposed) return
        if (uri && loadedUri !== uri) {
          bridge.loadUri(uri)
          loadedUri = uri
        }
        command('play')
      })
      .catch(() => {
        if (!disposed) handlePlayerError()
      })
  }

  const requestPause = () => {
    if (!authority) return
    command('pause')
  }

  const togglePlay = () => {
    if (playing) requestPause()
    else requestPlay(active)
  }

  const setActiveTrack = (index: number) => {
    active = index
    const track = tracks[index]
    link.href = track.sourceHref
    if (track.image) posterLabel.src = withBasePath(track.image)
    posterLabel.alt = ''
    switchButtons.forEach((button, buttonIndex) => {
      button.setAttribute('aria-pressed', String(buttonIndex === active))
    })
    syncUi()
  }

  const selectTrack = (index: number) => {
    const target = ((index % tracks.length) + tracks.length) % tracks.length
    const changed = target !== active
    if (changed) {
      setActiveTrack(target)
      turntable?.selectTrack(target)
      syncVinylProgress(null)
    }
    if (changed || !playing) requestPlay(target)
  }

  const setTurntableState = (next: 'idle' | 'loading' | 'ready' | 'error') => {
    turntableState = next
    syncUi()
  }

  const failTurntable = () => {
    turntableFailed = true
    turntableLoading = false
    scene.dataset.webgl = 'false'
    turntable?.dispose()
    turntable = null
    setTurntableState('error')
  }

  // Expanding the card explicitly starts the WebGL scene; mobile keeps the poster fallback.
  const ensureTurntable = async () => {
    if (turntable || turntableLoading || turntableFailed || disposed) return
    if (window.matchMedia('(max-width: 768px)').matches) return
    turntableLoading = true
    setTurntableState('loading')
    try {
      const { mountVinylTurntable } = await import('./vinyl-turntable-3d')
      if (disposed) return
      let handle: VinylTurntableHandle | null = null
      handle = mountVinylTurntable(scene, {
        tracks,
        reducedMotion: reducedMotionQuery.matches,
        initialTrack: active,
        onReady: () => {
          if (disposed || !handle) return
          scene.dataset.webgl = 'true'
          setTurntableState('ready')
          if (playbackProgress) {
            handle.syncPlayback(
              playbackProgress.positionMs,
              playbackProgress.durationMs,
              playbackProgress.playing
            )
          }
          if (playing) handle.play()
        },
        onLoadError: () => failTurntable()
      })
      if (!handle) {
        failTurntable()
        return
      }
      turntable = handle
      handle.setActive(expanded)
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
    } finally {
      turntableLoading = false
    }
  }

  const onReducedMotion = () => turntable?.setReducedMotion(reducedMotionQuery.matches)
  reducedMotionQuery.addEventListener('change', onReducedMotion)

  toggle.addEventListener('click', () => togglePlay())
  hit.addEventListener('click', () => togglePlay())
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
      void ensureAuthority().catch(() => {
        if (!playing) handlePlayerError()
      })
    }
  })

  window.addEventListener('pagehide', (event?: PageTransitionEvent) => {
    if (event?.persisted) return
    disposed = true
    embedObserver?.disconnect()
    authority?.destroy()
    authority = null
    turntable?.dispose()
    turntable = null
  })
  window.addEventListener('pageshow', (event: PageTransitionEvent) => {
    if (!event.persisted || disposed) return
    syncUi()
    if (expanded && !turntable && !turntableFailed) void ensureTurntable()
  })

  setActiveTrack(0)
}
