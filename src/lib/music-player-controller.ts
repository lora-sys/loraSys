import type { SerializedMusicTrack } from '@/data/music'

import type { VinylPlayer3DHandle } from './vinyl-player-3d'

type PlaybackUpdate = {
  position: number
  duration: number
  isPaused?: boolean
  playing?: boolean
}

export type SpotifyEmbedBridge = {
  command: (name: 'play' | 'resume' | 'pause' | 'seek', payload?: Record<string, unknown>) => void
  loadUri: (uri: string) => void
  destroy: () => void
}

type AuthorityController = {
  loadUri: (uri: string) => void
  play: () => void
  pause: () => void
  resume: () => void
  seek: (seconds: number) => void
  addListener: (event: string, callback: (event: { data: PlaybackUpdate }) => void) => void
  destroy: () => void
}

declare global {
  interface Window {
    SpotifyIframeApi?: {
      createController: (
        target: HTMLElement,
        options: { width?: string; height?: string },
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

/** One live embed controller is the single audio authority for both views. */
export async function createSpotifyEmbedAuthority(
  frame: HTMLIFrameElement,
  options: { onPlaybackUpdate: (event: { data: PlaybackUpdate }) => void }
): Promise<SpotifyEmbedBridge> {
  await loadSpotifyApi()
  const controller = await new Promise<AuthorityController>((resolve) => {
    window.SpotifyIframeApi!.createController(frame, {}, resolve)
  })
  controller.addListener('playback_update', options.onPlaybackUpdate)
  return {
    command: (name, payload = {}) => {
      if (name === 'play') controller.play()
      else if (name === 'resume') controller.resume()
      else if (name === 'pause') controller.pause()
      else if (name === 'seek' && typeof payload.timestamp === 'number') {
        controller.seek(payload.timestamp / 1000)
      }
    },
    loadUri: (uri) => controller.loadUri(uri),
    destroy: () => controller.destroy()
  }
}

export function initMusicPlayer(root: HTMLElement, bridgeFactory = createSpotifyEmbedAuthority): void {
  const tracks = JSON.parse(root.dataset.tracks ?? '[]') as SerializedMusicTrack[]
  if (!tracks.length) return
  const toggleLabel = root.dataset.label3d ?? '3D'
  const unavailable3dLabel = root.dataset.label3dUnavailable ?? '3D record player unavailable'
  const songNote = root.dataset.labelSongNote ?? ''

  const host = root.querySelector<HTMLElement>('[data-player-host]')
  const frame = host?.querySelector<HTMLIFrameElement>('iframe') ?? null
  if (!host || !frame) return
  const switcher = root.querySelector<HTMLElement>('.track-switcher')!
  const image = root.querySelector<HTMLImageElement>('[data-track-image]')!
  const sleeve = root.querySelector<HTMLElement>('[data-track-sleeve]')!
  const title = root.querySelector<HTMLElement>('[data-track-title]')!
  const artist = root.querySelector<HTMLElement>('[data-track-artist]')!
  const release = root.querySelector<HTMLElement>('[data-track-release]')!
  const note = root.querySelector<HTMLElement>('[data-track-note]')!
  const link = root.querySelector<HTMLAnchorElement>('[data-track-link]')!
  const toggle3d = root.querySelector<HTMLButtonElement>('[data-3d-toggle]')!
  const toggle3dLabel = root.querySelector<HTMLElement>('[data-3d-label]')!
  const view3d = root.querySelector<HTMLElement>('[data-music-3d]')!
  const switchButtons = Array.from(switcher.querySelectorAll<HTMLButtonElement>('button'))

  let active = 0
  let playing = false
  let duration = 0
  let position = 0
  let seeking = false
  let seektimeout = 0
  let player3d: VinylPlayer3DHandle | null = null
  let loading3d = false
  let musicDisposed = false
  let authority: SpotifyEmbedBridge | null = null
  let authorityPromise: Promise<SpotifyEmbedBridge> | null = null

  toggle3d.hidden = false

  const label = (zh: string, en: string) =>
    root.getAttribute('data-locale') === 'en-US' ? en : zh

  const sync3d = () => {
    if (!player3d) return
    player3d.setPlaying(playing)
    if (duration > 0 && !seeking) {
      player3d.setProgress(Math.min(1, Math.max(0, position / duration)))
    }
  }

  const applyPlayback = (next: { playing: boolean; position?: number; duration?: number }) => {
    playing = Boolean(next.playing)
    if (typeof next.duration === 'number') duration = next.duration
    if (typeof next.position === 'number' && !seeking) position = next.position
    root.dataset.playing = String(playing)
    sync3d()
  }

  const onPlayback = (event: { data: PlaybackUpdate }) => {
    if (musicDisposed) return
    root.dataset.audioAuthority = 'ready'
    applyPlayback({
      playing: event.data.isPaused === false || event.data.playing === true,
      position: event.data.position,
      duration: event.data.duration
    })
  }

  const ensureAuthority = (): Promise<SpotifyEmbedBridge> => {
    if (authority) return Promise.resolve(authority)
    if (!authorityPromise) {
      authorityPromise = bridgeFactory(frame, { onPlaybackUpdate: onPlayback })
        .then((bridge) => {
          authorityPromise = null
          if (musicDisposed) {
            bridge.destroy()
            throw new Error('Player disposed')
          }
          authority = bridge
          root.dataset.audioAuthority = 'ready'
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

  const command = (name: 'play' | 'resume' | 'pause' | 'seek', payload?: Record<string, unknown>) => {
    void ensureAuthority()
      .then((bridge) => bridge.command(name, payload))
      .catch(() => {})
  }

  const loadTrack = (index: number) => {
    active = index
    const track = tracks[index]
    title.textContent = track.name
    artist.textContent = track.artist
    release.textContent = track.release
    link.href = track.sourceHref
    image.hidden = !track.image
    sleeve.hidden = Boolean(track.image)
    if (track.image) image.src = track.image
    note.textContent = songNote
    frame.title = `Spotify · ${track.name}`
    switchButtons.forEach((button, buttonIndex) => {
      button.setAttribute('aria-pressed', String(buttonIndex === index))
    })
    position = 0
    duration = 0
    applyPlayback({ playing: false, position: 0, duration: 0 })
    player3d?.setTrack(index, track.name, track.artist)
    const uri = trackUri(track.embedHref)
    if (uri) {
      void ensureAuthority()
        .then((bridge) => bridge.loadUri(uri))
        .catch(() => {})
    }
  }

  const togglePlay = (nextPlaying?: boolean) => {
    const target = typeof nextPlaying === 'boolean' ? nextPlaying : !playing
    applyPlayback({ playing: target })
    if (target) command('play')
    else command('pause')
  }

  const seekTo = (progress: number) => {
    if (!duration) return
    const clamped = Math.min(1, Math.max(0, progress))
    position = clamped * duration
    seeking = true
    window.clearTimeout(seektimeout)
    seektimeout = window.setTimeout(() => { seeking = false }, 900)
    player3d?.setProgress(clamped)
    command('seek', { timestamp: Math.round(position * 1000) })
  }

  const reset3d = () => {
    if (!player3d) return
    player3d.dispose()
    player3d = null
    view3d.hidden = true
    view3d.replaceChildren()
    root.classList.remove('three-d')
    toggle3d.setAttribute('aria-pressed', 'false')
    toggle3dLabel.textContent = toggleLabel
    if (!musicDisposed) frame.focus({ preventScroll: true })
  }

  switchButtons.forEach((button, index) => {
    button.addEventListener('click', () => {
      if (index === active) return
      loadTrack(index)
    })
  })

  toggle3d.addEventListener('click', async () => {
    if (loading3d) return
    if (player3d) {
      reset3d()
      return
    }
    loading3d = true
    toggle3d.disabled = true
    try {
      const { mountVinylPlayer3D } = await import('./vinyl-player-3d')
      if (musicDisposed) return
      view3d.hidden = false
      root.classList.add('three-d')
      const track = tracks[active]
      player3d = mountVinylPlayer3D(view3d, {
        trackName: track.name,
        artist: track.artist,
        trackCount: tracks.length,
        label,
        onSeek: (progress) => seekTo(progress),
        onPlayToggle: (nextPlaying) => togglePlay(nextPlaying),
        onTrackSelect: (index) => loadTrack(index)
      })
      if (!player3d) {
        reset3d()
        toggle3d.disabled = false
        toggle3dLabel.textContent = unavailable3dLabel
        return
      }
      player3d.setTrack(active, track.name, track.artist)
      sync3d()
      toggle3d.setAttribute('aria-pressed', 'true')
      toggle3dLabel.textContent = toggleLabel
      view3d.addEventListener('vinylplayercontextlost', reset3d, { once: true })
      // The iframe controller stays mounted and playing; only the view changes.
      void ensureAuthority().catch(() => {})
    } catch {
      reset3d()
      toggle3dLabel.textContent = unavailable3dLabel
    } finally {
      loading3d = false
      toggle3d.disabled = false
    }
  })

  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    musicDisposed = false
  })
  window.addEventListener('pagehide', () => {
    musicDisposed = true
    authority?.destroy()
    authority = null
    reset3d()
  })

  loadTrack(0)
  void ensureAuthority().catch(() => {})
}
