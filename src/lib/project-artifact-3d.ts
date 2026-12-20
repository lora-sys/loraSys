import * as THREE from 'three'

export type ProjectArtifactKind =
  | 'terminal'
  | 'graph'
  | 'browser'
  | 'agent'
  | 'shield'
  | 'vision'
  | 'market'
  | 'generic'

export interface ProjectArtifactHandle {
  dispose: () => void
}

type Vec3 = readonly [number, number, number]

interface ArtifactMaterials {
  paper: THREE.MeshStandardMaterial
  cream: THREE.MeshStandardMaterial
  ink: THREE.MeshStandardMaterial
  inkSoft: THREE.MeshStandardMaterial
  ochre: THREE.MeshStandardMaterial
  rose: THREE.MeshStandardMaterial
  accent: THREE.MeshStandardMaterial
  accentGlow: THREE.MeshStandardMaterial
  glass: THREE.MeshStandardMaterial
  tint: THREE.MeshStandardMaterial
}

interface ArtifactContext {
  stage: THREE.Group
  materials: ArtifactMaterials
  accentCss: string
  label: string
  anisotropy: number
}

interface InstanceTransform {
  position: Vec3
  rotation?: Vec3
  scale?: Vec3
  color?: THREE.ColorRepresentation
}

interface PulseRingBounds {
  x: number
  z: number
}

interface LabelTextureOptions {
  width?: number
  height?: number
  color: string
  background?: string
  border?: string
  dot?: string
  align?: 'left' | 'center'
  font?: string
}

interface RendererProfile {
  available: boolean
  lowPower: boolean
}

const DEFAULT_ACCENT = '#e5763a'
const VIEW_WIDTH = 4.2
const VIEW_HEIGHT = 3.1
const CAMERA_POSITION = new THREE.Vector3(3.1, 2.55, 4.5)
const CAMERA_TARGET = new THREE.Vector3(0, 0.76, 0)
const MAX_TILT_Y = 0.24
const MAX_TILT_X = 0.14
const TILT_EASE_RATE = 12
const TILT_SETTLE_EPSILON = 0.0012
const PULSE_DURATION = 460
const MAX_FRAME_DELTA = 0.05
const BASE_TOP = 0.04
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|lavapipe/i
const HOVER_QUERY = '(hover: hover) and (pointer: fine)'
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

const PALETTE = {
  paper: '#f4ecdd',
  cream: '#fbf6ec',
  ink: '#2a2520',
  inkSoft: '#4c433a',
  ochre: '#bf9a62',
  rose: '#e7a3b4'
} as const

function detectRendererProfile(): RendererProfile {
  let context: WebGL2RenderingContext | WebGLRenderingContext | null = null
  try {
    const probe = document.createElement('canvas')
    context =
      probe.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ??
      probe.getContext('webgl', { failIfMajorPerformanceCaveat: false })
  } catch {
    context = null
  }
  if (!context) return { available: false, lowPower: true }
  const debug = context.getExtension('WEBGL_debug_renderer_info')
  const name = debug ? String(context.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : ''
  const software = SOFTWARE_RENDERER.test(name)
  const device = navigator as Navigator & { deviceMemory?: number }
  const lowPower =
    software || (navigator.hardwareConcurrency || 8) <= 4 || (device.deviceMemory || 8) <= 4
  context.getExtension('WEBGL_lose_context')?.loseContext()
  return { available: true, lowPower }
}

function resolveAccent(accent?: string): string {
  const value = accent?.trim()
  if (!value || /var\(/i.test(value)) return DEFAULT_ACCENT
  if (
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    !CSS.supports('color', value)
  ) {
    return DEFAULT_ACCENT
  }
  return value
}

function normalizeLabel(label?: string): string {
  return (label ?? '').replace(/\s+/g, ' ').trim().slice(0, 36)
}

function disposeScene(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  root.traverse((child) => {
    const geometry = (child as { geometry?: THREE.BufferGeometry }).geometry
    if (geometry instanceof THREE.BufferGeometry) geometries.add(geometry)
    const materialValue = (child as { material?: THREE.Material | THREE.Material[] }).material
    if (!materialValue) return
    for (const material of Array.isArray(materialValue) ? materialValue : [materialValue]) {
      materials.add(material)
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) textures.add(value)
      }
    }
  })
  geometries.forEach((geometry) => geometry.dispose())
  materials.forEach((material) => material.dispose())
  textures.forEach((texture) => texture.dispose())
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const corner = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + corner, y)
  ctx.arcTo(x + width, y, x + width, y + height, corner)
  ctx.arcTo(x + width, y + height, x, y + height, corner)
  ctx.arcTo(x, y + height, x, y, corner)
  ctx.arcTo(x, y, x + width, y, corner)
  ctx.closePath()
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let low = 0
  let high = text.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (ctx.measureText(`${text.slice(0, mid)}…`).width <= maxWidth) low = mid
    else high = mid - 1
  }
  return `${text.slice(0, low).trimEnd()}…`
}

function createLabelTexture(
  text: string,
  anisotropy: number,
  options: LabelTextureOptions
): THREE.CanvasTexture | null {
  if (!text) return null
  const width = options.width ?? 512
  const height = options.height ?? 128
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.clearRect(0, 0, width, height)
  if (options.background) {
    roundedRect(ctx, 4, 4, width - 8, height - 8, height * 0.28)
    ctx.fillStyle = options.background
    ctx.fill()
    if (options.border) {
      ctx.strokeStyle = options.border
      ctx.lineWidth = 4
      ctx.stroke()
    }
  }
  ctx.font = options.font ?? '600 44px "IBM Plex Mono", ui-monospace, monospace'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = options.color
  let startX = 28
  let maxWidth = width - 56
  if (options.dot) {
    ctx.fillStyle = options.dot
    ctx.beginPath()
    ctx.arc(startX + 10, height / 2, 10, 0, Math.PI * 2)
    ctx.fill()
    startX += 38
    maxWidth -= 38
    ctx.fillStyle = options.color
  }
  const fitted = fitText(ctx, text, maxWidth)
  ctx.textAlign = options.align ?? 'left'
  ctx.fillText(fitted, options.align === 'center' ? width / 2 : startX, height / 2 + 2, maxWidth)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy
  return texture
}

function createMaterials(accent: THREE.Color): ArtifactMaterials {
  return {
    paper: new THREE.MeshStandardMaterial({
      color: PALETTE.paper,
      roughness: 0.88,
      metalness: 0.02
    }),
    cream: new THREE.MeshStandardMaterial({
      color: PALETTE.cream,
      roughness: 0.82,
      metalness: 0.02
    }),
    ink: new THREE.MeshStandardMaterial({ color: PALETTE.ink, roughness: 0.62, metalness: 0.08 }),
    inkSoft: new THREE.MeshStandardMaterial({
      color: PALETTE.inkSoft,
      roughness: 0.72,
      metalness: 0.04
    }),
    ochre: new THREE.MeshStandardMaterial({
      color: PALETTE.ochre,
      roughness: 0.7,
      metalness: 0.06
    }),
    rose: new THREE.MeshStandardMaterial({ color: PALETTE.rose, roughness: 0.78, metalness: 0.02 }),
    accent: new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 0.12,
      roughness: 0.48,
      metalness: 0.08
    }),
    accentGlow: new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 0.85,
      roughness: 0.32,
      metalness: 0.1
    }),
    glass: new THREE.MeshStandardMaterial({
      color: '#eef5f2',
      roughness: 0.12,
      metalness: 0.18,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide
    }),
    tint: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.66, metalness: 0.06 })
  }
}

function addMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: Vec3 = [0, 0, 0],
  rotation: Vec3 = [0, 0, 0],
  scale?: Vec3
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(...position)
  mesh.rotation.set(...rotation)
  if (scale) mesh.scale.set(...scale)
  parent.add(mesh)
  return mesh
}

function addInstances(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  transforms: ReadonlyArray<InstanceTransform>
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, transforms.length)
  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  transforms.forEach((transform, index) => {
    const rotation = transform.rotation ?? [0, 0, 0]
    const scale = transform.scale ?? [1, 1, 1]
    dummy.position.set(...transform.position)
    dummy.rotation.set(...rotation)
    dummy.scale.set(...scale)
    dummy.updateMatrix()
    mesh.setMatrixAt(index, dummy.matrix)
    if (transform.color !== undefined) {
      color.set(transform.color)
      mesh.setColorAt(index, color)
    }
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.computeBoundingSphere()
  parent.add(mesh)
  return mesh
}

function addEdges(
  parent: THREE.Object3D,
  material: THREE.Material,
  edges: ReadonlyArray<readonly [Vec3, Vec3]>,
  radius: number
): THREE.InstancedMesh {
  const geometry = new THREE.CylinderGeometry(1, 1, 1, 6)
  const mesh = new THREE.InstancedMesh(geometry, material, edges.length)
  const dummy = new THREE.Object3D()
  const up = new THREE.Vector3(0, 1, 0)
  edges.forEach(([from, to], index) => {
    const start = new THREE.Vector3(...from)
    const end = new THREE.Vector3(...to)
    const direction = end.clone().sub(start)
    const length = direction.length()
    dummy.position.copy(start).addScaledVector(direction, 0.5)
    dummy.quaternion.setFromUnitVectors(up, direction.normalize())
    dummy.scale.set(radius, length, radius)
    dummy.updateMatrix()
    mesh.setMatrixAt(index, dummy.matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
  mesh.computeBoundingSphere()
  parent.add(mesh)
  return mesh
}

function addBarBetween(
  parent: THREE.Object3D,
  material: THREE.Material,
  from: Vec3,
  to: Vec3,
  thickness: number,
  depth: number
): THREE.Mesh {
  const geometry = new THREE.BoxGeometry(thickness, 1, depth)
  const mesh = new THREE.Mesh(geometry, material)
  const start = new THREE.Vector3(...from)
  const end = new THREE.Vector3(...to)
  const direction = end.clone().sub(start)
  mesh.position.copy(start).addScaledVector(direction, 0.5)
  mesh.scale.set(1, direction.length(), 1)
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
  parent.add(mesh)
  return mesh
}

function addTextPlane(
  parent: THREE.Object3D,
  texture: THREE.Texture,
  width: number,
  height: number,
  position: Vec3,
  rotation: Vec3 = [0, 0, 0]
): THREE.Mesh {
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    toneMapped: false
  })
  return addMesh(parent, new THREE.PlaneGeometry(width, height), material, position, rotation)
}

function addPlate(
  parent: THREE.Object3D,
  texture: THREE.Texture,
  width: number,
  height: number,
  position: Vec3,
  rotation: Vec3 = [0, 0, 0]
): THREE.Mesh {
  const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
  return addMesh(parent, new THREE.PlaneGeometry(width, height), material, position, rotation)
}

function addSlabBase(
  stage: THREE.Group,
  materials: ArtifactMaterials,
  width: number,
  depth: number
): void {
  addMesh(
    stage,
    new THREE.BoxGeometry(width + 0.16, 0.07, depth + 0.16),
    materials.inkSoft,
    [0, -0.115, 0]
  )
  addMesh(stage, new THREE.BoxGeometry(width, 0.12, depth), materials.paper, [0, -0.02, 0])
}

function addDiscBase(stage: THREE.Group, materials: ArtifactMaterials, radius: number): void {
  addMesh(
    stage,
    new THREE.CylinderGeometry(radius + 0.08, radius + 0.12, 0.07, 36),
    materials.inkSoft,
    [0, -0.115, 0]
  )
  addMesh(
    stage,
    new THREE.CylinderGeometry(radius, radius + 0.04, 0.12, 36),
    materials.paper,
    [0, -0.02, 0]
  )
}

function addNameplate(ctx: ArtifactContext, frontZ: number): void {
  if (!ctx.label) return
  const texture = createLabelTexture(ctx.label, ctx.anisotropy, {
    width: 512,
    height: 128,
    background: PALETTE.cream,
    border: '#c9b89f',
    color: PALETTE.ink,
    dot: ctx.accentCss
  })
  if (!texture) return
  addPlate(ctx.stage, texture, 1.36, 0.34, [0, 0.21, frontZ], [0, 0.56, 0])
}

function buildTerminal(ctx: ArtifactContext): PulseRingBounds {
  const { stage, materials: m, accentCss, label, anisotropy } = ctx
  addSlabBase(stage, m, 2.5, 1.5)
  const group = new THREE.Group()
  group.position.set(0, BASE_TOP, 0.02)
  group.rotation.y = 0.42
  stage.add(group)

  addMesh(group, new THREE.BoxGeometry(0.2, 0.24, 0.3), m.inkSoft, [-0.72, 0.12, -0.02])
  addMesh(group, new THREE.BoxGeometry(0.2, 0.24, 0.3), m.inkSoft, [0.72, 0.12, -0.02])
  addMesh(group, new THREE.BoxGeometry(1.2, 0.06, 0.2), m.inkSoft, [0, 0.2, -0.02])
  addMesh(group, new THREE.BoxGeometry(2.16, 1.44, 0.16), m.ink, [0, 0.98, 0])
  addMesh(group, new THREE.BoxGeometry(1.96, 1.18, 0.04), m.cream, [0, 0.86, 0.085])
  const headerY = 1.56
  addMesh(group, new THREE.BoxGeometry(2, 0.24, 0.05), m.inkSoft, [0, headerY, 0.095])

  addInstances(group, new THREE.SphereGeometry(1, 12, 10), m.tint, [
    { position: [-0.84, headerY, 0.128], scale: [0.048, 0.048, 0.048], color: accentCss },
    { position: [-0.69, headerY, 0.128], scale: [0.048, 0.048, 0.048], color: PALETTE.ochre },
    { position: [-0.54, headerY, 0.128], scale: [0.048, 0.048, 0.048], color: PALETTE.rose }
  ])
  const headerTexture = createLabelTexture(label || '~/work', anisotropy, {
    width: 512,
    height: 96,
    color: PALETTE.cream,
    font: '600 42px "IBM Plex Mono", ui-monospace, monospace'
  })
  if (headerTexture) addTextPlane(group, headerTexture, 1.16, 0.2175, [0.2, headerY, 0.124])

  const lines: ReadonlyArray<{ width: number; color: string }> = [
    { width: 0.95, color: accentCss },
    { width: 0.55, color: PALETTE.inkSoft },
    { width: 1.12, color: PALETTE.inkSoft },
    { width: 0.7, color: PALETTE.ochre },
    { width: 0.48, color: PALETTE.inkSoft },
    { width: 0.88, color: PALETTE.inkSoft },
    { width: 0.6, color: PALETTE.inkSoft }
  ]
  addInstances(
    group,
    new THREE.BoxGeometry(1, 0.065, 0.02),
    m.tint,
    lines.map((line, index) => ({
      position: [-0.82 + line.width / 2, 1.3 - index * 0.105, 0.112] as Vec3,
      scale: [line.width, 1, 1] as Vec3,
      color: line.color
    }))
  )
  addMesh(group, new THREE.BoxGeometry(0.05, 0.07, 0.03), m.accent, [-0.9, 1.3, 0.115])
  addMesh(group, new THREE.BoxGeometry(0.095, 0.07, 0.03), m.accent, [-0.1, 0.67, 0.115])
  addMesh(group, new THREE.BoxGeometry(1.96, 0.08, 0.035), m.ochre, [0, 0.32, 0.108])
  addMesh(group, new THREE.BoxGeometry(0.28, 0.08, 0.04), m.accent, [0.7, 0.32, 0.112])
  return { x: 1.08, z: 0.62 }
}

function buildGraph(ctx: ArtifactContext): PulseRingBounds {
  const { stage, materials: m } = ctx
  addDiscBase(stage, m, 1.28)
  const group = new THREE.Group()
  group.position.y = BASE_TOP
  stage.add(group)

  const core: Vec3 = [0, 0.78, 0]
  const nodes: ReadonlyArray<{ position: Vec3; radius: number; color: string }> = [
    { position: [-0.88, 0.5, 0.18], radius: 0.15, color: PALETTE.cream },
    { position: [-0.48, 1.14, -0.22], radius: 0.14, color: PALETTE.ochre },
    { position: [0.12, 1.36, 0.02], radius: 0.13, color: PALETTE.paper },
    { position: [0.78, 1.02, -0.14], radius: 0.16, color: PALETTE.rose },
    { position: [0.96, 0.46, 0.2], radius: 0.14, color: PALETTE.cream },
    { position: [0.34, 0.4, 0.68], radius: 0.12, color: PALETTE.ochre },
    { position: [-0.48, 0.44, 0.58], radius: 0.13, color: PALETTE.paper },
    { position: [-1, 0.86, -0.4], radius: 0.11, color: PALETTE.rose },
    { position: [0.52, 0.76, -0.74], radius: 0.12, color: PALETTE.cream }
  ]
  addInstances(
    group,
    new THREE.SphereGeometry(1, 18, 14),
    m.tint,
    nodes.map((node) => ({
      position: node.position,
      scale: [node.radius, node.radius, node.radius] as Vec3,
      color: node.color
    }))
  )
  addMesh(group, new THREE.IcosahedronGeometry(0.28, 1), m.accentGlow, core)
  addMesh(group, new THREE.TorusGeometry(0.48, 0.028, 8, 40), m.accent, core, [Math.PI / 2, 0, 0])
  addMesh(group, new THREE.TorusGeometry(0.6, 0.018, 8, 40), m.inkSoft, core, [0.95, 0.45, 0.2])
  addEdges(
    group,
    m.accent,
    nodes.map((node) => [core, node.position] as const),
    0.014
  )
  const outerEdges: ReadonlyArray<readonly [Vec3, Vec3]> = [
    [nodes[0].position, nodes[1].position],
    [nodes[1].position, nodes[2].position],
    [nodes[2].position, nodes[3].position],
    [nodes[3].position, nodes[4].position],
    [nodes[4].position, nodes[5].position],
    [nodes[5].position, nodes[6].position],
    [nodes[6].position, nodes[0].position],
    [nodes[2].position, nodes[8].position],
    [nodes[3].position, nodes[8].position],
    [nodes[0].position, nodes[7].position],
    [nodes[7].position, nodes[1].position]
  ]
  addEdges(group, m.inkSoft, outerEdges, 0.012)
  addNameplate(ctx, 1.28 + 0.04)
  return { x: 1.04, z: 1.04 }
}

function buildBrowser(ctx: ArtifactContext): PulseRingBounds {
  const { stage, materials: m, accentCss, label, anisotropy } = ctx
  addSlabBase(stage, m, 2.5, 1.5)
  const group = new THREE.Group()
  group.position.set(0, BASE_TOP, 0.02)
  group.rotation.y = 0.42
  stage.add(group)

  addMesh(group, new THREE.BoxGeometry(0.18, 0.24, 0.28), m.inkSoft, [-0.7, 0.12, 0])
  addMesh(group, new THREE.BoxGeometry(0.18, 0.24, 0.28), m.inkSoft, [0.7, 0.12, 0])
  addInstances(group, new THREE.BoxGeometry(2.02, 1.32, 0.07), m.tint, [
    { position: [-0.34, 1.08, -0.34], rotation: [0, 0, 0.075], color: PALETTE.ochre },
    { position: [0.3, 0.99, -0.17], rotation: [0, 0, -0.06], color: PALETTE.paper },
    { position: [0, 0.9, 0], color: PALETTE.cream }
  ])
  addMesh(group, new THREE.BoxGeometry(1.94, 0.26, 0.035), m.ink, [0, 1.41, 0.05])
  addInstances(group, new THREE.SphereGeometry(1, 12, 10), m.tint, [
    { position: [-0.82, 1.41, 0.082], scale: [0.04, 0.04, 0.04], color: accentCss },
    { position: [-0.68, 1.41, 0.082], scale: [0.04, 0.04, 0.04], color: PALETTE.ochre },
    { position: [-0.54, 1.41, 0.082], scale: [0.04, 0.04, 0.04], color: PALETTE.rose }
  ])
  addMesh(group, new THREE.BoxGeometry(1.04, 0.2, 0.03), m.cream, [0.22, 1.41, 0.07])
  const addressTexture = createLabelTexture(label || 'project.local', anisotropy, {
    width: 512,
    height: 96,
    background: PALETTE.cream,
    border: '#c9b89f',
    color: PALETTE.ink,
    align: 'center',
    font: '600 40px "IBM Plex Mono", ui-monospace, monospace'
  })
  if (addressTexture) addPlate(group, addressTexture, 1, 0.1875, [0.22, 1.41, 0.09])
  addMesh(group, new THREE.BoxGeometry(0.84, 0.52, 0.03), m.accent, [-0.5, 0.92, 0.05])
  addMesh(group, new THREE.BoxGeometry(0.3, 0.14, 0.025), m.cream, [-0.62, 0.99, 0.07])
  const lines: ReadonlyArray<{ width: number; y: number; color: string }> = [
    { width: 0.68, y: 1.1, color: PALETTE.inkSoft },
    { width: 0.5, y: 0.98, color: PALETTE.inkSoft },
    { width: 0.6, y: 0.86, color: PALETTE.ochre },
    { width: 0.38, y: 0.74, color: PALETTE.inkSoft }
  ]
  addInstances(
    group,
    new THREE.BoxGeometry(1, 0.07, 0.02),
    m.tint,
    lines.map((line) => ({
      position: [0.02 + line.width / 2, line.y, 0.055] as Vec3,
      scale: [line.width, 1, 1] as Vec3,
      color: line.color
    }))
  )
  addMesh(group, new THREE.BoxGeometry(0.34, 0.12, 0.03), m.accent, [0.19, 0.54, 0.05])
  return { x: 1.08, z: 0.62 }
}

function buildAgent(ctx: ArtifactContext): PulseRingBounds {
  const { stage, materials: m, accentCss } = ctx
  addDiscBase(stage, m, 1.26)
  const group = new THREE.Group()
  group.position.y = BASE_TOP
  stage.add(group)

  addMesh(group, new THREE.CylinderGeometry(0.42, 0.56, 0.18, 28), m.inkSoft, [0, 0.09, 0])
  addMesh(group, new THREE.CylinderGeometry(0.3, 0.34, 0.06, 28), m.ochre, [0, 0.21, 0])
  const coreY = 1.02
  addMesh(group, new THREE.IcosahedronGeometry(0.42, 1), m.accentGlow, [0, coreY, 0])
  const rings: ReadonlyArray<{
    radius: number
    tube: number
    rotation: Vec3
    material: THREE.Material
  }> = [
    { radius: 0.74, tube: 0.032, rotation: [Math.PI / 2, 0, 0], material: m.accent },
    { radius: 0.86, tube: 0.024, rotation: [Math.PI / 2, 0.55, 0.35], material: m.ochre },
    { radius: 0.64, tube: 0.02, rotation: [0.35, -0.5, 0.7], material: m.inkSoft }
  ]
  for (const ring of rings) {
    addMesh(
      group,
      new THREE.TorusGeometry(ring.radius, ring.tube, 8, 48),
      ring.material,
      [0, coreY, 0],
      ring.rotation
    )
  }
  const satelliteColors = [PALETTE.cream, PALETTE.ochre, PALETTE.rose, accentCss]
  const satellites = [0.3, 1.85, 3.35, 4.8].map((angle, index) => {
    const radius = index % 2 === 0 ? 1.02 : 0.92
    const y = coreY + (index % 2 === 0 ? 0.26 : -0.18) + (index === 1 ? 0.1 : 0)
    return {
      position: [Math.cos(angle) * radius, y, Math.sin(angle) * radius] as Vec3,
      color: satelliteColors[index % satelliteColors.length]
    }
  })
  addInstances(
    group,
    new THREE.SphereGeometry(1, 14, 12),
    m.tint,
    satellites.map((satellite) => ({
      position: satellite.position,
      scale: [0.11, 0.11, 0.11] as Vec3,
      color: satellite.color
    }))
  )
  addEdges(
    group,
    m.inkSoft,
    satellites.map((satellite) => [[0, coreY, 0] as Vec3, satellite.position] as const),
    0.011
  )
  addNameplate(ctx, 1.26 + 0.04)
  return { x: 1.02, z: 1.02 }
}

function createShieldShape(scale: number): THREE.Shape {
  const shape = new THREE.Shape()
  shape.moveTo(0, 1.58 * scale)
  shape.lineTo(0.68 * scale, 1.44 * scale)
  shape.lineTo(0.68 * scale, 0.84 * scale)
  shape.quadraticCurveTo(0.68 * scale, 0.32 * scale, 0, 0)
  shape.quadraticCurveTo(-0.68 * scale, 0.32 * scale, -0.68 * scale, 0.84 * scale)
  shape.lineTo(-0.68 * scale, 1.44 * scale)
  shape.closePath()
  return shape
}

function createExtrudedShield(scale: number, depth: number, bevel: number): THREE.ExtrudeGeometry {
  const geometry = new THREE.ExtrudeGeometry(createShieldShape(scale), {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 16
  })
  geometry.translate(0, 0, -depth / 2)
  return geometry
}

function buildShield(ctx: ArtifactContext): PulseRingBounds {
  const { stage, materials: m } = ctx
  addSlabBase(stage, m, 2, 1.3)
  const group = new THREE.Group()
  group.position.set(0, BASE_TOP, 0.04)
  group.rotation.y = 0.4
  stage.add(group)

  addMesh(group, new THREE.BoxGeometry(0.56, 0.12, 0.42), m.inkSoft, [0, 0.08, -0.08])
  addMesh(group, createExtrudedShield(1, 0.22, 0.035), m.ink, [0, 0, 0])
  addMesh(group, createExtrudedShield(0.72, 0.08, 0.02), m.accent, [0, 0.2, 0.13])
  addBarBetween(group, m.cream, [-0.27, 0.78, 0.235], [-0.06, 0.59, 0.235], 0.105, 0.075)
  addBarBetween(group, m.cream, [-0.06, 0.59, 0.235], [0.3, 1.04, 0.235], 0.105, 0.075)
  addNameplate(ctx, 1.3 / 2 + 0.04)
  return { x: 0.82, z: 0.52 }
}

function buildVision(ctx: ArtifactContext): PulseRingBounds {
  const { stage, materials: m } = ctx
  addDiscBase(stage, m, 1.24)
  const group = new THREE.Group()
  group.position.y = BASE_TOP
  stage.add(group)

  addMesh(group, new THREE.BoxGeometry(0.26, 0.26, 0.26), m.inkSoft, [0, 0.13, -0.12])
  addMesh(group, new THREE.BoxGeometry(0.72, 0.1, 0.48), m.ink, [0, 0.05, -0.04])
  const lens = new THREE.Group()
  lens.position.set(0, 1.02, 0.02)
  lens.rotation.set(-0.06, 0.38, 0)
  group.add(lens)

  addMesh(
    lens,
    new THREE.CylinderGeometry(0.78, 0.84, 0.4, 40),
    m.ink,
    [0, 0, 0],
    [Math.PI / 2, 0, 0]
  )
  addMesh(lens, new THREE.TorusGeometry(0.68, 0.075, 12, 48), m.accent, [0, 0, 0.22])
  addMesh(
    lens,
    new THREE.CylinderGeometry(0.56, 0.56, 0.1, 40),
    m.inkSoft,
    [0, 0, 0.22],
    [Math.PI / 2, 0, 0]
  )
  addMesh(lens, new THREE.CircleGeometry(0.52, 48), m.glass, [0, 0, 0.282])
  const blades = Array.from({ length: 8 }, (_, index) => {
    const angle = (index / 8) * Math.PI * 2
    return {
      position: [Math.cos(angle) * 0.4, Math.sin(angle) * 0.4, 0.3] as Vec3,
      rotation: [0, 0, angle + 0.55] as Vec3,
      color: index % 2 === 0 ? PALETTE.inkSoft : PALETTE.ochre
    }
  })
  addInstances(lens, new THREE.BoxGeometry(0.16, 0.055, 0.035), m.tint, blades)
  addMesh(lens, new THREE.TorusGeometry(0.34, 0.03, 8, 40), m.accent, [0, 0, 0.315])
  addMesh(lens, new THREE.CircleGeometry(0.15, 32), m.accentGlow, [0, 0, 0.3])
  addMesh(lens, new THREE.BoxGeometry(0.88, 0.025, 0.012), m.cream, [0, 0.06, 0.332], [0, 0, 0.18])
  const brackets: InstanceTransform[] = []
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const cx = sx * 0.9
      const cy = sy * 0.8
      brackets.push({
        position: [cx - sx * 0.14, cy, 0.35],
        scale: [0.28, 0.05, 0.05],
        color: PALETTE.inkSoft
      })
      brackets.push({
        position: [cx, cy - sy * 0.14, 0.35],
        scale: [0.05, 0.28, 0.05],
        color: PALETTE.inkSoft
      })
    }
  }
  addInstances(lens, new THREE.BoxGeometry(1, 1, 1), m.tint, brackets)
  addNameplate(ctx, 1.24 + 0.04)
  return { x: 1, z: 1 }
}

function buildMarket(ctx: ArtifactContext): PulseRingBounds {
  const { stage, materials: m, accentCss } = ctx
  addSlabBase(stage, m, 2.5, 1.5)
  const group = new THREE.Group()
  group.position.set(0, BASE_TOP, 0.02)
  group.rotation.y = 0.38
  stage.add(group)

  addMesh(group, new THREE.BoxGeometry(2.2, 0.05, 0.62), m.inkSoft, [0, 0.025, -0.02])
  const heights = [0.38, 0.54, 0.46, 0.74, 0.64, 0.92, 1.12, 1.36]
  addInstances(
    group,
    new THREE.BoxGeometry(1, 1, 1),
    m.tint,
    heights.map((height, index) => ({
      position: [-1.02 + index * 0.29, 0.05 + height / 2, -0.02] as Vec3,
      scale: [0.19, height, 0.36] as Vec3,
      color:
        index >= 6
          ? accentCss
          : index === 5
            ? PALETTE.ochre
            : index % 2 === 0
              ? PALETTE.paper
              : '#d9c9b2'
    }))
  )
  const trendPoints: ReadonlyArray<Vec3> = [
    [-1.02, 0.56, 0.16],
    [-0.44, 0.68, 0.16],
    [0.14, 0.94, 0.16],
    [0.72, 1.16, 0.16],
    [1.02, 1.56, 0.16]
  ]
  const trendSegments: ReadonlyArray<readonly [Vec3, Vec3]> = [
    [trendPoints[0], trendPoints[1]],
    [trendPoints[1], trendPoints[2]],
    [trendPoints[2], trendPoints[3]],
    [trendPoints[3], trendPoints[4]]
  ]
  addEdges(group, m.accent, trendSegments, 0.026)
  addInstances(
    group,
    new THREE.SphereGeometry(1, 12, 10),
    m.tint,
    trendPoints.map((point, index) => ({
      position: point,
      scale:
        index === trendPoints.length - 1
          ? ([0.075, 0.075, 0.075] as Vec3)
          : ([0.055, 0.055, 0.055] as Vec3),
      color: index === trendPoints.length - 1 ? accentCss : PALETTE.cream
    }))
  )
  addMesh(
    group,
    new THREE.ConeGeometry(0.095, 0.22, 16),
    m.accent,
    [1.07, 1.66, 0.16],
    [0, 0, -0.64]
  )
  addNameplate(ctx, 1.5 / 2 + 0.04)
  return { x: 1.08, z: 0.62 }
}

function buildGeneric(ctx: ArtifactContext): PulseRingBounds {
  const { stage, materials: m, accentCss, label, anisotropy } = ctx
  addSlabBase(stage, m, 2.3, 1.5)
  const group = new THREE.Group()
  group.position.set(0.12, BASE_TOP, 0.02)
  group.rotation.y = 0.36
  stage.add(group)

  addInstances(group, new THREE.BoxGeometry(1, 1, 1), m.tint, [
    {
      position: [-0.98, 0.44, -0.22],
      rotation: [0, 0, 0.04],
      scale: [0.16, 0.88, 0.66],
      color: PALETTE.inkSoft
    },
    {
      position: [-0.8, 0.5, -0.2],
      rotation: [0, 0, -0.03],
      scale: [0.16, 1, 0.66],
      color: PALETTE.ochre
    },
    {
      position: [-0.62, 0.4, -0.18],
      rotation: [0, 0, 0.02],
      scale: [0.16, 0.8, 0.66],
      color: PALETTE.rose
    }
  ])
  addMesh(group, new THREE.BoxGeometry(1.28, 0.98, 0.86), m.cream, [0.2, 0.49, 0.02])
  addMesh(group, new THREE.BoxGeometry(1.36, 0.12, 0.94), m.ink, [0.2, 1.04, 0.02])
  addMesh(group, new THREE.BoxGeometry(0.14, 0.98, 0.03), m.accent, [-0.32, 0.49, 0.465])
  addMesh(group, new THREE.BoxGeometry(0.14, 0.13, 0.96), m.accent, [-0.32, 1.045, 0.02])
  addMesh(group, new THREE.BoxGeometry(0.9, 0.05, 0.6), m.paper, [0.26, 1.125, 0.02])
  addMesh(group, new THREE.BoxGeometry(0.8, 0.05, 0.52), m.ochre, [0.22, 1.175, 0.03], [0, 0.12, 0])
  addMesh(group, new THREE.BoxGeometry(0.09, 0.02, 0.44), m.accent, [0.5, 1.21, 0.02], [0, 0.12, 0])

  if (label) {
    const plateTexture = createLabelTexture(label, anisotropy, {
      width: 512,
      height: 128,
      background: PALETTE.ink,
      border: PALETTE.inkSoft,
      color: PALETTE.cream,
      dot: accentCss
    })
    if (plateTexture) addPlate(group, plateTexture, 0.94, 0.235, [0.25, 0.63, 0.46])
  } else {
    const lines = [
      { width: 0.66, y: 0.74, color: PALETTE.inkSoft },
      { width: 0.5, y: 0.62, color: PALETTE.inkSoft },
      { width: 0.4, y: 0.5, color: PALETTE.ochre }
    ]
    addInstances(
      group,
      new THREE.BoxGeometry(1, 0.07, 0.02),
      m.tint,
      lines.map((line) => ({
        position: [0.02 + line.width / 2, line.y, 0.46] as Vec3,
        scale: [line.width, 1, 1] as Vec3,
        color: line.color
      }))
    )
  }
  return { x: 1, z: 0.62 }
}

const BUILDERS: Record<ProjectArtifactKind, (ctx: ArtifactContext) => PulseRingBounds> = {
  terminal: buildTerminal,
  graph: buildGraph,
  browser: buildBrowser,
  agent: buildAgent,
  shield: buildShield,
  vision: buildVision,
  market: buildMarket,
  generic: buildGeneric
}

export function mountProjectArtifact(
  container: HTMLElement,
  options: { kind: ProjectArtifactKind; accent?: string; label?: string }
): ProjectArtifactHandle {
  const notifyContextLost = (): void => {
    container.dispatchEvent(new CustomEvent('artifactcontextlost', { bubbles: true }))
  }
  const profile = detectRendererProfile()
  if (!profile.available) {
    notifyContextLost()
    return { dispose(): void {} }
  }

  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !profile.lowPower,
      alpha: true,
      powerPreference: profile.lowPower ? 'low-power' : 'high-performance'
    })
  } catch {
    notifyContextLost()
    return { dispose(): void {} }
  }

  const accentCss = resolveAccent(options.accent)
  const accent = new THREE.Color(accentCss)
  const label = normalizeLabel(options.label)
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches
  const pixelRatioCap = profile.lowPower ? 1 : coarsePointer ? 1.5 : 2

  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05

  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')
  canvas.setAttribute('role', 'presentation')
  canvas.style.display = 'block'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.style.pointerEvents = 'none'
  container.appendChild(canvas)

  const scene = new THREE.Scene()
  const rig = new THREE.Group()
  scene.add(rig)

  const camera = new THREE.OrthographicCamera(
    -VIEW_WIDTH / 2,
    VIEW_WIDTH / 2,
    VIEW_HEIGHT / 2,
    -VIEW_HEIGHT / 2,
    0.1,
    30
  )
  camera.position.copy(CAMERA_POSITION)
  camera.lookAt(CAMERA_TARGET)

  scene.add(new THREE.HemisphereLight(0xfff4e4, 0x8f7a66, 1.15))
  const keyLight = new THREE.DirectionalLight(0xffe6c8, 2.1)
  keyLight.position.set(-3.2, 5.4, 3.6)
  const fillLight = new THREE.DirectionalLight(0xdbe7ff, 0.55)
  fillLight.position.set(3.6, 2.4, -2.4)
  const rimLight = new THREE.DirectionalLight(0xffc9b0, 0.4)
  rimLight.position.set(1.2, 3.0, -3.8)
  scene.add(keyLight, fillLight, rimLight)

  const anisotropy = profile.lowPower ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy())
  const materials = createMaterials(accent)
  const stage = new THREE.Group()
  rig.add(stage)
  const context: ArtifactContext = { stage, materials, accentCss, label, anisotropy }
  const ringBounds = BUILDERS[options.kind](context)

  const pulseRingGeometry = new THREE.RingGeometry(0.9, 1, 64)
  const pulseRingMaterial = new THREE.MeshBasicMaterial({
    color: accent,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false
  })
  const pulseRing = new THREE.Mesh(pulseRingGeometry, pulseRingMaterial)
  pulseRing.rotation.x = -Math.PI / 2
  pulseRing.position.y = BASE_TOP + 0.012
  pulseRing.scale.set(ringBounds.x, ringBounds.z, 1)
  pulseRing.visible = false
  rig.add(pulseRing)

  const reducedQuery = window.matchMedia(REDUCED_MOTION_QUERY)
  const hoverQuery = window.matchMedia(HOVER_QUERY)

  let disposed = false
  let visible = !document.hidden
  let inView = true
  let sized = false
  let contextLost = false
  let frame = 0
  let lastTime = 0
  let targetRotX = 0
  let targetRotY = 0
  let currentRotX = 0
  let currentRotY = 0
  let pulseStart = -1

  const cancelFrame = (): void => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    lastTime = 0
  }

  const requestRender = (): void => {
    if (frame || disposed || !visible || !inView || !sized || contextLost) return
    frame = requestAnimationFrame(render)
  }

  function render(now: number): void {
    frame = 0
    if (disposed || !visible || !inView || !sized || contextLost) return
    const delta = lastTime ? Math.min((now - lastTime) / 1000, MAX_FRAME_DELTA) : 0
    lastTime = now
    const reduced = reducedQuery.matches
    let active = false

    if (reduced) {
      targetRotX = 0
      targetRotY = 0
      currentRotX = 0
      currentRotY = 0
      pulseStart = -1
    } else {
      const dx = targetRotX - currentRotX
      const dy = targetRotY - currentRotY
      if (Math.abs(dx) > TILT_SETTLE_EPSILON || Math.abs(dy) > TILT_SETTLE_EPSILON) {
        const ease = 1 - Math.exp(-delta * TILT_EASE_RATE)
        currentRotX += dx * ease
        currentRotY += dy * ease
        active = true
      } else if (dx !== 0 || dy !== 0) {
        currentRotX = targetRotX
        currentRotY = targetRotY
      }
    }
    rig.rotation.set(currentRotX, currentRotY, 0)

    let pulse = 0
    if (pulseStart >= 0 && !reduced) {
      const progress = (now - pulseStart) / PULSE_DURATION
      if (progress >= 1) {
        pulseStart = -1
      } else {
        const clamped = Math.max(progress, 0)
        pulse = Math.sin(Math.PI * clamped)
        pulseRing.visible = true
        pulseRing.scale.set(
          ringBounds.x * (0.86 + 0.26 * clamped),
          ringBounds.z * (0.86 + 0.26 * clamped),
          1
        )
        pulseRingMaterial.opacity = 0.55 * (1 - clamped)
        active = true
      }
    }
    if (pulseStart < 0) {
      pulseRing.visible = false
      pulseRingMaterial.opacity = 0
    }
    rig.scale.setScalar(1 + pulse * 0.045)
    renderer.render(scene, camera)

    if (active && !disposed) {
      frame = requestAnimationFrame(render)
    } else {
      lastTime = 0
    }
  }

  const onPointerMove = (event: PointerEvent): void => {
    if (!hoverQuery.matches || reducedQuery.matches) return
    const rect = container.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const nx = THREE.MathUtils.clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1)
    const ny = THREE.MathUtils.clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1)
    targetRotY = nx * MAX_TILT_Y
    targetRotX = ny * MAX_TILT_X
    requestRender()
  }

  const onPointerLeave = (): void => {
    targetRotX = 0
    targetRotY = 0
    requestRender()
  }

  const onClick = (): void => {
    if (reducedQuery.matches || contextLost || disposed) return
    pulseStart = performance.now()
    requestRender()
  }

  const onMotionChange = (): void => {
    if (reducedQuery.matches) {
      targetRotX = 0
      targetRotY = 0
      currentRotX = 0
      currentRotY = 0
      pulseStart = -1
      pulseRing.visible = false
      pulseRingMaterial.opacity = 0
      rig.rotation.set(0, 0, 0)
      rig.scale.setScalar(1)
    }
    if (!hoverQuery.matches) {
      targetRotX = 0
      targetRotY = 0
    }
    requestRender()
  }

  const onVisibility = (): void => {
    visible = !document.hidden
    if (!visible) {
      cancelFrame()
      return
    }
    lastTime = 0
    requestRender()
  }

  const onContextLost = (event: Event): void => {
    event.preventDefault()
    contextLost = true
    cancelFrame()
    notifyContextLost()
  }

  const onContextRestored = (): void => {
    contextLost = false
    lastTime = 0
    requestRender()
  }

  const resize = (): void => {
    const width = container.clientWidth
    const height = container.clientHeight
    if (!width || !height) return
    const aspect = width / height
    const viewWidth = Math.max(VIEW_WIDTH, VIEW_HEIGHT * aspect)
    const viewHeight = viewWidth / aspect
    camera.left = -viewWidth / 2
    camera.right = viewWidth / 2
    camera.top = viewHeight / 2
    camera.bottom = -viewHeight / 2
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap))
    renderer.setSize(width, height, false)
    const first = !sized
    sized = true
    if (first) renderer.render(scene, camera)
    else requestRender()
  }

  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(container)
  const intersectionObserver =
    typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(
          (entries) => {
            inView = entries[0]?.isIntersecting ?? true
            if (!inView) {
              cancelFrame()
              return
            }
            lastTime = 0
            requestRender()
          },
          { rootMargin: '64px' }
        )
  intersectionObserver?.observe(container)

  document.addEventListener('visibilitychange', onVisibility)
  canvas.addEventListener('webglcontextlost', onContextLost)
  canvas.addEventListener('webglcontextrestored', onContextRestored)
  reducedQuery.addEventListener('change', onMotionChange)
  hoverQuery.addEventListener('change', onMotionChange)
  container.addEventListener('pointermove', onPointerMove)
  container.addEventListener('pointerleave', onPointerLeave)
  container.addEventListener('pointercancel', onPointerLeave)
  container.addEventListener('click', onClick)

  resize()

  return {
    dispose(): void {
      if (disposed) return
      disposed = true
      cancelFrame()
      resizeObserver.disconnect()
      intersectionObserver?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      reducedQuery.removeEventListener('change', onMotionChange)
      hoverQuery.removeEventListener('change', onMotionChange)
      container.removeEventListener('pointermove', onPointerMove)
      container.removeEventListener('pointerleave', onPointerLeave)
      container.removeEventListener('pointercancel', onPointerLeave)
      container.removeEventListener('click', onClick)
      disposeScene(scene)
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    }
  }
}
