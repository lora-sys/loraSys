import * as THREE from 'three'

export type FocusClockState = 'idle' | 'running' | 'paused' | 'finished'

export interface FocusClockHandle {
  setDate: (date: Date) => void
  start: () => void
  pause: () => void
  reset: () => void
  setDuration: (seconds: number) => void
  getRemaining: () => number
  getState: () => FocusClockState
  isRunning: () => boolean
  dispose: () => void
}

export interface FocusClockOptions {
  lang?: 'zh' | 'en'
  now?: () => Date
}

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|lavapipe/i
const HOVER_QUERY = '(hover: hover) and (pointer: fine)'
const TAU = Math.PI * 2
const VIEW_HEIGHT = 3.0
const VIEW_WIDTH = 2.8
const BASE_YAW = 0.12
const BASE_PITCH = 0.04
const MAX_YAW = 0.26
const MAX_PITCH = 0.14
const TILT_EASE_RATE = 6.5
const FOCUS_EASE_RATE = 7.5
const MAX_FRAME_DELTA = 0.05
const DEFAULT_DURATION_SECONDS = 25 * 60

const PALETTE = {
  cream: '#f4e8d2',
  creamLight: '#fbf4e6',
  creamEdge: '#dcc9aa',
  ink: '#2c2823',
  inkSoft: '#6c5c4b',
  orange: '#e5763a',
  orangeDeep: '#c55e2a',
  brass: '#b68b57'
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

interface FaceState {
  state: FocusClockState
  remainingSeconds: number
}

function drawFace(canvas: HTMLCanvasElement, lang: 'zh' | 'en', state: FaceState): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const size = canvas.width
  const cx = size / 2
  const cy = size / 2
  const radius = size / 2

  ctx.clearRect(0, 0, size, size)
  const fill = ctx.createRadialGradient(cx, cy * 0.86, radius * 0.1, cx, cy, radius)
  fill.addColorStop(0, PALETTE.creamLight)
  fill.addColorStop(1, PALETTE.cream)
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, TAU)
  ctx.fill()

  ctx.strokeStyle = 'rgba(197, 94, 42, 0.36)'
  ctx.lineWidth = size * 0.008
  ctx.beginPath()
  ctx.arc(cx, cy, radius * 0.9, 0, TAU)
  ctx.stroke()

  ctx.lineCap = 'round'
  for (let index = 0; index < 60; index += 1) {
    const major = index % 5 === 0
    const angle = (index / 60) * TAU
    const inner = radius * (major ? 0.76 : 0.82)
    const outer = radius * 0.87
    ctx.strokeStyle = major ? PALETTE.ink : 'rgba(108, 92, 75, 0.5)'
    ctx.lineWidth = major ? size * 0.012 : size * 0.005
    ctx.beginPath()
    ctx.moveTo(cx + Math.sin(angle) * inner, cy - Math.cos(angle) * inner)
    ctx.lineTo(cx + Math.sin(angle) * outer, cy - Math.cos(angle) * outer)
    ctx.stroke()
  }

  ctx.fillStyle = PALETTE.ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `600 ${Math.round(size * 0.085)}px "Space Grotesk", "PingFang SC", system-ui, sans-serif`
  const numerals: [string, number, number][] = [
    ['12', 0, -1],
    ['3', 1, 0],
    ['6', 0, 1],
    ['9', -1, 0]
  ]
  for (const [label, dx, dy] of numerals) {
    ctx.fillText(label, cx + dx * radius * 0.58, cy + dy * radius * 0.58)
  }

  ctx.fillStyle = PALETTE.inkSoft
  ctx.font = `600 ${Math.round(size * 0.04)}px "IBM Plex Mono", ui-monospace, monospace`
  ctx.fillText(lang === 'zh' ? '专 注 时 钟' : 'FOCUS CLOCK', cx, cy - radius * 0.36)

  if (state.state !== 'idle') {
    const minutes = Math.floor(state.remainingSeconds / 60)
    const seconds = state.remainingSeconds % 60
    const label = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    ctx.fillStyle = PALETTE.ink
    ctx.font = `600 ${Math.round(size * 0.16)}px "IBM Plex Mono", ui-monospace, monospace`
    ctx.fillText(label, cx, cy + radius * 0.04)
  }

  ctx.fillStyle = state.state === 'idle' ? PALETTE.inkSoft : PALETTE.orangeDeep
  ctx.font = `600 ${Math.round(size * 0.048)}px "Space Grotesk", "PingFang SC", system-ui, sans-serif`
  const status =
    state.state === 'finished'
      ? lang === 'zh'
        ? '完成'
        : 'DONE'
      : state.state === 'running'
        ? lang === 'zh'
          ? '专注中'
          : 'FOCUS'
        : state.state === 'paused'
          ? lang === 'zh'
            ? '已暂停'
            : 'PAUSED'
          : lang === 'zh'
            ? '待专注'
            : 'READY'
  ctx.fillText(status, cx, cy + radius * 0.4)
}

function makeShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const gradient = ctx.createRadialGradient(128, 128, 8, 128, 128, 124)
    gradient.addColorStop(0, 'rgba(58, 42, 28, 0.34)')
    gradient.addColorStop(0.55, 'rgba(58, 42, 28, 0.14)')
    gradient.addColorStop(1, 'rgba(58, 42, 28, 0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 256, 256)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function mountFocusClock(
  container: HTMLElement,
  options: FocusClockOptions = {}
): FocusClockHandle {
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
  const faceSize = software ? 384 : 512
  const lang: 'zh' | 'en' = options.lang === 'en' ? 'en' : 'zh'
  const nowSource = options.now ?? (() => new Date())

  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05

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
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative'
  const hadTabIndex = container.hasAttribute('tabindex')
  if (!hadTabIndex && container.tabIndex < 0) container.tabIndex = 0
  container.appendChild(canvas)
  container.dataset.focus = 'false'

  const scene = new THREE.Scene()
  const rig = new THREE.Group()
  scene.add(rig)

  const clock = new THREE.Group()
  clock.position.y = 0.06
  rig.add(clock)

  scene.add(new THREE.HemisphereLight(0xfff5e6, 0x9c876b, 1.0))
  const keyLight = new THREE.DirectionalLight(0xffe6c4, 2.2)
  keyLight.position.set(-3, 5, 6)
  const fillLight = new THREE.DirectionalLight(0xd8e4ff, 0.55)
  fillLight.position.set(4, 2, -3)
  scene.add(keyLight, fillLight)

  const creamMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.cream,
    roughness: 0.78,
    metalness: 0.02
  })
  const creamEdgeMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.creamEdge,
    roughness: 0.85,
    metalness: 0.02
  })
  const orangeMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.orange,
    roughness: 0.55,
    metalness: 0.12
  })
  const orangeDeepMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.orangeDeep,
    roughness: 0.6,
    metalness: 0.1
  })
  const inkMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.ink,
    roughness: 0.62,
    metalness: 0.05
  })
  const brassMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.brass,
    roughness: 0.5,
    metalness: 0.35
  })

  const addMesh = (
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }

  const body = addMesh(clock, new THREE.CylinderGeometry(1, 1, 0.46, 64), creamMaterial)
  body.rotation.x = Math.PI / 2
  addMesh(clock, new THREE.TorusGeometry(1.0, 0.055, 16, 72), orangeMaterial, 0, 0, 0.21)
  addMesh(clock, new THREE.TorusGeometry(1.0, 0.05, 16, 72), creamEdgeMaterial, 0, 0, -0.21)

  const faceCanvas = document.createElement('canvas')
  faceCanvas.width = faceSize
  faceCanvas.height = faceSize
  drawFace(faceCanvas, lang, {
    state: 'idle',
    remainingSeconds: DEFAULT_DURATION_SECONDS
  })
  const faceTexture = new THREE.CanvasTexture(faceCanvas)
  faceTexture.colorSpace = THREE.SRGBColorSpace
  faceTexture.anisotropy = anisotropy
  const faceMaterial = new THREE.MeshStandardMaterial({
    map: faceTexture,
    roughness: 0.9,
    metalness: 0
  })
  addMesh(clock, new THREE.CircleGeometry(0.92, 64), faceMaterial, 0, 0, 0.236)

  const bellGeometry = new THREE.SphereGeometry(0.34, 32, 16, 0, TAU, 0, Math.PI / 2)
  const leftBell = addMesh(clock, bellGeometry, orangeMaterial, -0.62, 0.96, 0)
  leftBell.rotation.z = 0.38
  const rightBell = addMesh(clock, bellGeometry, orangeMaterial, 0.62, 0.96, 0)
  rightBell.rotation.z = -0.38
  const knobGeometry = new THREE.SphereGeometry(0.075, 20, 12)
  addMesh(clock, knobGeometry, brassMaterial, -0.742, 1.267, 0)
  addMesh(clock, knobGeometry, brassMaterial, 0.742, 1.267, 0)
  const stemGeometry = new THREE.CylinderGeometry(0.06, 0.075, 0.26, 16)
  const leftStem = addMesh(clock, stemGeometry, orangeDeepMaterial, -0.575, 0.89, 0)
  leftStem.rotation.z = 0.57
  const rightStem = addMesh(clock, stemGeometry, orangeDeepMaterial, 0.575, 0.89, 0)
  rightStem.rotation.z = -0.57

  addMesh(clock, new THREE.CylinderGeometry(0.032, 0.032, 0.36, 16), brassMaterial, 0, 1.13, 0)
  addMesh(clock, new THREE.SphereGeometry(0.075, 20, 14), orangeDeepMaterial, 0, 1.33, 0)

  const legGeometry = new THREE.CylinderGeometry(0.065, 0.055, 0.56, 18)
  const leftLeg = addMesh(clock, legGeometry, orangeDeepMaterial, -0.6, -1.06, 0)
  leftLeg.rotation.z = -0.44
  const rightLeg = addMesh(clock, legGeometry, orangeDeepMaterial, 0.6, -1.06, 0)
  rightLeg.rotation.z = 0.44
  const footGeometry = new THREE.SphereGeometry(0.085, 18, 12)
  addMesh(clock, footGeometry, orangeDeepMaterial, -0.72, -1.32, 0)
  addMesh(clock, footGeometry, orangeDeepMaterial, 0.72, -1.32, 0)

  const ringIdleColor = new THREE.Color(PALETTE.creamEdge)
  const ringActiveColor = new THREE.Color(PALETTE.orange)
  const focusRingMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.creamEdge,
    emissive: new THREE.Color(PALETTE.orange),
    emissiveIntensity: 0,
    roughness: 0.45,
    metalness: 0.15
  })
  const focusRing = addMesh(
    clock,
    new THREE.TorusGeometry(1.14, 0.042, 16, 96),
    focusRingMaterial,
    0,
    0,
    0.16
  )

  const hourPivot = new THREE.Group()
  const minutePivot = new THREE.Group()
  const secondPivot = new THREE.Group()
  hourPivot.position.set(0, 0, 0.268)
  minutePivot.position.set(0, 0, 0.3)
  secondPivot.position.set(0, 0, 0.332)
  clock.add(hourPivot, minutePivot, secondPivot)

  const hourGeometry = new THREE.BoxGeometry(0.075, 0.5, 0.028)
  hourGeometry.translate(0, 0.22, 0)
  addMesh(hourPivot, hourGeometry, inkMaterial)
  const minuteGeometry = new THREE.BoxGeometry(0.055, 0.7, 0.028)
  minuteGeometry.translate(0, 0.32, 0)
  addMesh(minutePivot, minuteGeometry, inkMaterial)
  const secondGeometry = new THREE.BoxGeometry(0.024, 0.86, 0.02)
  secondGeometry.translate(0, 0.35, 0)
  addMesh(secondPivot, secondGeometry, orangeMaterial)
  addMesh(secondPivot, new THREE.SphereGeometry(0.055, 16, 10), orangeMaterial, 0, -0.1, 0)
  const centerCap = addMesh(
    clock,
    new THREE.CylinderGeometry(0.075, 0.075, 0.09, 24),
    orangeDeepMaterial,
    0,
    0,
    0.36
  )
  centerCap.rotation.x = Math.PI / 2

  const shadowTexture = makeShadowTexture()
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 0.62),
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.95
    })
  )
  shadow.position.set(0, -1.4, -0.35)
  scene.add(shadow)

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30)
  camera.position.set(0, 0.05, 8)
  camera.lookAt(0, 0.05, 0)

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const hoverQuery = window.matchMedia(HOVER_QUERY)

  let disposed = false
  let lost = false
  let visible = !document.hidden
  let inView = true
  let sized = false
  let frame = 0
  let tickTimer = 0
  let lastTime = 0
  let pointerBound = false
  let listenersAttached = true
  let dateOverride: Date | null = null
  let phase: FocusClockState = 'idle'
  let focusProgress = 0
  let durationMs = DEFAULT_DURATION_SECONDS * 1000
  let remainingMs = durationMs
  let endAt: number | null = null
  let tiltX = 0
  let tiltY = 0
  let tiltTargetX = 0
  let tiltTargetY = 0

  const isFocused = () => phase === 'running' || phase === 'paused'
  const currentlyRunning = () => phase === 'running'

  const currentDate = (): Date => dateOverride ?? nowSource()

  const liveRemainingMs = () =>
    currentlyRunning() && endAt !== null ? Math.max(0, endAt - Date.now()) : remainingMs

  const remainingSeconds = () => Math.ceil(Math.max(0, liveRemainingMs()) / 1000)

  const updateDataset = () => {
    container.dataset.remaining = String(remainingSeconds())
    container.dataset.running = String(currentlyRunning())
    container.dataset.finished = String(phase === 'finished')
    container.dataset.focus = String(isFocused())
    container.dataset.state = phase
  }

  const redrawFace = () => {
    drawFace(faceCanvas, lang, {
      state: phase,
      remainingSeconds: remainingSeconds()
    })
    faceTexture.needsUpdate = true
  }

  const updateHands = () => {
    if (phase !== 'idle') {
      const rawSeconds = liveRemainingMs() / 1000
      const seconds = reducedMotion.matches ? Math.ceil(rawSeconds) : rawSeconds
      hourPivot.rotation.z = -(((seconds / 3600) % 12) / 12) * TAU
      minutePivot.rotation.z = -(((seconds / 60) % 60) / 60) * TAU
      secondPivot.rotation.z = -((seconds % 60) / 60) * TAU
      return
    }
    const date = currentDate()
    const time = Number.isNaN(date.getTime()) ? new Date() : date
    const hours = time.getHours() % 12
    const minutes = time.getMinutes()
    const seconds = time.getSeconds() + (reducedMotion.matches ? 0 : time.getMilliseconds() / 1000)
    hourPivot.rotation.z = -((hours + minutes / 60 + seconds / 3600) / 12) * TAU
    minutePivot.rotation.z = -((minutes + seconds / 60) / 60) * TAU
    secondPivot.rotation.z = -(seconds / 60) * TAU
  }

  const applyVisuals = () => {
    rig.rotation.y = BASE_YAW + tiltX * MAX_YAW
    rig.rotation.x = BASE_PITCH + tiltY * MAX_PITCH
    focusRingMaterial.color.copy(ringIdleColor).lerp(ringActiveColor, focusProgress)
    focusRingMaterial.emissiveIntensity = focusProgress * 0.55
    focusRing.scale.setScalar(1 + focusProgress * 0.045)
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
    let active = false

    updateHands()

    if (reduced) {
      tiltX = 0
      tiltY = 0
      tiltTargetX = 0
      tiltTargetY = 0
      focusProgress = isFocused() ? 1 : 0
    } else {
      if (Math.abs(tiltTargetX - tiltX) > 0.0005 || Math.abs(tiltTargetY - tiltY) > 0.0005) {
        const k = 1 - Math.exp(-delta * TILT_EASE_RATE)
        tiltX += (tiltTargetX - tiltX) * k
        tiltY += (tiltTargetY - tiltY) * k
        if (Math.abs(tiltTargetX - tiltX) < 0.0005) tiltX = tiltTargetX
        if (Math.abs(tiltTargetY - tiltY) < 0.0005) tiltY = tiltTargetY
        active = true
      }
      const focusTarget = isFocused() ? 1 : 0
      if (Math.abs(focusTarget - focusProgress) > 0.0008) {
        focusProgress += (focusTarget - focusProgress) * (1 - Math.exp(-delta * FOCUS_EASE_RATE))
        if (Math.abs(focusTarget - focusProgress) < 0.0008) focusProgress = focusTarget
        active = true
      }
    }

    applyVisuals()
    renderer.render(scene, camera)

    if (active) {
      ensureFrame()
    } else {
      lastTime = 0
    }
  }

  const clearTick = () => {
    if (!tickTimer) return
    window.clearTimeout(tickTimer)
    tickTimer = 0
  }

  const finish = () => {
    if (disposed || lost || phase === 'finished') return
    remainingMs = 0
    phase = 'finished'
    endAt = null
    clearTick()
    updateDataset()
    redrawFace()
    invalidate()
    scheduleTick()
    container.dispatchEvent(new CustomEvent('focusclockcomplete', { bubbles: true, detail: { state: phase } }))
  }

  const syncRemainingFromClock = (): boolean => {
    if (!currentlyRunning() || endAt === null) return false
    remainingMs = Math.max(0, endAt - Date.now())
    if (remainingMs <= 0) {
      finish()
      return true
    }
    return false
  }

  const onTick = () => {
    tickTimer = 0
    if (disposed || lost || !visible || !inView) return
    if (currentlyRunning()) {
      if (syncRemainingFromClock()) return
      updateDataset()
      redrawFace()
      invalidate()
      scheduleTick()
      return
    }
    invalidate()
    scheduleTick()
  }

  const scheduleTick = () => {
    clearTick()
    if (disposed || lost || !visible || !inView) return
    if (currentlyRunning()) {
      const left = endAt !== null ? endAt - Date.now() : remainingMs
      if (left <= 0) {
        remainingMs = 0
        finish()
        return
      }
      const delay = left % 1000 || 1000
      tickTimer = window.setTimeout(onTick, delay)
      return
    }
    if (dateOverride || phase !== 'idle') return
    const delay = 1000 - (Date.now() % 1000) + 16
    tickTimer = window.setTimeout(onTick, delay)
  }

  const resumeClock = () => {
    if (syncRemainingFromClock()) return
    updateDataset()
    if (phase !== 'idle') redrawFace()
    invalidate()
    scheduleTick()
  }

  const startSession = () => {
    if (disposed || lost || phase === 'running') return
    if (phase === 'finished' || remainingMs <= 0) remainingMs = durationMs
    phase = 'running'
    endAt = Date.now() + remainingMs
    if (reducedMotion.matches) focusProgress = 1
    updateDataset()
    redrawFace()
    invalidate()
    scheduleTick()
  }

  const pauseSession = () => {
    if (disposed || lost || phase !== 'running') return
    remainingMs = endAt !== null ? Math.max(0, endAt - Date.now()) : remainingMs
    endAt = null
    if (remainingMs <= 0) {
      remainingMs = 0
      finish()
      return
    }
    phase = 'paused'
    updateDataset()
    redrawFace()
    invalidate()
    scheduleTick()
  }

  const resetSession = () => {
    if (disposed || lost) return
    phase = 'idle'
    endAt = null
    remainingMs = durationMs
    updateDataset()
    redrawFace()
    invalidate()
    scheduleTick()
  }

  const toggleSession = () => {
    if (disposed || lost) return
    if (phase === 'running') pauseSession()
    else startSession()
  }

  const onClick = (event: MouseEvent) => {
    event.stopPropagation()
    toggleSession()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target !== container) return
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault()
      toggleSession()
    }
  }

  const onPointerMove = (event: PointerEvent) => {
    if (!hoverQuery.matches || reducedMotion.matches) return
    const rect = container.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    tiltTargetX = THREE.MathUtils.clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1)
    tiltTargetY = THREE.MathUtils.clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1)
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
      tiltX = 0
      tiltY = 0
      tiltTargetX = 0
      tiltTargetY = 0
      invalidate()
    }
  }

  const onMotionChange = () => {
    if (reducedMotion.matches) {
      tiltX = 0
      tiltY = 0
      tiltTargetX = 0
      tiltTargetY = 0
      focusProgress = isFocused() ? 1 : 0
      applyVisuals()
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
      clearTick()
      return
    }
    resumeClock()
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
        if (frame) cancelAnimationFrame(frame)
        frame = 0
        lastTime = 0
        clearTick()
        return
      }
      resumeClock()
    })
  }

  const restoreHost = () => {
    container.style.position = previousPosition
    if (!hadTabIndex) container.removeAttribute('tabindex')
    delete container.dataset.focus
    delete container.dataset.remaining
    delete container.dataset.running
    delete container.dataset.finished
    delete container.dataset.state
  }

  const detachListeners = () => {
    if (!listenersAttached) return
    listenersAttached = false
    resizeObserver.disconnect()
    intersectionObserver?.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
    canvas.removeEventListener('webglcontextlost', onContextLost)
    canvas.removeEventListener('click', onClick)
    container.removeEventListener('keydown', onKeyDown)
    reducedMotion.removeEventListener('change', onMotionChange)
    hoverQuery.removeEventListener('change', syncPointerBinding)
    if (pointerBound) {
      container.removeEventListener('pointermove', onPointerMove)
      container.removeEventListener('pointerleave', onPointerLeave)
      pointerBound = false
    }
  }

  const onContextLost = (event: Event) => {
    event.preventDefault()
    if (disposed || lost) return
    lost = true
    const remaining = remainingSeconds()
    const lostState = phase
    endAt = null
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    lastTime = 0
    clearTick()
    detachListeners()
    canvas.style.display = 'none'
    container.dispatchEvent(
      new CustomEvent('focusclockcontextlost', {
        bubbles: true,
        detail: { remaining, state: lostState }
      })
    )
    restoreHost()
  }

  resizeObserver.observe(container)
  if (intersectionObserver) intersectionObserver.observe(container)
  document.addEventListener('visibilitychange', onVisibility)
  canvas.addEventListener('webglcontextlost', onContextLost)
  canvas.addEventListener('click', onClick)
  container.addEventListener('keydown', onKeyDown)
  reducedMotion.addEventListener('change', onMotionChange)
  hoverQuery.addEventListener('change', syncPointerBinding)
  syncPointerBinding()

  applyVisuals()
  updateHands()
  updateDataset()
  resize()
  scheduleTick()

  if (document.fonts) {
    document.fonts.ready
      .then(() => {
        if (disposed || lost) return
        redrawFace()
        invalidate()
      })
      .catch(() => {})
  }

  return {
    setDate(nextDate: Date): void {
      if (disposed || lost) return
      if (!(nextDate instanceof Date) || Number.isNaN(nextDate.getTime())) return
      dateOverride = new Date(nextDate.getTime())
      invalidate()
      scheduleTick()
    },
    start(): void {
      startSession()
    },
    pause(): void {
      pauseSession()
    },
    reset(): void {
      resetSession()
    },
    setDuration(seconds: number): void {
      if (disposed || lost) return
      if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return
      const nextDurationMs = Math.round(seconds * 1000)
      if (nextDurationMs <= 0) return
      durationMs = nextDurationMs
      resetSession()
    },
    getRemaining(): number {
      if (disposed) return 0
      if (!lost) syncRemainingFromClock()
      return remainingSeconds()
    },
    getState(): FocusClockState {
      if (disposed) return 'idle'
      if (!lost) syncRemainingFromClock()
      return phase
    },
    isRunning(): boolean {
      if (disposed || lost) return false
      syncRemainingFromClock()
      return currentlyRunning()
    },
    dispose(): void {
      if (disposed) return
      disposed = true
      phase = 'idle'
      endAt = null
      if (frame) cancelAnimationFrame(frame)
      frame = 0
      lastTime = 0
      clearTick()
      detachListeners()
      disposeScene(scene)
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
      restoreHost()
    }
  }
}
