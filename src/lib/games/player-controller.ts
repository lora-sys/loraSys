import { initialPlayerState, playerReducer, type PlayerEvent, type PlayerState } from './player-state'
import type { PlayerTarget } from './catalog'

interface PlayerEnvironment {
  mountFrame(target: PlayerTarget): HTMLIFrameElement
  enterFullscreen(): Promise<boolean>
  leaveFullscreen(): Promise<void>
  pushHistory(targetId: string): void
  stepBackHistory(): void
  historyTargetId(): string | null
  onChange(state: PlayerState): void
}

export class PlayerController {
  private state: PlayerState = initialPlayerState
  private frame: HTMLIFrameElement | null = null
  private abort: AbortController | null = null
  private frameTimer: ReturnType<typeof setTimeout> | null = null
  private trigger: HTMLElement | null = null
  private savedScrollY = 0

  constructor(
    private readonly env: PlayerEnvironment,
    private readonly targets: Record<string, PlayerTarget>
  ) {}

  getState(): PlayerState {
    return this.state
  }

  open(targetId: string, trigger: HTMLElement): void {
    if (this.state.status !== 'closed') return
    const target = this.targets[targetId]
    if (!target) return
    this.trigger = trigger
    this.savedScrollY = window.scrollY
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
    void this.load(target)
  }

  restore(targetId: string): void {
    if (this.state.status !== 'closed') return
    const target = this.targets[targetId]
    if (!target) return
    this.trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
    this.savedScrollY = window.scrollY
    this.dispatch({ type: 'open', targetId })
    this.dispatch({ type: 'fullscreen-denied' })
    void this.load(target)
  }

  retry(): void {
    if (this.state.status !== 'error' || !this.state.targetId) return
    const target = this.targets[this.state.targetId]
    if (!target) return
    this.dispatch({ type: 'retry' })
    void this.load(target)
  }

  close(options: { fromHistory?: boolean } = {}): void {
    if (this.state.status === 'closed') return
    const targetId = this.state.targetId
    if (!options.fromHistory && targetId && this.env.historyTargetId() === targetId) {
      this.env.stepBackHistory()
    }
    this.dispose()
    this.dispatch({ type: 'close' })
    void this.env.leaveFullscreen().catch(() => {})
    window.scrollTo(0, this.savedScrollY)
    this.trigger?.focus({ preventScroll: true })
    this.trigger = null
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

  private dispatch(event: PlayerEvent): void {
    const next = playerReducer(this.state, event)
    if (next === this.state) return
    this.state = next
    this.env.onChange(next)
  }

  private async load(target: PlayerTarget): Promise<void> {
    this.dispose()
    const abort = new AbortController()
    this.abort = abort
    const timeoutMs = 20_000
    const checkTimer = setTimeout(() => abort.abort(), timeoutMs)
    let available = false
    try {
      const response = await fetch(target.src, {
        method: 'HEAD',
        cache: 'no-store',
        signal: abort.signal
      })
      available = response.ok || response.status === 405 || response.status === 501
    } catch {
      available = false
    } finally {
      clearTimeout(checkTimer)
    }
    if (this.abort !== abort) return
    if (!available) {
      this.dispatch({ type: 'failed' })
      return
    }
    let frame: HTMLIFrameElement
    try {
      frame = this.env.mountFrame(target)
    } catch {
      this.dispatch({ type: 'failed' })
      return
    }
    this.frame = frame
    const finish = (type: 'loaded' | 'failed') => {
      if (this.frame !== frame || this.state.status !== 'loading') return
      if (this.frameTimer) clearTimeout(this.frameTimer)
      this.frameTimer = null
      this.dispatch({ type })
    }
    this.frameTimer = setTimeout(() => finish('failed'), timeoutMs)
    frame.onload = () => finish('loaded')
    frame.onerror = () => finish('failed')
  }

  dispose(): void {
    if (this.frameTimer) clearTimeout(this.frameTimer)
    this.frameTimer = null
    this.abort?.abort()
    this.abort = null
    if (this.frame) {
      this.frame.src = 'about:blank'
      this.frame.remove()
      this.frame = null
    }
  }
}
