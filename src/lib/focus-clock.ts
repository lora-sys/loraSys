import type { mountFocusClock } from './focus-clock-3d'

export type FocusClockState = 'idle' | 'running' | 'paused' | 'finished'
export const FOCUS_DURATION_SECONDS = 25 * 60

export const formatRemaining = (seconds: number) => {
  const safe = Math.max(0, Math.ceil(Number.isFinite(seconds) ? seconds : 0))
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}

export function initFocusClock(
  root: HTMLElement,
  stage: HTMLElement,
  onUpdate?: (phase: FocusClockState, seconds: number) => void
) {
  const duration = FOCUS_DURATION_SECONDS * 1000
  let phase: FocusClockState = 'idle'
  let remaining = duration
  let deadline = 0
  let timer = 0
  let dial: ReturnType<typeof mountFocusClock> | undefined
  let disposed = false

  const remainingMs = () => (phase === 'running' ? Math.max(0, deadline - Date.now()) : remaining)

  function sync() {
    window.clearTimeout(timer)
    const left = remainingMs()
    const completed = phase === 'running' && left === 0
    if (completed) {
      remaining = 0
      phase = 'finished'
    }
    const seconds = Math.ceil(left / 1000)
    if (stage.dataset.state !== phase) stage.dataset.state = phase
    if (stage.dataset.remaining !== String(seconds)) stage.dataset.remaining = String(seconds)
    onUpdate?.(phase, seconds)
    dial?.update(phase)
    if (completed) {
      stage.dispatchEvent(
        new CustomEvent('focusclockcomplete', { bubbles: true, detail: { state: phase } })
      )
    }
    if (phase === 'running' && !document.hidden) timer = window.setTimeout(sync, left % 1000 || 1000)
  }

  function toggle() {
    if (phase === 'running') {
      remaining = remainingMs()
      if (remaining > 0) phase = 'paused'
    } else {
      if (phase === 'finished') remaining = duration
      deadline = Date.now() + remaining
      phase = 'running'
    }
    sync()
  }

  function reset() {
    remaining = duration
    phase = 'idle'
    sync()
  }

  function releaseDial() {
    dial?.dispose()
    dial = undefined
    root.dataset.ready = 'false'
  }

  async function mount() {
    try {
      const { mountFocusClock } = await import('./focus-clock-3d')
      if (disposed) return
      dial = mountFocusClock(stage, root.lang === 'en-US' ? 'en' : 'zh', remainingMs)
      dial.update(phase)
      root.dataset.ready = 'true'
    } catch {
      releaseDial()
    }
  }

  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      void mount()
    },
    { rootMargin: stage.hasAttribute('data-focus-clock-stage') ? '200px' : '0px' }
  )
  observer.observe(root)
  stage.addEventListener('webglcontextlost', releaseDial, true)
  stage.addEventListener('click', toggle)
  stage.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    toggle()
  })
  document.addEventListener('visibilitychange', sync)
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) sync()
  })
  window.addEventListener('pagehide', (event) => {
    window.clearTimeout(timer)
    if (event.persisted) return
    disposed = true
    observer.disconnect()
    document.removeEventListener('visibilitychange', sync)
    releaseDial()
  })
  sync()
  return { toggle, reset }
}
