import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export interface RoomPlacement {
  id: string
  x: number
  z: number
  y: number
  size: number
  axis: 'x' | 'y' | 'z'
  yaw: number
  hotspot?: string
}

export const placements: RoomPlacement[] = [
  { id: 'fence', x: -4.55, y: 0, z: -2.82, size: 1.75, axis: 'x', yaw: 0 },
  { id: 'desk', x: -2.55, y: 0, z: -1.48, size: 3.6, axis: 'x', yaw: 0, hotspot: 'desk' },
  {
    id: 'computer',
    x: -1.28,
    y: 1.36,
    z: -1.2,
    size: 0.55,
    axis: 'x',
    yaw: 0,
    hotspot: 'desk'
  },
  { id: 'stool', x: -2.55, y: 0, z: 0.02, size: 0.82, axis: 'x', yaw: 0 },
  { id: 'boy', x: -3.45, y: 0.02, z: 0.38, size: 2.18, axis: 'y', yaw: 1.48, hotspot: 'boy' },
  { id: 'lamp-yellow', x: -3.92, y: 1.36, z: -1.72, size: 0.62, axis: 'y', yaw: 0 },
  { id: 'rug', x: 0, y: 0.004, z: 0.9, size: 3.55, axis: 'x', yaw: 0 },
  { id: 'tree', x: 4.18, y: 0, z: -2.08, size: 3.48, axis: 'y', yaw: -0.16 },
  { id: 'sofa', x: 2.82, y: 0, z: -0.12, size: 1.58, axis: 'y', yaw: -0.08 },
  { id: 'mai', x: 2.85, y: 0.03, z: 0.9, size: 2.02, axis: 'y', yaw: -1.48, hotspot: 'mai' },
  { id: 'lamp-dark', x: 2.55, y: 0, z: -2.25, size: 1.45, axis: 'y', yaw: -0.35 }
]

type Solid = THREE.BufferGeometry
type Material = THREE.MeshStandardMaterial

const palette = {
  wood: '#a96f43',
  woodLight: '#c99a63',
  woodHoney: '#d7ad72',
  woodPale: '#e2c28e',
  woodDark: '#65452f',
  woodDeep: '#493427',
  leaf: '#617b58',
  leafLight: '#91a67b',
  blossom: '#e7a3b7',
  blossomLight: '#f4c4d0',
  blossomDeep: '#c97894',
  cream: '#f1e4c9',
  charcoal: '#303236',
  brass: '#b7884e',
  sage: '#899b7d',
  clay: '#bd7863'
}

function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Room textures require a 2D canvas context.')
  draw(ctx)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function woodTexture() {
  const texture = canvasTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#fff8ea'
    ctx.fillRect(0, 0, 512, 512)
    for (let line = 0; line < 44; line++) {
      const y = line * 12 + ((line * 17) % 9)
      ctx.strokeStyle = `rgba(91, 55, 31, ${0.025 + (line % 5) * 0.009})`
      ctx.lineWidth = line % 4 === 0 ? 2 : 1
      ctx.beginPath()
      ctx.moveTo(0, y)
      for (let x = 0; x <= 512; x += 32) {
        ctx.lineTo(x, y + Math.sin(x * 0.022 + line) * (2 + (line % 3)))
      }
      ctx.stroke()
    }
    const glow = ctx.createLinearGradient(0, 0, 0, 512)
    glow.addColorStop(0, 'rgba(255, 255, 255, .18)')
    glow.addColorStop(0.55, 'rgba(255, 255, 255, 0)')
    glow.addColorStop(1, 'rgba(83, 47, 24, .08)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, 512, 512)
  })
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  return texture
}

function drawCat(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.strokeStyle = '#6f513d'
  ctx.fillStyle = '#6f513d'
  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(-25, -12)
  ctx.lineTo(-31, -37)
  ctx.lineTo(-10, -25)
  ctx.quadraticCurveTo(0, -29, 10, -25)
  ctx.lineTo(31, -37)
  ctx.lineTo(25, -12)
  ctx.quadraticCurveTo(35, 15, 0, 28)
  ctx.quadraticCurveTo(-35, 15, -25, -12)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(-11, -1, 3, 0, Math.PI * 2)
  ctx.arc(11, -1, 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(-4, 9)
  ctx.lineTo(0, 13)
  ctx.lineTo(4, 9)
  ctx.stroke()
  ctx.restore()
}

function signTexture() {
  return canvasTexture(1024, 256, (ctx) => {
    ctx.fillStyle = '#f2e8d7'
    ctx.fillRect(0, 0, 1024, 256)
    ctx.strokeStyle = '#b99972'
    ctx.lineWidth = 12
    ctx.strokeRect(12, 12, 1000, 232)
    drawCat(ctx, 350, 126, 1.35)
    ctx.fillStyle = '#4a4037'
    ctx.font = '600 104px Georgia, serif'
    ctx.textBaseline = 'middle'
    ctx.fillText('Lora', 470, 134)
  })
}

function bannerTexture() {
  return canvasTexture(384, 512, (ctx) => {
    ctx.fillStyle = '#eee1c9'
    ctx.fillRect(0, 0, 384, 512)
    ctx.fillStyle = '#d9bfa0'
    ctx.fillRect(0, 0, 384, 28)
    ctx.fillRect(0, 484, 384, 28)
    drawCat(ctx, 192, 220, 2.2)
    ctx.fillStyle = '#8a6b50'
    ctx.font = '500 34px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.fillText('LORA LAB', 192, 396)
  })
}

function codeTexture() {
  return canvasTexture(1024, 576, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 1024, 576)
    gradient.addColorStop(0, '#20283a')
    gradient.addColorStop(1, '#121925')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 1024, 576)
    ctx.fillStyle = '#2c3548'
    ctx.fillRect(0, 0, 1024, 48)
    ;['#ee8b7c', '#e9c46a', '#82b98d'].forEach((color, i) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(28 + i * 30, 24, 8, 0, Math.PI * 2)
      ctx.fill()
    })
    const lines = [
      ['#c792ea', 'const ', '#82aaff', 'room ', '#d9dee8', '= createLab({'],
      ['#c792ea', '  mood: ', '#c3e88d', "'warm',"],
      ['#c792ea', '  ideas: ', '#d9dee8', 'true,'],
      ['#c792ea', '  lights: ', '#f78c6c', '3,'],
      ['#82aaff', '  build', '#d9dee8', ': () => {'],
      ['#d9dee8', '    return ', '#c3e88d', "'something good';"],
      ['#d9dee8', '  },'],
      ['#d9dee8', '});']
    ]
    ctx.font = '26px monospace'
    lines.forEach((parts, row) => {
      let x = 38
      ctx.fillStyle = '#59657a'
      ctx.fillText(String(row + 1).padStart(2, '0'), 20, 96 + row * 50)
      parts.forEach((part) => {
        ctx.fillStyle = part
        ctx.fillText(part, x, 96 + row * 50)
        x += ctx.measureText(part).width
      })
    })
  })
}

function sunsetTexture() {
  return canvasTexture(1024, 576, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 576)
    sky.addColorStop(0, '#706b9e')
    sky.addColorStop(0.46, '#e6a0a0')
    sky.addColorStop(0.72, '#f6c88d')
    sky.addColorStop(1, '#596b79')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 1024, 576)
    ctx.fillStyle = '#ffe2a2'
    ctx.beginPath()
    ctx.arc(710, 310, 72, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#59627f'
    ctx.beginPath()
    ctx.moveTo(0, 460)
    ctx.lineTo(240, 210)
    ctx.lineTo(470, 460)
    ctx.lineTo(690, 250)
    ctx.lineTo(1024, 460)
    ctx.lineTo(1024, 576)
    ctx.lineTo(0, 576)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#e9e4ec'
    ctx.beginPath()
    ctx.moveTo(130, 300)
    ctx.lineTo(240, 210)
    ctx.lineTo(350, 300)
    ctx.lineTo(280, 282)
    ctx.lineTo(238, 305)
    ctx.lineTo(200, 280)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(575, 338)
    ctx.lineTo(690, 250)
    ctx.lineTo(805, 338)
    ctx.lineTo(730, 318)
    ctx.lineTo(687, 342)
    ctx.lineTo(645, 316)
    ctx.closePath()
    ctx.fill()
  })
}

function keyboardTexture() {
  return canvasTexture(512, 160, (ctx) => {
    ctx.fillStyle = '#e8e1d5'
    ctx.fillRect(0, 0, 512, 160)
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 13; col++) {
        const x = 10 + col * 38
        const y = 10 + row * 35
        ctx.fillStyle = '#c9c1b5'
        ctx.beginPath()
        ctx.roundRect(x, y, 30, 26, 4)
        ctx.fill()
        ctx.fillStyle = 'rgba(255, 255, 255, .45)'
        ctx.fillRect(x + 4, y + 3, 22, 2)
      }
    }
    ctx.fillStyle = '#c9c1b5'
    ctx.beginPath()
    ctx.roundRect(150, 132, 210, 20, 4)
    ctx.fill()
  })
}

function shadowTexture() {
  return canvasTexture(128, 128, (ctx) => {
    const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 62)
    gradient.addColorStop(0, 'rgba(49, 35, 25, .38)')
    gradient.addColorStop(0.5, 'rgba(49, 35, 25, .19)')
    gradient.addColorStop(1, 'rgba(49, 35, 25, 0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 128, 128)
  })
}

export function buildRoom(scene: THREE.Scene): void {
  const materials = new Map<string, Material>()
  const batches = new Map<Material, Solid[]>()
  const transform = new THREE.Matrix4()
  const quaternion = new THREE.Quaternion()
  const position = new THREE.Vector3()
  const scale = new THREE.Vector3(1, 1, 1)
  const euler = new THREE.Euler()
  const grain = woodTexture()
  const solidBatchMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })
  const woodBatchMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: grain,
    roughness: 0.76
  })

  const material = (color: string, roughness = 0.82) => {
    const key = `${color}:${roughness}`
    let value = materials.get(key)
    if (!value) {
      value = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 })
      materials.set(key, value)
    }
    return value
  }

  const woodMaterial = (color: string) => {
    const key = `wood:${color}`
    let value = materials.get(key)
    if (!value) {
      value = new THREE.MeshStandardMaterial({ color, map: grain, roughness: 0.76, metalness: 0 })
      materials.set(key, value)
    }
    return value
  }

  const add = (
    geometry: Solid,
    mat: Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    position.set(x, y, z)
    euler.set(rx, ry, rz)
    quaternion.setFromEuler(euler)
    transform.compose(position, quaternion, scale)
    const flat = geometry.index ? geometry.toNonIndexed() : geometry
    if (flat !== geometry) geometry.dispose()
    flat.applyMatrix4(transform)
    const batchMaterial =
      mat.map === grain
        ? woodBatchMaterial
        : mat.emissive.getHex() === 0 && !mat.transparent
          ? solidBatchMaterial
          : mat
    if (batchMaterial !== mat) {
      const tint = mat.color
      const colors = new Float32Array(flat.attributes.position.count * 3)
      for (let i = 0; i < flat.attributes.position.count; i++)
        colors.set([tint.r, tint.g, tint.b], i * 3)
      flat.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    }
    const batch = batches.get(batchMaterial) ?? []
    batch.push(flat)
    batches.set(batchMaterial, batch)
  }

  const box = (
    w: number,
    h: number,
    d: number,
    color: string,
    x: number,
    y: number,
    z: number,
    radius = 0.04,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    const segments = Math.max(w, h, d) > 4 ? 2 : 1
    add(
      new RoundedBoxGeometry(w, h, d, segments, Math.min(radius, w / 3, h / 3, d / 3)),
      material(color),
      x,
      y,
      z,
      rx,
      ry,
      rz
    )
  }

  const woodBox = (
    w: number,
    h: number,
    d: number,
    color: string,
    x: number,
    y: number,
    z: number,
    radius = 0.04,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    const segments = Math.max(w, h, d) > 4 ? 2 : 1
    add(
      new RoundedBoxGeometry(w, h, d, segments, Math.min(radius, w / 3, h / 3, d / 3)),
      woodMaterial(color),
      x,
      y,
      z,
      rx,
      ry,
      rz
    )
  }

  const cylinder = (
    top: number,
    bottom: number,
    h: number,
    color: string,
    x: number,
    y: number,
    z: number,
    segments = 16
  ) => {
    add(new THREE.CylinderGeometry(top, bottom, h, segments), material(color), x, y, z)
  }

  const ball = (
    r: number,
    color: string,
    x: number,
    y: number,
    z: number,
    sx = 1,
    sy = 1,
    sz = 1
  ) => {
    const geometry = new THREE.SphereGeometry(r, 10, 6)
    geometry.scale(sx, sy, sz)
    add(geometry, material(color), x, y, z)
  }

  // A deep walnut base and staggered honey planks give the room a readable side wall.
  woodBox(10.8, 0.68, 6.8, palette.woodDeep, 0, -0.4, 0, 0.16)
  woodBox(10.92, 0.1, 6.92, palette.woodDark, 0, -0.09, 0, 0.12)
  woodBox(10.98, 0.07, 6.98, palette.brass, 0, -0.145, 0, 0.1)
  const plankColors = [palette.woodHoney, palette.woodPale, palette.woodLight, '#cfa06a']
  for (let row = 0; row < 11; row++) {
    const z = -3.08 + row * 0.616
    let x = -5.34
    let column = 0
    while (x < 5.25) {
      const width = Math.min(1.72 + ((row + column) % 3) * 0.34, 5.34 - x)
      woodBox(
        width - 0.018,
        0.1,
        0.596,
        plankColors[(row * 3 + column) % plankColors.length],
        x + width / 2,
        -0.05,
        z,
        0.018
      )
      x += width
      column++
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = -4.8 + i * 1.2
    woodBox(1.16, 0.48, 0.045, i % 2 ? palette.wood : palette.woodDark, x, -0.4, 3.414, 0.018)
  }
  for (let i = 0; i < 5; i++) {
    woodBox(
      0.045,
      0.48,
      1.18,
      i % 2 ? palette.wood : palette.woodDark,
      5.414,
      -0.4,
      -2.55 + i * 1.25,
      0.018
    )
  }
  woodBox(4.5, 0.2, 0.66, palette.wood, -2.5, -0.16, 3.72, 0.06)
  woodBox(4.5, 0.2, 0.66, palette.woodLight, -2.5, -0.38, 4.2, 0.06)
  woodBox(4.5, 0.2, 0.66, palette.woodHoney, -2.5, -0.6, 4.68, 0.06)

  // The original rug and low table form one quiet foreground group.
  cylinder(0.8, 0.8, 0.1, palette.woodHoney, 0, 0.49, 1.08, 40)
  cylinder(0.68, 0.74, 0.08, palette.wood, 0, 0.41, 1.08, 32)
  cylinder(0.12, 0.16, 0.34, palette.woodDark, 0, 0.22, 1.08, 16)
  cylinder(0.3, 0.34, 0.05, palette.woodDeep, 0, 0.055, 1.08, 20)
  box(0.4, 0.025, 0.28, palette.clay, -0.24, 0.555, 1.01, 0.012, 0, 0.22, 0)
  box(0.35, 0.02, 0.24, palette.cream, -0.24, 0.572, 1.01, 0.006, 0, 0.22, 0)
  box(0.36, 0.02, 0.26, '#718b96', 0.02, 0.555, 1.27, 0.012, 0, -0.16, 0)
  box(0.31, 0.024, 0.22, '#eee2c8', 0.02, 0.57, 1.27, 0.006, 0, -0.16, 0)
  cylinder(0.11, 0.12, 0.035, palette.brass, 0.36, 0.56, 0.92, 20)
  cylinder(0.018, 0.018, 0.18, palette.brass, 0.36, 0.665, 0.92, 12)
  const lampGlow = material('#ffe7a8', 0.62)
  lampGlow.emissive.set('#ffd27a')
  lampGlow.emissiveIntensity = 0.75
  add(new THREE.CylinderGeometry(0.07, 0.13, 0.14, 20), lampGlow, 0.36, 0.775, 0.92)

  // The pergola stays timber-forward; a few warm bulbs suggest late afternoon.
  for (const x of [-4.55, -0.62]) {
    for (const z of [-2.52, -0.42]) woodBox(0.18, 3.25, 0.18, palette.wood, x, 1.63, z, 0.035)
  }
  woodBox(4.2, 0.2, 0.22, palette.woodDark, -2.58, 3.24, -2.52, 0.04)
  woodBox(4.2, 0.2, 0.22, palette.woodDark, -2.58, 3.24, -0.42, 0.04)
  for (let x = -4.5; x <= -0.7; x += 0.52)
    woodBox(0.13, 0.14, 2.35, palette.woodLight, x, 3.34, -1.47, 0.025)
  woodBox(0.16, 0.16, 2.35, palette.wood, -4.55, 3.46, -1.47, 0.03)
  woodBox(0.16, 0.16, 2.35, palette.wood, -0.62, 3.46, -1.47, 0.03)
  for (let i = 0; i < 8; i++) {
    const x = -4.5 + (i % 4) * 0.24
    const y = 3.12 - Math.floor(i / 4) * 0.22
    ball(
      0.12,
      i % 3 ? palette.leaf : palette.leafLight,
      x,
      y,
      -2.4 + (i % 4) * 0.08,
      1.25,
      0.55,
      0.8
    )
  }
  for (let i = 0; i < 6; i++) {
    const x = -4.25 + i * 0.66
    cylinder(0.012, 0.012, 0.16, palette.woodDeep, x, 3.08, -0.44, 8)
    ball(0.055, '#ffe3a3', x, 2.98, -0.44, 1, 1.25, 1)
  }

  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.96),
    new THREE.MeshStandardMaterial({
      map: bannerTexture(),
      roughness: 0.95,
      side: THREE.DoubleSide
    })
  )
  banner.position.set(-4.39, 2.27, -0.34)
  banner.rotation.y = Math.PI / 2
  scene.add(banner)
  woodBox(0.82, 0.045, 0.045, palette.woodDark, -4.39, 2.83, -0.34, 0.015)

  // Two hand-painted screens belong to the desk hotspot group.
  const deskHotspot = new THREE.Group()
  deskHotspot.name = 'room-hotspot-desk'
  deskHotspot.userData.hotspot = 'desk'
  for (const [x, map] of [
    [-3.13, codeTexture()],
    [-1.97, sunsetTexture()]
  ] as const) {
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.94, 0.53),
      new THREE.MeshStandardMaterial({
        map,
        roughness: 0.38,
        emissive: '#ffffff',
        emissiveMap: map,
        emissiveIntensity: 0.12
      })
    )
    screen.position.set(x, 1.69, -1.78)
    deskHotspot.add(screen)
    box(1.01, 0.6, 0.055, palette.charcoal, x, 1.69, -1.81, 0.025)
    box(0.08, 0.28, 0.07, palette.charcoal, x, 1.4, -1.83, 0.015)
    box(0.38, 0.035, 0.2, palette.charcoal, x, 1.375, -1.81, 0.015)
  }
  scene.add(deskHotspot)

  // Keyboard, mouse, mug and desk plant keep the work surface lived-in.
  box(1.12, 0.055, 0.36, '#e8e1d5', -2.75, 1.39, -0.96, 0.025)
  const keyboard = new THREE.Mesh(
    new THREE.PlaneGeometry(1.04, 0.32),
    new THREE.MeshStandardMaterial({ map: keyboardTexture(), roughness: 0.9 })
  )
  keyboard.rotation.x = -Math.PI / 2
  keyboard.position.set(-2.75, 1.421, -0.96)
  scene.add(keyboard)
  ball(0.11, '#e9e3d9', -1.93, 1.445, -0.96, 0.8, 0.5, 1.2)
  cylinder(0.11, 0.1, 0.24, '#d8a47d', -1.17, 1.492, -0.96, 18)
  cylinder(0.075, 0.075, 0.035, '#6d4a35', -1.17, 1.622, -0.96, 18)
  cylinder(0.13, 0.1, 0.2, '#c78662', -4.1, 1.472, -2.08, 16)
  for (let i = 0; i < 7; i++)
    ball(
      0.12,
      i % 2 ? palette.leaf : palette.leafLight,
      -4.1 + Math.sin(i * 2.1) * 0.12,
      1.692 + (i % 3) * 0.08,
      -2.08 + Math.cos(i * 2.1) * 0.1,
      0.55,
      1.4,
      0.65
    )

  // The shelf is moved clear of the sakura canopy and merged into one mesh.
  const shelf = new THREE.Group()
  shelf.name = 'room-hotspot-books'
  shelf.userData.hotspot = 'books'
  shelf.position.set(1.22, 0, -2.5)
  const shelfParts: Solid[] = []
  const shelfBox = (
    w: number,
    h: number,
    d: number,
    color: string,
    x: number,
    y: number,
    z: number,
    radius = 0.02
  ) => {
    const geometry = new RoundedBoxGeometry(w, h, d, 1, radius)
    geometry.translate(x, y, z)
    const tint = new THREE.Color(color)
    const colors = new Float32Array(geometry.attributes.position.count * 3)
    for (let i = 0; i < geometry.attributes.position.count; i++)
      colors.set([tint.r, tint.g, tint.b], i * 3)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    shelfParts.push(geometry)
  }
  shelfBox(1.5, 2.28, 0.12, palette.woodDark, 0, 1.14, -0.2)
  shelfBox(0.12, 2.28, 0.46, palette.wood, -0.69, 1.14, 0)
  shelfBox(0.12, 2.28, 0.46, palette.wood, 0.69, 1.14, 0)
  for (const y of [0.08, 0.63, 1.18, 1.73, 2.24])
    shelfBox(1.5, 0.09, 0.46, palette.woodLight, 0, y, 0)
  const bookColors = ['#78907c', '#b97661', '#c9a15f', '#687f93', '#94788e', '#d8c8a7']
  for (let level = 0; level < 4; level++) {
    let x = -0.56
    for (let i = 0; i < 8; i++) {
      const width = 0.09 + (i % 3) * 0.018
      const height = 0.3 + ((i + level) % 4) * 0.045
      if (x + width > 0.57) break
      shelfBox(
        width,
        height,
        0.29,
        bookColors[(i + level * 2) % bookColors.length],
        x + width / 2,
        0.15 + level * 0.55 + height / 2,
        0.035
      )
      x += width + 0.035
    }
  }
  shelfBox(0.3, 0.12, 0.28, '#d7b18b', 0.42, 0.22, 0.02)
  shelfBox(0.22, 0.22, 0.2, '#efe4d2', -0.43, 1.34, 0.02)
  shelfBox(0.09, 0.16, 0.08, '#efe4d2', -0.48, 1.51, 0.02)
  shelfBox(0.09, 0.16, 0.08, '#efe4d2', -0.38, 1.51, 0.02)
  const shelfMesh = new THREE.Mesh(
    mergeGeometries(shelfParts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
  )
  shelfParts.forEach((geometry) => geometry.dispose())
  shelfMesh.castShadow = true
  shelfMesh.receiveShadow = true
  shelf.add(shelfMesh)
  scene.add(shelf)

  // Sage cushions and a dark reading lamp sit behind the sofa, never in front of it.
  box(0.52, 0.42, 0.2, palette.sage, 2.5, 0.73, 0.02, 0.09, -0.12, 0.02, -0.16)
  box(0.4, 0.34, 0.18, palette.clay, 3.12, 0.68, 0.04, 0.08, 0.1, -0.02, 0.14)

  // The supplied sakura carries the canopy; keep only its planter.
  cylinder(0.55, 0.44, 0.44, '#a97455', 4.18, 0.23, -2.08, 24)
  cylinder(0.49, 0.49, 0.045, palette.woodDeep, 4.18, 0.46, -2.08, 24)

  // Pots and lanterns are sparse enough to read as a composed courtyard.
  const pot = (x: number, z: number, size = 1) => {
    cylinder(0.2 * size, 0.15 * size, 0.34 * size, '#b9805e', x, 0.18 * size, z, 18)
    cylinder(0.17 * size, 0.17 * size, 0.025, palette.woodDeep, x, 0.36 * size, z, 18)
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4
      ball(
        0.14 * size,
        i % 2 ? palette.leaf : palette.leafLight,
        x + Math.cos(a) * 0.12 * size,
        (0.5 + (i % 3) * 0.1) * size,
        z + Math.sin(a) * 0.12 * size,
        0.55,
        1.5,
        0.65
      )
    }
  }
  pot(-4.62, 1.92, 1.12)
  pot(4.58, 1.98, 0.86)
  pot(0.18, -2.42, 0.66)
  for (const [x, z] of [
    [-0.7, -1.72],
    [1.18, -2.32]
  ] as const) {
    box(0.22, 0.32, 0.22, '#f3d99d', x, 0.18, z, 0.035)
    box(0.16, 0.23, 0.16, '#ffe9b5', x, 0.19, z, 0.02)
    box(0.27, 0.05, 0.27, palette.woodDeep, x, 0.37, z, 0.015)
  }

  // The cat sign sits on the thick front face rather than floating above the floor.
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.45, 0.5),
    new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.88 })
  )
  sign.position.set(1.18, -0.37, 3.445)
  scene.add(sign)
  woodBox(2.58, 0.6, 0.07, palette.woodLight, 1.18, -0.37, 3.405, 0.06)

  // One soft pool anchors the plinth; smaller pools ground each major object.
  const shadowMap = shadowTexture()
  const addShadow = (
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    opacity: number,
    target: Solid[]
  ) => {
    const geometry = new THREE.PlaneGeometry(w, d)
    geometry.rotateX(-Math.PI / 2)
    geometry.translate(x, y, z)
    const colors = new Float32Array(geometry.attributes.position.count * 4)
    for (let i = 0; i < geometry.attributes.position.count; i++)
      colors.set([1, 1, 1, opacity], i * 4)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4))
    target.push(geometry)
  }
  const shadowGeometry: Solid[] = []
  addShadow(0.3, -0.755, 0.45, 13.4, 9.2, 0.72, shadowGeometry)
  for (const [x, z, w, d, opacity] of [
    [-2.55, -1.48, 4.1, 2.15, 0.82],
    [-2.55, 0.02, 0.95, 0.95, 0.88],
    [-2.45, 0.92, 1.2, 0.9, 1],
    [-4.55, -2.82, 1.9, 0.75, 0.68],
    [4.18, -2.08, 2.15, 1.9, 0.9],
    [2.82, -0.12, 2.2, 1.95, 1],
    [1.28, 1.24, 1.2, 1.05, 1],
    [0, 1.08, 2.15, 2.05, 0.52],
    [2.55, -2.25, 0.9, 0.72, 0.72],
    [1.22, -2.5, 1.8, 0.8, 0.66],
    [-4.62, 1.92, 0.8, 0.8, 0.62],
    [4.58, 1.98, 0.7, 0.7, 0.58]
  ] as const) {
    addShadow(x, 0.058, z, w, d, opacity, shadowGeometry)
  }
  const shadows = new THREE.Mesh(
    mergeGeometries(shadowGeometry),
    new THREE.MeshBasicMaterial({
      map: shadowMap,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      toneMapped: false
    })
  )
  shadows.renderOrder = 2
  scene.add(shadows)
  shadowGeometry.forEach((geometry) => geometry.dispose())

  // Static solids collapse to one opaque draw call plus one textured wood draw call.
  for (const [mat, geometries] of batches) {
    const merged = mergeGeometries(geometries)
    geometries.forEach((geometry) => geometry.dispose())
    if (!merged) throw new Error('Unable to merge room geometry.')
    const mesh = new THREE.Mesh(merged, mat)
    mesh.castShadow = true
    mesh.receiveShadow = true
    scene.add(mesh)
  }

  // Stable anchors let the viewer attach every GLB without deriving transforms twice.
  for (const placement of placements) {
    const anchor = new THREE.Group()
    anchor.name = `room-asset-${placement.id}`
    anchor.position.set(placement.x, placement.y, placement.z)
    anchor.rotation.y = placement.yaw
    anchor.userData = { ...placement }
    scene.add(anchor)
  }
  const books = scene.getObjectByName('room-asset-books')
  if (books) books.userData.hotspot = 'books'
}
