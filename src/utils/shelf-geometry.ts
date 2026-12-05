/**
 * Arc geometry for the archive shelf: every tape is placed from its distance to the
 * active one, so the whole shelf is a pure function of one float (`s`).
 */
export interface ShelfMetrics {
  /** Tape height in px. Every other length is derived from it. */
  H: number
  /** Spine width. */
  ws: number
  /** Gap between neighbouring spines. */
  gap: number
  /** Cover width. */
  d: number
  /** Depth falloff: screen scale is 0.5 at arc length U. */
  U: number
  /** CSS perspective of the shelf. */
  P: number
}

export interface TapePose {
  r: number
  u: number
  /** 0 for neighbours, 1 for the active tape; smooth in between. */
  o: number
  scale: number
  x: number
  y: number
  z: number
  rotateX: number
  rotateY: number
  shadeSpine: number
  shadeCover: number
  visible: boolean
}

export const metricsFor = (H: number, compact: boolean): ShelfMetrics => ({
  H,
  ws: H * 0.169,
  gap: H * 0.035,
  d: H * 0.714,
  U: H * (compact ? 1.05 : 1.3),
  P: 1400
})

/** Signed distance from `s` to tape `v` on a ring of `total` tapes, in [-total/2, total/2). */
export const relativeIndex = (v: number, s: number, total: number) => {
  const r = (((v - s) % total) + total) % total
  return r >= total / 2 ? r - total : r
}

/** How far the active cover pushes its neighbours apart: -0.5 … 0.5. */
export const opening = (r: number) =>
  Math.abs(r) < 1 ? (r + Math.sin(Math.PI * r) / Math.PI) / 2 : Math.sign(r) * 0.5

/** Arc length from the shelf centre to relative index `r`. */
export const arcLength = (r: number, m: ShelfMetrics) =>
  r * (m.ws + m.gap) + (m.d - m.ws + 1.4 * m.gap) * opening(r)

export const scaleAt = (u: number, U: number) => 1 / (1 + Math.pow(Math.abs(u) / U, 1.6))

/**
 * Screen x for an arc length. It is the integral of `scaleAt`, so tapes keep their
 * on-screen spacing while the perspective shrinks them.
 */
export const createScreenX = (U: number) => {
  const step = 2
  const count = Math.ceil((3 * U) / step) + 2
  const table = new Float64Array(count)
  for (let i = 1; i < count; i++) table[i] = table[i - 1] + step * scaleAt((i - 0.5) * step, U)
  return (u: number) => {
    const position = Math.min(Math.abs(u) / step, count - 1.001)
    const i = Math.floor(position)
    const x = table[i] + (table[i + 1] - table[i]) * (position - i)
    return u < 0 ? -x : x
  }
}

const smoothstep = (t: number) => t * t * (3 - 2 * t)

export const tapePose = (
  r: number,
  m: ShelfMetrics,
  screenX: (u: number) => number,
  lift = 0,
  tiltX = 0
): TapePose => {
  const o = smoothstep(Math.max(0, 1 - Math.abs(r)))
  const u = arcLength(r, m)
  const scale = scaleAt(u, m.U)
  // World coordinates are pre-divided by the scale so the projected result lands on the arc.
  const k = 1 / scale
  return {
    r,
    u,
    o,
    scale,
    x: screenX(u) * k,
    y: (m.H * 0.5 * (1 - scale) * 0.42 + o * m.H * 0.012 - lift * m.H * 0.05) * k,
    z: m.P * (1 - k) + o * m.H * 0.1,
    rotateX: tiltX * o,
    rotateY: Math.sign(u) * Math.min(1, Math.abs(u) / m.U) * 26 * (1 - o) - 90 * o,
    shadeSpine: Math.min(0.6, o * 0.55 + (1 - scale) * 0.32),
    shadeCover: (1 - o) * 0.82,
    visible: Math.abs(u) <= m.U * 1.95
  }
}

/**
 * Each film is shown once: the copy nearer the centre wins the slot. Mid-step the two
 * copies of the opposite film sit exactly on the edge, so the left one keeps it.
 */
export const withinWindow = (r: number, count: number) => {
  const half = count / 2
  return Math.abs(r) < half || r === -half
}

export const activeIndex = (s: number, count: number) => ((Math.round(s) % count) + count) % count

/** Index of the film whose year is closest to `year`; ties go to the older film. */
export const nearestByYear = (years: number[], year: number) => {
  let best = 0
  for (let i = 1; i < years.length; i++) {
    if (Math.abs(years[i] - year) < Math.abs(years[best] - year)) best = i
  }
  return best
}

/** Frame-rate independent approach to a target; never overshoots. */
export const springStep = (current: number, target: number, dtMs: number, stiffness: number) =>
  current + (target - current) * (1 - Math.exp((-stiffness * dtMs) / 1000))
