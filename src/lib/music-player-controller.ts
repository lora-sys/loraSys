import type { SerializedMusicTrack } from '@/data/music'

import type { VinylPlayer3DHandle } from './vinyl-player-3d'

type PlaybackUpdate = {
  position: number
  duration: number
  playing: boolean
}

type SpotifyController = {
  destroy: () => void
  addListener: (event: string, callback: (event: { data: PlaybackUpdate }) => void) => void
  loadUri: (uri: string) => void
  resume: () => void
  pause: () => void
  seekTo: (position: number) => void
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

export function initMusicPlayer(root: HTMLElement): void {
  const tracks = JSON.parse(root.dataset.tracks ?? '[]') as SerializedMusicTrack[]
  if (!tracks.length) return
  const explicitLabel = root.dataset.labelExplicit ?? 'Explicit'
  const toggleLabel = root.dataset.label3d ?? '3D'
  const toggle3dName = root.dataset.label3dName ?? 'Toggle 3D record player'
  const unavailable3dLabel = root.dataset.label3dUnavailable ?? '3D record player unavailable'
  const playLabel = root.dataset.labelPlay ?? 'Play'
  const pauseLabel = root.dataset.labelPause ?? 'Pause'
  const positionLabel = root.dataset.labelPosition ?? 'Playback position'
  const chooseRecordLabel = root.dataset.labelChooseRecord ?? 'Choose a record'
  const recordLabel = root.dataset.labelRecord ?? 'Record'
  const seekLabel = root.dataset.labelSeek ?? 'Seek'
  const label = (zh: string, en: string): string => {
    if (zh === '播放') return playLabel
    if (zh === '暂停') return pauseLabel
    if (zh === '播放进度') return positionLabel
    if (zh === '选择唱片') return chooseRecordLabel
    if (zh === '唱片') return recordLabel
    if (zh === '拖动进度') return seekLabel
    return en
  }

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
  const selectors = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-track-select]'))
  const view3d = root.querySelector<HTMLElement>('[data-music-3d]')!
  const toggle3d = root.querySelector<HTMLButtonElement>('[data-3d-toggle]')!
  const toggle3dLabel = root.querySelector<HTMLElement>('[data-3d-label]')!

  let player3d: VinylPlayer3DHandle | null = null
  let loading3d = false
  let musicDisposed = false
  let unavailable3d = false
  let active = 0
  let controller: SpotifyController | null = null
  let controllerFrame: HTMLIFrameElement | null = null
  let seeking3d = false

  switcher.hidden = tracks.length <= 1
  toggle3d.hidden = false
  root.classList.add('enabled')

  const setPlaying = (playing: boolean) => {
    root.classList.toggle('playing', playing)
    player3d?.setPlaying(playing)
  }

  const dropController = () => {
    controller?.destroy()
    controller = null
    controllerFrame = null
    setPlaying(false)
  }

  const attachController = async () => {
    if (!root.classList.contains('three-d') || !frame.isConnected) return
    if (controller && controllerFrame === frame) return
    dropController()
    try {
      await loadSpotifyApi()
      if (musicDisposed || !root.classList.contains('three-d') || !window.Spotify) return
      const next = await window.Spotify.IframeController(frame, { width: '100%', height: '152' })
      if (musicDisposed || !root.classList.contains('three-d')) {
        next.destroy()
        return
      }
      controller = next
      controllerFrame = frame
      next.addListener('playback_update', (event) => {
        if (controller !== next) return
        setPlaying(Boolean(event.data.playing))
        const duration = event.data.duration || 0
        if (duration > 0 && !seeking3d) {
          player3d?.setProgress(Math.min(1, Math.max(0, event.data.position / duration)))
        }
      })
    } catch (error) {
      console.warn('[music] Spotify playback sync unavailable for 3D view', error)
    }
  }

  const renderTrack = (index: number) => {
    active = index
    const track = tracks[index]
    title.textContent = track.name
    artist.textContent = track.artist
    release.textContent = track.release
    link.href = track.sourceHref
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
    frame.title = `Spotify · ${track.name}`
    if (frame.getAttribute('src') !== track.embedHref) {
      dropController()
      frame.src = track.embedHref
    }
    player3d?.setTrack(index, track.name, track.artist)
    if (root.classList.contains('three-d')) void attachController()
  }

  selectors.forEach((selector, index) => {
    selector.addEventListener('click', () => {
      spotifyApiFailed = false
      spotifyApiPromise = null
      renderTrack(index)
    })
  })

  const reset3d = () => {
    dropController()
    player3d?.dispose()
    player3d = null
    view3d.hidden = true
    view3d.replaceChildren()
    root.classList.remove('three-d')
    toggle3d.setAttribute('aria-pressed', 'false')
    toggle3d.setAttribute('aria-label', toggle3dName)
    toggle3dLabel.textContent = toggleLabel
  }
  view3d.addEventListener('vinylplayercontextlost', () => {
    reset3d()
    unavailable3d = true
    toggle3d.disabled = true
    toggle3d.setAttribute('aria-label', unavailable3dLabel)
    frame.focus({ preventScroll: true })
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
        onSeek: (progress) => {
          if (controller) {
            seeking3d = true
            controller.seekTo(Math.round(progress * (frame.dataset.duration ? Number(frame.dataset.duration) : 214000)))
            window.setTimeout(() => { seeking3d = false }, 250)
          }
        },
        onPlayToggle: () => {
          if (!controller) return
          if (root.classList.contains('playing')) controller.pause()
          else controller.resume()
        },
        onTrackSelect: (index) => {
          spotifyApiFailed = false
          spotifyApiPromise = null
          renderTrack(index)
        }
      })
      if (!player3d) throw new Error('Vinyl 3D unavailable')
      if (musicDisposed) {
        player3d.dispose()
        player3d = null
        return
      }
      view3d.hidden = false
      root.classList.add('three-d')
      toggle3d.setAttribute('aria-pressed', 'true')
      toggle3dLabel.textContent = toggleLabel
      void attachController()
    } catch (error) {
      console.warn('[music] 3D view unavailable', error)
      unavailable3d = true
      toggle3d.disabled = true
      toggle3d.setAttribute('aria-label', unavailable3dLabel)
      frame.focus({ preventScroll: true })
    } finally {
      loading3d = false
      toggle3d.disabled = unavailable3d
    }
  })

  // The 3D console uses its own localized labels through the shared label helper.
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    musicDisposed = false
  })
  window.addEventListener('pagehide', () => {
    musicDisposed = true
    reset3d()
  })

  renderTrack(0)
}
