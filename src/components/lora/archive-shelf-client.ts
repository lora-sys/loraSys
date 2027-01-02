import {
  activeIndex,
  createScreenX,
  metricsFor,
  nearestByYear,
  relativeIndex,
  springStep,
  tapePose,
  withinWindow,
  type ShelfMetrics
} from '../../utils/shelf-geometry'

interface ShelfItem {
  name: string
  altName: string
  year: number
  medium: string
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

class ArchiveShelf extends HTMLElement {
  private cleanup?: () => void
  private observer?: IntersectionObserver
  private started = false

  connectedCallback() {
    if (this.cleanup || this.observer || this.started) return
    if (!('IntersectionObserver' in window)) {
      this.start()
      return
    }
    this.observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        this.start()
      },
      { rootMargin: '120px 0px' }
    )
    this.observer.observe(this)
    this.addEventListener('focusin', this.start, { once: true })
  }

  disconnectedCallback() {
    this.observer?.disconnect()
    this.observer = undefined
    this.removeEventListener('focusin', this.start)
    this.cleanup?.()
    this.cleanup = undefined
    this.started = false
  }

  private start = () => {
    this.observer?.disconnect()
    this.observer = undefined
    this.removeEventListener('focusin', this.start)
    if (this.cleanup || this.started) return
    this.started = true
    this.cleanup = this.setup()
  }

  private setup() {
    const data = this.querySelector<HTMLScriptElement>('[data-shelf-items]')
    const frame = this.querySelector<HTMLElement>('[data-shelf-frame]')
    const probe = this.querySelector<HTMLElement>('[data-shelf-probe]')
    const trigger = this.querySelector<HTMLButtonElement>('[data-cover-trigger]')
    const timeline = this.querySelector<HTMLElement>('[data-shelf-timeline]')
    const track = this.querySelector<HTMLElement>('[data-timeline-track]')
    const dot = this.querySelector<HTMLElement>('[data-timeline-dot]')
    const status = this.querySelector<HTMLElement>('[data-shelf-status]')
    const cursor = this.querySelector<HTMLElement>('[data-shelf-cursor]')
    const prev = this.querySelector<HTMLButtonElement>('[data-shelf-prev]')
    const next = this.querySelector<HTMLButtonElement>('[data-shelf-next]')
    const lines = [...this.querySelectorAll<HTMLElement>('[data-caption-line]')]
    const linesBox = this.querySelector<HTMLElement>('.caption-lines')
    const title = this.querySelector<HTMLElement>('[data-caption-title]')
    const subtitle = this.querySelector<HTMLElement>('[data-caption-sub]')
    const meta = this.querySelector<HTMLElement>('[data-caption-meta]')
    const tapes = [...this.querySelectorAll<HTMLElement>('[data-tape]')]
    const covers = [...this.querySelectorAll<HTMLImageElement>('.cover img')]
    const stage = this.querySelector<HTMLElement>('.shelf-stage')
    const tickEls = track ? [...track.querySelectorAll<HTMLElement>('.timeline-tick')] : []
    if (!data || !frame || !probe || !trigger || !timeline || !track || !dot || !status || !cursor)
      return
    if (!prev || !next || !title || !subtitle || !meta || !linesBox || tapes.length === 0) return

    const items: ShelfItem[] = JSON.parse(data.textContent ?? '[]')
    const count = items.length
    const total = count * 2
    const years = items.map((item) => item.year)
    const minYear = years[0]
    const span = Math.max(1, years[count - 1] - minYear)
    const openTemplate = this.dataset.labelOpen ?? ''
    const statusTemplate = this.dataset.labelStatus ?? ''
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const finePointer = matchMedia('(hover: hover) and (pointer: fine)')
    const reduced = () => motion.matches

    let metrics: ShelfMetrics = metricsFor(1, false)
    let screenX = createScreenX(metrics.U)
    let trackWidth = 0
    let s = Math.floor(count / 2)
    let target = s
    let index = s
    let settled = true
    let raf = 0
    let last = 0
    let inView = true
    let dragging = false
    let dragId = -1
    let dragStartX = 0
    let dragStartS = 0
    let suppressClick = false
    let hovered = -1
    let lift = 0
    let tilt = 0
    let tiltTarget = 0
    let timelineDrag = -1
    let cursorOn = false
    let pointerInside = false
    let pointerX = 0
    let pointerY = 0
    let cursorX = 0
    let cursorY = 0
    let swapToken = 0
    let leaving: Animation[] = []
    let warmed = false
    let dragTilt = 0
    let dragTiltTarget = 0
    let sheen = 0
    let sheenTarget = 0
    let sheenX = 0
    let sheenXTarget = 0
    let dragSamples: { x: number; y: number; t: number }[] = []
    let velocity = 0

    const warm = () => {
      if (warmed) return
      warmed = true
      covers.forEach((image) => (image.loading = 'eager'))
    }

    const render = () => {
      for (let v = 0; v < tapes.length; v++) {
        const tape = tapes[v]
        const r = relativeIndex(v, s, total)
        const pose = tapePose(r, metrics, screenX, v === hovered ? lift : 0, tilt)
        if (!pose.visible || !withinWindow(r, count)) {
          if (tape.style.visibility !== 'hidden') tape.style.visibility = 'hidden'
          continue
        }
        tape.style.visibility = 'visible'
        tape.style.transform = `translate3d(${pose.x.toFixed(2)}px, ${pose.y.toFixed(2)}px, ${pose.z.toFixed(2)}px) rotateX(${pose.rotateX.toFixed(2)}deg) rotateY(${pose.rotateY.toFixed(2)}deg)`
        tape.style.zIndex = String(Math.round(3000 + pose.z))
        tape.style.setProperty('--shade-spine', pose.shadeSpine.toFixed(3))
        tape.style.setProperty('--shade-cover', pose.shadeCover.toFixed(3))
        tape.style.setProperty('--open', pose.o.toFixed(3))
      }
    }

    const dotYear = (at: number) => {
      const whole = Math.floor(at)
      const frac = at - whole
      if (frac < 0.001) return years[((whole % count) + count) % count]
      const a = years[((whole % count) + count) % count]
      const b = years[(((whole + 1) % count) + count) % count]
      return a + (b - a) * frac
    }
    const placeDot = (at = index) => {
      const position = ((dotYear(at) - minYear) / span) * trackWidth
      dot.style.transform = `translateX(${position.toFixed(1)}px)`
    }

    const fitTitle = () => {
      title.style.fontSize = ''
      const available = linesBox.clientWidth - 2
      const natural = title.scrollWidth
      if (natural <= available) return
      const base = parseFloat(getComputedStyle(title).fontSize)
      title.style.fontSize = `${((base * available) / natural).toFixed(2)}px`
    }

    const showCaption = (item: ShelfItem) => {
      const apply = () => {
        title.textContent = item.name
        subtitle.textContent = item.altName
        meta.textContent = `${item.year} — ${item.medium}`
        fitTitle()
      }
      leaving.forEach((animation) => animation.cancel())
      leaving = []
      if (reduced() || !lines[0].animate) {
        apply()
        return
      }
      const token = ++swapToken
      leaving = lines.map((line) =>
        line.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-105%)' }], {
          duration: 110,
          easing: 'cubic-bezier(.4,0,1,1)',
          fill: 'forwards'
        })
      )
      Promise.all(leaving.map((animation) => animation.finished.catch(() => undefined))).then(
        () => {
          if (token !== swapToken) return
          leaving.forEach((animation) => animation.cancel())
          leaving = []
          apply()
          lines.forEach((line, i) =>
            line.animate([{ transform: 'translateY(105%)' }, { transform: 'translateY(0)' }], {
              duration: 240,
              delay: i * 30,
              easing: 'cubic-bezier(.2,.8,.2,1)',
              fill: 'backwards'
            })
          )
        }
      )
    }

    const describe = (item: ShelfItem) => {
      trigger.setAttribute('aria-label', openTemplate.replace('{name}', item.name))
      timeline.setAttribute('aria-valuenow', String(item.year))
      timeline.setAttribute('aria-valuetext', `${item.name} · ${item.year}`)
      status.textContent = statusTemplate
        .replace('{name}', item.name)
        .replace('{year}', String(item.year))
        .replace('{index}', String(index + 1))
        .replace('{count}', String(count))
    }

    const setActive = (nextIndex: number) => {
      if (nextIndex === index) return
      index = nextIndex
      tapes.forEach((tape, v) => tape.classList.toggle('is-active', v % count === index))
      const tickIndex = items[index].year - minYear
      tickEls.forEach((tick, i) => tick.classList.toggle('is-current', i === tickIndex))
      const item = items[index]
      trigger.dataset.itemIndex = String(index)
      describe(item)
      showCaption(item)
      placeDot()
    }

    const measure = () => {
      const H = probe.getBoundingClientRect().height
      metrics = metricsFor(H, window.innerWidth < 768)
      screenX = createScreenX(metrics.U)
      trackWidth = track.getBoundingClientRect().width
      render()
      placeDot()
    }

    const targetFor = (film: number) => {
      const base = Math.round(target)
      let delta = (((film - activeIndex(base, count)) % count) + count) % count
      if (delta > count / 2) delta -= count
      return base + delta
    }

    const tick = (now: number) => {
      raf = 0
      const dt = Math.min(50, now - last)
      last = now
      s = reduced() ? target : springStep(s, target, dt, dragging ? 18 : 5.2)
      if (!dragging && Math.abs(target - s) < 0.002) s = target
      if (Math.abs(s) > 4) {
        const shift = Math.trunc(s / total) * total
        s -= shift
        target -= shift
      }
      const liftTarget = hovered >= 0 ? 1 : 0
      lift = reduced() ? 0 : springStep(lift, liftTarget, dt, 12)
      tilt = reduced() ? 0 : springStep(tilt, tiltTarget, dt, 10)
      dragTilt = reduced() ? 0 : springStep(dragTilt, dragTiltTarget, dt, 9)
      sheen = reduced() ? 0 : springStep(sheen, sheenTarget, dt, 8)
      sheenX = reduced() ? 0 : springStep(sheenX, sheenXTarget, dt, 8)
      if (stage) {
        stage.style.transform =
          Math.abs(dragTilt) > 0.02 ? `rotateX(${dragTilt.toFixed(2)}deg)` : ''
      }
      this.style.setProperty('--sheen', sheen.toFixed(3))
      this.style.setProperty('--sheen-x', sheenX.toFixed(3))
      if (dragging) placeDot(s)
      if (cursorOn && pointerInside) {
        const follow = 1 - Math.exp((-16 * dt) / 1000)
        cursorX += (pointerX - cursorX) * follow
        cursorY += (pointerY - cursorY) * follow
        cursor.style.transform = `translate3d(${cursorX.toFixed(1)}px, ${cursorY.toFixed(1)}px, 0)`
      }
      settled = s === target
      render()
      setActive(activeIndex(s, count))
      trigger.classList.toggle('is-moving', !settled)
      const cursorSettled =
        !cursorOn ||
        !pointerInside ||
        (Math.abs(pointerX - cursorX) < 0.5 && Math.abs(pointerY - cursorY) < 0.5)
      const resting =
        settled &&
        Math.abs(lift - liftTarget) < 0.01 &&
        Math.abs(tilt - tiltTarget) < 0.05 &&
        Math.abs(dragTilt - dragTiltTarget) < 0.05 &&
        Math.abs(sheen - sheenTarget) < 0.01 &&
        cursorSettled
      if (!resting || dragging) kick()
    }

    const kick = () => {
      if (raf || !inView) return
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }

    const updateCursorMode = () => {
      cursorOn = finePointer.matches && !reduced()
      if (!cursorOn) {
        cursor.classList.remove('is-on')
        this.classList.remove('is-cursor-active')
      }
    }

    const setCursorState = (element: Element | null) => {
      cursor.classList.toggle(
        'is-open',
        Boolean(element?.closest('[data-cover-trigger]')) && settled
      )
      cursor.classList.toggle('is-spine', Boolean(element?.closest('[data-tape]')))
      cursor.classList.toggle('is-btn', Boolean(element?.closest('button, a, [role="slider"]')))
    }

    const controller = new AbortController()
    const { signal } = controller

    frame.addEventListener(
      'pointerdown',
      (event) => {
        if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return
        dragId = event.pointerId
        dragStartX = event.clientX
        dragStartS = s
      },
      { signal }
    )
    frame.addEventListener(
      'pointermove',
      (event) => {
        if (dragId === event.pointerId) {
          const dx = event.clientX - dragStartX
          const now = performance.now()
          dragSamples.push({ x: event.clientX, y: event.clientY, t: now })
          while (
            dragSamples.length > 6 ||
            (dragSamples.length > 2 && now - dragSamples[0].t > 120)
          ) {
            dragSamples.shift()
          }
          if (!dragging && Math.abs(dx) > 5) {
            dragging = true
            hovered = -1
            frame.setPointerCapture(dragId)
            frame.classList.add('is-dragging')
            timeline.classList.add('is-scrubbing')
          }
          if (dragging) {
            target = dragStartS - dx / (metrics.ws + metrics.gap)
            const first = dragSamples[0]
            const dt = Math.max(1, now - first.t)
            velocity = (event.clientX - first.x) / dt
            if (!reduced()) {
              dragTiltTarget = clamp(-velocity * 6, -7, 7)
              sheenTarget = clamp(Math.abs(velocity) * 1.1, 0, 1)
              sheenXTarget = clamp(velocity, -1, 1)
            }
            kick()
          }
          return
        }
        if (event.pointerType !== 'mouse') return
        const tape = (event.target as Element).closest<HTMLElement>('[data-tape]')
        const v = tape ? Number(tape.dataset.v) : -1
        const candidate = v >= 0 && Math.abs(relativeIndex(v, s, total)) >= 0.5 ? v : -1
        if (candidate !== hovered) {
          hovered = candidate
          kick()
        }
      },
      { signal }
    )
    const endDrag = (event: PointerEvent, cancelled: boolean) => {
      if (dragId !== event.pointerId) return
      if (dragging) {
        const fling =
          cancelled || reduced()
            ? 0
            : clamp((-velocity * 0.16 * 1000) / (metrics.ws + metrics.gap), -2.5, 2.5)
        target = Math.round(target + fling)
        suppressClick = !cancelled
        setTimeout(() => (suppressClick = false), 0)
        timeline.classList.remove('is-scrubbing')
      } else if (!cancelled) {
        const tape = (event.target as Element).closest<HTMLElement>('[data-tape]')
        if (tape) {
          const r = Math.round(relativeIndex(Number(tape.dataset.v), s, total))
          if (r !== 0) target = Math.round(s) + r
        }
      }
      if (frame.hasPointerCapture(dragId)) frame.releasePointerCapture(dragId)
      dragging = false
      dragId = -1
      dragSamples = []
      velocity = 0
      dragTiltTarget = 0
      sheenTarget = 0
      sheenXTarget = 0
      frame.classList.remove('is-dragging')
      kick()
    }
    frame.addEventListener('pointerup', (event) => endDrag(event, false), { signal })
    frame.addEventListener('pointercancel', (event) => endDrag(event, true), { signal })
    frame.addEventListener(
      'pointerleave',
      () => {
        if (dragging) return
        hovered = -1
        kick()
      },
      { signal }
    )
    frame.addEventListener(
      'click',
      (event) => {
        if (!suppressClick) return
        event.preventDefault()
        event.stopPropagation()
      },
      { capture: true, signal }
    )

    trigger.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType !== 'mouse' || reduced()) return
        const box = trigger.getBoundingClientRect()
        tiltTarget = clamp(((event.clientY - box.top) / box.height) * 2 - 1, -1, 1) * -5
        kick()
      },
      { signal }
    )
    trigger.addEventListener(
      'pointerleave',
      () => {
        tiltTarget = 0
        kick()
      },
      { signal }
    )

    prev.addEventListener(
      'click',
      () => {
        target = Math.round(target) - 1
        kick()
      },
      { signal }
    )
    next.addEventListener(
      'click',
      () => {
        target = Math.round(target) + 1
        kick()
      },
      { signal }
    )

    const pickYear = (clientX: number) => {
      const box = track.getBoundingClientRect()
      const ratio = clamp((clientX - box.left) / Math.max(1, box.width), 0, 1)
      target = targetFor(nearestByYear(years, minYear + ratio * span))
      kick()
    }
    timeline.addEventListener(
      'pointerdown',
      (event) => {
        if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return
        timelineDrag = event.pointerId
        timeline.setPointerCapture(timelineDrag)
        pickYear(event.clientX)
      },
      { signal }
    )
    timeline.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerId === timelineDrag) pickYear(event.clientX)
      },
      { signal }
    )
    const endTimeline = (event: PointerEvent) => {
      if (event.pointerId !== timelineDrag) return
      timelineDrag = -1
      if (timeline.hasPointerCapture(event.pointerId))
        timeline.releasePointerCapture(event.pointerId)
    }
    timeline.addEventListener('pointerup', endTimeline, { signal })
    timeline.addEventListener('pointercancel', endTimeline, { signal })

    this.addEventListener(
      'keydown',
      (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return
        if (event.key === 'ArrowLeft') target = Math.round(target) - 1
        else if (event.key === 'ArrowRight') target = Math.round(target) + 1
        else if (event.key === 'Home') target = targetFor(0)
        else if (event.key === 'End') target = targetFor(count - 1)
        else return
        event.preventDefault()
        kick()
      },
      { signal }
    )

    this.addEventListener(
      'archive-viewer:index',
      (event) => {
        target = targetFor((event as CustomEvent<number>).detail)
        kick()
      },
      { signal }
    )

    this.addEventListener(
      'archive-viewer:open',
      () => {
        this.classList.add('is-extracted')
        kick()
      },
      { signal }
    )
    this.addEventListener(
      'archive-viewer:close',
      () => {
        this.classList.remove('is-extracted')
        kick()
      },
      { signal }
    )

    this.addEventListener(
      'pointerenter',
      (event) => {
        if (!cursorOn || event.pointerType !== 'mouse') return
        if (
          document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-shelf-timeline]')
        ) {
          pointerInside = false
          return
        }
        cursorX = pointerX = event.clientX
        cursorY = pointerY = event.clientY
        pointerInside = true
        cursor.classList.add('is-on')
        this.classList.add('is-cursor-active')
        cursor.style.transform = `translate3d(${cursorX}px, ${cursorY}px, 0)`
        kick()
      },
      { signal }
    )
    this.addEventListener(
      'pointermove',
      (event) => {
        if (!cursorOn || event.pointerType !== 'mouse') return
        const target = event.target as Element | null
        if (target?.closest('[data-shelf-timeline]')) {
          pointerInside = false
          cursor.classList.remove('is-on')
          this.classList.remove('is-cursor-active')
          return
        }
        const wasOn = cursor.classList.contains('is-on')
        pointerX = event.clientX
        pointerY = event.clientY
        pointerInside = true
        if (!wasOn) {
          cursorX = pointerX
          cursorY = pointerY
          cursor.style.transform = `translate3d(${cursorX}px, ${cursorY}px, 0)`
        }
        cursor.classList.add('is-on')
        this.classList.add('is-cursor-active')
        setCursorState(target)
        kick()
      },
      { signal }
    )
    this.addEventListener(
      'pointerleave',
      () => {
        pointerInside = false
        cursor.classList.remove('is-on')
        this.classList.remove('is-cursor-active')
      },
      { signal }
    )

    const onMotionChange = () => {
      updateCursorMode()
      kick()
    }
    motion.addEventListener('change', onMotionChange, { signal })
    finePointer.addEventListener('change', updateCursorMode, { signal })

    const resize = new ResizeObserver(() => {
      measure()
      fitTitle()
      kick()
    })
    resize.observe(frame)
    resize.observe(track)
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      if (inView) {
        warm()
        kick()
      } else {
        pointerInside = false
        cursor.classList.remove('is-on')
        this.classList.remove('is-cursor-active')
        if (raf) {
          cancelAnimationFrame(raf)
          raf = 0
        }
      }
    })
    visibility.observe(this)

    updateCursorMode()
    measure()
    fitTitle()
    describe(items[index])
    tickEls.forEach((tick, i) =>
      tick.classList.toggle('is-current', i === items[index].year - minYear)
    )
    this.classList.add('is-ready')

    return () => {
      controller.abort()
      resize.disconnect()
      visibility.disconnect()
      leaving.forEach((animation) => animation.cancel())
      this.classList.remove('is-extracted')
      timeline.classList.remove('is-scrubbing')
      if (stage) stage.style.transform = ''
      if (raf) cancelAnimationFrame(raf)
    }
  }
}
if (!customElements.get('archive-shelf')) customElements.define('archive-shelf', ArchiveShelf)

const shelfMascotStage = document.querySelector<HTMLElement>('[data-shelf-mascot-3d]')
if (shelfMascotStage) {
  let shelfMochi: Awaited<
    ReturnType<typeof import('../../lib/bookshelf-3d').mountBookshelf3D>
  > | null = null
  let shelfMochiDisposed = false
  const mountShelfMochi = async () => {
    if (shelfMochi || shelfMochiDisposed) return
    try {
      const { mountBookshelf3D } = await import('../../lib/bookshelf-3d')
      if (shelfMochiDisposed) return
      const shelfRoot = document.querySelector<HTMLElement>('[data-label-pull]')
      const locale = document.documentElement.lang.toLowerCase().startsWith('en')
      const wakeLabel = shelfRoot?.dataset.labelWake ?? '叫醒 Mochi'
      shelfMascotStage.hidden = false
      shelfMochi = mountBookshelf3D(shelfMascotStage, {
        label: (zh: string, en: string) => (locale ? en : zh === '叫醒 Mochi' ? wakeLabel : zh)
      })
      if (shelfMochi) shelfMascotStage.hidden = false
    } catch {
      shelfMascotStage.hidden = true
    }
  }
  const mascotObserver = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      mascotObserver.disconnect()
      void mountShelfMochi()
    },
    { rootMargin: '160px' }
  )
  const mascotTarget = shelfMascotStage.closest<HTMLElement>('.shelf-heading') ?? shelfMascotStage
  mascotObserver.observe(mascotTarget)
  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return
    shelfMochiDisposed = true
    mascotObserver.disconnect()
    shelfMochi?.dispose()
    shelfMochi = null
  })
}
