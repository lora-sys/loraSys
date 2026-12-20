import * as THREE from 'three'

export interface Book3DOptions {
  coverUrl: string
  spineUrl: string
}

export interface Book3DHandle {
  setOpen: (open: boolean) => void
  dispose: () => void
}

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|lavapipe/i
const HOVER_QUERY = '(hover: hover) and (pointer: fine)'

const COVER_WIDTH = 1
const COVER_HEIGHT = 1.588
const BOOK_THICKNESS = 0.141
const BOARD_THICKNESS = 0.014
const PAGE_INSET = 0.012
const OPEN_ANGLE = THREE.MathUtils.degToRad(172)
const VIEW_HEIGHT = COVER_HEIGHT * 1.44
const SPREAD_WIDTH = 2.12
const OPEN_SPREAD_PAN = -COVER_WIDTH * 0.48
const CAMERA_HOME = new THREE.Vector3(-2.1, 1.75, 5.9)
const CAMERA_TARGET_Y = 0.02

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

const keepPlaceholderTone = () => undefined

function makePageTexture(detail: number, anisotropy: number): THREE.CanvasTexture | null {
  const width = detail
  const height = Math.round(detail * (1080 / 680))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return null

  context.fillStyle = PALETTE.paper
  context.fillRect(0, 0, width, height)

  const gutter = context.createLinearGradient(0, 0, width * 0.24, 0)
  gutter.addColorStop(0, 'rgba(92, 70, 42, 0.22)')
  gutter.addColorStop(0.4, 'rgba(92, 70, 42, 0.06)')
  gutter.addColorStop(1, 'rgba(92, 70, 42, 0)')
  context.fillStyle = gutter
  context.fillRect(0, 0, width * 0.24, height)

  const head = context.createLinearGradient(0, 0, 0, height * 0.1)
  head.addColorStop(0, 'rgba(92, 70, 42, 0.1)')
  head.addColorStop(1, 'rgba(92, 70, 42, 0)')
  context.fillStyle = head
  context.fillRect(0, 0, width, height * 0.1)

  const random = makeRandom(0x9e3779b9)
  const marginLeft = width * 0.165
  const marginRight = width * 0.885
  const lineHeight = Math.max(3, Math.round(height * 0.0185))
  const hairline = Math.max(1, Math.round(width / 900))
  const ruleWidth = Math.max(2, Math.round(width * 0.004))

  const drawLine = (y: number, from: number, to: number) => {
    context.beginPath()
    context.moveTo(from, y)
    context.lineTo(to, y)
    context.stroke()
  }

  let y = height * 0.18
  let block = 0
  while (y < height * 0.87) {
    if (block % 3 === 0) {
      context.strokeStyle = 'rgba(200, 109, 50, 0.6)'
      context.lineWidth = ruleWidth
      drawLine(y, marginLeft, marginLeft + width * 0.13)
      y += lineHeight * 1.6
    }
    const rows = 2 + Math.floor(random() * 7)
    context.strokeStyle = 'rgba(74, 61, 45, 0.48)'
    context.lineWidth = hairline
    for (let row = 0; row < rows; row += 1) {
      const fill = row === rows - 1 ? 0.4 + random() * 0.45 : 0.9 + random() * 0.09
      drawLine(y, marginLeft, marginLeft + (marginRight - marginLeft) * fill)
      y += lineHeight
    }
    y += lineHeight * 1.05
    block += 1
  }

  context.fillStyle = 'rgba(74, 61, 45, 0.32)'
  context.fillRect(width * 0.5 - width * 0.011, height * 0.934, width * 0.022, hairline)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy
  return texture
}

function makeEndpaperTexture(anisotropy: number): THREE.CanvasTexture | null {
  const width = 512
  const height = Math.round(width * (1080 / 680))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return null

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

  context.strokeStyle = 'rgba(200, 109, 50, 0.45)'
  context.lineWidth = 2
  context.strokeRect(width * 0.28, height * 0.3, width * 0.44, height * 0.32)
  context.strokeStyle = 'rgba(74, 61, 45, 0.14)'
  context.lineWidth = 1
  context.strokeRect(width * 0.31, height * 0.33, width * 0.38, height * 0.26)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy
  return texture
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
    size * 0.04,
    size / 2,
    size / 2,
    size * 0.5
  )
  gradient.addColorStop(0, 'rgba(58, 42, 28, 0.34)')
  gradient.addColorStop(0.55, 'rgba(58, 42, 28, 0.14)')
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
  geometries.forEach((geometry) => geometry.dispose())
  materials.forEach((material) => material.dispose())
  textures.forEach((texture) => texture.dispose())
}

function mountFallback(container: HTMLElement): Book3DHandle {
  container.dataset.book3d = 'unavailable'
  return {
    setOpen() {},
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
  const pageDetail = software ? 512 : lowPower ? 640 : 1024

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
  let fitZoom = 1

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

  const pageTexture = makePageTexture(pageDetail, anisotropy)
  const endpaperTexture = makeEndpaperTexture(anisotropy)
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
  const printedPageMaterial = new THREE.MeshStandardMaterial({
    map: pageTexture ?? null,
    color: pageTexture ? '#ffffff' : PALETTE.paper,
    roughness: 0.88,
    metalness: 0
  })
  const endpaperMaterial = new THREE.MeshStandardMaterial({
    map: endpaperTexture ?? null,
    color: endpaperTexture ? '#ffffff' : PALETTE.endpaper,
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
    pageSliverMaterial,
    pageSliverMaterial
  ])
  pageBlock.position.set(-COVER_WIDTH / 2 + pageWidth / 2 + 0.002, 0, 0)
  pageBlock.castShadow = false
  pageBlock.receiveShadow = !lowPower
  book.add(pageBlock)

  const printedPage = new THREE.Mesh(
    new THREE.PlaneGeometry(pageWidth - 0.014, pageHeight - 0.016),
    printedPageMaterial
  )
  printedPage.position.set(pageBlock.position.x, 0, blockDepth / 2 + 0.0012)
  printedPage.receiveShadow = !lowPower
  book.add(printedPage)

  const backCover = new THREE.Mesh(
    new THREE.BoxGeometry(COVER_WIDTH, COVER_HEIGHT, BOARD_THICKNESS),
    [boardMaterial, boardMaterial, boardMaterial, boardMaterial, pageSliverMaterial, boardMaterial]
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

  if (contactTexture) {
    const contact = new THREE.Mesh(
      new THREE.PlaneGeometry(1.95, 0.72),
      new THREE.MeshBasicMaterial({
        map: contactTexture,
        transparent: true,
        depthWrite: false,
        opacity: 0.9
      })
    )
    contact.rotation.x = -Math.PI / 2
    contact.position.set(0, -COVER_HEIGHT / 2 - 0.014, 0.04)
    scene.add(contact)
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const hoverQuery = window.matchMedia(HOVER_QUERY)

  let visible = !document.hidden
  let sized = false
  let disposed = false
  let frame = 0
  let lastTime = 0
  let openTarget = 0
  let openCurrent = 0
  let tiltX = 0
  let tiltY = 0
  let tiltTargetX = 0
  let tiltTargetY = 0
  let pointerBound = false

  const applyCamera = (progress: number) => {
    const zoom = 1 + (fitZoom - 1) * progress
    const pan = OPEN_SPREAD_PAN * progress
    camera.zoom = zoom
    camera.position.set(CAMERA_HOME.x + pan, CAMERA_HOME.y, CAMERA_HOME.z)
    lookTarget.set(pan, CAMERA_TARGET_Y, 0)
    camera.lookAt(lookTarget)
    camera.updateProjectionMatrix()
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

    frontHinge.rotation.y = -OPEN_ANGLE * openCurrent
    book.rotation.set(tiltX, tiltY, 0)
    applyCamera(openCurrent)
    renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)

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
      keepPlaceholderTone
    )
  }
  loadArt(options.coverUrl, coverArtMaterial)
  loadArt(options.spineUrl, spineArtMaterial)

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

  const onMotionChange = () => {
    if (reducedMotion.matches) {
      openCurrent = openTarget
      tiltX = 0
      tiltY = 0
      tiltTargetX = 0
      tiltTargetY = 0
    }
    syncPointerBinding()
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
    const aspect = width / height
    const halfHeight = VIEW_HEIGHT / 2
    camera.left = -halfHeight * aspect
    camera.right = halfHeight * aspect
    camera.top = halfHeight
    camera.bottom = -halfHeight
    fitZoom = Math.min(1, (VIEW_HEIGHT * aspect) / SPREAD_WIDTH)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap))
    renderer.setSize(width, height, false)
    applyCamera(openCurrent)
    if (!visible) return
    renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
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
      const target = nextOpen ? 1 : 0
      if (target === openTarget) return
      openTarget = target
      if (reducedMotion.matches) openCurrent = target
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
