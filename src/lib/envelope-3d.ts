import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export interface Envelope3DHandle {
  dispose: () => void
}

export interface Envelope3DOptions {
  imageUrl: string
}

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|lavapipe/i
const HOVER_QUERY = '(hover: hover) and (pointer: fine)'
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

const ENVELOPE_WIDTH = 2.6
const ENVELOPE_HEIGHT = 1.8
const LETTER_WIDTH = ENVELOPE_WIDTH * 0.84
const LETTER_HEIGHT = ENVELOPE_HEIGHT * 0.84
const LETTER_BASE_Y = -0.02
const LETTER_LIFT_Y = 0.72
const LETTER_BASE_Z = 0.045
const LETTER_LIFT_Z = 0.14
const FLAP_OPEN_ANGLE = THREE.MathUtils.degToRad(160)
const VIEW_HEIGHT = 2.6
const VIEW_WIDTH = 3.7
const VIEW_CENTER_Y = 0.22
const BASE_PITCH = 0.14
const BASE_YAW = -0.26
const MAX_PITCH = 0.12
const MAX_YAW = 0.24
const OPEN_EASE = 7.4
const CLOSE_EASE = 9.6
const TILT_EASE = 6.5
const MAX_FRAME_DELTA = 0.05
const PAPER_CANVAS_WIDTH = 768
const PAPER_CANVAS_HEIGHT = 532

const PALETTE = {
  paper: '#fbf3e6',
  ink: '#2b1c13',
  terracotta: '#9b4d32',
  terracottaFront: '#c86b44',
  terracottaEdge: '#a8532f',
  flap: '#d98a5c',
  flapEdge: '#b8613d',
  wax: '#b04a2c',
  waxRing: '#e5763a',
  waxCore: '#7c3220'
} as const

interface RendererProfile {
  software: boolean
  lowPower: boolean
  available: boolean
}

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

function drawFallbackPaper(context: CanvasRenderingContext2D, width: number, height: number): void {
  const random = makeRandom(0x51ed270b)
  context.fillStyle = PALETTE.paper
  context.fillRect(0, 0, width, height)

  const glow = context.createRadialGradient(
    width * 0.46,
    height * 0.34,
    width * 0.04,
    width * 0.5,
    height * 0.5,
    width * 0.78
  )
  glow.addColorStop(0, 'rgba(255, 251, 241, 0.7)')
  glow.addColorStop(1, 'rgba(214, 192, 158, 0.24)')
  context.fillStyle = glow
  context.fillRect(0, 0, width, height)

  context.strokeStyle = 'rgba(138, 116, 87, 0.14)'
  context.lineWidth = 1
  for (let index = 0; index < 160; index += 1) {
    const x = random() * width
    const y = random() * height
    const length = 4 + random() * 14
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x + length, y + (random() - 0.5) * 2)
    context.stroke()
  }

  const marginLeft = width * 0.16
  const marginRight = width * 0.86
  const lineHeight = height * 0.062
  const hairline = Math.max(1, Math.round(width / 900))
  let y = height * 0.2

  context.strokeStyle = 'rgba(200, 109, 50, 0.62)'
  context.lineWidth = Math.max(2, Math.round(width * 0.005))
  context.beginPath()
  context.moveTo(marginLeft, y)
  context.lineTo(marginLeft + width * 0.15, y)
  context.stroke()
  y += lineHeight * 1.7

  let block = 0
  while (y < height * 0.84) {
    const rows = 2 + Math.floor(random() * 4)
    context.strokeStyle = 'rgba(74, 61, 45, 0.46)'
    context.lineWidth = hairline
    for (let row = 0; row < rows && y < height * 0.84; row += 1) {
      const fill = row === rows - 1 ? 0.42 + random() * 0.4 : 0.9 + random() * 0.09
      context.beginPath()
      context.moveTo(marginLeft, y)
      context.lineTo(marginLeft + (marginRight - marginLeft) * fill, y)
      context.stroke()
      y += lineHeight
    }
    y += lineHeight * (block % 2 === 0 ? 0.9 : 0.5)
    block += 1
  }

  const stampSize = width * 0.085
  context.strokeStyle = 'rgba(200, 109, 50, 0.55)'
  context.lineWidth = Math.max(2, Math.round(width * 0.004))
  context.strokeRect(width * 0.79, height * 0.72, stampSize, stampSize)
  context.beginPath()
  context.arc(
    width * 0.79 + stampSize / 2,
    height * 0.72 + stampSize / 2,
    stampSize * 0.3,
    0,
    Math.PI * 2
  )
  context.stroke()
}

function makeShadowTexture(anisotropy: number): THREE.CanvasTexture | null {
  const width = 512
  const height = 192
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return null

  context.save()
  context.translate(width / 2, height / 2)
  context.scale(1, height / width)
  const gradient = context.createRadialGradient(0, 0, width * 0.02, 0, 0, width * 0.5)
  gradient.addColorStop(0, 'rgba(58, 42, 28, 0.34)')
  gradient.addColorStop(0.55, 'rgba(58, 42, 28, 0.14)')
  gradient.addColorStop(1, 'rgba(58, 42, 28, 0)')
  context.fillStyle = gradient
  context.fillRect(-width / 2, -width / 2, width, width)
  context.restore()

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy
  return texture
}

function drawImageCover(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number
): boolean {
  const sourceWidth = image.naturalWidth
  const sourceHeight = image.naturalHeight
  if (!sourceWidth || !sourceHeight) return false
  const scale = Math.max(width / sourceWidth, height / sourceHeight)
  const cropWidth = width / scale
  const cropHeight = height / scale
  context.fillStyle = PALETTE.paper
  context.fillRect(0, 0, width, height)
  context.drawImage(
    image,
    (sourceWidth - cropWidth) / 2,
    (sourceHeight - cropHeight) / 2,
    cropWidth,
    cropHeight,
    0,
    0,
    width,
    height
  )
  return true
}

function disposeScene(root: THREE.Object3D, extraTextures: (THREE.Texture | null)[] = []): void {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    geometries.add(child.geometry)
    const entries = Array.isArray(child.material) ? child.material : [child.material]
    for (const material of entries) materials.add(material)
  })
  const textures = new Set<THREE.Texture>()
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof THREE.Texture) textures.add(value)
    }
  }
  for (const texture of extraTextures) {
    if (texture) textures.add(texture)
  }
  geometries.forEach((geometry) => geometry.dispose())
  materials.forEach((material) => material.dispose())
  textures.forEach((texture) => texture.dispose())
}

export function mountEnvelope(
  container: HTMLElement,
  options: Envelope3DOptions
): Envelope3DHandle {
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
    throw new Error('WebGL unavailable')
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

  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')
  canvas.setAttribute('role', 'presentation')
  canvas.style.position = 'absolute'
  canvas.style.inset = '0'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.style.display = 'block'
  canvas.style.pointerEvents = 'auto'
  canvas.style.cursor = 'pointer'
  canvas.style.touchAction = 'manipulation'

  const previousPosition = container.style.position
  const changedPosition = getComputedStyle(container).position === 'static'
  if (changedPosition) container.style.position = 'relative'
  const needsTabIndex = !container.hasAttribute('tabindex') && container.tabIndex < 0
  if (needsTabIndex) container.tabIndex = 0
  container.appendChild(canvas)
  container.dataset.envelope = 'closed'

  const scene = new THREE.Scene()
  const rig = new THREE.Group()
  scene.add(rig)
  const envelope = new THREE.Group()
  rig.add(envelope)

  scene.add(new THREE.HemisphereLight(0xfff3de, 0x8a6c4f, 0.9))
  const keyLight = new THREE.DirectionalLight(0xffe0b8, 2.4)
  keyLight.position.set(-3.2, 4.6, 5.2)
  const fillLight = new THREE.DirectionalLight(0xd3e0f5, 0.5)
  fillLight.position.set(4.2, 2.2, 3.2)
  const rimLight = new THREE.DirectionalLight(0xffc48c, 0.35)
  rimLight.position.set(2.8, 3.4, -5.4)
  scene.add(keyLight, fillLight, rimLight)

  const backMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.terracotta,
    roughness: 0.84,
    metalness: 0.02
  })
  const frontMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.terracottaFront,
    roughness: 0.8,
    metalness: 0.03
  })
  const frontEdgeMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.terracottaEdge,
    roughness: 0.85,
    metalness: 0.02
  })
  const flapMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.flap,
    roughness: 0.76,
    metalness: 0.03
  })
  const flapEdgeMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.flapEdge,
    roughness: 0.84,
    metalness: 0.02
  })
  const paperMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.paper,
    roughness: 0.92,
    metalness: 0
  })
  const waxMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.wax,
    roughness: 0.46,
    metalness: 0.14
  })
  const waxRingMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.waxRing,
    roughness: 0.42,
    metalness: 0.22
  })
  const waxCoreMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.waxCore,
    roughness: 0.5,
    metalness: 0.1
  })

  const letterCanvas = document.createElement('canvas')
  letterCanvas.width = PAPER_CANVAS_WIDTH
  letterCanvas.height = PAPER_CANVAS_HEIGHT
  const letterContext = letterCanvas.getContext('2d')
  let letterTexture: THREE.CanvasTexture | null = null
  if (letterContext) {
    drawFallbackPaper(letterContext, PAPER_CANVAS_WIDTH, PAPER_CANVAS_HEIGHT)
    letterTexture = new THREE.CanvasTexture(letterCanvas)
    letterTexture.colorSpace = THREE.SRGBColorSpace
    letterTexture.anisotropy = anisotropy
  }
  const letterFaceMaterial = new THREE.MeshStandardMaterial({
    map: letterTexture,
    color: letterTexture ? '#ffffff' : PALETTE.paper,
    roughness: 0.9,
    metalness: 0
  })

  const backPanel = new THREE.Mesh(
    new RoundedBoxGeometry(ENVELOPE_WIDTH, ENVELOPE_HEIGHT, 0.06, 3, 0.028),
    backMaterial
  )
  envelope.add(backPanel)

  const frontShape = new THREE.Shape()
  frontShape.moveTo(-ENVELOPE_WIDTH / 2, -ENVELOPE_HEIGHT / 2)
  frontShape.lineTo(ENVELOPE_WIDTH / 2, -ENVELOPE_HEIGHT / 2)
  frontShape.lineTo(ENVELOPE_WIDTH / 2, ENVELOPE_HEIGHT / 2)
  frontShape.lineTo(0, -0.02)
  frontShape.lineTo(-ENVELOPE_WIDTH / 2, ENVELOPE_HEIGHT / 2)
  frontShape.closePath()
  const frontPocket = new THREE.Mesh(
    new THREE.ExtrudeGeometry(frontShape, {
      depth: 0.05,
      bevelEnabled: false,
      curveSegments: 1
    }),
    [frontMaterial, frontEdgeMaterial]
  )
  frontPocket.position.z = 0.04
  envelope.add(frontPocket)

  const letter = new THREE.Group()
  letter.position.set(0, LETTER_BASE_Y, LETTER_BASE_Z)
  envelope.add(letter)
  const letterMesh = new THREE.Mesh(new THREE.BoxGeometry(LETTER_WIDTH, LETTER_HEIGHT, 0.016), [
    paperMaterial,
    paperMaterial,
    paperMaterial,
    paperMaterial,
    letterFaceMaterial,
    paperMaterial
  ])
  letter.add(letterMesh)

  const flapHinge = new THREE.Group()
  flapHinge.position.set(0, ENVELOPE_HEIGHT / 2, 0.1)
  envelope.add(flapHinge)

  const flapShape = new THREE.Shape()
  flapShape.moveTo(-ENVELOPE_WIDTH / 2, 0)
  flapShape.lineTo(0, -ENVELOPE_HEIGHT * 0.56)
  flapShape.lineTo(ENVELOPE_WIDTH / 2, 0)
  flapShape.closePath()
  const flap = new THREE.Mesh(
    new THREE.ExtrudeGeometry(flapShape, {
      depth: 0.04,
      bevelEnabled: false,
      curveSegments: 1
    }),
    [flapMaterial, flapEdgeMaterial]
  )
  flap.position.z = -0.02
  flapHinge.add(flap)

  const seal = new THREE.Group()
  seal.position.set(0, -ENVELOPE_HEIGHT * 0.48, 0.05)
  flapHinge.add(seal)
  const sealDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 40), waxMaterial)
  sealDisc.rotation.x = Math.PI / 2
  const sealRing = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.02, 12, 40), waxRingMaterial)
  sealRing.position.z = 0.03
  const sealCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, 0.016, 24),
    waxCoreMaterial
  )
  sealCore.rotation.x = Math.PI / 2
  sealCore.position.z = 0.032
  seal.add(sealDisc, sealRing, sealCore)

  const shadowTexture = makeShadowTexture(anisotropy)
  const shadowMaterial = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: shadowTexture ? 0.9 : 0
  })
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.9), shadowMaterial)
  shadow.position.set(0, -0.96, -0.4)
  scene.add(shadow)

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40)
  camera.position.set(0, VIEW_CENTER_Y, 8)
  camera.lookAt(0, VIEW_CENTER_Y, 0)

  const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY)
  const hoverQuery = window.matchMedia(HOVER_QUERY)

  let disposed = false
  let lost = false
  let visible = !document.hidden
  let inView = true
  let sized = false
  let frame = 0
  let lastTime = 0
  let listenersAttached = true
  let hovered = false
  let focused = false
  let pinned = false
  let suppressed = false
  let openTarget = 0
  let openProgress = 0
  let tiltX = 0
  let tiltY = 0
  let tiltTargetX = 0
  let tiltTargetY = 0
  let pendingImage: HTMLImageElement | null = null

  const applyVisuals = () => {
    const lift = openProgress
    flapHinge.rotation.x = FLAP_OPEN_ANGLE * lift
    letter.position.set(
      0,
      LETTER_BASE_Y + lift * LETTER_LIFT_Y,
      LETTER_BASE_Z + lift * LETTER_LIFT_Z
    )
    letter.rotation.x = -lift * 0.06
    envelope.position.y = lift * 0.06
    const shadowBase = shadowTexture ? 0.9 : 0
    shadowMaterial.opacity = Math.max(0, shadowBase - lift * 0.12)
    rig.rotation.x = BASE_PITCH + tiltY * MAX_PITCH
    rig.rotation.y = BASE_YAW + tiltX * MAX_YAW
  }

  const stopFrame = () => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    lastTime = 0
  }

  const ensureFrame = () => {
    if (disposed || lost || frame || !visible || !inView || !sized) return
    frame = requestAnimationFrame(render)
  }

  const invalidate = () => {
    ensureFrame()
  }

  function render(now: number): void {
    frame = 0
    if (disposed || lost || !visible || !inView || !sized) return
    const delta = lastTime ? Math.min((now - lastTime) / 1000, MAX_FRAME_DELTA) : 1 / 60
    lastTime = now
    const reduced = reducedMotion.matches

    if (reduced) {
      openProgress = openTarget
      tiltX = 0
      tiltY = 0
      tiltTargetX = 0
      tiltTargetY = 0
    } else {
      if (openProgress !== openTarget) {
        const rate = openTarget > openProgress ? OPEN_EASE : CLOSE_EASE
        openProgress += (openTarget - openProgress) * (1 - Math.exp(-delta * rate))
        if (Math.abs(openTarget - openProgress) < 0.0015) openProgress = openTarget
      }
      if (Math.abs(tiltTargetX - tiltX) > 0.0005 || Math.abs(tiltTargetY - tiltY) > 0.0005) {
        const k = 1 - Math.exp(-delta * TILT_EASE)
        tiltX += (tiltTargetX - tiltX) * k
        tiltY += (tiltTargetY - tiltY) * k
        if (Math.abs(tiltTargetX - tiltX) < 0.0005) tiltX = tiltTargetX
        if (Math.abs(tiltTargetY - tiltY) < 0.0005) tiltY = tiltTargetY
      }
    }

    applyVisuals()
    renderer.render(scene, camera)

    const active = openProgress !== openTarget || tiltX !== tiltTargetX || tiltY !== tiltTargetY
    if (active) {
      ensureFrame()
    } else {
      lastTime = 0
    }
  }

  const updateOpen = () => {
    const next = pinned || ((hovered || focused) && !suppressed) ? 1 : 0
    if (next === openTarget) return
    openTarget = next
    container.dataset.envelope = next ? 'open' : 'closed'
    if (reducedMotion.matches) openProgress = next
    invalidate()
  }

  const toggle = () => {
    if (disposed || lost) return
    if (pinned) {
      pinned = false
      suppressed = true
    } else {
      pinned = true
      suppressed = false
    }
    updateOpen()
  }

  const onPointerEnter = (event: PointerEvent) => {
    if (!hoverQuery.matches || event.pointerType === 'touch') return
    hovered = true
    suppressed = false
    updateOpen()
  }

  const onPointerLeave = () => {
    hovered = false
    tiltTargetX = 0
    tiltTargetY = 0
    updateOpen()
    invalidate()
  }

  const onPointerMove = (event: PointerEvent) => {
    if (!hoverQuery.matches || reducedMotion.matches || event.pointerType === 'touch') return
    const rect = container.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    tiltTargetX = THREE.MathUtils.clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1)
    tiltTargetY = THREE.MathUtils.clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1)
    invalidate()
  }

  const onFocusIn = () => {
    focused = true
    suppressed = false
    updateOpen()
  }

  const onFocusOut = (event: FocusEvent) => {
    const next = event.relatedTarget
    if (next instanceof Node && container.contains(next)) return
    focused = false
    updateOpen()
  }

  const onClick = (event: MouseEvent) => {
    const target = event.target
    if (target !== container && target !== canvas) return
    toggle()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target
    if (target !== container && target !== canvas) return
    if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return
    event.preventDefault()
    if (event.repeat) return
    toggle()
  }

  const onMotionChange = () => {
    if (reducedMotion.matches) {
      openProgress = openTarget
      tiltX = 0
      tiltY = 0
      tiltTargetX = 0
      tiltTargetY = 0
    }
    invalidate()
  }

  const onHoverChange = () => {
    if (!hoverQuery.matches) {
      hovered = false
      suppressed = false
      tiltTargetX = 0
      tiltTargetY = 0
      updateOpen()
    }
    invalidate()
  }

  const onVisibility = () => {
    visible = !document.hidden
    if (!visible) {
      stopFrame()
      return
    }
    invalidate()
  }

  const onContextLost = (event: Event) => {
    event.preventDefault()
    if (disposed || lost) return
    lost = true
    stopFrame()
    detachListeners()
    canvas.style.display = 'none'
    restoreHost()
    container.dispatchEvent(new CustomEvent('envelopecontextlost', { bubbles: true }))
  }

  const resize = () => {
    const width = container.clientWidth
    const height = container.clientHeight
    if (!width || !height) return
    sized = true
    const aspect = width / height
    const halfHeight = VIEW_HEIGHT / 2
    camera.left = -halfHeight * aspect
    camera.right = halfHeight * aspect
    camera.top = halfHeight
    camera.bottom = -halfHeight
    camera.zoom = Math.min(1, (VIEW_HEIGHT * aspect) / VIEW_WIDTH)
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap))
    renderer.setSize(width, height, false)
    invalidate()
  }

  const resizeObserver = new ResizeObserver(resize)
  let intersectionObserver: IntersectionObserver | null = null
  if (typeof IntersectionObserver !== 'undefined') {
    intersectionObserver = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1]
      if (!entry) return
      const nextInView = entry.isIntersecting
      if (nextInView === inView) return
      inView = nextInView
      if (!inView) {
        stopFrame()
        return
      }
      invalidate()
    })
  }

  const restoreHost = () => {
    if (changedPosition) container.style.position = previousPosition
    if (needsTabIndex) container.removeAttribute('tabindex')
    delete container.dataset.envelope
  }

  const detachListeners = () => {
    if (!listenersAttached) return
    listenersAttached = false
    resizeObserver.disconnect()
    intersectionObserver?.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
    canvas.removeEventListener('webglcontextlost', onContextLost)
    container.removeEventListener('click', onClick)
    container.removeEventListener('keydown', onKeyDown)
    container.removeEventListener('focusin', onFocusIn)
    container.removeEventListener('focusout', onFocusOut)
    container.removeEventListener('pointerenter', onPointerEnter)
    container.removeEventListener('pointerleave', onPointerLeave)
    container.removeEventListener('pointermove', onPointerMove)
    reducedMotion.removeEventListener('change', onMotionChange)
    hoverQuery.removeEventListener('change', onHoverChange)
  }

  resizeObserver.observe(container)
  intersectionObserver?.observe(container)
  document.addEventListener('visibilitychange', onVisibility)
  canvas.addEventListener('webglcontextlost', onContextLost)
  container.addEventListener('click', onClick)
  container.addEventListener('keydown', onKeyDown)
  container.addEventListener('focusin', onFocusIn)
  container.addEventListener('focusout', onFocusOut)
  container.addEventListener('pointerenter', onPointerEnter)
  container.addEventListener('pointerleave', onPointerLeave)
  container.addEventListener('pointermove', onPointerMove)
  reducedMotion.addEventListener('change', onMotionChange)
  hoverQuery.addEventListener('change', onHoverChange)

  if (letterContext && letterTexture && options.imageUrl.trim()) {
    const image = new Image()
    pendingImage = image
    image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    image.onload = () => {
      pendingImage = null
      if (disposed || lost || !letterTexture || !letterContext) return
      if (!drawImageCover(letterContext, image, PAPER_CANVAS_WIDTH, PAPER_CANVAS_HEIGHT)) return
      letterTexture.needsUpdate = true
      invalidate()
    }
    image.onerror = () => {
      pendingImage = null
    }
    image.src = options.imageUrl
  }

  applyVisuals()
  resize()

  return {
    dispose(): void {
      if (disposed) return
      disposed = true
      stopFrame()
      detachListeners()
      if (pendingImage) {
        pendingImage.onload = null
        pendingImage.onerror = null
        pendingImage.src = ''
        pendingImage = null
      }
      disposeScene(scene, [letterTexture, shadowTexture])
      renderer.dispose()
      if (!lost) renderer.forceContextLoss()
      canvas.remove()
      restoreHost()
    }
  }
}
