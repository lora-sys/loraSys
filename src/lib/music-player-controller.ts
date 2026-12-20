import type { SerializedMusicTrack } from '@/data/music'

import type { MusicPlayer3DHandle } from './music-player-3d'

type PlaybackUpdate = {
  position: number
  duration: number
  playing: boolean
}

type SpotifyController = {
  play: () => Promise<void>
  pause: () => Promise<void>
  togglePlay: () => Promise<void>
  seek: (position: number) => Promise<void>
  setVolume: (volume: number) => Promise<void>
  destroy: () => void
  addListener: (event: string, callback: (event: { data: PlaybackUpdate }) => void) => void
}

declare global {
  interface Window {
    Spotify?: {
      IframeController: (
        iframe: HTMLIFrameElement,
        options?: { width?: string; height?: string; uri?: string }
      ) => Promise<SpotifyController>
    }
    onSpotifyIframeApiReady?: () => void
  }
}

let spotifyApiPromise: Promise<void> | null = null
let spotifyApiFailed = false

const loadSpotifyApi = (): Promise<void> => {
  if (window.Spotify?.IframeController) return Promise.resolve()
  if (spotifyApiFailed) return Promise.reject(new Error('Spotify API unavailable'))
  if (spotifyApiPromise) return spotifyApiPromise
  spotifyApiPromise = new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      spotifyApiFailed = true
      spotifyApiPromise = null
      reject(new Error('Spotify API timeout'))
    }, 8000)
    const ready = () => {
      window.clearTimeout(timeout)
      resolve()
    }
    window.onSpotifyIframeApiReady = ready
    const script = document.createElement('script')
    script.src = 'https://sdk.scdn.co/iframe-api/spotify-iframe-api.js'
    script.async = true
    script.onerror = () => {
      window.clearTimeout(timeout)
      spotifyApiFailed = true
      spotifyApiPromise = null
      reject(new Error('Spotify API failed'))
    }
    document.head.append(script)
  })
  return spotifyApiPromise
}

const formatTime = (milliseconds: number): string => {
  const seconds = Math.max(0, Math.round(milliseconds / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function initMusicPlayer(root: HTMLElement): void {
  const loadLabel = root.dataset.labelLoad ?? 'Play music'
  const pauseLabel = root.dataset.labelPause ?? 'Pause music'
  const explicitLabel = root.dataset.labelExplicit ?? 'Explicit'
  const tracks = JSON.parse(root.dataset.tracks ?? '[]') as SerializedMusicTrack[]
  const launch = root.querySelector<HTMLButtonElement>('[data-player]')!
  const switcher = root.querySelector<HTMLElement>('.track-switcher')!
  const close = root.querySelector<HTMLButtonElement>('[data-close-player]')!
  const host = root.querySelector<HTMLElement>('[data-player-host]')!
  const image = root.querySelector<HTMLImageElement>('[data-track-image]')!
  const sleeve = root.querySelector<HTMLElement>('[data-track-sleeve]')!
  const sleeveTitle = root.querySelector<HTMLElement>('[data-sleeve-title]')!
  const sleeveArtist = sleeve.querySelector<HTMLElement>('small')!
  const title = root.querySelector<HTMLElement>('[data-track-title]')!
  const artist = root.querySelector<HTMLElement>('[data-track-artist]')!
  const release = root.querySelector<HTMLElement>('[data-track-release]')!
  const note = root.querySelector<HTMLElement>('[data-track-note]')!
  const link = root.querySelector<HTMLAnchorElement>('[data-track-link]')!
  const selectors = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-track-select]'))
  const seek = root.querySelector<HTMLInputElement>('[data-seek]')!
  const volume = root.querySelector<HTMLInputElement>('[data-volume]')!
  const currentTime = root.querySelector<HTMLElement>('[data-current-time]')!
  const durationTime = root.querySelector<HTMLElement>('[data-duration-time]')!
  const view3d = root.querySelector<HTMLElement>('[data-music-3d]')!
  const toggle3d = root.querySelector<HTMLButtonElement>('[data-3d-toggle]')!
  const toggle3dLabel = root.querySelector<HTMLElement>('[data-3d-label]')!
  const toggleLabel = root.dataset.label3d ?? '3D'
  const toggle3dName = root.dataset.label3dName ?? 'Toggle 3D record player'
  const unavailable3dLabel = root.dataset.label3dUnavailable ?? '3D record player unavailable'

  let player3d: MusicPlayer3DHandle | null = null
  let loading3d = false
  let musicDisposed = false
  let unavailable3d = false
  let active = 0
  let controller: SpotifyController | null = null
  let frame: HTMLIFrameElement | null = null
  let duration = 0

  launch.hidden = false
  switcher.hidden = false
  toggle3d.hidden = false
  root.classList.add('enabled')

  const syncPlaybackUi = (playing: boolean) => {
    root.classList.toggle('playing', playing)
    launch.setAttribute('aria-label', `${playing ? pauseLabel : loadLabel}: ${tracks[active].name}`)
    player3d?.setPlaying(playing)
  }

  const renderTrack = (track: SerializedMusicTrack, index: number) => {
    active = index
    title.textContent = track.name
    artist.textContent = track.artist
    release.textContent = track.release
    link.href = track.sourceHref
    launch.setAttribute('aria-label', `${loadLabel}: ${track.name}`)
    sleeveTitle.textContent = track.name
    sleeveArtist.textContent = track.artist
    image.hidden = !track.image
    sleeve.hidden = Boolean(track.image)
    if (track.image) image.src = track.image
    note.hidden = !track.explicit
    if (track.explicit) {
      note.replaceChildren(
        Object.assign(document.createElement('span'), { textContent: explicitLabel }),
        document.createTextNode(` · ${track.description}`)
      )
    }
    selectors.forEach((selector, selectorIndex) => {
      selector.setAttribute('aria-pressed', String(selectorIndex === index))
    })
    player3d?.setTrack(track.name, track.artist)
  }

  const stopPlayer = () => {
    controller?.destroy()
    controller = null
    frame = null
    duration = 0
    host.replaceChildren()
    close.hidden = true
    seek.value = '0'
    currentTime.textContent = '0:00'
    durationTime.textContent = '0:00'
    syncPlaybackUi(false)
  }

  const mountTrack = async (index: number, autoplay = false) => {
    stopPlayer()
    renderTrack(tracks[index], index)
    const track = tracks[index]
    const nextFrame = document.createElement('iframe')
    nextFrame.title = `Spotify · ${track.name}`
    nextFrame.src = track.embedHref
    nextFrame.allow = 'autoplay; encrypted-media; picture-in-picture'
    nextFrame.referrerPolicy = 'no-referrer'
    nextFrame.allowFullscreen = true
    nextFrame.loading = 'lazy'
    frame = nextFrame
    host.replaceChildren(nextFrame)
    close.hidden = false
    try {
      await loadSpotifyApi()
      if (musicDisposed || frame !== nextFrame || !window.Spotify) return
      controller = await window.Spotify.IframeController(nextFrame, {
        width: '100%',
        height: '152'
      })
      controller.addListener('playback_update', (event) => {
        if (frame !== nextFrame) return
        const { position, duration: nextDuration, playing } = event.data
        duration = nextDuration
        currentTime.textContent = formatTime(position)
        durationTime.textContent = formatTime(duration)
        seek.value = duration > 0 ? String(Math.round((position / duration) * 1000)) : '0'
        syncPlaybackUi(playing)
      })
      if (autoplay) await controller.play()
    } catch (error) {
      spotifyApiFailed = true
      console.warn('[music] Spotify controls unavailable; using the native embed player', error)
      nextFrame.focus()
    }
  }

  selectors.forEach((selector, index) => {
    selector.addEventListener('click', () => {
      spotifyApiFailed = false
      spotifyApiPromise = null
      void mountTrack(index)
      launch.focus({ preventScroll: true })
    })
  })

  launch.addEventListener('click', () => {
    if (!controller) {
      if (spotifyApiFailed && frame) {
        frame.focus()
        return
      }
      void mountTrack(active, true)
      return
    }
    if (root.classList.contains('playing')) void controller.pause()
    else void controller.play()
  })

  seek.addEventListener('input', () => {
    if (!controller || duration <= 0) return
    void controller.seek((Number(seek.value) / 1000) * duration)
  })
  volume.addEventListener('input', () => {
    if (!controller) return
    void controller.setVolume(Number(volume.value) / 100)
  })

  const reset3d = () => {
    player3d?.dispose()
    player3d = null
    view3d.hidden = true
    root.classList.remove('three-d')
    toggle3d.setAttribute('aria-pressed', 'false')
    toggle3d.setAttribute('aria-label', toggle3dName)
    toggle3dLabel.textContent = toggleLabel
  }
  view3d.addEventListener('musicplayercontextlost', () => {
    reset3d()
    unavailable3d = true
    toggle3d.disabled = true
    toggle3d.setAttribute('aria-label', unavailable3dLabel)
    ;(close.hidden ? launch : close).focus({ preventScroll: true })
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
      const { mountMusicPlayer } = await import('./music-player-3d')
      if (musicDisposed) return
      const track = tracks[active]
      player3d = mountMusicPlayer(view3d, { trackName: track.name, artist: track.artist })
      if (musicDisposed) {
        player3d.dispose()
        player3d = null
        return
      }
      player3d.setPlaying(root.classList.contains('playing'))
      view3d.hidden = false
      root.classList.add('three-d')
      toggle3d.setAttribute('aria-pressed', 'true')
      toggle3dLabel.textContent = toggleLabel
    } catch (error) {
      console.warn('[music] 3D view unavailable', error)
      unavailable3d = true
      toggle3d.disabled = true
      toggle3d.setAttribute('aria-label', unavailable3dLabel)
      ;(close.hidden ? launch : close).focus({ preventScroll: true })
    } finally {
      loading3d = false
      toggle3d.disabled = unavailable3d
    }
  })

  close.addEventListener('click', () => {
    stopPlayer()
    launch.focus({ preventScroll: true })
  })
  document.querySelector('#library')?.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('.cover-trigger')) stopPlayer()
  })
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    musicDisposed = false
    if (!host.querySelector('iframe')) void mountTrack(active)
  })
  window.addEventListener('pagehide', () => {
    musicDisposed = true
    stopPlayer()
    reset3d()
  })

  renderTrack(tracks[0], 0)
}
