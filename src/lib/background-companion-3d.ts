import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export interface BackgroundCompanionHandle {
  dispose: () => void
}

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|lavapipe/i
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

const TARGET_SIZE = 2.6
const VIEW_WIDTH = 3.8
const VIEW_HEIGHT = 4.4
const LOOP_PERIOD = 84
const CALM_PHASE = 0.7
const PATH_X = 0.55
const PATH_Y = 0.18
const PATH_Z = 0.5
const BASE_YAW = 0.34
const BASE_PITCH = 0.06
const POINTER_X = 0.22
const POINTER_Y = 0.16
const POINTER_YAW = 0.16
const POINTER_PITCH = 0.07
const SCROLL_Y = 0.72
const POINTER_EASE = 4.5
const SCROLL_EASE = 3.5
const FRAME_INTERVAL = 1000 / 24
const MAX_FRAME_DELTA = 0.1
const TAU = Math.PI * 2
const MAX_BONES = 18
const MAX_WING_BONES = 10
const WING_SWING = 0.18
const SHADOW_Y = -0.78
const SHADOW_Z = -0.55

const WING_PATTERN = /wing|feather|flap|fin/i
const ARM_PATTERN = /arm|shoulder|forearm|upperarm|hand/i
const FINGER_PATTERN = /thumb|index|middle|ring|pinky|finger/i
const BODY_PATTERN = /spine|body|chest|torso|neck|hips/i
const HEAD_PATTERN = /head/i
const TAIL_PATTERN = /tail/i

type BoneRole = 'wing' | 'body' | 'head' | 'tail'

interface RendererProfile {
  software: boolean
  lowPower: boolean
  available: boolean
}

interface BoneControl {
  bone: THREE.Bone
  worldRest: THREE.Quaternion
  parentInverse: THREE.Quaternion
  rest: THREE.Quaternion
  role: BoneRole
  side: number
  phase: number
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

function makeShadowTexture(): THREE.CanvasTexture | null {
  const width = 256
  const height = 128
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return null

  context.save()
  context.translate(width / 2, height / 2)
  context.scale(1, height / width)
  const gradient = context.createRadialGradient(0, 0, width * 0.03, 0, 0, width * 0.5)
  gradient.addColorStop(0, 'rgba(58, 42, 28, 0.3)')
  gradient.addColorStop(0.55, 'rgba(58, 42, 28, 0.12)')
  gradient.addColorStop(1, 'rgba(58, 42, 28, 0)')
  context.fillStyle = gradient
  context.fillRect(-width / 2, -width / 2, width, width)
  context.restore()

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function disposeSceneResources(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  const skeletons = new Set<THREE.Skeleton>()
  const addTexture = (value: unknown): void => {
    if (value instanceof THREE.Texture) textures.add(value)
  }
  root.traverse((node) => {
    if (node instanceof THREE.SkinnedMesh) skeletons.add(node.skeleton)
    if (!(node instanceof THREE.Mesh)) return
    geometries.add(node.geometry)
    const list = Array.isArray(node.material) ? node.material : [node.material]
    for (const material of list) {
      materials.add(material)
      for (const value of Object.values(material)) addTexture(value)
      if (material instanceof THREE.ShaderMaterial) {
        for (const uniform of Object.values(material.uniforms)) {
          const value = (uniform as { value?: unknown } | undefined)?.value
          if (Array.isArray(value)) value.forEach(addTexture)
          else addTexture(value)
        }
      }
    }
  })
  skeletons.forEach((skeleton) => skeleton.dispose())
  geometries.forEach((geometry) => geometry.dispose())
  materials.forEach((material) => material.dispose())
  textures.forEach((texture) => texture.dispose())
}

function detectBoneSide(name: string): number {
  if (
    /left/i.test(name) ||
    /(^|[_\-. ])l([_\-. ]|$)/i.test(name) ||
    /[a-z]L(?![a-z])/.test(name) ||
    /L$/.test(name)
  ) {
    return -1
  }
  if (
    /right/i.test(name) ||
    /(^|[_\-. ])r([_\-. ]|$)/i.test(name) ||
    /[a-z]R(?![a-z])/.test(name) ||
    /R$/.test(name)
  ) {
    return 1
  }
  return 0
}

function collectBoneControls(root: THREE.Object3D): BoneControl[] {
  const bones: THREE.Bone[] = []
  root.traverse((node) => {
    if (node instanceof THREE.Bone) bones.push(node)
  })
  if (bones.length === 0) return []

  const wingMatches = bones.filter((bone) => WING_PATTERN.test(bone.name))
  let wingPool = wingMatches
  if (wingPool.length === 0) {
    const arms = bones.filter(
      (bone) => ARM_PATTERN.test(bone.name) && !FINGER_PATTERN.test(bone.name)
    )
    wingPool = arms.length > 0 ? arms : bones.filter((bone) => ARM_PATTERN.test(bone.name))
  }
  wingPool = wingPool.slice(0, MAX_WING_BONES)
  const wingSet = new Set(wingPool)
  const controls: BoneControl[] = []

  const add = (bone: THREE.Bone, role: BoneRole, index: number): void => {
    if (controls.length >= MAX_BONES) return
    const worldRest = bone.getWorldQuaternion(new THREE.Quaternion())
    const parent = bone.parent
    const parentInverse = parent
      ? parent.getWorldQuaternion(new THREE.Quaternion()).invert()
      : new THREE.Quaternion()
    const detected = detectBoneSide(bone.name)
    const side = detected || (role === 'wing' ? (index % 2 === 0 ? -1 : 1) : 1)
    controls.push({
      bone,
      worldRest,
      parentInverse,
      rest: bone.quaternion.clone(),
      role,
      side,
      phase: role === 'wing' ? 0 : index * 0.55
    })
  }

  wingPool.forEach((bone, index) => add(bone, 'wing', index))
  let otherIndex = 0
  for (const bone of bones) {
    if (wingSet.has(bone)) continue
    const role: BoneRole | null = TAIL_PATTERN.test(bone.name)
      ? 'tail'
      : HEAD_PATTERN.test(bone.name)
        ? 'head'
        : BODY_PATTERN.test(bone.name)
          ? 'body'
          : null
    if (!role) continue
    add(bone, role, otherIndex)
    otherIndex += 1
  }
  return controls
}

export function mountBackgroundCompanion(
  container: HTMLElement,
  options: { url: string }
): BackgroundCompanionHandle {
  const notifyContextLost = (): void => {
    container.dispatchEvent(new CustomEvent('backgroundcompanioncontextlost', { bubbles: true }))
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

  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const rendererName = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : ''
  const software = profile.software || SOFTWARE_RENDERER.test(rendererName)
  const lowPower = profile.lowPower || software
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches
  const pixelRatioCap = lowPower ? 1 : coarsePointer ? 1.25 : 1.5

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
  canvas.style.pointerEvents = 'none'

  const previousPosition = container.style.position
  const changedPosition = getComputedStyle(container).position === 'static'
  if (changedPosition) container.style.position = 'relative'
  container.appendChild(canvas)
  container.dataset.backgroundCompanion = 'loading'

  const scene = new THREE.Scene()
  const drift = new THREE.Group()
  const orientation = new THREE.Group()
  drift.add(orientation)
  scene.add(drift)

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30)
  camera.position.set(0, 0.55, 10)
  camera.lookAt(0, 0.02, 0)

  scene.add(new THREE.HemisphereLight(0xfff3de, 0x8a6c4f, 1.05))
  const keyLight = new THREE.DirectionalLight(0xffe2bf, 2.2)
  keyLight.position.set(-3, 4.6, 5)
  const fillLight = new THREE.DirectionalLight(0xd9e5ff, 0.5)
  fillLight.position.set(4, 2.2, 3)
  const rimLight = new THREE.DirectionalLight(0xffc48c, 0.45)
  rimLight.position.set(2.4, 3.2, -4)
  scene.add(keyLight, fillLight, rimLight)

  const shadowTexture = makeShadowTexture()
  if (shadowTexture) {
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.55),
      new THREE.MeshBasicMaterial({
        map: shadowTexture,
        transparent: true,
        depthWrite: false,
        opacity: lowPower ? 0.4 : 0.5,
        toneMapped: false
      })
    )
    shadow.position.set(0, SHADOW_Y, SHADOW_Z)
    drift.add(shadow)
  }

  const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY)

  let disposed = false
  let lost = false
  let visible = !document.hidden
  let inView = true
  let sized = false
  let modelReady = false
  let frame = 0
  let lastRenderTime = 0
  let elapsed = 0
  let pointerTargetX = 0
  let pointerTargetY = 0
  let pointerX = 0
  let pointerY = 0
  let scrollTarget = 0.5
  let scrollValue = 0.5
  let scrollReady = false
  let listenersAttached = true
  let modelWrapper: THREE.Group | null = null
  let boneControls: BoneControl[] = []
  const scratchEuler = new THREE.Euler()
  const scratchQuat = new THREE.Quaternion()

  const canAnimate = (): boolean => !disposed && !lost && sized && modelReady && visible && inView

  const stopFrame = (): void => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    lastRenderTime = 0
  }

  const updateScrollTarget = (): void => {
    const root = document.documentElement
    const maxScroll = Math.max(0, root.scrollHeight - window.innerHeight)
    scrollTarget = maxScroll > 0 ? THREE.MathUtils.clamp(window.scrollY / maxScroll, 0, 1) : 0.5
    if (!scrollReady) {
      scrollReady = true
      scrollValue = scrollTarget
    }
  }

  const applyBonePose = (time: number, reduced: boolean): void => {
    if (boneControls.length === 0) return
    if (reduced) {
      for (const control of boneControls) control.bone.quaternion.copy(control.rest)
      return
    }
    for (const control of boneControls) {
      const phase = control.phase
      let x = 0
      let y = 0
      let z = 0
      if (control.role === 'wing') {
        const flap = Math.sin(time * 2.1 + phase) * 0.7 + Math.sin(time * 0.9 + phase) * 0.3
        x = flap * 0.2
        y = control.side * flap * 0.14
        z = control.side * flap * WING_SWING
      } else if (control.role === 'body') {
        x = Math.sin(time * 0.85 + phase) * 0.026
        y = Math.sin(time * 0.5 + phase) * 0.02
        z = Math.sin(time * 0.68 + phase) * 0.022
      } else if (control.role === 'head') {
        x = Math.sin(time * 0.75 + phase + 0.5) * 0.04
        y = Math.sin(time * 0.48 + phase) * 0.06
        z = Math.sin(time * 0.62 + phase) * 0.028
      } else {
        x = Math.sin(time * 0.95 + phase) * 0.045
        y = Math.sin(time * 1.25 + phase) * 0.09
        z = Math.sin(time * 0.8 + phase) * 0.035
      }
      scratchEuler.set(x, y, z)
      scratchQuat.setFromEuler(scratchEuler)
      // Apply a model-space delta so arbitrary bone local axes do not twist the rig.
      scratchQuat.premultiply(control.parentInverse).multiply(control.worldRest)
      control.bone.quaternion.copy(scratchQuat)
    }
  }

  const draw = (delta: number): void => {
    const reduced = reducedMotion.matches
    if (!reduced) {
      const pointerEase = 1 - Math.exp(-delta * POINTER_EASE)
      pointerX += (pointerTargetX - pointerX) * pointerEase
      pointerY += (pointerTargetY - pointerY) * pointerEase
      scrollValue += (scrollTarget - scrollValue) * (1 - Math.exp(-delta * SCROLL_EASE))
    }
    const px = reduced ? 0 : pointerX
    const py = reduced ? 0 : pointerY
    const sy = reduced ? 0.5 : scrollValue
    const phase = reduced ? CALM_PHASE : elapsed * (TAU / LOOP_PERIOD) + sy * 0.85 + px * 0.22
    const x = Math.sin(phase) * PATH_X + px * POINTER_X
    const y =
      Math.sin(phase * 2) * PATH_Y +
      Math.sin(phase * 3) * 0.05 -
      py * POINTER_Y +
      (0.5 - sy) * SCROLL_Y
    const z = Math.cos(phase) * PATH_Z
    drift.position.set(x, y, z)
    const dx = Math.cos(phase) * PATH_X
    const dy = Math.cos(phase * 2) * PATH_Y * 2
    orientation.rotation.set(
      BASE_PITCH - dy * 0.18 - py * POINTER_PITCH,
      BASE_YAW + Math.atan2(dx, 1.8) * 0.35 + px * POINTER_YAW,
      -dx * 0.1
    )
    applyBonePose(elapsed, reduced)
    renderer.render(scene, camera)
  }

  const renderStatic = (): void => {
    if (!canAnimate()) return
    stopFrame()
    draw(0)
  }

  function tick(now: number): void {
    frame = 0
    if (!canAnimate()) return
    if (reducedMotion.matches) {
      draw(0)
      return
    }
    const sinceRender = lastRenderTime ? now - lastRenderTime : FRAME_INTERVAL
    if (sinceRender < FRAME_INTERVAL) {
      frame = requestAnimationFrame(tick)
      return
    }
    const delta = lastRenderTime ? Math.min(sinceRender / 1000, MAX_FRAME_DELTA) : 1 / 60
    lastRenderTime = now
    elapsed += delta
    draw(delta)
    if (canAnimate() && !reducedMotion.matches) {
      frame = requestAnimationFrame(tick)
    }
  }

  const requestFrame = (): void => {
    if (frame || !canAnimate() || reducedMotion.matches) return
    frame = requestAnimationFrame(tick)
  }

  const setupModel = (root: THREE.Object3D): void => {
    root.updateMatrixWorld(true)
    const bounds = new THREE.Box3().setFromObject(root)
    const wrapper = new THREE.Group()
    if (!bounds.isEmpty()) {
      const size = bounds.getSize(new THREE.Vector3())
      const center = bounds.getCenter(new THREE.Vector3())
      const extent = Math.max(size.x, size.y, size.z, 1e-4)
      const scale = TARGET_SIZE / extent
      wrapper.scale.setScalar(scale)
      wrapper.position.set(-center.x * scale, -center.y * scale, -center.z * scale)
    }
    wrapper.add(root)
    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      node.castShadow = false
      node.receiveShadow = false
      if (node instanceof THREE.SkinnedMesh) node.frustumCulled = false
    })
    orientation.add(wrapper)
    modelWrapper = wrapper
    scene.updateMatrixWorld(true)
    boneControls = collectBoneControls(root)
    modelReady = true
    container.dataset.backgroundCompanion = 'ready'
    lastRenderTime = 0
    if (reducedMotion.matches) renderStatic()
    else requestFrame()
  }

  const onPointerMove = (event: PointerEvent): void => {
    if (reducedMotion.matches || event.pointerType === 'touch') return
    const width = window.innerWidth
    const height = window.innerHeight
    if (!width || !height) return
    pointerTargetX = THREE.MathUtils.clamp((event.clientX / width) * 2 - 1, -1, 1)
    pointerTargetY = THREE.MathUtils.clamp((event.clientY / height) * 2 - 1, -1, 1)
  }

  const onPointerLeave = (): void => {
    pointerTargetX = 0
    pointerTargetY = 0
  }

  const onScroll = (): void => {
    updateScrollTarget()
  }

  const onWindowResize = (): void => {
    updateScrollTarget()
  }

  const onMotionChange = (): void => {
    if (disposed || lost) return
    if (reducedMotion.matches) {
      pointerTargetX = 0
      pointerTargetY = 0
      pointerX = 0
      pointerY = 0
      renderStatic()
      return
    }
    scrollValue = scrollTarget
    lastRenderTime = 0
    requestFrame()
  }

  const onVisibility = (): void => {
    visible = !document.hidden
    if (!visible) {
      stopFrame()
      return
    }
    if (reducedMotion.matches) renderStatic()
    else requestFrame()
  }

  const onContextLost = (event: Event): void => {
    event.preventDefault()
    if (disposed || lost) return
    lost = true
    stopFrame()
    detachListeners()
    canvas.style.display = 'none'
    container.dataset.backgroundCompanion = 'unavailable'
    notifyContextLost()
  }

  const resize = (): void => {
    const width = container.clientWidth
    const height = container.clientHeight
    if (!width || !height) return
    sized = true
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
    updateScrollTarget()
    if (!canAnimate()) return
    if (reducedMotion.matches) renderStatic()
    else requestFrame()
  }

  const resizeObserver = new ResizeObserver(resize)
  let intersectionObserver: IntersectionObserver | null = null
  if (typeof IntersectionObserver !== 'undefined') {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1]
        if (!entry) return
        const nextInView = entry.isIntersecting
        if (nextInView === inView) return
        inView = nextInView
        if (!inView) {
          stopFrame()
          return
        }
        if (reducedMotion.matches) renderStatic()
        else requestFrame()
      },
      { rootMargin: '64px' }
    )
  }

  const detachListeners = (): void => {
    if (!listenersAttached) return
    listenersAttached = false
    resizeObserver.disconnect()
    intersectionObserver?.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
    document.documentElement.removeEventListener('pointerleave', onPointerLeave)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('scroll', onScroll, true)
    window.removeEventListener('resize', onWindowResize)
    window.removeEventListener('blur', onPointerLeave)
    reducedMotion.removeEventListener('change', onMotionChange)
    canvas.removeEventListener('webglcontextlost', onContextLost)
  }

  resizeObserver.observe(container)
  if (intersectionObserver) intersectionObserver.observe(container)
  document.addEventListener('visibilitychange', onVisibility)
  document.documentElement.addEventListener('pointerleave', onPointerLeave)
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('scroll', onScroll, { passive: true, capture: true })
  window.addEventListener('resize', onWindowResize, { passive: true })
  window.addEventListener('blur', onPointerLeave)
  reducedMotion.addEventListener('change', onMotionChange)
  canvas.addEventListener('webglcontextlost', onContextLost)

  updateScrollTarget()
  resize()

  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  void loader
    .loadAsync(options.url)
    .then((gltf) => {
      if (disposed || lost) {
        disposeSceneResources(gltf.scene)
        return
      }
      setupModel(gltf.scene)
    })
    .catch(() => {
      if (disposed) return
      container.dataset.backgroundCompanion = 'unavailable'
    })

  return {
    dispose(): void {
      if (disposed) return
      disposed = true
      stopFrame()
      detachListeners()
      if (modelWrapper) {
        disposeSceneResources(modelWrapper)
        modelWrapper.removeFromParent()
        modelWrapper = null
      }
      boneControls = []
      disposeSceneResources(scene)
      renderer.dispose()
      if (!lost) renderer.forceContextLoss()
      canvas.remove()
      if (changedPosition) container.style.position = previousPosition
      delete container.dataset.backgroundCompanion
    }
  }
}
