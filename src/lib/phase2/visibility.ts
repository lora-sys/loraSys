interface VisibilityGateOptions {
  onActivate: () => void
  onDeactivate: () => void
  onResize: () => void
}

export function createVisibilityGate(
  element: HTMLElement,
  options: VisibilityGateOptions
) {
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

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      intersecting = entries.some((entry) => entry.isIntersecting)
      sync()
    },
    { threshold: 0.05 }
  )
  const resizeObserver = new ResizeObserver(() => {
    if (!disposed) options.onResize()
  })

  document.addEventListener('visibilitychange', sync)
  window.addEventListener('pageshow', sync)
  intersectionObserver.observe(element)
  resizeObserver.observe(element)

  return {
    get active() {
      return active
    },
    dispose: () => {
      disposed = true
      active = false
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('pageshow', sync)
      intersectionObserver.disconnect()
      resizeObserver.disconnect()
    }
  }
}

export function createFrameLoop(
  isActive: () => boolean,
  render: () => void,
  onFrame: (now: number) => boolean
) {
  let frame = 0
  const cancel = () => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
  }
  const tick = (now: number) => {
    frame = 0
    if (!isActive()) return
    const keepGoing = onFrame(now)
    render()
    if (keepGoing) schedule()
  }
  const schedule = () => {
    if (frame || !isActive()) return
    frame = requestAnimationFrame(tick)
  }
  return { schedule, cancel }
}
