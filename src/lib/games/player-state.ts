export type PlayerStatus = 'closed' | 'loading' | 'ready' | 'error'
export type PlayerMode = 'fullscreen' | 'viewport'

export interface PlayerState {
  status: PlayerStatus
  mode: PlayerMode
  targetId: string | null
  error: string | null
  attempt: number
}

export type PlayerEvent =
  | { type: 'open'; targetId: string }
  | { type: 'fullscreen-denied' }
  | { type: 'loaded' }
  | { type: 'failed'; message?: string }
  | { type: 'retry' }
  | { type: 'close' }

export const initialPlayerState: PlayerState = {
  status: 'closed',
  mode: 'viewport',
  targetId: null,
  error: null,
  attempt: 0
}

export const playerReducer = (state: PlayerState, event: PlayerEvent): PlayerState => {
  switch (event.type) {
    case 'open':
      if (state.status !== 'closed' || !event.targetId) return state
      return {
        status: 'loading',
        mode: 'fullscreen',
        targetId: event.targetId,
        error: null,
        attempt: state.attempt + 1
      }
    case 'fullscreen-denied':
      if (state.status === 'closed' || state.mode === 'viewport') return state
      return { ...state, mode: 'viewport' }
    case 'loaded':
      if (state.status !== 'loading') return state
      return { ...state, status: 'ready', error: null }
    case 'failed':
      if (state.status !== 'loading') return state
      return { ...state, status: 'error', error: event.message ?? 'load-failed' }
    case 'retry':
      if (state.status !== 'error') return state
      return { ...state, status: 'loading', error: null, attempt: state.attempt + 1 }
    case 'close':
      if (state.status === 'closed') return state
      return { ...initialPlayerState }
    default:
      return state
  }
}

export const isPlayerOpen = (state: PlayerState): boolean => state.status !== 'closed'
