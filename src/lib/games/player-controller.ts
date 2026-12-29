import { initialPlayerState, playerReducer } from './player-state'
import type { PlayerEvent, PlayerState } from './player-state'
import type { PlayerTarget } from './catalog'

export interface PlayerFocusTarget {
  focus?: (options?: { preventScroll?: boolean }) => void
}

export interface PlayerFrame {
  onLoad(handler: () => void): void
  onError(handler: () => void): void
  remove(): void
}

export interface PlayerEnvironment {
  resolveSrc(target: PlayerTarget): string
  checkAvailability(url: string, signal: AbortSignal): Promise<boolean>
  mountFrame(url: string, target: PlayerTarget): PlayerFrame
  enterFullscreen(): Promise<boolean>
  leaveFullscreen(): Promise<void>
  pushHistory(targetId: string): void
  stepBackHistory(): void
  historyTargetId(): string | null
  getScrollY(): number
  scrollToY(y: number): void
  getActiveElement(): PlayerFocusTarget | null
  focusElement(element: PlayerFocusTarget | null): void
  onChange(state: PlayerState): void
  loadTimeoutMs?: number
}

export interface PlayerControllerOptions {
  onRequestFocus?: (state: PlayerState) => void
}

export class PlayerController {
  private state: PlayerState = initialPlayerState
  private frame: PlayerFrame | null = null
  private abort: AbortController | null = null
  private checkTimer: ReturnType<typeof setTimeout> | null = null
  private frameTimer: ReturnType<typeof setTimeout> | null = null
  private trigger: PlayerFocusTarget | null = null
  private savedScrollY = 0
  private disposed = false

  constructor(
    private readonly env: PlayerEnvironment,
    private readonly targets: Record<string, PlayerTarget>,
    private readonly options: PlayerControllerOptions = {}
  ) {}

  getState(): PlayerState {
    return this.state
  }

  open(targetId: string, trigger?: PlayerFocusTarget | null): void {
    if (this.state.status !== 'closed') return
    const target = this.targets[targetId]
    if (!target) return
    this.trigger = trigger ?? this.env.getActiveElement()
    this.savedScrollY = this.env.getScrollY()
    this.dispatch({ type: 'open', targetId })
    // Fullscreen must be requested inside the same click gesture.
    Promise.resolve(this.env.enterFullscreen()).then(
      (entered) => {
        if (!entered) this.dispatch({ type: 'fullscreen-denied' })
        else if (this.state.status === 'closed') void this.env.leaveFullscreen().catch(() => {})
      },
      () => this.dispatch({ type: 'fullscreen-denied' })
    )
    this.env.pushHistory(targetId)
    void this.load(target, this.state.attempt)
  }

  restore(targetId: string): void {
    if (this.state.status !== 'closed') return
    const target = this.targets[targetId]
    if (!target) return
    this.trigger = this.env.getActiveElement()
    this.savedScrollY = this.env.getScrollY()
    this.dispatch({ type: 'open', targetId })
    this.dispatch({ type: 'fullscreen-denied' })
    void this.load(target, this.state.attempt)
  }

  retry(): void {
    if (this.state.status !== 'error' || !this.state.targetId) return
    const target = this.targets[this.state.targetId]
    if (!target) return
    this.dispatch({ type: 'retry' })
    void this.load(target, this.state.attempt)
  }

  close(options: { fromHistory?: boolean } = {}): void {
    if (this.state.status === 'closed') return
    const targetId = this.state.targetId
    if (!options.fromHistory && targetId && this.env.historyTargetId() === targetId) {
      this.env.stepBackHistory()
    }
    this.cleanupInstance()
    this.dispatch({ type: 'close' })
    void this.env.leaveFullscreen().catch(() => {})
    this.env.scrollToY(this.savedScrollY)
    const trigger = this.trigger
    this.trigger = null
    this.env.focusElement(trigger)
  }

  handleHistoryBack(): void {
    if (this.state.status === 'closed') return
    this.close({ fromHistory: true })
  }

  handleFullscreenChange(isFullscreen: boolean): void {
    if (this.state.status === 'closed') return
    if (this.state.mode !== 'fullscreen') return
    if (!isFullscreen) this.close()
  }

  handleEscape(): void {
    if (this.state.status === 'closed') return
    if (this.state.mode === 'viewport') this.close()
  }

  dispose(): void {
    this.disposed = true
    this.cleanupInstance()
  }

  private dispatch(event: PlayerEvent): void {
    const next = playerReducer(this.state, event)
    if (next === this.state) return
    this.state = next
    this.env.onChange(next)
    this.options.onRequestFocus?.(next)
  }

  private async load(target: PlayerTarget, attempt: number): Promise<void> {
    this.clearTimers()
    this.abort?.abort()
    this.removeFrame()
    const abort = new AbortController()
    this.abort = abort
    const timeoutMs = this.env.loadTimeoutMs ?? 20_000
    this.checkTimer = setTimeout(() => abort.abort(), timeoutMs)
    let available = false
    try {
      available = await this.env.checkAvailability(this.env.resolveSrc(target), abort.signal)
    } catch {
      available = false
    } finally {
      if (this.checkTimer) {
        clearTimeout(this.checkTimer)
        this.checkTimer = null
      }
    }
    if (!this.isCurrent(attempt)) return
    if (!available) {
      this.dispatch({ type: 'failed', message: 'load-failed' })
      return
    }
    let frame: PlayerFrame
    try {
      frame = this.env.mountFrame(this.env.resolveSrc(target), target)
    } catch {
      this.dispatch({ type: 'failed', message: 'load-failed' })
      return
    }
    this.frame = frame
    this.frameTimer = setTimeout(() => {
      if (this.isCurrent(attempt) && this.state.status === 'loading') {
        this.dispatch({ type: 'failed', message: 'load-timeout' })
      }
    }, timeoutMs)
    frame.onLoad(() => {
      if (!this.isCurrent(attempt)) return
      if (this.frameTimer) {
        clearTimeout(this.frameTimer)
        this.frameTimer = null
      }
      this.dispatch({ type: 'loaded' })
    })
    frame.onError(() => {
      if (!this.isCurrent(attempt)) return
      if (this.frameTimer) {
        clearTimeout(this.frameTimer)
        this.frameTimer = null
      }
      this.dispatch({ type: 'failed', message: 'load-failed' })
    })
  }

  private isCurrent(attempt: number): boolean {
    return this.state.status === 'loading' && this.state.attempt === attempt && !this.disposed
  }

  private removeFrame(): void {
    if (!this.frame) return
    const frame = this.frame
    this.frame = null
    frame.remove()
  }

  private cleanupInstance(): void {
    this.clearTimers()
    this.abort?.abort()
    this.abort = null
    this.removeFrame()
  }

  private clearTimers(): void {
    if (this.checkTimer) {
      clearTimeout(this.checkTimer)
      this.checkTimer = null
    }
    if (this.frameTimer) {
      clearTimeout(this.frameTimer)
      this.frameTimer = null
    }
  }
}
