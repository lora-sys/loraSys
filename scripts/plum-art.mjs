import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const PLUM_SEED = 73129
export const PLUM_DURATION = 4200

const anchors = [
  { id: 'north-east', x: 1.018, y: 0.055, angle: 2.53 },
  { id: 'south-west', x: -0.018, y: 0.89, angle: -0.47 },
  { id: 'north-west', x: 0.035, y: -0.025, angle: 1.12 },
  { id: 'south-east', x: 1.012, y: 0.985, angle: -2.18 }
]

function seededRandom(seed) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function anchorForViewport(anchor, width, height) {
  return [anchor.x * width, anchor.y * height]
}

function availableGrowth(anchor, width, height) {
  const unit = Math.min(width, height)
  const [x, y] = anchorForViewport(anchor, width, height)
  return Math.max(unit * 0.16, Math.hypot(x - width / 2, y - height / 2) - unit * 0.47)
}

/**
 * One seeded branch system in a 1000-unit local space. Anchors stay in viewport
 * fractions so the same geometry reaches every edge without cropping.
 */
export function createPlumGeometry() {
  const random = seededRandom(PLUM_SEED)
  const branches = []
  const buds = []

  const grow = ({ anchorIndex, x, y, angle, length, depth, start, end }) => {
    const steps = depth === 0 ? 10 : depth === 1 ? 7 : 5
    const points = [[x, y]]
    let previousX = x
    let previousY = y
    for (let step = 0; step < steps; step++) {
      angle += (random() - 0.5) * (depth === 0 ? 0.12 : 0.42)
      previousX += Math.cos(angle) * (length / steps)
      previousY += Math.sin(angle) * (length / steps)
      points.push([previousX, previousY])
    }
    branches.push({
      anchor: anchorIndex,
      depth,
      start,
      end,
      width: [2.5, 1.45, 0.9, 0.55][depth],
      points
    })

    if (depth === 3) {
      for (let bud = 0; bud < 2; bud++) {
        const point = points[points.length - 1 - bud * 2]
        buds.push({
          anchor: anchorIndex,
          x: point[0] + (random() - 0.5) * 8,
          y: point[1] + (random() - 0.5) * 8,
          radius: 3.2 + random() * 2.4,
          angle: random() * Math.PI,
          warm: random() > 0.38,
          start: end + bud * 0.018,
          end: end + 0.12 + bud * 0.018
        })
      }
      return
    }

    const count = depth === 0 ? 3 : depth === 1 ? 2 : 2
    const childStart = end
    const childEnd = end + [0, 0.22, 0.19, 0.16][depth + 1]
    for (let child = 0; child < count; child++) {
      const spread = (child - (count - 1) / 2) * (0.62 + random() * 0.3)
      const origin = points[Math.round(((child + 1) / (count + 1)) * (points.length - 1))]
      grow({
        anchorIndex,
        x: origin[0],
        y: origin[1],
        angle: angle + spread + (random() - 0.5) * 0.16,
        length: length * (0.57 + random() * 0.12),
        depth: depth + 1,
        start: childStart,
        end: childEnd
      })
    }
  }

  for (const [index, anchor] of anchors.entries()) {
    const [width, height] = index % 2 === 0 ? [1440, 900] : [390, 844]
    const travel = availableGrowth(anchor, width, height)
    const unit = Math.min(width, height)
    const length = ((travel * [1, 0.76, 0.52, 0.34][index] * 0.46) / unit) * 1000
    grow({
      anchorIndex: index,
      x: 0,
      y: 0,
      angle: anchor.angle,
      length,
      depth: 0,
      start: index * 0.012,
      end: index * 0.012 + 0.3
    })
  }

  return {
    version: 1,
    seed: PLUM_SEED,
    duration: PLUM_DURATION,
    anchors,
    branches,
    buds
  }
}

export function createPlumSketch(p, width, height, layer, geometry) {
  const { anchors, branches, buds } = geometry
  const unit = Math.min(width, height) / 1000

  p.setup = () => {
    p.createCanvas(width, height)
    p.pixelDensity(1)
    p.noLoop()
    p.noFill()
    p.stroke(0)
    p.strokeCap(p.ROUND)
    p.strokeJoin(p.ROUND)

    for (const branch of geometry.branches) {
      if (layer !== 'wood') continue
      const anchor = anchors[branch.anchor]
      const rootX = anchor.x * width
      const rootY = anchor.y * height
      p.push()
      p.translate(rootX, rootY)
      p.scale(unit)
      p.strokeWeight(branch.width)
      p.beginShape()
      for (const [x, y] of branch.points) p.vertex(x, y)
      p.endShape()
      p.pop()
    }

    if (layer === 'buds') {
      p.noStroke()
      p.fill(0)
      for (const bud of geometry.buds) {
        const anchor = anchors[bud.anchor]
        const rootX = anchor.x * width
        const rootY = anchor.y * height
        p.push()
        p.translate(rootX + bud.x * unit, rootY + bud.y * unit)
        p.rotate(bud.angle)
        p.ellipse(0, 0, bud.radius * 2.5 * unit, bud.radius * 1.75 * unit)
        p.pop()
      }
    }
  }
}

async function render() {
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href)
  const output = path.resolve(process.argv[2] || 'src/assets/art')
  await mkdir(output, { recursive: true })
  const geometry = createPlumGeometry()
  await writeFile(path.join(output, 'plum-geometry.json'), `${JSON.stringify(geometry)}\n`)

  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE })
  try {
    const page = await browser.newPage()
    await page.setContent('<main id="art"></main>')
    page.on('pageerror', (error) => console.error(error))
    await page.addScriptTag({ path: path.resolve('node_modules/p5/lib/p5.min.js') })
    await page.addScriptTag({
      content: `window.plumGeometry = ${JSON.stringify(geometry)}; window.createPlumSketch = ${createPlumSketch.toString()}`
    })
    for (const [name, width, height] of [
      ['wide', 1440, 900],
      ['narrow', 390, 844]
    ]) {
      for (const layer of ['wood', 'buds']) {
        const data = await page.evaluate(
          async ({ width, height, layer }) => {
            await new Promise((resolve) => {
              const host = document.createElement('div')
              document.querySelector('#art').replaceChildren(host)
              new window.p5(
                (p) => window.createPlumSketch(p, width, height, layer, window.plumGeometry),
                host
              )
              setTimeout(resolve, 250)
            })
            return document.querySelector('#art canvas').toDataURL('image/webp').split(',')[1]
          },
          { width, height, layer }
        )
        await writeFile(
          path.join(output, `plum-${layer}-${name}.webp`),
          Buffer.from(data, 'base64')
        )
      }
    }
  } finally {
    await browser.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await render()
