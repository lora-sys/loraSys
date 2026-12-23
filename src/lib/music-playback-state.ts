/** Pure playback-state rules shared by the turntable controller and its tests. */

export interface SpotifyPlaybackPayload {
  position?: number
  duration?: number
  isPaused?: boolean
  isBuffering?: boolean
  playingURI?: string
}

/** Spotify's playback_update is the only authority for whether audio is active. */
export function isPlaybackActive(payload: SpotifyPlaybackPayload | undefined): boolean {
  if (!payload || payload.isPaused !== false) return false
  const duration = payload.duration ?? 0
  const position = payload.position ?? 0
  // Spotify keeps isPaused=false at track end with position===duration.
  return !(duration > 0 && position >= duration)
}

/** The embed is only visible while expanded and Spotify is actually playing. */
export function shouldShowEmbed(expanded: boolean, playing: boolean): boolean {
  return expanded && playing
}
