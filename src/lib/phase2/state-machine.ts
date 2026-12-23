/** Pure tonearm + disc state machine shared by the 3D scene and its tests. */

export type TurntablePhase =
  | 'resting'
  | 'dropping'
  | 'playing'
  | 'lifting'
  | 'sliding-out'
  | 'sliding-in'

export interface TurntableState {
  phase: TurntablePhase
  trackIndex: number
  pendingTrackIndex: number
  spin: number
  speed: number
  armDrop: number
  slide: number
}

export type TurntableEvent =
  | { type: 'PLAY' }
  | { type: 'PAUSE' }
  | { type: 'SELECT_TRACK'; index: number }
  | { type: 'TICK'; dt: number; reducedMotion: boolean }

const ARM_DURATION = 0.42
const SLIDE_DURATION = 0.4
// About one rotation per 2 seconds, slightly slower than 33⅓ rpm.
const TARGET_SPEED = Math.PI
const COAST_DECAY = 2.6

export function createTurntableState(trackIndex = 0): TurntableState {
  return {
    phase: 'resting',
    trackIndex,
    pendingTrackIndex: trackIndex,
    spin: 0,
    speed: 0,
    armDrop: 0,
    slide: 0
  }
}

export function stepTurntable(state: TurntableState, event: TurntableEvent): TurntableState {
  const next: TurntableState = { ...state }
  const dt = Math.min(0.05, Math.max(0, event.type === 'TICK' ? event.dt : 0))
  const reducedMotion = event.type === 'TICK' && event.reducedMotion

  switch (event.type) {
    case 'PLAY':
      if (next.phase === 'resting') next.phase = 'dropping'
      else if (next.phase === 'lifting') next.phase = next.slide > 0 ? 'sliding-in' : 'dropping'
      return next
    case 'PAUSE':
      if (
        next.phase === 'playing' ||
        next.phase === 'dropping' ||
        next.phase === 'sliding-out' ||
        next.phase === 'sliding-in'
      )
        next.phase = 'lifting'
      return next
    case 'SELECT_TRACK':
      if (event.index === next.trackIndex && next.phase === 'resting') return next
      next.pendingTrackIndex = event.index
      next.phase = 'sliding-out'
      return next
    case 'TICK':
      break
  }

  if (next.phase === 'dropping') {
    next.armDrop = Math.min(1, next.armDrop + dt / ARM_DURATION)
    if (next.armDrop >= 1) next.phase = 'playing'
  } else if (next.phase === 'lifting') {
    next.armDrop = Math.max(0, next.armDrop - dt / ARM_DURATION)
    next.slide = Math.max(0, next.slide - dt / SLIDE_DURATION)
    if (next.armDrop <= 0 && next.slide <= 0) {
      next.phase = 'resting'
      next.trackIndex = next.pendingTrackIndex
    }
  } else if (next.phase === 'sliding-out') {
    next.armDrop = Math.max(0, next.armDrop - dt / ARM_DURATION)
    if (next.armDrop <= 0) {
      if (reducedMotion) {
        next.trackIndex = next.pendingTrackIndex
        next.slide = 0
        next.phase = 'sliding-in'
        return next
      }
      next.slide = Math.min(1, next.slide + dt / SLIDE_DURATION)
      if (next.slide >= 1) {
        next.trackIndex = next.pendingTrackIndex
        next.phase = 'sliding-in'
      }
    }
  } else if (next.phase === 'sliding-in') {
    next.slide = Math.max(0, next.slide - dt / SLIDE_DURATION)
    if (next.slide <= 0) {
      next.armDrop = Math.min(1, next.armDrop + dt / ARM_DURATION)
      if (next.armDrop >= 1) next.phase = 'playing'
    }
  }

  if (reducedMotion) {
    next.speed = 0
    return next
  }
  if (next.phase === 'playing') {
    next.speed = Math.min(TARGET_SPEED, next.speed + dt * 4)
  } else {
    // Inertia: the disc coasts down over ~1.2s after the needle lifts.
    next.speed = Math.max(0, next.speed - dt * COAST_DECAY)
  }
  next.spin = (next.spin + next.speed * dt) % (Math.PI * 2)
  return next
}

/** True when the needle has landed on the disc and Spotify playback should be active. */
export function isNeedleDown(phase: TurntablePhase): boolean {
  return phase === 'playing'
}
