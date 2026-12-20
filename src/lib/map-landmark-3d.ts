import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export interface MapLandmarkHandle {
  dispose: () => void
}

const LANDMARK_HEIGHT = 2.4
const VIEW_WIDTH = 4.2
const VIEW_HEIGHT = 4.4
const CAMERA_POSITION = new THREE.Vector3(2.7, 3.1, 4.1)
const CAMERA_TARGET = new THREE.Vector3(0, 1.1, 0)
const THREE_QUARTER_YAW = Math.PI * 0.22
const AUTO_ROTATE_SPEED = 0.22
const MAX_DRAG_YAW = Math.PI * 0.45
const DRAG_YAW_PER_PIXEL = 0.0075
const DRAG_THRESHOLD = 4
const PULSE_DURATION = 420
const PULSE_SCALE = 0.045
const FRAME_INTERVAL = 1000 / 30
const MAX_FRAME_DELTA = 0.05
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|lavapipe/i
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
const CONTEXT_LOST_EVENT = 'maplandmarkcontextlost'

interface RendererProfile {
  available: boolean
  lowPower: boolean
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

function disposeObject(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  root.traverse((child) => {
    if (child instanceof THREE.SkinnedMesh) child.skeleton.dispose()
    if (!(child instanceof THREE.Mesh)) return
    geometries.add(child.geometry)
    const materialValue = child.material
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

export function mountMapLandmark(
  container: HTMLElement,
  options: { url: string }
): MapLandmarkHandle {
  const notifyContextLost = (): void => {
    container.dispatchEvent(new CustomEvent(CONTEXT_LOST_EVENT, { bubbles: true }))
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

  const canvas = renderer.domElement
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches
  const pixelRatioCap = profile.lowPower ? 1 : coarsePointer ? 1.5 : 2
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap))
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  canvas.setAttribute('aria-hidden', 'true')
  canvas.setAttribute('role', 'presentation')
  canvas.style.display = 'block'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.style.touchAction = 'none'
  canvas.dataset.landmarkState = 'loading'
  container.appendChild(canvas)

  const scene = new THREE.Scene()
  const pivot = new THREE.Group()
  pivot.rotation.y = THREE_QUARTER_YAW
  scene.add(pivot)

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40)
  camera.position.copy(CAMERA_POSITION)
  camera.lookAt(CAMERA_TARGET)

  scene.add(new THREE.HemisphereLight(0xfff3e2, 0x8b6d55, profile.lowPower ? 1.3 : 1.1))

  const keyLight = new THREE.DirectionalLight(0xffd9b0, profile.lowPower ? 1.7 : 2.05)
  keyLight.position.set(-3.2, 5.2, 3.4)
  keyLight.castShadow = true
  const shadowSize = profile.lowPower ? 512 : 1024
  keyLight.shadow.mapSize.set(shadowSize, shadowSize)
  keyLight.shadow.camera.left = -4
  keyLight.shadow.camera.right = 4
  keyLight.shadow.camera.top = 4
  keyLight.shadow.camera.bottom = -4
  keyLight.shadow.camera.near = 0.5
  keyLight.shadow.camera.far = 18
  keyLight.shadow.camera.updateProjectionMatrix()
  keyLight.shadow.normalBias = 0.03
  keyLight.shadow.bias = -0.0002
  keyLight.shadow.radius = 3
  scene.add(keyLight)

  const fillLight = new THREE.DirectionalLight(0xdbe7ff, 0.5)
  fillLight.position.set(3.6, 2.2, -2.4)
  scene.add(fillLight)

  const rimLight = new THREE.DirectionalLight(0xffc9b0, 0.35)
  rimLight.position.set(1.2, 3.2, -3.8)
  scene.add(rimLight)

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.ShadowMaterial({ color: 0x3a2a1e, opacity: profile.lowPower ? 0.16 : 0.2 })
  )
  shadowPlane.rotation.x = -Math.PI / 2
  shadowPlane.position.y = -0.001
  shadowPlane.receiveShadow = true
  scene.add(shadowPlane)

  const reducedQuery = window.matchMedia(REDUCED_MOTION_QUERY)
  let disposed = false
  let visible = !document.hidden
  let inView = true
  let sized = false
  let contextLost = false
  let frame = 0
  let lastTick = 0
  let lastRender = 0
  let needsRender = true
  let spin = 0
  let dragYaw = 0
  let dragging = false
  let pointerId: number | null = null
  let lastPointerX = 0
  let pointerTravel = 0
  let pulseStart = -1
  let model: THREE.Object3D | null = null

  const schedule = (): void => {
    if (frame || disposed || !visible || !inView || !sized || contextLost) return
    frame = requestAnimationFrame(tick)
  }

  const requestRender = (): void => {
    needsRender = true
    schedule()
  }

  const cancelFrame = (): void => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    lastTick = 0
  }

  function tick(now: number): void {
    frame = 0
    if (disposed || !visible || !inView || !sized || contextLost) return
    const delta = lastTick ? Math.min((now - lastTick) / 1000, MAX_FRAME_DELTA) : 0
    lastTick = now
    const reduced = reducedQuery.matches
    let active = false

    if (model && !reduced) {
      if (!dragging) {
        spin += delta * AUTO_ROTATE_SPEED
        active = true
      }
      if (pulseStart >= 0) {
        const progress = (now - pulseStart) / PULSE_DURATION
        if (progress >= 1) {
          pulseStart = -1
          needsRender = true
        } else {
          active = true
        }
      }
    } else {
      pulseStart = -1
    }
    if (reduced) spin = 0

    let pulse = 0
    if (pulseStart >= 0) {
      const progress = Math.max(0, Math.min((now - pulseStart) / PULSE_DURATION, 1))
      pulse = Math.sin(Math.PI * progress)
    }
    pivot.rotation.y = THREE_QUARTER_YAW + spin + dragYaw
    pivot.scale.setScalar(1 + pulse * PULSE_SCALE)

    if ((active || needsRender) && now - lastRender >= FRAME_INTERVAL) {
      renderer.render(scene, camera)
      lastRender = now
      needsRender = false
    }
    if (active || needsRender) {
      schedule()
    } else {
      lastTick = 0
    }
  }

  const onPointerDown = (event: PointerEvent): void => {
    if (!event.isPrimary || event.button !== 0 || disposed || contextLost) return
    pointerId = event.pointerId
    lastPointerX = event.clientX
    pointerTravel = 0
    dragging = true
    if (typeof canvas.setPointerCapture === 'function') canvas.setPointerCapture(event.pointerId)
    requestRender()
  }

  const onPointerMove = (event: PointerEvent): void => {
    if (pointerId === null || event.pointerId !== pointerId) return
    const dx = event.clientX - lastPointerX
    lastPointerX = event.clientX
    pointerTravel += Math.abs(dx)
    if (dx === 0) return
    dragYaw = THREE.MathUtils.clamp(dragYaw - dx * DRAG_YAW_PER_PIXEL, -MAX_DRAG_YAW, MAX_DRAG_YAW)
    requestRender()
  }

  const hitModel = (event: PointerEvent): boolean => {
    if (!model) return false
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return false
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    )
    const raycaster = new THREE.Raycaster()
    raycaster.setFromCamera(pointer, camera)
    return raycaster.intersectObject(model, true).length > 0
  }

  const onPointerUp = (event: PointerEvent): void => {
    if (pointerId === null || event.pointerId !== pointerId) return
    const tapped = pointerTravel <= DRAG_THRESHOLD
    pointerId = null
    dragging = false
    if (
      typeof canvas.hasPointerCapture === 'function' &&
      canvas.hasPointerCapture(event.pointerId) &&
      typeof canvas.releasePointerCapture === 'function'
    ) {
      canvas.releasePointerCapture(event.pointerId)
    }
    if (tapped && !reducedQuery.matches && hitModel(event)) {
      pulseStart = performance.now()
    }
    requestRender()
  }

  const onPointerCancel = (event: PointerEvent): void => {
    if (pointerId === null || event.pointerId !== pointerId) return
    pointerId = null
    dragging = false
    requestRender()
  }

  const onMotionChange = (): void => {
    if (reducedQuery.matches) {
      spin = 0
      dragYaw = 0
      pulseStart = -1
      pivot.rotation.y = THREE_QUARTER_YAW
      pivot.scale.setScalar(1)
    }
    lastTick = 0
    requestRender()
  }

  const onVisibility = (): void => {
    visible = !document.hidden
    if (!visible) {
      cancelFrame()
      return
    }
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
    sized = true
    lastTick = 0
    requestRender()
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
            requestRender()
          },
          { rootMargin: '64px' }
        )
  intersectionObserver?.observe(container)

  document.addEventListener('visibilitychange', onVisibility)
  reducedQuery.addEventListener('change', onMotionChange)
  canvas.addEventListener('webglcontextlost', onContextLost)
  canvas.addEventListener('webglcontextrestored', onContextRestored)
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerCancel)

  resize()

  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  void loader
    .loadAsync(options.url)
    .then((gltf) => {
      if (disposed || contextLost) {
        disposeObject(gltf.scene)
        return
      }
      const root = gltf.scene
      root.updateMatrixWorld(true)
      const bounds = new THREE.Box3().setFromObject(root)
      const size = bounds.getSize(new THREE.Vector3())
      if (!Number.isFinite(size.y) || size.y <= 0) {
        throw new Error('Landmark model has no measurable height')
      }
      root.scale.multiplyScalar(LANDMARK_HEIGHT / size.y)
      root.updateMatrixWorld(true)
      const scaled = new THREE.Box3().setFromObject(root)
      const center = scaled.getCenter(new THREE.Vector3())
      root.position.x -= center.x
      root.position.z -= center.z
      root.position.y -= scaled.min.y
      root.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return
        child.castShadow = true
        child.receiveShadow = true
      })
      model = root
      pivot.add(root)
      canvas.dataset.landmarkState = 'ready'
      requestRender()
    })
    .catch((error: unknown) => {
      if (disposed) return
      console.warn('[map-landmark] Could not load landmark', error)
      canvas.dataset.landmarkState = 'error'
    })

  return {
    dispose(): void {
      if (disposed) return
      disposed = true
      cancelFrame()
      resizeObserver.disconnect()
      intersectionObserver?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      reducedQuery.removeEventListener('change', onMotionChange)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerCancel)
      if (pointerId !== null) {
        if (
          typeof canvas.hasPointerCapture === 'function' &&
          canvas.hasPointerCapture(pointerId) &&
          typeof canvas.releasePointerCapture === 'function'
        ) {
          canvas.releasePointerCapture(pointerId)
        }
        pointerId = null
      }
      if (model) disposeObject(model)
      model = null
      disposeObject(shadowPlane)
      keyLight.shadow.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    }
  }
}
