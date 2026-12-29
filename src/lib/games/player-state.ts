export interface PlayerState {
  status: 'closed' | 'loading' | 'ready' | 'error'
  mode: 'fullscreen' | 'viewport'
  targetId: string | null
}

export type PlayerEvent =
  | { type: 'open'; targetId: string }
  | { type: 'fullscreen-denied' }
  | { type: 'loaded' }
  | { type: 'failed' }
  | { type: 'retry' }
  | { type: 'close' }

export const initialPlayerState: PlayerState = {
  status: 'closed',
  mode: 'viewport',
  targetId: null
}

export const playerReducer = (state: PlayerState, event: PlayerEvent): PlayerState => {
  switch (event.type) {
    case 'open':
      if (state.status !== 'closed' || !event.targetId) return state
      return { status: 'loading', mode: 'fullscreen', targetId: event.targetId }
    case 'fullscreen-denied':
      if (state.status === 'closed' || state.mode === 'viewport') return state
      return { ...state, mode: 'viewport' }
    case 'loaded':
      if (state.status !== 'loading') return state
      return { ...state, status: 'ready' }
    case 'failed':
      if (state.status !== 'loading') return state
      return { ...state, status: 'error' }
    case 'retry':
      if (state.status !== 'error') return state
      return { ...state, status: 'loading' }
    case 'close':
      if (state.status === 'closed') return state
      return { ...initialPlayerState }
    default:
      return state
  }
}
