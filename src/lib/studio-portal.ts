// Shared state and overlay for the home Lora Lab entry <-> /room round trip.
// The CRT screen grows into the room and shrinks back to the entry card without a page flash.

export type StudioRect = { x: number; y: number; w: number; h: number }

export type StudioReturn = {
  progress: number
  y: number
  rect: StudioRect
  locale: string
  at: number
}

const RETURN_KEY = 'lorasys:studio-return'
const ENTER_KEY = 'lorasys:studio-enter'
const GO_KEY = 'lorasys:studio-return-go'
const MAX_AGE = 24 * 60 * 60 * 1000
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)'
const EASE_IN_OUT = 'cubic-bezier(0.65, 0, 0.35, 1)'

export const MASK_BOX: Record<'desktop' | 'mobile', StudioRect> = {
  desktop: { x: 0.5549, y: 0.4554, w: 0.1985, h: 0.2667 },
  mobile: { x: 0.424, y: 0.4621, w: 0.3072, h: 0.2083 }
}

const storage = (): Storage | null => {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

const read = (key: string) => {
  try {
    return storage()?.getItem(key) ?? null
  } catch {
    return null
  }
}

const write = (key: string, value: string) => {
  try {
    storage()?.setItem(key, value)
  } catch {
    /* private mode keeps the transition visual only */
  }
}

const drop = (key: string) => {
  try {
    storage()?.removeItem(key)
  } catch {
    /* ignore */
  }
}

const validRect = (value: unknown): value is StudioRect => {
  if (!value || typeof value !== 'object') return false
  const rect = value as StudioRect
  return [rect.x, rect.y, rect.w, rect.h].every((n) => typeof n === 'number' && Number.isFinite(n))
}

export const readStudioReturn = (): StudioReturn | null => {
  const raw = read(RETURN_KEY)
  if (!raw) return null
  try {
    const data = JSON.parse(raw) as StudioReturn
    if (
      typeof data.progress !== 'number' ||
      typeof data.y !== 'number' ||
      typeof data.locale !== 'string' ||
      typeof data.at !== 'number' ||
      !validRect(data.rect)
    ) {
      return null
    }
    if (Date.now() - data.at > MAX_AGE) return null
    return data
  } catch {
    return null
  }
}

export const saveStudioReturn = (progress: number, y: number, rect: StudioRect, locale: string) => {
  const data: StudioReturn = { progress: Math.min(1, Math.max(0, progress)), y, rect, locale, at: Date.now() }
  write(RETURN_KEY, JSON.stringify(data))
}

export const markStudioEnter = () => write(ENTER_KEY, '1')

export const consumeStudioEnter = () => {
  const on = read(ENTER_KEY) === '1'
  if (on) drop(ENTER_KEY)
  return on
}

export const markStudioReturnGo = () => write(GO_KEY, '1')

export const consumeStudioReturnGo = () => {
  const on = read(GO_KEY) === '1'
  if (on) drop(GO_KEY)
  return on
}

export const studioScreenUrl = (narrow: boolean, theme: 'day' | 'night') =>
  `${import.meta.env.BASE_URL.replace(/\/$/, '')}/room/lab/${narrow ? 'mobile' : 'desktop'}-${theme}-screen.webp`

export const studioRoomUrl = () =>
  `${import.meta.env.BASE_URL.replace(/\/$/, '')}/room/night-studio.webp`

export const fractionsOf = (rect: DOMRect): StudioRect => ({
  x: rect.left / window.innerWidth,
  y: rect.top / window.innerHeight,
  w: rect.width / window.innerWidth,
  h: rect.height / window.innerHeight
})

export const rectFromFractions = (rect: StudioRect): DOMRect =>
  new DOMRect(
    rect.x * window.innerWidth,
    rect.y * window.innerHeight,
    rect.w * window.innerWidth,
    rect.h * window.innerHeight
  )

// Intersection of the CRT mask, the scaled screen picture, and the stage box.
export const visibleScreenRect = (
  stage: DOMRect,
  narrow: boolean,
  vars: Record<string, number>
): DOMRect => {
  const box = MASK_BOX[narrow ? 'mobile' : 'desktop']
  const { cx, cy, tx, ty, itx, ity, zoom, k } = vars
  const originX = stage.left + cx * stage.width
  const originY = stage.top + cy * stage.height
  const map = (px: number, py: number) => ({
    x: originX + (px - originX) * zoom + tx * stage.width,
    y: originY + (py - originY) * zoom + ty * stage.height
  })
  const a = map(stage.left + box.x * stage.width, stage.top + box.y * stage.height)
  const b = map(
    stage.left + (box.x + box.w) * stage.width,
    stage.top + (box.y + box.h) * stage.height
  )
  const centerX = stage.left + stage.width / 2
  const centerY = stage.top + stage.height / 2
  const mapImage = (px: number, py: number) =>
    map(centerX + (px - centerX) * k + itx * stage.width, centerY + (py - centerY) * k + ity * stage.height)
  const c = mapImage(stage.left, stage.top)
  const d = mapImage(stage.right, stage.bottom)
  const left = Math.max(stage.left, a.x, Math.min(c.x, d.x))
  const top = Math.max(stage.top, a.y, Math.min(c.y, d.y))
  const right = Math.min(stage.right, b.x, Math.max(c.x, d.x))
  const bottom = Math.min(stage.bottom, b.y, Math.max(c.y, d.y))
  return new DOMRect(left, top, Math.max(1, right - left), Math.max(1, bottom - top))
}

const coverRect = (aspect: number, vw: number, vh: number) => {
  const width = Math.max(vw, vh * aspect)
  const height = Math.max(vh, vw / aspect)
  return { left: (vw - width) / 2, top: (vh - height) / 2, width, height }
}

const clipInset = (rect: { left: number; top: number; right: number; bottom: number }, vw: number, vh: number) =>
  `inset(${Math.max(0, rect.top).toFixed(2)}px ${Math.max(0, vw - rect.right).toFixed(2)}px ${Math.max(0, vh - rect.bottom).toFixed(2)}px ${Math.max(0, rect.left).toFixed(2)}px)`

type Portal = { done: Promise<void>; cancel: () => void }

const mount = () => {
  const node = document.createElement('div')
  node.className = 'studio-portal'
  node.dataset.studioPortal = ''
  node.setAttribute('aria-hidden', 'true')
  document.body.append(node)
  return node
}

const picture = (src: string, className: string, cover: ReturnType<typeof coverRect>) => {
  const img = document.createElement('img')
  img.className = className
  img.alt = ''
  img.decoding = 'sync'
  img.src = src
  img.style.left = `${cover.left}px`
  img.style.top = `${cover.top}px`
  img.style.width = `${cover.width}px`
  img.style.height = `${cover.height}px`
  return img
}

const waitFor = (img: HTMLImageElement, timeout: number) =>
  new Promise<void>((resolve) => {
    if (img.complete && img.naturalWidth > 0) return resolve()
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      resolve()
    }
    img.addEventListener('load', finish, { once: true })
    img.addEventListener('error', finish, { once: true })
    window.setTimeout(finish, timeout)
  })

export const createEnterOverlay = (opts: {
  narrow: boolean
  theme: 'day' | 'night'
  start: DOMRect
  reduced: boolean
}): Portal => {
  if (opts.reduced) return { done: Promise.resolve(), cancel: () => {} }
  const vw = window.innerWidth
  const vh = window.innerHeight
  const node = mount()
  const screen = picture(
    studioScreenUrl(opts.narrow, opts.theme),
    'studio-portal__screen',
    coverRect(opts.narrow ? 4 / 5 : 16 / 10, vw, vh)
  )
  const glow = document.createElement('div')
  glow.className = 'studio-portal__glow'
  const room = picture(studioRoomUrl(), 'studio-portal__room', coverRect(1312 / 736, vw, vh))
  room.style.opacity = '0'
  const startInset = clipInset(opts.start, vw, vh)
  screen.style.clipPath = startInset
  node.append(screen, glow, room)

  const animations = [
    screen.animate(
      [{ clipPath: startInset }, { clipPath: 'inset(0px 0px 0px 0px)' }],
      { duration: 560, easing: EASE_OUT, fill: 'forwards' }
    ),
    glow.animate([{ opacity: 0 }, { opacity: 0.85, offset: 0.55 }, { opacity: 0 }], {
      duration: 640,
      easing: 'ease-out',
      fill: 'forwards'
    })
  ]
  let cancelled = false
  const done = (async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 320))
    await waitFor(room, 600)
    if (cancelled) return
    await room
      .animate([{ opacity: 0 }, { opacity: 1 }], { duration: 230, easing: 'ease-out', fill: 'forwards' })
      .finished.catch(() => {})
  })()
  return {
    done,
    cancel: () => {
      cancelled = true
      for (const animation of animations) animation.cancel()
      node.remove()
    }
  }
}

export const createExitOverlay = (opts: {
  narrow: boolean
  theme: 'day' | 'night'
  target: DOMRect
  reduced: boolean
}): Portal => {
  if (opts.reduced) return { done: Promise.resolve(), cancel: () => {} }
  const vw = window.innerWidth
  const vh = window.innerHeight
  const node = mount()
  const room = picture(studioRoomUrl(), 'studio-portal__room', coverRect(1312 / 736, vw, vh))
  const screen = picture(
    studioScreenUrl(opts.narrow, opts.theme),
    'studio-portal__screen',
    coverRect(opts.narrow ? 4 / 5 : 16 / 10, vw, vh)
  )
  const targetInset = clipInset(opts.target, vw, vh)
  screen.style.opacity = '0'
  node.append(room, screen)

  const animations = [
    room.animate([{ clipPath: 'inset(0px 0px 0px 0px)' }, { clipPath: targetInset }], {
      duration: 460,
      easing: EASE_IN_OUT,
      fill: 'forwards'
    }),
    screen.animate([{ clipPath: 'inset(0px 0px 0px 0px)' }, { clipPath: targetInset }], {
      duration: 460,
      easing: EASE_IN_OUT,
      fill: 'forwards'
    }),
    room.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 220,
      delay: 90,
      easing: 'ease-out',
      fill: 'forwards'
    }),
    screen.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 220,
      delay: 90,
      easing: 'ease-out',
      fill: 'forwards'
    })
  ]
  let cancelled = false
  const done = new Promise<void>((resolve) => {
    window.setTimeout(() => resolve(), 480)
  })
  return {
    done: done.then(() => {
      if (cancelled) return
    }),
    cancel: () => {
      cancelled = true
      for (const animation of animations) animation.cancel()
      node.remove()
    }
  }
}

export const createRevealOverlay = (opts: {
  narrow: boolean
  theme: 'day' | 'night'
  start: DOMRect
  reduced: boolean
}): Portal => {
  if (opts.reduced) return { done: Promise.resolve(), cancel: () => {} }
  const vw = window.innerWidth
  const vh = window.innerHeight
  const node = mount()
  const screen = picture(
    studioScreenUrl(opts.narrow, opts.theme),
    'studio-portal__screen',
    coverRect(opts.narrow ? 4 / 5 : 16 / 10, vw, vh)
  )
  screen.style.clipPath = clipInset(opts.start, vw, vh)
  node.append(screen)
  const animation = node.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 200,
    easing: 'ease-out',
    fill: 'forwards'
  })
  let cancelled = false
  const done = animation.finished
    .then(() => {
      if (!cancelled) node.remove()
    })
    .catch(() => {
      if (!cancelled) node.remove()
    })
  return {
    done,
    cancel: () => {
      cancelled = true
      animation.cancel()
      node.remove()
    }
  }
}
