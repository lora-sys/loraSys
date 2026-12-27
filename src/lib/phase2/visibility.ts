/** Shared visibility gate and render-loop scheduler for on-demand phase-2 WebGL stages. */
export interface VisibilityGateOptions {
  threshold?: number
  onActivate: () => void
  onDeactivate: () => void
  onResize?: () => void
}

export interface VisibilityGate {
  readonly active: boolean
  dispose: () => void
}

export function createVisibilityGate(
  element: HTMLElement,
  options: VisibilityGateOptions
): VisibilityGate {
  let intersecting = false
  let active = false
  let disposed = false

  const sync = () => {
    if (disposed) return
    const next = intersecting && !document.hidden
    if (next !== active) {
      active = next
      if (active) options.onActivate()
      else options.onDeactivate()
    }
  }

  const onVisibility = () => sync()
  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      intersecting = entries.some((entry) => entry.isIntersecting)
      sync()
    },
    { threshold: options.threshold ?? 0.05 }
  )
  const resizeObserver = options.onResize
    ? new ResizeObserver(() => {
        if (!disposed) options.onResize?.()
      })
    : null

  const onPageShow = () => sync()
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pageshow', onPageShow)
  intersectionObserver.observe(element)
  resizeObserver?.observe(element)

  return {
    get active() {
      return active
    },
    dispose: () => {
      disposed = true
      active = false
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pageshow', onPageShow)
      intersectionObserver.disconnect()
      resizeObserver?.disconnect()
    }
  }
}

export interface FrameLoop {
  schedule: () => void
  cancel: () => void
  readonly running: boolean
}

/** Schedule frames only while the gate is active; return true from onFrame to continue. */
export function createFrameLoop(
  gate: VisibilityGate,
  render: () => void,
  onFrame?: (now: number) => boolean
): FrameLoop {
  let frame = 0
  let running = false
  const cancel = () => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    running = false
  }
  const tick = (now: number) => {
    frame = 0
    if (!gate.active) {
      running = false
      return
    }
    const keepGoing = onFrame ? onFrame(now) : false
    render()
    if (keepGoing) schedule()
    else running = false
  }
  const schedule = () => {
    if (frame || !gate.active) return
    running = true
    frame = requestAnimationFrame(tick)
  }
  return {
    schedule,
    cancel,
    get running() {
      return running
    }
  }
}
