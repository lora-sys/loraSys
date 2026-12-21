import * as THREE from 'three'

export interface Book3DPlane {
  origin: [number, number]
  u: [number, number]
  v: [number, number]
}

export interface Book3DLayout {
  right: Book3DPlane
  left: Book3DPlane
  open: number
}

export type Book3DFocus = 'spread' | 'right'

export interface Book3DOptions {
  coverUrl: string
  spineUrl: string
  endpaperTitle?: string
  endpaperLine?: string
  endpaperAuthor?: string
  onLayout?: (layout: Book3DLayout) => void
}

interface EndpaperLabels {
  title: string
  line: string
  author: string
}

export interface Book3DHandle {
  setOpen: (open: boolean) => void
  setPreview: (preview: boolean) => void
  setFocus: (focus: Book3DFocus) => void
  setFitSize: (width: number, height: number) => void
  dispose: () => void
}

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|lavapipe/i
const HOVER_QUERY = '(hover: hover) and (pointer: fine)'

const COVER_WIDTH = 1
const COVER_HEIGHT = 1.588
const BOOK_THICKNESS = 0.141
const BOARD_THICKNESS = 0.014
const PAGE_INSET = 0.012
const OPEN_ANGLE = Math.PI
const PEEK_OPEN = 0.33
const VIEW_HEIGHT = COVER_HEIGHT * 1.44
const FIT_MARGIN = 1.04
const CAMERA_HOME = new THREE.Vector3(-2.1, 1.75, 5.9)
const CAMERA_TARGET_Y = 0.02
const PEEK_CAMERA = { x: -1.92, y: 1.42, z: 5.9, targetX: -0.25, targetY: 0.01, zoom: 0.9 }

const PAGE_PLANE_WIDTH = 0.99
const PAGE_PLANE_HEIGHT = COVER_HEIGHT - PAGE_INSET * 2
const RIGHT_PAGE_X = -COVER_WIDTH / 2

const OPEN_EASE = 7.2
const CLOSE_EASE = 9.5
const TILT_EASE = 6.5
const MAX_FRAME_DELTA = 0.05

const PALETTE = {
  paper: '#f5ecda',
  paperLight: '#faf4e6',
  paperEdge: '#e6d6b9',
  ink: '#2a2620',
  board: '#211f1c',
  endpaper: '#f2e7d3',
  coverPlaceholder: '#28496e'
} as const

const HAND_FONT = '"Patrick Hand", "Segoe Print", cursive'
const DISPLAY_CN_FONT = '"LXGW WenKai", "Space Grotesk", cursive'
const MONO_FONT = '"Plex Mono", ui-monospace, monospace'
const BODY_FONT = 'Manrope, "PingFang SC", "Microsoft YaHei", sans-serif'

const hasCjk = (text: string) => /[\u3400-\u9fff]/.test(text)

function fitFont(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  weight: number,
  size: number,
  family: string
): string {
  let current = size
  context.font = `${weight} ${Math.round(current)}px ${family}`
  while (current > 12 && context.measureText(text).width > maxWidth) {
    current -= 2
    context.font = `${weight} ${Math.round(current)}px ${family}`
  }
  return context.font
}

interface RendererProfile {
  software: boolean
  lowPower: boolean
  available: boolean
}

function detectRendererProfile(): RendererProfile {
  const probe = document.createElement('canvas')
  const context = probe.getContext('webgl2', { failIfMajorPerformanceCaveat: false })
  if (!context) return { software: false, lowPower: true, available: false }
  const debug = context.getExtension('WEBGL_debug_renderer_info')
  const name = debug ? String(context.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : ''

  const software = SOFTWARE_RENDERER.test(name)
  const device = navigator as Navigator & { deviceMemory?: number }
  const lowPower =
    software || (navigator.hardwareConcurrency || 8) <= 4 || (device.deviceMemory || 8) <= 4
  context.getExtension('WEBGL_lose_context')?.loseContext()
  return { software, lowPower, available: true }
}

function makeRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function drawSpacedText(
  context: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  spacing: number
): void {
  const widths = Array.from(text).map((char) => context.measureText(char).width)
  const total = widths.reduce((sum, width) => sum + width, 0) + spacing * (text.length - 1)
  let cursor = centerX - total / 2
  context.textAlign = 'left'
  Array.from(text).forEach((char, index) => {
    context.fillText(char, cursor, y)
    cursor += widths[index] + spacing
  })
  context.textAlign = 'center'
}

function drawEndpaper(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  labels: EndpaperLabels
): void {
  context.save()
  context.clearRect(0, 0, width, height)

  context.fillStyle = PALETTE.endpaper
  context.fillRect(0, 0, width, height)

  const glow = context.createRadialGradient(
    width * 0.4,
    height * 0.34,
    width * 0.05,
    width * 0.5,
    height * 0.5,
    width * 0.8
  )
  glow.addColorStop(0, 'rgba(255, 250, 238, 0.65)')
  glow.addColorStop(1, 'rgba(206, 186, 154, 0.22)')
  context.fillStyle = glow
  context.fillRect(0, 0, width, height)

  const random = makeRandom(0x51ed270b)
  context.strokeStyle = 'rgba(138, 116, 87, 0.16)'
  context.lineWidth = 1
  for (let i = 0; i < 180; i += 1) {
    const x = random() * width
    const y = random() * height
    const length = 4 + random() * 12
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x + length, y + (random() - 0.5) * 2)
    context.stroke()
  }

  // Ex-libris ticket printed on the inside cover.
  const card = { x: width * 0.16, y: height * 0.165, w: width * 0.68, h: height * 0.41 }
  context.save()
  context.shadowColor = 'rgba(92, 70, 42, 0.16)'
  context.shadowBlur = width * 0.02
  context.shadowOffsetY = width * 0.008
  context.fillStyle = 'rgba(250, 244, 230, 0.78)'
  context.fillRect(card.x, card.y, card.w, card.h)
  context.restore()

  context.strokeStyle = 'rgba(200, 109, 50, 0.58)'
  context.lineWidth = Math.max(2, width * 0.0035)
  context.strokeRect(card.x, card.y, card.w, card.h)
  context.strokeStyle = 'rgba(74, 61, 45, 0.24)'
  context.lineWidth = Math.max(1, width * 0.0014)
  const inset = width * 0.022
  context.strokeRect(card.x + inset, card.y + inset, card.w - inset * 2, card.h - inset * 2)

  // A small tiered pyramid ornament, drawn as original geometry.
  const pyramidCx = width * 0.5
  const pyramidTop = card.y + card.h * 0.1
  const pyramidBase = card.y + card.h * 0.26
  const pyramidHalf = width * 0.075
  context.strokeStyle = 'rgba(200, 109, 50, 0.72)'
  context.lineWidth = Math.max(2, width * 0.0028)
  context.beginPath()
  context.moveTo(pyramidCx, pyramidTop)
  context.lineTo(pyramidCx + pyramidHalf, pyramidBase)
  context.lineTo(pyramidCx - pyramidHalf, pyramidBase)
  context.closePath()
  context.stroke()
  context.lineWidth = Math.max(1, width * 0.0016)
  for (const ratio of [0.36, 0.68]) {
    const y = pyramidTop + (pyramidBase - pyramidTop) * ratio
    const half = pyramidHalf * ratio
    context.beginPath()
    context.moveTo(pyramidCx - half, y)
    context.lineTo(pyramidCx + half, y)
    context.stroke()
  }

  context.textBaseline = 'middle'
  context.textAlign = 'center'
  context.fillStyle = 'rgba(42, 38, 32, 0.92)'
  context.font = `400 ${Math.round(width * 0.102)}px ${HAND_FONT}`
  context.fillText('Ex Libris', width * 0.5, card.y + card.h * 0.42)

  context.strokeStyle = 'rgba(74, 61, 45, 0.32)'
  context.lineWidth = Math.max(1, width * 0.0014)
  context.beginPath()
  context.moveTo(card.x + card.w * 0.2, card.y + card.h * 0.535)
  context.lineTo(card.x + card.w * 0.46, card.y + card.h * 0.535)
  context.moveTo(card.x + card.w * 0.54, card.y + card.h * 0.535)
  context.lineTo(card.x + card.w * 0.8, card.y + card.h * 0.535)
  context.stroke()
  context.fillStyle = 'rgba(200, 109, 50, 0.8)'
  context.beginPath()
  context.arc(width * 0.5, card.y + card.h * 0.535, width * 0.006, 0, Math.PI * 2)
  context.fill()

  context.fillStyle = 'rgba(138, 90, 32, 0.95)'
  context.font = `500 ${Math.round(width * 0.031)}px ${MONO_FONT}`
  drawSpacedText(context, 'LORA', width * 0.5, card.y + card.h * 0.63, width * 0.016)

  context.fillStyle = 'rgba(42, 38, 32, 0.92)'
  fitFont(
    context,
    labels.title,
    card.w - width * 0.1,
    400,
    width * 0.048,
    hasCjk(labels.title) ? DISPLAY_CN_FONT : HAND_FONT
  )
  context.fillText(labels.title, width * 0.5, card.y + card.h * 0.745)

  context.fillStyle = 'rgba(74, 61, 45, 0.72)'
  fitFont(context, labels.author, card.w - width * 0.1, 500, width * 0.028, BODY_FONT)
  context.fillText(labels.author, width * 0.5, card.y + card.h * 0.855)

  // Handwritten inscription under the ticket.
  context.save()
  context.translate(width * 0.5, height * 0.715)
  context.rotate(-0.045)
  context.fillStyle = 'rgba(56, 42, 28, 0.9)'
  fitFont(
    context,
    labels.line,
    width * 0.66,
    400,
    width * 0.066,
    hasCjk(labels.line) ? DISPLAY_CN_FONT : HAND_FONT
  )
  context.fillText(labels.line, 0, 0)
  context.strokeStyle = 'rgba(138, 90, 32, 0.55)'
  context.lineWidth = Math.max(2, width * 0.003)
  context.beginPath()
  context.moveTo(-width * 0.28, width * 0.062)
  context.quadraticCurveTo(0, width * 0.085, width * 0.29, width * 0.052)
  context.stroke()
  context.restore()

  context.save()
  context.translate(width * 0.7, height * 0.83)
  context.rotate(-0.05)
  context.fillStyle = 'rgba(138, 90, 32, 0.92)'
  context.font = `400 ${Math.round(width * 0.07)}px ${HAND_FONT}`
  context.fillText('Lora', 0, 0)
  context.restore()

  context.fillStyle = 'rgba(74, 61, 45, 0.42)'
  context.font = `500 ${Math.round(width * 0.02)}px ${MONO_FONT}`
  drawSpacedText(context, 'READING NOTES · 01 — 03', width * 0.5, height * 0.925, width * 0.005)
  context.restore()
}

function makeEndpaperTexture(
  anisotropy: number,
  labels: EndpaperLabels
): { texture: THREE.CanvasTexture; redraw: () => void } | null {
  const width = 1024
  const height = Math.round(width * (1080 / 680))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return null

  drawEndpaper(context, width, height, labels)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy
  return {
    texture,
    redraw() {
      drawEndpaper(context, width, height, labels)
      texture.needsUpdate = true
    }
  }
}

function makeEdgeTexture(horizontal: boolean, anisotropy: number): THREE.CanvasTexture | null {
  const width = horizontal ? 512 : 64
  const height = horizontal ? 64 : 512
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return null

  context.fillStyle = PALETTE.paperEdge
  context.fillRect(0, 0, width, height)

  const random = makeRandom(0x2545f491)
  const span = horizontal ? height : width
  for (let i = 0; i < 48; i += 1) {
    const position = random() * span
    context.strokeStyle = `rgba(120, 96, 68, ${0.05 + random() * 0.09})`
    context.lineWidth = 1
    context.beginPath()
    if (horizontal) {
      context.moveTo(0, position)
      context.lineTo(width, position)
    } else {
      context.moveTo(position, 0)
      context.lineTo(position, height)
    }
    context.stroke()
  }

  const shade = horizontal
    ? context.createLinearGradient(0, 0, 0, height)
    : context.createLinearGradient(0, 0, width, 0)
  shade.addColorStop(0, 'rgba(120, 96, 68, 0.14)')
  shade.addColorStop(1, 'rgba(255, 246, 230, 0.12)')
  context.fillStyle = shade
  context.fillRect(0, 0, width, height)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy
  return texture
}

function makeContactTexture(anisotropy: number): THREE.CanvasTexture | null {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) return null

  const gradient = context.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.03,
    size / 2,
    size / 2,
    size * 0.5
  )
  gradient.addColorStop(0, 'rgba(58, 42, 28, 0.36)')
  gradient.addColorStop(0.5, 'rgba(58, 42, 28, 0.15)')
  gradient.addColorStop(0.82, 'rgba(58, 42, 28, 0.04)')
  gradient.addColorStop(1, 'rgba(58, 42, 28, 0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, size, size)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy
  return texture
}

function disposeScene(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.geometry) geometries.add(mesh.geometry)
    const material = mesh.material
    if (!material) return
    for (const value of Array.isArray(material) ? material : [material]) {
      materials.add(value)
      for (const candidate of Object.values(value)) {
        if (candidate instanceof THREE.Texture) textures.add(candidate)
      }
    }
  })
  geometries.forEach((geometry) => geometry.dispose())
  materials.forEach((material) => material.dispose())
  textures.forEach((texture) => texture.dispose())
}

function mountFallback(container: HTMLElement): Book3DHandle {
  container.dataset.book3d = 'unavailable'
  return {
    setOpen() {},
    setPreview() {},
    setFocus() {},
    setFitSize() {},
    dispose() {
      delete container.dataset.book3d
    }
  }
}

export function mountBook3D(container: HTMLElement, options: Book3DOptions): Book3DHandle {
  const profile = detectRendererProfile()
  if (!profile.available) throw new Error('WebGL unavailable')
  let lowPower = profile.lowPower

  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !lowPower,
      alpha: true,
      powerPreference: lowPower ? 'low-power' : 'high-performance'
    })
  } catch {
    return mountFallback(container)
  }

  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const rendererName = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : ''
  const software = profile.software || SOFTWARE_RENDERER.test(rendererName)
  if (software) lowPower = true

  const coarsePointer = window.matchMedia('(pointer: coarse)').matches
  const pixelRatioCap = software || lowPower ? 1 : coarsePointer ? 1.5 : 2
  const anisotropy = software ? 1 : lowPower ? 2 : 4

  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.04
  renderer.shadowMap.enabled = !lowPower
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false

  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')
  canvas.setAttribute('role', 'presentation')
  canvas.style.position = 'absolute'
  canvas.style.inset = '0'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.style.display = 'block'
  canvas.style.pointerEvents = 'none'

  const previousPosition = container.style.position
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative'
  container.appendChild(canvas)
  container.dataset.book3d = 'ready'

  const scene = new THREE.Scene()
  const book = new THREE.Group()
  scene.add(book)

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40)
  const lookTarget = new THREE.Vector3(0, CAMERA_TARGET_Y, 0)

  const hemisphere = new THREE.HemisphereLight(0xfff3de, 0x8a6c4f, 0.85)
  const keyLight = new THREE.DirectionalLight(0xffe0b8, 2.5)
  keyLight.position.set(-3.2, 4.6, 5.2)
  keyLight.castShadow = !lowPower
  keyLight.shadow.mapSize.set(software ? 512 : 1024, software ? 512 : 1024)
  keyLight.shadow.camera.left = -2.4
  keyLight.shadow.camera.right = 2.4
  keyLight.shadow.camera.top = 2.4
  keyLight.shadow.camera.bottom = -2.4
  keyLight.shadow.camera.near = 0.5
  keyLight.shadow.camera.far = 20
  keyLight.shadow.bias = -0.0004
  keyLight.shadow.normalBias = 0.015
  keyLight.shadow.camera.updateProjectionMatrix()
  const fillLight = new THREE.DirectionalLight(0xd3e0f5, 0.55)
  fillLight.position.set(4.2, 2.2, 3.2)
  const rimLight = new THREE.DirectionalLight(0xffc48c, 0.4)
  rimLight.position.set(2.8, 3.4, -5.4)
  scene.add(hemisphere, keyLight, fillLight, rimLight)

  const endpaperLabels: EndpaperLabels = {
    title: options.endpaperTitle || '金字塔原理 · 读书笔记',
    line: options.endpaperLine || '把结论放在最前面。',
    author: options.endpaperAuthor || '芭芭拉·明托'
  }
  const endpaper = makeEndpaperTexture(anisotropy, endpaperLabels)
  const edgeTexture = makeEdgeTexture(false, anisotropy)
  const topEdgeTexture = makeEdgeTexture(true, anisotropy)
  const contactTexture = makeContactTexture(anisotropy)

  const pageSideMaterial = new THREE.MeshStandardMaterial({
    map: edgeTexture ?? null,
    color: edgeTexture ? '#ffffff' : PALETTE.paperEdge,
    roughness: 0.92,
    metalness: 0
  })
  const topEdgeMaterial = new THREE.MeshStandardMaterial({
    map: topEdgeTexture ?? null,
    color: topEdgeTexture ? '#ffffff' : PALETTE.paperEdge,
    roughness: 0.92,
    metalness: 0
  })
  const pageSliverMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.paperLight,
    roughness: 0.9,
    metalness: 0
  })
  // The printed right page is a DOM layer behind the canvas, so the WebGL
  // page block stays open on the front and back cover faces.
  const hiddenFaceMaterial = new THREE.MeshBasicMaterial({ visible: false })
  const endpaperMaterial = new THREE.MeshStandardMaterial({
    map: endpaper?.texture ?? null,
    color: endpaper ? '#ffffff' : PALETTE.endpaper,
    roughness: 0.94,
    metalness: 0
  })
  const boardMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.board,
    roughness: 0.66,
    metalness: 0.04
  })
  const coverArtMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.coverPlaceholder,
    roughness: 0.46,
    metalness: 0.02
  })
  const spineArtMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.coverPlaceholder,
    roughness: 0.5,
    metalness: 0.02
  })
  const grooveMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.ink,
    roughness: 0.6,
    metalness: 0.05
  })

  const pageDepth = BOOK_THICKNESS - BOARD_THICKNESS * 2
  const pageWidth = COVER_WIDTH - PAGE_INSET
  const pageHeight = COVER_HEIGHT - PAGE_INSET * 2
  const blockDepth = pageDepth - 0.006

  const pageBlock = new THREE.Mesh(new THREE.BoxGeometry(pageWidth, pageHeight, blockDepth), [
    pageSideMaterial,
    pageSliverMaterial,
    topEdgeMaterial,
    topEdgeMaterial,
    hiddenFaceMaterial,
    hiddenFaceMaterial
  ])
  pageBlock.position.set(-COVER_WIDTH / 2 + pageWidth / 2 + 0.002, 0, 0)
  pageBlock.castShadow = false
  pageBlock.receiveShadow = !lowPower
  book.add(pageBlock)

  const backCover = new THREE.Mesh(
    new THREE.BoxGeometry(COVER_WIDTH, COVER_HEIGHT, BOARD_THICKNESS),
    [boardMaterial, boardMaterial, boardMaterial, boardMaterial, hiddenFaceMaterial, boardMaterial]
  )
  backCover.position.set(0, 0, -BOOK_THICKNESS / 2 + BOARD_THICKNESS / 2)
  backCover.receiveShadow = false
  book.add(backCover)

  const spine = new THREE.Mesh(
    new THREE.BoxGeometry(BOARD_THICKNESS, COVER_HEIGHT, BOOK_THICKNESS),
    [boardMaterial, spineArtMaterial, boardMaterial, boardMaterial, boardMaterial, boardMaterial]
  )
  spine.position.set(-COVER_WIDTH / 2 - BOARD_THICKNESS / 2, 0, 0)
  spine.castShadow = !lowPower
  book.add(spine)

  const frontHinge = new THREE.Group()
  frontHinge.position.set(-COVER_WIDTH / 2, 0, BOOK_THICKNESS / 2 - BOARD_THICKNESS / 2)
  book.add(frontHinge)

  const frontCover = new THREE.Mesh(
    new THREE.BoxGeometry(COVER_WIDTH, COVER_HEIGHT, BOARD_THICKNESS),
    [boardMaterial, boardMaterial, boardMaterial, boardMaterial, coverArtMaterial, endpaperMaterial]
  )
  frontCover.position.set(COVER_WIDTH / 2, 0, 0)
  frontCover.castShadow = !lowPower
  frontHinge.add(frontCover)

  const hingeGroove = new THREE.Mesh(
    new THREE.PlaneGeometry(0.006, COVER_HEIGHT * 0.94),
    grooveMaterial
  )
  hingeGroove.position.set(-COVER_WIDTH / 2 + 0.028, 0, BOARD_THICKNESS / 2 + 0.0006)
  frontCover.add(hingeGroove)

  let contactMesh: THREE.Mesh | null = null
  let contactMaterial: THREE.MeshBasicMaterial | null = null
  if (contactTexture) {
    contactMaterial = new THREE.MeshBasicMaterial({
      map: contactTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.9
    })
    contactMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.4), contactMaterial)
    contactMesh.rotation.x = -Math.PI / 2
    contactMesh.position.set(0, -COVER_HEIGHT / 2 - 0.014, 0.04)
    scene.add(contactMesh)
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const hoverQuery = window.matchMedia(HOVER_QUERY)

  let visible = !document.hidden
  let sized = false
  let disposed = false
  let frame = 0
  let lastTime = 0
  let readerOpen = false
  let previewing = false
  let openTarget = 0
  let openCurrent = 0
  let tiltX = 0
  let tiltY = 0
  let tiltTargetX = 0
  let tiltTargetY = 0
  let pointerBound = false
  let viewWidth = 0
  let viewHeight = 0
  let fitZoom = 1
  let focusMode: Book3DFocus = 'spread'

  const getFocus = (): { centerX: number; width: number; height: number } =>
    focusMode === 'right'
      ? {
          centerX: RIGHT_PAGE_X + PAGE_PLANE_WIDTH / 2,
          width: PAGE_PLANE_WIDTH,
          height: PAGE_PLANE_HEIGHT
        }
      : { centerX: -COVER_WIDTH / 2, width: 2, height: COVER_HEIGHT }

  const applyCamera = (progress: number) => {
    const focus = getFocus()
    if (progress <= PEEK_OPEN) {
      const t = PEEK_OPEN > 0 ? progress / PEEK_OPEN : 0
      camera.zoom = 1 + (PEEK_CAMERA.zoom - 1) * t
      camera.position.set(
        CAMERA_HOME.x + (PEEK_CAMERA.x - CAMERA_HOME.x) * t,
        CAMERA_HOME.y + (PEEK_CAMERA.y - CAMERA_HOME.y) * t,
        CAMERA_HOME.z
      )
      lookTarget.set(
        PEEK_CAMERA.targetX * t,
        CAMERA_TARGET_Y + (PEEK_CAMERA.targetY - CAMERA_TARGET_Y) * t,
        0
      )
    } else {
      const t = (progress - PEEK_OPEN) / (1 - PEEK_OPEN)
      camera.zoom = PEEK_CAMERA.zoom + (fitZoom - PEEK_CAMERA.zoom) * t
      camera.position.set(
        PEEK_CAMERA.x + (focus.centerX - PEEK_CAMERA.x) * t,
        PEEK_CAMERA.y * (1 - t),
        CAMERA_HOME.z
      )
      lookTarget.set(
        PEEK_CAMERA.targetX + (focus.centerX - PEEK_CAMERA.targetX) * t,
        PEEK_CAMERA.targetY * (1 - t),
        0
      )
    }
    camera.lookAt(lookTarget)
    camera.updateProjectionMatrix()
  }

  const projectPoint = (vector: THREE.Vector3): [number, number] => {
    vector.project(camera)
    return [(vector.x * 0.5 + 0.5) * viewWidth, (1 - (vector.y * 0.5 + 0.5)) * viewHeight]
  }

  const planeFromPoints = (
    origin: [number, number],
    right: [number, number],
    bottom: [number, number]
  ): Book3DPlane => ({
    origin,
    u: [right[0] - origin[0], right[1] - origin[1]],
    v: [bottom[0] - origin[0], bottom[1] - origin[1]]
  })

  const emitLayout = () => {
    if (!options.onLayout || !sized || !viewWidth || !viewHeight) return
    book.updateMatrixWorld(true)
    const halfH = PAGE_PLANE_HEIGHT / 2
    const rightZ = blockDepth / 2 + 0.0012
    const rightOrigin = projectPoint(
      book.localToWorld(new THREE.Vector3(RIGHT_PAGE_X, halfH, rightZ))
    )
    const rightEdge = projectPoint(
      book.localToWorld(new THREE.Vector3(RIGHT_PAGE_X + PAGE_PLANE_WIDTH, halfH, rightZ))
    )
    const rightBottom = projectPoint(
      book.localToWorld(new THREE.Vector3(RIGHT_PAGE_X, -halfH, rightZ))
    )

    const leftZ = -BOARD_THICKNESS / 2 - 0.001
    const leftOrigin = projectPoint(
      frontHinge.localToWorld(new THREE.Vector3(PAGE_PLANE_WIDTH, halfH, leftZ))
    )
    const leftEdge = projectPoint(frontHinge.localToWorld(new THREE.Vector3(0, halfH, leftZ)))
    const leftBottom = projectPoint(
      frontHinge.localToWorld(new THREE.Vector3(PAGE_PLANE_WIDTH, -halfH, leftZ))
    )

    options.onLayout({
      right: planeFromPoints(rightOrigin, rightEdge, rightBottom),
      left: planeFromPoints(leftOrigin, leftEdge, leftBottom),
      open: openCurrent
    })
  }

  const invalidate = () => {
    if (disposed || frame || !visible) return
    frame = requestAnimationFrame(render)
  }

  function render(now: number): void {
    frame = 0
    if (disposed || !visible || !sized) return
    const delta = lastTime ? Math.min((now - lastTime) / 1000, MAX_FRAME_DELTA) : 0
    lastTime = now
    const reduced = reducedMotion.matches
    let active = false

    if (openCurrent !== openTarget) {
      if (reduced) {
        openCurrent = openTarget
      } else {
        const rate = openTarget > openCurrent ? OPEN_EASE : CLOSE_EASE
        openCurrent += (openTarget - openCurrent) * (1 - Math.exp(-delta * rate))
        if (Math.abs(openTarget - openCurrent) < 0.0015) openCurrent = openTarget
      }
      active = true
    }

    if (reduced) {
      tiltX = 0
      tiltY = 0
      tiltTargetX = 0
      tiltTargetY = 0
    } else if (Math.abs(tiltTargetX - tiltX) > 0.0002 || Math.abs(tiltTargetY - tiltY) > 0.0002) {
      const k = 1 - Math.exp(-delta * TILT_EASE)
      tiltX += (tiltTargetX - tiltX) * k
      tiltY += (tiltTargetY - tiltY) * k
      if (Math.abs(tiltTargetX - tiltX) < 0.0002) tiltX = tiltTargetX
      if (Math.abs(tiltTargetY - tiltY) < 0.0002) tiltY = tiltTargetY
      active = true
    }

    const tiltScale = Math.max(0, 1 - openCurrent)
    frontHinge.rotation.y = -OPEN_ANGLE * openCurrent
    book.rotation.set(tiltX * tiltScale, tiltY * tiltScale, 0)
    applyCamera(openCurrent)

    if (contactMesh && contactMaterial) {
      contactMesh.position.x = (-COVER_WIDTH / 2) * openCurrent
      contactMesh.scale.x = 0.85 + 0.4 * openCurrent
      contactMaterial.opacity = 0.9 * Math.max(0, 1 - openCurrent * 1.5)
    }

    renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
    emitLayout()

    if (active) {
      frame = requestAnimationFrame(render)
    } else {
      lastTime = 0
    }
  }

  const loader = new THREE.TextureLoader()
  loader.setCrossOrigin('anonymous')
  const loadArt = (url: string, material: THREE.MeshStandardMaterial) => {
    loader.load(
      url,
      (texture) => {
        if (disposed) {
          texture.dispose()
          return
        }
        texture.colorSpace = THREE.SRGBColorSpace
        texture.anisotropy = anisotropy
        material.map = texture
        material.color.set('#ffffff')
        material.needsUpdate = true
        invalidate()
      },
      undefined,
      () => {
        // Keep the placeholder tone when the artwork cannot be fetched.
      }
    )
  }
  loadArt(options.coverUrl, coverArtMaterial)
  loadArt(options.spineUrl, spineArtMaterial)

  if (endpaper) {
    const redrawEndpaper = () => {
      if (disposed) return
      endpaper.redraw()
      invalidate()
    }
    void document.fonts.ready.then(redrawEndpaper).catch(() => {})
    for (const [font, sample] of [
      [`400 64px ${HAND_FONT}`, 'Ex Libris Lora'],
      [`400 64px ${DISPLAY_CN_FONT}`, '把结论放在最前面。金字塔原理读书笔记'],
      [`500 32px ${MONO_FONT}`, 'LORA'],
      [`500 28px ${BODY_FONT}`, `${endpaperLabels.author} 芭芭拉·明托`]
    ] as const) {
      void document.fonts
        .load(font, sample)
        .then(redrawEndpaper)
        .catch(() => {})
    }
  }

  const onPointerMove = (event: PointerEvent) => {
    if (!hoverQuery.matches || reducedMotion.matches) return
    const rect = container.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const nx = THREE.MathUtils.clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1)
    const ny = THREE.MathUtils.clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1)
    tiltTargetY = -nx * 0.085
    tiltTargetX = -ny * 0.05
    invalidate()
  }

  const onPointerLeave = () => {
    tiltTargetX = 0
    tiltTargetY = 0
    invalidate()
  }

  const syncPointerBinding = () => {
    const enabled = hoverQuery.matches && !reducedMotion.matches
    if (enabled === pointerBound) return
    pointerBound = enabled
    if (enabled) {
      container.addEventListener('pointermove', onPointerMove)
      container.addEventListener('pointerleave', onPointerLeave)
    } else {
      container.removeEventListener('pointermove', onPointerMove)
      container.removeEventListener('pointerleave', onPointerLeave)
      tiltTargetX = 0
      tiltTargetY = 0
      invalidate()
    }
  }

  const syncTarget = () => {
    const next = readerOpen ? 1 : previewing && !reducedMotion.matches ? PEEK_OPEN : 0
    if (next === openTarget) return
    openTarget = next
    if (reducedMotion.matches) openCurrent = next
    invalidate()
  }

  const onMotionChange = () => {
    if (reducedMotion.matches) {
      previewing = false
      openCurrent = openTarget
      tiltX = 0
      tiltY = 0
      tiltTargetX = 0
      tiltTargetY = 0
    }
    syncPointerBinding()
    syncTarget()
    invalidate()
  }

  const onVisibility = () => {
    visible = !document.hidden
    if (!visible) {
      if (frame) cancelAnimationFrame(frame)
      frame = 0
      lastTime = 0
      return
    }
    invalidate()
  }

  const onContextLost = (event: Event) => {
    event.preventDefault()
    visible = false
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    canvas.style.display = 'none'
    container.dataset.book3d = 'unavailable'
    container.dispatchEvent(new CustomEvent('bookcontextlost'))
  }

  const resize = () => {
    const width = container.clientWidth
    const height = container.clientHeight
    if (!width || !height) return
    sized = true
    viewWidth = width
    viewHeight = height
    const aspect = width / height
    const halfHeight = VIEW_HEIGHT / 2
    camera.left = -halfHeight * aspect
    camera.right = halfHeight * aspect
    camera.top = halfHeight
    camera.bottom = -halfHeight
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap))
    renderer.setSize(width, height, false)
    applyCamera(openCurrent)
    if (!visible) return
    renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
    emitLayout()
  }

  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(container)

  document.addEventListener('visibilitychange', onVisibility)
  canvas.addEventListener('webglcontextlost', onContextLost)
  reducedMotion.addEventListener('change', onMotionChange)
  hoverQuery.addEventListener('change', syncPointerBinding)
  syncPointerBinding()

  resize()
  invalidate()

  return {
    setOpen(nextOpen: boolean): void {
      if (disposed) return
      container.dataset.bookOpen = String(nextOpen)
      readerOpen = nextOpen
      if (nextOpen) previewing = false
      syncTarget()
    },
    setPreview(nextPreview: boolean): void {
      if (disposed || readerOpen) return
      const next = nextPreview && !reducedMotion.matches
      if (next === previewing) return
      previewing = next
      syncTarget()
    },
    setFocus(nextFocus: Book3DFocus): void {
      if (disposed || nextFocus === focusMode) return
      focusMode = nextFocus
      invalidate()
    },
    setFitSize(width: number, height: number): void {
      if (disposed || !width || !height) return
      const focus = getFocus()
      const aspect = width / height
      fitZoom = Math.min(
        (VIEW_HEIGHT * aspect) / (focus.width * FIT_MARGIN),
        VIEW_HEIGHT / (focus.height * FIT_MARGIN)
      )
      invalidate()
    },
    dispose(): void {
      if (disposed) return
      disposed = true
      visible = false
      if (frame) cancelAnimationFrame(frame)
      frame = 0
      resizeObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      reducedMotion.removeEventListener('change', onMotionChange)
      hoverQuery.removeEventListener('change', syncPointerBinding)
      if (pointerBound) {
        container.removeEventListener('pointermove', onPointerMove)
        container.removeEventListener('pointerleave', onPointerLeave)
        pointerBound = false
      }
      disposeScene(scene)
      keyLight.shadow.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
      container.style.position = previousPosition
      delete container.dataset.book3d
    }
  }
}
