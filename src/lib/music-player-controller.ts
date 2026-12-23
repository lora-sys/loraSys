import type { SerializedMusicTrack } from '@/data/music'
import { withBasePath } from '@/i18n/site'

import type { VinylTurntableHandle } from './vinyl-turntable-3d'

type PlaybackUpdate = {
  position: number
  duration: number
  isPaused?: boolean
  playing?: boolean
}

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
    (event: 'playback_update', callback: (event: { data: PlaybackUpdate }) => void): void
    (event: 'ready', callback: () => void): void
  }
  destroy: () => void
}

declare global {
  interface Window {
    SpotifyIframeApi?: {
      createController: (
        target: HTMLElement,
        options: { uri?: string; width?: string | number; height?: string | number; theme?: string },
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
  options: { onPlaybackUpdate: (event: { data: PlaybackUpdate }) => void }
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

export function initMusicPlayer(root: HTMLElement, bridgeFactory = createSpotifyEmbedAuthority): void {
  const tracks = JSON.parse(root.dataset.tracks ?? '[]') as SerializedMusicTrack[]
  if (!tracks.length) return

  const host = root.querySelector<HTMLElement>('[data-player-host]')
  const mount = host?.querySelector<HTMLElement>('[data-player-mount]') ?? null
  if (!host || !mount) return
  const label = (key: string, fallback: string) => root.dataset[key] ?? fallback
  const title = root.querySelector<HTMLElement>('[data-track-title]')!
  const artist = root.querySelector<HTMLElement>('[data-track-artist]')!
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
  const switcher = root.querySelector<HTMLElement>('.track-switcher')!
  const switchButtons = Array.from(switcher.querySelectorAll<HTMLButtonElement>('button'))

  let active = 0
  let playing = false
  let loadedUri = trackUri(tracks[0].embedHref)
  let disposed = false
  let authority: SpotifyEmbedBridge | null = null
  let authorityPromise: Promise<SpotifyEmbedBridge> | null = null
  let turntable: VinylTurntableHandle | null = null
  let turntableLoading = false
  let turntableFailed = false
  const reducedMotionQuery = matchMedia('(prefers-reduced-motion: reduce)')

  const TOGGLE_ICON_PATHS = {
    play: 'M8 5.5L19 12L8 18.5Z',
    pause: 'M9 5.5a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-3 0V7A1.5 1.5 0 0 1 9 5.5Zm6 0a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-3 0V7A1.5 1.5 0 0 1 15 5.5Z'
  } as const

  const setToggleIcon = (name: 'play' | 'pause') => {
    toggleIcon.setAttribute('data-icon', name)
    const path = toggleIcon.querySelector('path')
    if (path) path.setAttribute('d', TOGGLE_ICON_PATHS[name])
  }

  const syncUi = () => {
    root.dataset.playing = String(playing)
    status.textContent = playing ? label('labelPlaying', 'Now spinning') : label('labelPaused', 'Needle on rest')
    const playLabel = playing ? label('labelPause', 'Pause') : label('labelPlay', 'Play')
    toggle.setAttribute('aria-label', playLabel)
    toggle.title = playLabel
    hit.setAttribute('aria-label', playLabel)
    hit.title = playLabel
    setToggleIcon(playing ? 'pause' : 'play')
  }

  const onPlayback = (event: { data: PlaybackUpdate }) => {
    if (disposed) return
    root.dataset.audioAuthority = 'ready'
    // Spotify is the audio authority: its playback state corrects the needle state.
    const nextPlaying = event.data.isPaused === false || event.data.playing === true
    if (nextPlaying !== playing) {
      playing = nextPlaying
      syncUi()
      if (playing) turntable?.play()
      else turntable?.pause()
    }
  }

  const ensureAuthority = (): Promise<SpotifyEmbedBridge> => {
    if (authority) return Promise.resolve(authority)
    if (!authorityPromise) {
      const initialUri = trackUri(tracks[0].embedHref)
      authorityPromise = bridgeFactory(mount, initialUri, { onPlaybackUpdate: onPlayback })
        .then((bridge) => {
          authorityPromise = null
          if (disposed) {
            bridge.destroy()
            throw new Error('Player disposed')
          }
          authority = bridge
          root.dataset.audioAuthority = 'ready'
          const embedFrame = host.querySelector<HTMLIFrameElement>('iframe')
          if (embedFrame) {
            embedFrame.title = `Spotify · ${tracks[active].name}`
            embedFrame.tabIndex = host.dataset.expanded === 'true' ? 0 : -1
          }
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
    void ensureAuthority()
      .then((bridge) => bridge.command(name))
      .catch(() => {})
  }

  const loadTrack = (index: number, autoPlay = false) => {
    active = index
    const track = tracks[index]
    title.textContent = track.name
    artist.textContent = track.artist
    link.href = track.sourceHref
    const embedFrame = host.querySelector<HTMLIFrameElement>('iframe')
    if (embedFrame) embedFrame.title = `Spotify · ${track.name}`
    if (track.image) posterLabel.src = withBasePath(track.image)
    posterLabel.alt = ''
    switchButtons.forEach((button, buttonIndex) => {
      button.setAttribute('aria-pressed', String(buttonIndex === index))
    })
    const uri = trackUri(track.embedHref)
    if (!uri) return
    if (uri === loadedUri) {
      if (autoPlay) {
        playing = true
        syncUi()
        command('play')
      }
      return
    }
    loadedUri = uri
    void ensureAuthority()
      .then((bridge) => {
        bridge.loadUri(uri)
        if (autoPlay) {
          playing = true
          syncUi()
          command('play')
        }
      })
      .catch(() => {})
  }

  const togglePlay = (next?: boolean) => {
    const target = typeof next === 'boolean' ? next : !playing
    if (target) turntable?.play()
    else turntable?.pause()
    // On mobile / reduced-motion / WebGL fallback the state changes immediately.
    if (!turntable || reducedMotionQuery.matches) {
      playing = target
      syncUi()
      command(target ? 'play' : 'pause')
    } else {
      // 3D scene triggers Spotify only after the needle lands.
      playing = target
      syncUi()
    }
  }

  const selectTrack = (index: number) => {
    const target = (index + tracks.length) % tracks.length
    if (index !== active) loadTrack(target, playing)
    if (turntable && !reducedMotionQuery.matches) {
      turntable.selectTrack(target)
      return
    }
    syncUi()
  }

  // Lazy-load WebGL only after the turntable enters the viewport on desktop.
  const ensureTurntable = async () => {
    if (turntable || turntableLoading || turntableFailed || disposed) return
    if (window.matchMedia('(max-width: 768px)').matches) return
    turntableLoading = true
    try {
      const { mountVinylTurntable } = await import('./vinyl-turntable-3d')
      if (disposed) return
      const handle = mountVinylTurntable(scene, {
        tracks,
        reducedMotion: reducedMotionQuery.matches,
        onNeedleDown: (index) => {
          if (index !== active) loadTrack(index)
          playing = true
          syncUi()
          command('play')
        },
        onNeedleUp: () => {
          playing = false
          syncUi()
          command('pause')
        },
        onTrackSettled: (index) => {
          loadTrack(index)
        }
      })
      if (!handle) {
        turntableFailed = true
        return
      }
      turntable = handle
      scene.dataset.webgl = 'true'
      scene.addEventListener('vinylplayercontextlost', () => {
        scene.dataset.webgl = 'false'
        turntable?.dispose()
        turntable = null
        turntableFailed = true
      }, { once: true })
    } catch {
      turntableFailed = true
    } finally {
      turntableLoading = false
    }
  }

  const stageObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        void ensureAuthority().catch(() => {})
        void ensureTurntable()
      }
    },
    { threshold: 0.05, rootMargin: '200px 0px' }
  )
  stageObserver.observe(root.querySelector('[data-turntable-stage]') ?? root)

  const onReducedMotion = () => turntable?.setReducedMotion(reducedMotionQuery.matches)
  reducedMotionQuery.addEventListener('change', onReducedMotion)

  toggle.addEventListener('click', () => togglePlay())
  hit.addEventListener('click', () => togglePlay())
  prev.addEventListener('click', () => selectTrack(active - 1))
  next.addEventListener('click', () => selectTrack(active + 1))
  switchButtons.forEach((button, index) => {
    button.addEventListener('click', () => {
      if (index !== active) selectTrack(index)
    })
  })

  embedToggle.addEventListener('click', () => {
    const expanded = embedToggle.getAttribute('aria-expanded') === 'true'
    const nextExpanded = !expanded
    embedToggle.setAttribute('aria-expanded', String(nextExpanded))
    host.dataset.expanded = String(nextExpanded)
    host.setAttribute('aria-hidden', String(!nextExpanded))
    const embedFrame = host.querySelector<HTMLIFrameElement>('iframe')
    if (embedFrame) embedFrame.tabIndex = nextExpanded ? 0 : -1
    embedToggle.setAttribute('aria-label', expanded ? label('labelExpand', 'Expand player') : label('labelCollapse', 'Collapse player'))
    const text = embedToggle.querySelector('span')
    if (text) text.textContent = expanded ? label('labelExpand', 'Expand player') : label('labelCollapse', 'Collapse player')
    if (nextExpanded) void ensureAuthority().catch(() => {})
  })

  window.addEventListener('pagehide', () => {
    disposed = true
    authority?.destroy()
    authority = null
    turntable?.dispose()
    turntable = null
  })

  syncUi()
  loadTrack(0)
}
