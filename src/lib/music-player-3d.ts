import * as THREE from 'three'

export interface MusicPlayer3DOptions {
  trackName: string
  artist: string
}

export interface MusicPlayer3DHandle {
  setPlaying(playing: boolean): void
  setTrack(trackName: string, artist: string): void
  dispose(): void
}

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|lavapipe/i
const FOV = 34
const BASE_RADIUS = 5.6
const BASE_AZIMUTH = 0.48
const BASE_ELEVATION = 0.42
const FIT_HALF_WIDTH = 2.45
const ARM_REST = -1.3
const ARM_ON = -2.15
const SPIN_SPEED = 1.7
const ARM_EASE_RATE = 5.5
const TILT_EASE_RATE = 6
const MAX_FRAME_DELTA = 0.05

const PALETTE = {
  paper: '#f2e7d4',
  paperLight: '#f8f1e4',
  paperEdge: '#d9c6a8',
  ink: '#2c2823',
  vinyl: '#131315',
  groove: '#2b2b30',
  orange: '#e5763a',
  orangeDeep: '#c55e2a',
  brass: '#b68b57',
  brassDark: '#8a673d',
  charcoal: '#27272b',
  sleeveText: '#2f2a24',
  sleeveMuted: '#6c5c4b'
} as const

function detectRendererProfile(): { software: boolean; lowPower: boolean; available: boolean } {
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

function truncateToWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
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

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let index = 0
  while (index < words.length && lines.length < maxLines) {
    let line = ''
    while (index < words.length) {
      const candidate = line ? `${line} ${words[index]}` : words[index]
      if (ctx.measureText(candidate).width <= maxWidth) {
        line = candidate
        index += 1
      } else {
        break
      }
    }
    if (!line) {
      line = truncateToWidth(ctx, words[index], maxWidth)
      index += 1
    }
    lines.push(line)
  }
  if (index < words.length && lines.length) {
    const last = lines.length - 1
    lines[last] = truncateToWidth(ctx, `${lines[last].replace(/…$/, '')}…`, maxWidth)
  }
  return lines
}

function drawSleeve(ctx: CanvasRenderingContext2D, trackName: string, artist: string): void {
  ctx.clearRect(0, 0, 512, 512)
  ctx.fillStyle = PALETTE.paperLight
  ctx.fillRect(0, 0, 512, 512)

  const wash = ctx.createLinearGradient(0, 0, 512, 512)
  wash.addColorStop(0, 'rgba(255, 255, 255, 0.55)')
  wash.addColorStop(0.55, 'rgba(255, 255, 255, 0)')
  wash.addColorStop(1, 'rgba(120, 92, 60, 0.08)')
  ctx.fillStyle = wash
  ctx.fillRect(0, 0, 512, 512)

  ctx.strokeStyle = 'rgba(94, 72, 50, 0.22)'
  ctx.lineWidth = 3
  ctx.strokeRect(22, 22, 468, 468)

  ctx.fillStyle = PALETTE.vinyl
  ctx.beginPath()
  ctx.arc(256, 190, 118, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)'
  ctx.lineWidth = 2
  for (const radius of [68, 86, 104]) {
    ctx.beginPath()
    ctx.arc(256, 190, radius, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.fillStyle = PALETTE.orange
  ctx.beginPath()
  ctx.arc(256, 190, 42, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'
  ctx.beginPath()
  ctx.arc(256, 190, 30, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = PALETTE.paperLight
  ctx.beginPath()
  ctx.arc(256, 190, 6, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = PALETTE.sleeveMuted
  ctx.font = '600 20px "IBM Plex Mono", ui-monospace, monospace'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText('SIDE A', 54, 62)
  ctx.textAlign = 'right'
  ctx.fillText('33 RPM', 458, 62)

  ctx.strokeStyle = 'rgba(94, 72, 50, 0.24)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(54, 330)
  ctx.lineTo(458, 330)
  ctx.stroke()

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = PALETTE.sleeveText
  ctx.font = '700 44px "Space Grotesk", "Manrope", system-ui, sans-serif'
  const titleLines = wrapText(ctx, trackName, 404, 2)
  let y = 388
  for (const line of titleLines) {
    ctx.fillText(line, 54, y)
    y += 52
  }

  ctx.fillStyle = PALETTE.sleeveMuted
  ctx.font = '500 26px "Manrope", system-ui, sans-serif'
  ctx.fillText(truncateToWidth(ctx, artist, 404), 54, titleLines.length > 1 ? 486 : 444)
}

function createSleeveSurface(anisotropy: number): {
  texture: THREE.CanvasTexture
  redraw: (trackName: string, artist: string) => void
} | null {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy
  return {
    texture,
    redraw: (trackName, artist) => {
      drawSleeve(ctx, trackName, artist)
      texture.needsUpdate = true
    }
  }
}

function createShadowTexture(): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const gradient = ctx.createRadialGradient(128, 128, 12, 128, 128, 126)
  gradient.addColorStop(0, 'rgba(58, 42, 28, 0.34)')
  gradient.addColorStop(0.55, 'rgba(58, 42, 28, 0.16)')
  gradient.addColorStop(1, 'rgba(58, 42, 28, 0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 256, 256)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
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

function mountFallback(container: HTMLElement): MusicPlayer3DHandle {
  const fallback = document.createElement('div')
  fallback.setAttribute('aria-hidden', 'true')
  fallback.style.cssText =
    'position:relative;width:100%;height:100%;min-height:160px;display:grid;place-items:center;pointer-events:none;background:radial-gradient(circle at 30% 20%, #f8f1e4, #f2e7d4);'
  const disc = document.createElement('div')
  disc.style.cssText =
    'width:min(52%,220px);aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 50% 50%, #e5763a 0 24%, #c55e2a 24% 26%, #1b1b1e 26% 62%, #2b2b30 62% 64%, #131315 64% 100%);box-shadow:0 18px 30px rgba(58,42,28,0.18);'
  fallback.appendChild(disc)
  container.appendChild(fallback)

  let disposed = false
  return {
    setPlaying() {},
    setTrack() {},
    dispose() {
      if (disposed) return
      disposed = true
      fallback.remove()
    }
  }
}

export function mountMusicPlayer(
  container: HTMLElement,
  options: MusicPlayer3DOptions
): MusicPlayer3DHandle {
  const profile = detectRendererProfile()
  if (!profile.available) throw new Error('WebGL unavailable')
  let software = profile.software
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
  if (SOFTWARE_RENDERER.test(rendererName)) {
    software = true
    lowPower = true
  }

  const coarsePointer = window.matchMedia('(pointer: coarse)').matches
  const pixelRatioCap = software ? 1 : lowPower ? 1 : coarsePointer ? 1.5 : 2
  const detail = software ? 20 : lowPower ? 32 : 56
  const anisotropy = software || lowPower ? 1 : 4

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

  const hemisphere = new THREE.HemisphereLight(0xfff5e6, 0x9c876b, 0.95)
  const keyLight = new THREE.DirectionalLight(0xffe6c4, 2.3)
  keyLight.position.set(-3, 5.5, 4.5)
  const fillLight = new THREE.DirectionalLight(0xd8e4ff, 0.55)
  fillLight.position.set(4, 2.5, -3)
  scene.add(hemisphere, keyLight, fillLight)

  const paperMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.paper,
    roughness: 0.92,
    metalness: 0
  })
  const paperLightMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.paperLight,
    roughness: 0.78,
    metalness: 0
  })
  const paperEdgeMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.paperEdge,
    roughness: 0.88,
    metalness: 0
  })
  const plinthMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.paperLight,
    roughness: 0.72,
    metalness: 0.02
  })
  const topPlateMaterial = new THREE.MeshStandardMaterial({
    color: '#efe2cb',
    roughness: 0.68,
    metalness: 0.04
  })
  const trimMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.ink,
    roughness: 0.62,
    metalness: 0.1
  })
  const platterMaterial = new THREE.MeshStandardMaterial({
    color: '#cbbba3',
    roughness: 0.42,
    metalness: 0.45
  })
  const vinylMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.vinyl,
    roughness: 0.34,
    metalness: 0.14
  })
  const grooveMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.groove,
    roughness: 0.3,
    metalness: 0.2
  })
  const orangeMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.orange,
    roughness: 0.5,
    metalness: 0.05
  })
  const orangeDeepMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.orangeDeep,
    roughness: 0.52,
    metalness: 0.05
  })
  const creamMaterial = new THREE.MeshStandardMaterial({
    color: '#f6ecd9',
    roughness: 0.6,
    metalness: 0
  })
  const brassMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.brass,
    roughness: 0.35,
    metalness: 0.7
  })
  const brassDarkMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.brassDark,
    roughness: 0.45,
    metalness: 0.55
  })
  const charcoalMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.charcoal,
    roughness: 0.52,
    metalness: 0.2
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

  addMesh(rig, new THREE.BoxGeometry(4.5, 0.16, 3.1), paperMaterial, 0, -0.08, 0)
  addMesh(rig, new THREE.BoxGeometry(4.54, 0.04, 3.14), paperEdgeMaterial, 0, -0.17, 0)

  const shadowTexture = createShadowTexture()
  if (shadowTexture) {
    const shadow = addMesh(
      rig,
      new THREE.PlaneGeometry(4.0, 2.8),
      new THREE.MeshBasicMaterial({
        map: shadowTexture,
        transparent: true,
        depthWrite: false,
        toneMapped: false
      }),
      0,
      0.004,
      0
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.renderOrder = 1
  }

  addMesh(rig, new THREE.BoxGeometry(2.31, 0.06, 1.8), trimMaterial, 0, 0.03, 0)
  addMesh(rig, new THREE.BoxGeometry(2.25, 0.2, 1.74), plinthMaterial, 0, 0.16, 0)
  addMesh(rig, new THREE.BoxGeometry(2.13, 0.02, 1.62), topPlateMaterial, 0, 0.27, 0)

  addMesh(rig, new THREE.CylinderGeometry(0.72, 0.75, 0.055, detail), platterMaterial, 0, 0.3075, 0)

  const record = new THREE.Group()
  record.position.set(0, 0.335, 0)
  rig.add(record)

  addMesh(record, new THREE.CylinderGeometry(0.62, 0.62, 0.026, detail), vinylMaterial, 0, 0.013, 0)
  for (const radius of [0.44, 0.5, 0.56]) {
    const groove = addMesh(
      record,
      new THREE.TorusGeometry(radius, 0.003, 4, detail),
      grooveMaterial,
      0,
      0.0265,
      0
    )
    groove.rotation.x = Math.PI / 2
  }
  addMesh(record, new THREE.CylinderGeometry(0.19, 0.19, 0.008, 32), orangeMaterial, 0, 0.03, 0)
  const labelRing = addMesh(
    record,
    new THREE.TorusGeometry(0.135, 0.004, 4, 32),
    orangeDeepMaterial,
    0,
    0.0348,
    0
  )
  labelRing.rotation.x = Math.PI / 2
  const labelOuterRing = addMesh(
    record,
    new THREE.TorusGeometry(0.183, 0.003, 4, 32),
    creamMaterial,
    0,
    0.0348,
    0
  )
  labelOuterRing.rotation.x = Math.PI / 2
  addMesh(
    record,
    new THREE.CylinderGeometry(0.016, 0.016, 0.005, 10),
    creamMaterial,
    0.125,
    0.0365,
    0
  )
  addMesh(record, new THREE.BoxGeometry(0.06, 0.005, 0.012), creamMaterial, 0.085, 0.0365, 0)
  addMesh(record, new THREE.CylinderGeometry(0.022, 0.022, 0.11, 12), brassMaterial, 0, 0.06, 0)

  const pivotX = 0.78
  const pivotZ = -0.46
  addMesh(
    rig,
    new THREE.CylinderGeometry(0.12, 0.14, 0.09, 16),
    charcoalMaterial,
    pivotX,
    0.325,
    pivotZ
  )
  addMesh(
    rig,
    new THREE.CylinderGeometry(0.045, 0.05, 0.18, 12),
    brassMaterial,
    pivotX,
    0.46,
    pivotZ
  )

  const tonearm = new THREE.Group()
  tonearm.position.set(pivotX, 0.55, pivotZ)
  tonearm.rotation.y = ARM_REST
  rig.add(tonearm)

  const rodGeometry = new THREE.CylinderGeometry(0.02, 0.024, 0.86, 10)
  rodGeometry.rotateZ(-Math.PI / 2)
  rodGeometry.translate(0.43, 0, 0)
  addMesh(tonearm, rodGeometry, brassMaterial)
  const counterweightGeometry = new THREE.CylinderGeometry(0.055, 0.055, 0.14, 12)
  counterweightGeometry.rotateZ(-Math.PI / 2)
  addMesh(tonearm, counterweightGeometry, charcoalMaterial, -0.09, 0, 0)
  addMesh(tonearm, new THREE.BoxGeometry(0.16, 0.035, 0.09), charcoalMaterial, 0.84, -0.03, 0)
  addMesh(tonearm, new THREE.BoxGeometry(0.1, 0.055, 0.07), orangeMaterial, 0.84, -0.075, 0)
  addMesh(
    tonearm,
    new THREE.CylinderGeometry(0.007, 0.004, 0.075, 6),
    creamMaterial,
    0.84,
    -0.135,
    0
  )

  const restX = pivotX + Math.cos(-ARM_REST) * 0.84
  const restZ = pivotZ - Math.sin(ARM_REST) * 0.84
  addMesh(
    rig,
    new THREE.CylinderGeometry(0.045, 0.05, 0.09, 12),
    charcoalMaterial,
    restX,
    0.325,
    restZ
  )
  addMesh(
    rig,
    new THREE.CylinderGeometry(0.055, 0.045, 0.035, 12),
    brassDarkMaterial,
    restX,
    0.375,
    restZ
  )

  let currentTrack = options.trackName
  let currentArtist = options.artist
  const sleeveSurface = createSleeveSurface(anisotropy)
  sleeveSurface?.redraw(currentTrack, currentArtist)
  const sleeve = new THREE.Group()
  sleeve.position.set(-1.68, 0.57, -0.35)
  sleeve.rotation.set(-0.06, 0.58, 0.015)
  rig.add(sleeve)
  addMesh(sleeve, new THREE.BoxGeometry(1.14, 1.14, 0.05), paperLightMaterial)
  const sleeveFaceMaterial = new THREE.MeshStandardMaterial({
    map: sleeveSurface?.texture ?? null,
    color: sleeveSurface ? '#ffffff' : PALETTE.paperLight,
    roughness: 0.85,
    metalness: 0
  })
  addMesh(sleeve, new THREE.PlaneGeometry(1.06, 1.06), sleeveFaceMaterial, 0, 0, 0.0265)

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 50)
  const cameraTarget = new THREE.Vector3(0, 0.45, 0)
  let cameraRadius = BASE_RADIUS

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const hoverQuery = window.matchMedia('(hover: hover) and (pointer: fine)')

  let disposed = false
  let visible = !document.hidden
  let frame = 0
  let lastTime = 0
  let playing = false
  let spinUntil = 0
  let armCurrent = ARM_REST
  let armTarget = ARM_REST
  let tiltX = 0
  let tiltY = 0
  let tiltTargetX = 0
  let tiltTargetY = 0
  let ambientTime = 0
  let pointerBound = false

  const updateCamera = () => {
    const azimuth = BASE_AZIMUTH + tiltX * 0.12
    const elevation = THREE.MathUtils.clamp(BASE_ELEVATION - tiltY * 0.06, 0.2, 0.9)
    camera.position.set(
      cameraTarget.x + cameraRadius * Math.cos(elevation) * Math.sin(azimuth),
      cameraTarget.y + cameraRadius * Math.sin(elevation),
      cameraTarget.z + cameraRadius * Math.cos(elevation) * Math.cos(azimuth)
    )
    camera.lookAt(cameraTarget)
  }

  const ensureFrame = () => {
    if (disposed || frame || !visible) return
    frame = requestAnimationFrame(render)
  }

  const requestRender = () => {
    ensureFrame()
  }

  function render(now: number): void {
    frame = 0
    if (disposed || !visible) return
    const delta = lastTime ? Math.min((now - lastTime) / 1000, MAX_FRAME_DELTA) : 0
    lastTime = now
    const reduced = reducedMotion.matches

    let active = false

    if (playing && !reduced && now < spinUntil) {
      record.rotation.y -= delta * SPIN_SPEED
      ambientTime += delta
      rig.rotation.y = Math.sin(ambientTime * 0.9) * 0.012
      rig.rotation.x = Math.sin(ambientTime * 0.7) * 0.006
      active = true
    } else {
      rig.rotation.y = 0
      rig.rotation.x = 0
    }

    if (reduced) {
      armCurrent = armTarget
    } else if (Math.abs(armTarget - armCurrent) > 0.0001) {
      armCurrent += (armTarget - armCurrent) * (1 - Math.exp(-delta * ARM_EASE_RATE))
      if (Math.abs(armTarget - armCurrent) < 0.0008) armCurrent = armTarget
      active = true
    }
    tonearm.rotation.y = armCurrent

    if (reduced) {
      tiltX = 0
      tiltY = 0
      tiltTargetX = 0
      tiltTargetY = 0
    } else {
      if (Math.abs(tiltTargetX - tiltX) > 0.0005 || Math.abs(tiltTargetY - tiltY) > 0.0005) {
        const k = 1 - Math.exp(-delta * TILT_EASE_RATE)
        tiltX += (tiltTargetX - tiltX) * k
        tiltY += (tiltTargetY - tiltY) * k
        if (Math.abs(tiltTargetX - tiltX) < 0.0005) tiltX = tiltTargetX
        if (Math.abs(tiltTargetY - tiltY) < 0.0005) tiltY = tiltTargetY
        active = true
      }
    }

    updateCamera()
    renderer.render(scene, camera)

    if (active) {
      ensureFrame()
    } else {
      lastTime = 0
    }
  }

  const onPointerMove = (event: PointerEvent) => {
    if (!hoverQuery.matches || reducedMotion.matches) return
    const rect = container.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    tiltTargetX = THREE.MathUtils.clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1)
    tiltTargetY = THREE.MathUtils.clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1)
    requestRender()
  }
  const onPointerLeave = () => {
    tiltTargetX = 0
    tiltTargetY = 0
    requestRender()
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
      requestRender()
    }
  }
  const onMotionChange = () => {
    if (reducedMotion.matches) {
      tiltX = 0
      tiltY = 0
      tiltTargetX = 0
      tiltTargetY = 0
      armCurrent = armTarget
      rig.rotation.set(0, 0, 0)
    }
    syncPointerBinding()
    requestRender()
  }
  const onVisibility = () => {
    visible = !document.hidden
    if (!visible) {
      if (frame) cancelAnimationFrame(frame)
      frame = 0
      lastTime = 0
      return
    }
    requestRender()
  }
  const onContextLost = (event: Event) => {
    event.preventDefault()
    visible = false
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    container.dispatchEvent(new CustomEvent('musicplayercontextlost'))
  }

  const resize = () => {
    const width = container.clientWidth
    const height = container.clientHeight
    if (!width || !height) return
    const aspect = width / height
    camera.aspect = aspect
    const fitRadius =
      FIT_HALF_WIDTH / (Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * Math.max(aspect, 0.01))
    cameraRadius = Math.max(BASE_RADIUS, fitRadius)
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap))
    renderer.setSize(width, height, false)
    requestRender()
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(container)

  document.addEventListener('visibilitychange', onVisibility)
  canvas.addEventListener('webglcontextlost', onContextLost)
  reducedMotion.addEventListener('change', onMotionChange)
  hoverQuery.addEventListener('change', syncPointerBinding)
  syncPointerBinding()

  resize()
  updateCamera()
  renderer.render(scene, camera)
  ensureFrame()

  return {
    setPlaying(nextPlaying: boolean): void {
      if (disposed) return
      playing = Boolean(nextPlaying)
      spinUntil = performance.now() + (playing ? 6200 : 0)
      armTarget = playing ? ARM_ON : ARM_REST
      if (reducedMotion.matches) armCurrent = armTarget
      requestRender()
    },
    setTrack(trackName: string, artist: string): void {
      if (disposed) return
      currentTrack = trackName
      currentArtist = artist
      sleeveSurface?.redraw(currentTrack, currentArtist)
      requestRender()
    },
    dispose(): void {
      if (disposed) return
      disposed = true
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
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    }
  }
}
