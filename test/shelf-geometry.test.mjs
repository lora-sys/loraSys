import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

// The shelf component and these tests share one geometry source.
const require = createRequire(import.meta.url)
const ts = require('typescript')
const source = await readFile(new URL('../src/utils/shelf-geometry.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }
})
const {
  metricsFor,
  relativeIndex,
  opening,
  arcLength,
  scaleAt,
  createScreenX,
  tapePose,
  withinWindow,
  activeIndex,
  nearestByYear,
  springStep
} = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

const H = 400
const metrics = metricsFor(H, false)
const screenX = createScreenX(metrics.U)
const close = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} vs ${expected}`)

test('relative index stays on the ring and wraps in both directions', () => {
  for (const total of [10, 22]) {
    for (let v = -total; v <= total * 2; v++) {
      for (const s of [0, 3, 5.4, -2.25, total - 0.5]) {
        const r = relativeIndex(v, s, total)
        assert.ok(r >= -total / 2 && r < total / 2, `r ${r} out of range for total ${total}`)
        close(relativeIndex(v + total, s, total), r, 1e-9, `v=${v} s=${s} wraps by one ring`)
      }
    }
  }
  assert.equal(relativeIndex(7, 5, 22), 2)
  assert.equal(relativeIndex(5, 5, 22), 0)
  assert.equal(relativeIndex(3, 5, 22), -2)
  assert.equal(relativeIndex(5 + 11, 5, 22), -11)
})

test('every film occupies exactly one visible slot on the ring', () => {
  // 6 is even: its half-step boundary is an integer, the case where both ring copies can meet.
  for (const count of [5, 6, 11]) {
    const total = count * 2
    for (const s of [0, 0.5, 2.3, count / 2, count - 0.4, count + 0.5]) {
      const seen = new Set()
      for (let v = 0; v < total; v++) {
        const r = relativeIndex(v, s, total)
        if (!withinWindow(r, count)) continue
        assert.ok(!seen.has(v % count), `film ${v % count} is visible twice at s=${s}`)
        seen.add(v % count)
      }
      assert.equal(seen.size, count, `every film keeps one slot at s=${s}`)
    }
  }
})

test('opening is odd, bounded and continuous at the cover edge', () => {
  assert.equal(opening(0), 0)
  close(opening(1 - 1e-9), 0.5, 1e-6, 'opening just inside r=1')
  assert.equal(opening(1), 0.5)
  assert.equal(opening(-1), -0.5)
  assert.equal(opening(4), 0.5)
  for (const r of [0.2, 0.5, 0.9]) close(opening(-r), -opening(r), 1e-12, `opening is odd at ${r}`)
})

test('arc length is odd and strictly increasing', () => {
  let previous = arcLength(-11, metrics)
  for (let r = -10.5; r <= 11; r += 0.5) {
    const u = arcLength(r, metrics)
    assert.ok(u > previous, `arc length must grow at r=${r}`)
    close(arcLength(-r, metrics), -u, 1e-9, `arc length is odd at ${r}`)
    previous = u
  }
  // The cover opens a gap of (d - ws) plus the extra spacing on each side of the centre.
  close(
    arcLength(1, metrics) - (metrics.ws + metrics.gap),
    0.5 * (metrics.d - metrics.ws + 1.4 * metrics.gap),
    1e-9,
    'centre gap'
  )
  // ...and that gap must push the next tape's centre clear of the cover's half width.
  assert.ok(arcLength(1, metrics) > metrics.d / 2, 'the next tape starts beyond the cover edge')
})

test('screen scale is 1 at the centre, 0.5 at U and keeps shrinking', () => {
  assert.equal(scaleAt(0, metrics.U), 1)
  close(scaleAt(metrics.U, metrics.U), 0.5, 1e-12, 'scale at U')
  close(scaleAt(-metrics.U, metrics.U), 0.5, 1e-12, 'scale is symmetric')
  let previous = 1
  for (let u = 0; u <= 3 * metrics.U; u += 20) {
    const scale = scaleAt(u, metrics.U)
    assert.ok(scale <= previous, `scale must not grow at u=${u}`)
    previous = scale
  }
})

test('screen x integrates the screen scale', () => {
  assert.equal(screenX(0), 0)
  close(screenX(-300), -screenX(300), 1e-9, 'screen x is odd')
  // Compare the lookup table with a much finer midpoint integration.
  const integrate = (limit) => {
    const step = 0.05
    let sum = 0
    for (let u = 0; u < limit; u += step) sum += step * scaleAt(u + step / 2, metrics.U)
    return sum
  }
  for (const u of [100, 400, 800, 1.95 * metrics.U]) {
    close(screenX(u), integrate(u), 1.5, `screen x at u=${u}`)
    assert.ok(screenX(u + 20) > screenX(u), `screen x must grow at u=${u}`)
  }
})

test('the active tape faces the viewer at the centre', () => {
  const pose = tapePose(0, metrics, screenX)
  assert.equal(pose.o, 1)
  assert.equal(pose.x, 0)
  assert.equal(pose.rotateY, -90)
  assert.equal(pose.rotateX, 0)
  assert.equal(pose.shadeCover, 0)
  assert.equal(pose.visible, true)
  close(pose.z, metrics.H * 0.1, 1e-9, 'active tape is pushed forward')
  close(pose.y, metrics.H * 0.012, 1e-9, 'active tape sits slightly lower')
})

test('neighbours keep their spine, turn toward their side and recede', () => {
  const right = tapePose(1, metrics, screenX)
  const left = tapePose(-1, metrics, screenX)
  assert.equal(right.o, 0)
  assert.equal(left.o, 0)
  assert.ok(right.x > 0 && left.x < 0, 'neighbours sit on their own side')
  close(left.x, -right.x, 1e-9, 'the arc is symmetric')
  assert.ok(right.rotateY > 0 && left.rotateY < 0, 'rotation follows the side')
  assert.ok(right.rotateY <= 26 && left.rotateY >= -26, 'rotation is capped at 26 degrees')
  assert.ok(right.z < 0 && left.z < 0, 'neighbours are behind the centre')
  assert.ok(right.scale < 1, 'neighbours are smaller')
  close(right.shadeCover, 0.82, 1e-12, 'neighbour covers are shaded')
  assert.ok(right.shadeSpine < 0.6, 'spine shade is capped')
})

test('tilt and lift only apply through the active weight', () => {
  const tilted = tapePose(0, metrics, screenX, 1, 8)
  assert.equal(tilted.rotateX, 8)
  close(tilted.y, metrics.H * (0.012 - 0.05), 1e-9, 'lift raises the tape')
  const neighbour = tapePose(1.5, metrics, screenX, 1, 8)
  assert.equal(neighbour.rotateX, 0)
})

test('tapes past the depth limit are hidden', () => {
  const compact = metricsFor(H, true)
  assert.equal(tapePose(10, metrics, screenX).visible, true)
  assert.equal(tapePose(11, metrics, screenX).visible, false)
  // Phones fall off faster: the same ring shows fewer tapes per side.
  assert.equal(tapePose(8, compact, createScreenX(compact.U)).visible, true)
  assert.equal(tapePose(9, compact, createScreenX(compact.U)).visible, false)
  for (let r = -10; r <= 10; r++) assert.equal(tapePose(r, metrics, screenX).visible, true, `r=${r}`)
})

test('active index and timeline lookup wrap cleanly', () => {
  assert.equal(activeIndex(0, 11), 0)
  assert.equal(activeIndex(11, 11), 0)
  assert.equal(activeIndex(-1, 11), 10)
  assert.equal(activeIndex(4.4, 11), 4)
  assert.equal(activeIndex(4.6, 11), 5)
  const years = [1986, 1987, 1987, 2005, 2006, 2007, 2010, 2011, 2013, 2014, 2017]
  assert.equal(nearestByYear(years, 1986), 0)
  assert.equal(nearestByYear(years, 1987), 1)
  assert.equal(nearestByYear(years, 1995), 1)
  assert.equal(nearestByYear(years, 1996), 1)
  assert.equal(nearestByYear(years, 1997), 3)
  assert.equal(nearestByYear(years, 2017), 10)
  assert.equal(nearestByYear(years, 3000), 10)
  assert.equal(nearestByYear(years, 1800), 0)
})

test('the spring approaches its target without overshooting', () => {
  let s = 0
  for (let i = 0; i < 200; i++) s = springStep(s, 1, 16.67, 5.2)
  close(s, 1, 1e-3, 'spring settles on the target')
  assert.ok(s <= 1, 'spring never passes the target')
  assert.equal(springStep(0, 0, 16, 5.2), 0)
  assert.equal(springStep(0.5, 1, 0, 5.2), 0.5)
  // A stiffer spring covers more ground in the same time.
  assert.ok(springStep(0, 1, 16, 18) > springStep(0, 1, 16, 5.2))
})
