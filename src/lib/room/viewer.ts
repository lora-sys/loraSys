import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

import { buildRoom, placements } from './layout'

const MODEL_IDS = [
  'boy',
  'mai',
  'computer',
  'stool',
  'rug',
  'fence',
  'desk',
  'tree',
  'sofa',
  'lamp-dark',
  'lamp-yellow'
] as const

// The composition needs these before the controls can open; the rest stream in behind it.
const CORE_MODEL_IDS: ReadonlySet<string> = new Set([
  'boy',
  'mai',
  'desk',
  'computer',
  'sofa',
  'tree'
])
// Priority order for placement; every model request starts immediately because GitHub Pages
// multiplexes over HTTP/2 and serialized waves multiply per-request latency.
const LOAD_ORDER: readonly (typeof MODEL_IDS)[number][] = [
  'boy',
  'mai',
  'desk',
  'computer',
  'sofa',
  'tree',
  'stool',
  'rug',
  'fence',
  'lamp-dark',
  'lamp-yellow'
]

const HOME_POSITION = new THREE.Vector3(6.8, 7.2, 12.8)
const HOME_TARGET = new THREE.Vector3(0, 1.35, 0)
const FOCUS_IDS = ['boy', 'mai', 'desk', 'books'] as const
type FocusId = (typeof FOCUS_IDS)[number]

function detectLowPowerRenderer(): { software: boolean; lowPower: boolean } {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false })
  if (!context) return { software: false, lowPower: true }
  const debug = context.getExtension('WEBGL_debug_renderer_info')
  const name = debug ? String(context.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : ''
  const software = /swiftshader|llvmpipe|softpipe|software|lavapipe/i.test(name)
  const device = navigator as Navigator & { deviceMemory?: number }
  const lowPower =
    software || (navigator.hardwareConcurrency || 8) <= 4 || (device.deviceMemory || 8) <= 4
  context.getExtension('WEBGL_lose_context')?.loseContext()
  return { software, lowPower }
}

interface RoomObject {
  id: string
  object: THREE.Object3D
  bounds: THREE.Box3
  materials: THREE.MeshStandardMaterial[]
}

function materialList(object: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const materials = new Set<THREE.MeshStandardMaterial>()
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    const entries = Array.isArray(child.material) ? child.material : [child.material]
    for (const material of entries) {
      if (material instanceof THREE.MeshStandardMaterial) materials.add(material)
    }
  })
  return [...materials]
}

function disposeObject(object: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    geometries.add(child.geometry)
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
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

export async function mountRoom(root: HTMLElement): Promise<() => void> {
  const stage = root.querySelector<HTMLElement>('[data-stage]')
  const progress = root.querySelector<HTMLElement>('[data-progress]')
  if (!stage) throw new Error('Room stage is missing')

  const lang = root.dataset.lang === 'en' ? 'en' : 'zh'
  const copy = {
    loading: lang === 'en' ? 'Preparing the room' : '正在布置房间',
    ready: lang === 'en' ? 'Room ready' : '房间已就绪',
    failed: lang === 'en' ? 'Some objects could not load' : '部分物件加载失败',
    unsupported: lang === 'en' ? 'This browser cannot display the room' : '当前浏览器无法显示房间',
    keyboardHint:
      lang === 'en'
        ? 'Use arrow keys to choose an object, Enter to focus, and Escape to return.'
        : '用方向键选择物件，按 Enter 聚焦，按 Escape 返回全景。',
    labels: {
      boy: lang === 'en' ? 'Beside the desk' : '桌子旁',
      mai: lang === 'en' ? 'In front of the sofa' : '沙发前',
      desk: lang === 'en' ? 'Workbench' : '工作台',
      books: lang === 'en' ? 'Bookshelf' : '书架'
    } as Record<FocusId, string>
  }

  let { software, lowPower } = detectLowPowerRenderer()
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches
  const renderer = new THREE.WebGLRenderer({
    antialias: !lowPower,
    alpha: true,
    powerPreference: 'high-performance'
  })
  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const rendererName = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : ''
  if (/swiftshader|llvmpipe|softpipe|software|lavapipe/i.test(rendererName)) {
    software = true
    lowPower = true
  }
  const maxPixelRatio = () =>
    Math.min(window.devicePixelRatio || 1, software ? 1.1 : lowPower ? 1 : coarsePointer ? 1.5 : 2)
  let renderPixelRatio = maxPixelRatio()
  let dynamicPixelRatio = software ? 0.85 : renderPixelRatio
  const useActivePixelRatio = () => {
    if (software && dynamicPixelRatio > 0.85) {
      dynamicPixelRatio = 0.85
      renderer.setPixelRatio(dynamicPixelRatio)
    }
    idleFrames = 0
  }
  renderer.setPixelRatio(renderPixelRatio)
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.92
  renderer.shadowMap.enabled = !lowPower
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  renderer.domElement.setAttribute('role', 'application')
  renderer.domElement.setAttribute(
    'aria-roledescription',
    lang === 'en' ? 'interactive 3D room' : '互动三维房间'
  )
  renderer.domElement.tabIndex = 0
  renderer.domElement.setAttribute(
    'aria-label',
    `${lang === 'en' ? 'Interactive 3D room' : '互动三维房间'}. ${copy.keyboardHint}`
  )
  renderer.domElement.dataset.calls = '0'
  renderer.domElement.dataset.triangles = '0'
  renderer.domElement.dataset.loaded = '0'
  stage.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-6, 6, 4, -4, 0.1, 80)
  camera.position.copy(HOME_POSITION)
  camera.lookAt(HOME_TARGET)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.copy(HOME_TARGET)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.enablePan = false
  controls.minZoom = 0.65
  controls.maxZoom = 2.6
  controls.minPolarAngle = Math.PI * 0.16
  controls.maxPolarAngle = Math.PI * 0.47
  controls.rotateSpeed = 0.55
  controls.zoomSpeed = 0.7
  controls.update()

  let environment: THREE.WebGLRenderTarget | null = null
  if (!lowPower) {
    const pmrem = new THREE.PMREMGenerator(renderer)
    const environmentScene = new RoomEnvironment()
    environment = pmrem.fromScene(environmentScene, 0.04)
    scene.environment = environment.texture
    scene.environmentIntensity = 0.3
    environmentScene.dispose()
    pmrem.dispose()
  }

  const daylight = lowPower ? 1.05 : 0.95
  const hemisphere = new THREE.HemisphereLight(0xdce8ff, 0x8d6b4f, daylight)
  scene.add(hemisphere)
  const sun = new THREE.DirectionalLight(0xffd7ad, 2.65)
  sun.position.set(-5, 8, 7)
  sun.castShadow = !lowPower
  const shadowSize = coarsePointer ? 512 : 1024
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  sun.shadow.camera.left = -8
  sun.shadow.camera.right = 8
  sun.shadow.camera.top = 8
  sun.shadow.camera.bottom = -8
  sun.shadow.camera.near = 0.5
  sun.shadow.camera.far = 25
  sun.shadow.normalBias = 0.035
  sun.shadow.bias = -0.0001
  sun.shadow.radius = 3
  scene.add(sun)
  const fill = new THREE.DirectionalLight(0xb9d4ff, 0.58)
  fill.position.set(7, 4, -6)
  scene.add(fill)
  const rim = new THREE.DirectionalLight(0xffb7c8, 0.32)
  rim.position.set(2, 5, -7)
  rim.visible = !lowPower
  scene.add(rim)

  buildRoom(scene)

  const objects = new Map<string, RoomObject>()
  const highlights = new Map<
    THREE.MeshStandardMaterial,
    { color: THREE.Color; intensity: number }
  >()
  let hovered: RoomObject | null = null
  let selected: RoomObject | null = null
  let keyboardIndex = -1
  let disposed = false
  let visible = !document.hidden
  let failed = 0
  let loaded = 0
  let corePending = CORE_MODEL_IDS.size
  let frame = 0
  let rendering = false
  let previousTime = 0
  let previousActive = false
  let slowFrames = 0
  let fastFrames = 0
  let idleFrames = 0
  let needsRender = true
  let settling = true
  let animation: { position: THREE.Vector3; target: THREE.Vector3; zoom: number } | null = null

  const hotspots = new Map<string, RoomObject>()
  scene.updateMatrixWorld(true)
  scene.traverse((node) => {
    const hotspot = node.userData.hotspot
    if (typeof hotspot !== 'string' || !FOCUS_IDS.includes(hotspot as FocusId)) return
    const materials = materialList(node)
    for (const material of materials) {
      if (!highlights.has(material)) {
        highlights.set(material, {
          color: material.emissive.clone(),
          intensity: material.emissiveIntensity
        })
      }
    }
    hotspots.set(hotspot, {
      id: hotspot,
      object: node,
      bounds: new THREE.Box3().setFromObject(node),
      materials
    })
  })

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const invalidate = (settle = true) => {
    needsRender = true
    if (settle) settling = true
    if (!visible || disposed || frame || rendering) return
    frame = requestAnimationFrame(render)
  }

  const lighting = root.querySelector<HTMLButtonElement>('[data-lighting]')!
  const lamps = new THREE.Group()
  lamps.visible = false
  scene.add(lamps)
  // Keep the lights just outside the shades so they reach the furniture below.
  for (const [x, y, z, intensity] of [
    [-3.85, 1.92, -1.38, 3.2],
    [0.36, 0.94, 0.92, 1.8],
    [2.55, 1.65, -1.85, 4.8]
  ]) {
    const light = new THREE.PointLight(0xffac54, intensity, 4.5)
    light.position.set(x, y, z)
    lamps.add(light)
  }
  const toggleLighting = () => {
    const night = !lamps.visible
    lamps.visible = night
    root.dataset.light = night ? 'night' : 'day'
    lighting.setAttribute('aria-pressed', String(night))
    hemisphere.intensity = night ? 0.35 : daylight
    sun.color.setHex(night ? 0x92aeff : 0xffd7ad)
    sun.intensity = night ? 0.68 : 2.65
    fill.intensity = night ? 0.32 : 0.58
    rim.intensity = night ? 0.7 : 0.32
    scene.environmentIntensity = night ? 0.09 : 0.3
    invalidate(false)
  }

  const status = () => {
    if (!progress) return
    const coreReady = corePending === 0
    progress.textContent = failed
      ? `${copy.failed} · ${loaded}/${MODEL_IDS.length}`
      : coreReady
        ? `${copy.ready} · ${loaded}/${MODEL_IDS.length}`
        : `${copy.loading} · ${loaded}/${MODEL_IDS.length}`
    progress.dataset.state = failed ? 'error' : coreReady ? 'ready' : 'loading'
    const understage = [...objects.values()]
      .filter((object) => object.bounds.min.y < -0.001)
      .map((object) => object.id)
    renderer.domElement.dataset.understageModels = understage.join(',')
    const rug = objects.get('rug')
    if (rug) {
      renderer.domElement.dataset.rugThickness = rug.bounds
        .getSize(new THREE.Vector3())
        .y.toFixed(3)
    }
  }

  const setHighlight = (object: RoomObject | null, active: boolean) => {
    if (!object) return
    for (const material of object.materials) {
      const original = highlights.get(material)
      if (!original) continue
      material.emissive.copy(active ? new THREE.Color(0xffa35c) : original.color)
      material.emissiveIntensity = active ? Math.max(original.intensity, 0.16) : original.intensity
    }
  }

  const prepareMaterials = (object: THREE.Object3D, id: string) => {
    const originals = new Set<THREE.Material>()
    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return
      child.castShadow = true
      child.receiveShadow = true
      const materials = Array.isArray(child.material) ? child.material : [child.material]
      const clones = materials.map((original) => {
        originals.add(original)
        if (!(original instanceof THREE.MeshStandardMaterial)) return original
        const material = original.clone()
        material.envMapIntensity = 0.48
        material.side = THREE.FrontSide
        if (id === 'tree') material.color.lerp(new THREE.Color('#ffd9e4'), 0.12)
        if (id === 'sofa') material.color.lerp(new THREE.Color('#fff0dc'), 0.08)
        if (id === 'rug') material.color.lerp(new THREE.Color('#e7b6ad'), 0.18)
        if (material.map) material.map.colorSpace = THREE.SRGBColorSpace
        if (material.emissiveMap) material.emissiveMap.colorSpace = THREE.SRGBColorSpace
        child.material = material
        highlights.set(material, {
          color: material.emissive.clone(),
          intensity: material.emissiveIntensity
        })
        return material
      })
      child.material = Array.isArray(child.material) ? clones : clones[0]
    })
    originals.forEach((material) => material.dispose())
  }

  const placeModel = (id: string, model: THREE.Object3D): RoomObject | null => {
    const placement = placements.find((entry) => entry.id === id)
    if (!placement) return null
    model.updateMatrixWorld(true)
    const sourceBounds = new THREE.Box3().setFromObject(model)
    const sourceSize = sourceBounds.getSize(new THREE.Vector3())
    model.rotation.y += placement.yaw
    const length = sourceSize[placement.axis]
    if (!Number.isFinite(length) || length <= 0) return null
    const scale = placement.size / length
    const verticalScale = id === 'rug' ? 0.035 / sourceSize.y : scale
    model.scale.set(scale, verticalScale, scale)
    model.updateMatrixWorld(true)
    const scaledBounds = new THREE.Box3().setFromObject(model)
    const center = scaledBounds.getCenter(new THREE.Vector3())
    model.position.x += placement.x - center.x
    model.position.z += placement.z - center.z
    model.position.y += placement.y - scaledBounds.min.y
    model.updateMatrixWorld(true)
    const pivot = new THREE.Group()
    pivot.position.set(placement.x, placement.y, placement.z)
    model.position.sub(pivot.position)
    pivot.add(model)
    model.name = id
    model.userData.roomId = id
    prepareMaterials(model, id)
    scene.add(pivot)
    const roomObject: RoomObject = {
      id,
      object: pivot,
      bounds: new THREE.Box3().setFromObject(pivot),
      materials: materialList(model)
    }
    objects.set(id, roomObject)
    return roomObject
  }

  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/')
  let resolveCore = () => {}
  const coreReady = new Promise<void>((resolve) => {
    resolveCore = resolve
  })
  const settleCore = (id: string) => {
    if (!CORE_MODEL_IDS.has(id)) return
    corePending -= 1
    if (corePending <= 0) resolveCore()
  }
  const loadModel = async (id: (typeof MODEL_IDS)[number]): Promise<void> => {
    try {
      const gltf = await loader.loadAsync(`${base}room/${id}.glb`)
      if (disposed) {
        disposeObject(gltf.scene)
        return
      }
      if (!placeModel(id, gltf.scene)) {
        failed++
        disposeObject(gltf.scene)
      } else {
        loaded++
        renderer.shadowMap.needsUpdate = true
      }
    } catch (error) {
      if (disposed) return
      failed++
      console.warn(`[room] Could not load ${id}`, error)
    } finally {
      settleCore(id)
    }
    status()
    invalidate()
  }
  status()
  invalidate()

  const focusIdForObject = (object: RoomObject): FocusId | null => {
    const placement = placements.find((entry) => entry.id === object.id)
    const hotspot = placement?.hotspot ?? object.object.userData.hotspot
    return typeof hotspot === 'string' && FOCUS_IDS.includes(hotspot as FocusId)
      ? (hotspot as FocusId)
      : null
  }

  const raycast = (event: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect()
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    )
    const raycaster = new THREE.Raycaster()
    raycaster.setFromCamera(pointer, camera)
    const targets = [
      ...[...objects.values()].filter((entry) => focusIdForObject(entry)),
      ...hotspots.values()
    ].map((entry) => entry.object)
    const hits = raycaster.intersectObjects(targets, true)
    for (const hit of hits) {
      let node: THREE.Object3D | null = hit.object
      while (node && !node.userData.roomId && !node.userData.hotspot) node = node.parent
      const id = node?.userData.roomId ?? node?.userData.hotspot
      const object = id ? (objects.get(id as string) ?? hotspots.get(id as string)) : undefined
      if (object) return object
    }
    return null
  }

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return
    const object = raycast(event)
    if (object === hovered) return
    if (hovered && hovered !== selected) setHighlight(hovered, false)
    hovered = object
    if (hovered) setHighlight(hovered, true)
    renderer.domElement.style.cursor = hovered ? 'pointer' : 'grab'
    invalidate(false)
  }
  const onPointerLeave = () => {
    if (hovered && hovered !== selected) setHighlight(hovered, false)
    hovered = null
    renderer.domElement.style.cursor = 'grab'
    invalidate(false)
  }
  let pointerId: number | null = null
  let pointerStart = { x: 0, y: 0 }
  const onPointerDown = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0) return
    pointerId = event.pointerId
    pointerStart = { x: event.clientX, y: event.clientY }
    animation = null
    controls.enabled = true
  }
  const onPointerUp = (event: PointerEvent) => {
    if (!event.isPrimary || pointerId !== event.pointerId) return
    pointerId = null
    if (Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 6) return
    const object = raycast(event)
    if (!object) {
      if (selected && selected !== hovered) setHighlight(selected, false)
      selected = null
      showDetail(null)
      invalidate(false)
      return
    }
    const id = focusIdForObject(object)
    if (id) focus(id)
  }
  const onPointerCancel = () => {
    pointerId = null
  }

  const showDetail = (id: FocusId | null) => {
    for (const detail of root.querySelectorAll<HTMLElement>('[data-detail]')) {
      detail.hidden = detail.dataset.detail !== id
    }
    if (id) {
      renderer.domElement.dataset.focus = id
      renderer.domElement.setAttribute('aria-label', `${copy.labels[id]}. ${copy.keyboardHint}`)
      if (progress) progress.textContent = copy.labels[id]
    } else {
      delete renderer.domElement.dataset.focus
      renderer.domElement.setAttribute(
        'aria-label',
        `${lang === 'en' ? 'Interactive 3D room' : '互动三维房间'}. ${copy.keyboardHint}`
      )
      if (progress && corePending === 0 && !failed) progress.textContent = copy.ready
    }
  }

  const focus = (id: FocusId) => {
    const object = objects.get(id) ?? hotspots.get(id)
    const target =
      object?.bounds.getCenter(new THREE.Vector3()) ?? new THREE.Vector3(2.7, 1.35, 0.2)
    if (object) target.y = Math.max(0.8, target.y)
    const direction = camera.position.clone().sub(controls.target).normalize()
    const position = target
      .clone()
      .add(direction.multiplyScalar(HOME_POSITION.distanceTo(HOME_TARGET)))
    const zoom = id === 'boy' || id === 'mai' ? 1.9 : 1.55
    if (reducedMotion.matches) {
      camera.position.copy(position)
      controls.target.copy(target)
      camera.zoom = zoom
      camera.updateProjectionMatrix()
      controls.update()
    } else {
      animation = { position, target, zoom }
    }
    if (selected && selected !== object) setHighlight(selected, false)
    selected = object ?? null
    if (selected) setHighlight(selected, true)
    keyboardIndex = FOCUS_IDS.indexOf(id)
    showDetail(id)
    useActivePixelRatio()
    invalidate()
  }

  const reset = () => {
    showDetail(null)
    keyboardIndex = -1
    if (hovered && hovered !== selected) setHighlight(hovered, false)
    hovered = null
    if (selected) setHighlight(selected, false)
    selected = null
    renderer.domElement.style.cursor = 'grab'
    if (reducedMotion.matches) {
      camera.position.copy(HOME_POSITION)
      controls.target.copy(HOME_TARGET)
      camera.zoom = 1
      camera.updateProjectionMatrix()
      controls.update()
    } else {
      animation = { position: HOME_POSITION.clone(), target: HOME_TARGET.clone(), zoom: 1 }
    }
    useActivePixelRatio()
    invalidate()
  }

  const cycleFocus = (direction: 1 | -1) => {
    keyboardIndex = (keyboardIndex + direction + FOCUS_IDS.length) % FOCUS_IDS.length
    const id = FOCUS_IDS[keyboardIndex]
    const object = objects.get(id) ?? hotspots.get(id) ?? null
    if (hovered && hovered !== selected) setHighlight(hovered, false)
    hovered = object
    if (hovered) setHighlight(hovered, true)
    renderer.domElement.dataset.focus = id
    renderer.domElement.setAttribute('aria-label', `${copy.labels[id]}. ${copy.keyboardHint}`)
    if (progress) progress.textContent = copy.labels[id]
    invalidate(false)
  }

  const onCanvasKeydown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault()
      cycleFocus(1)
      return
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault()
      cycleFocus(-1)
      return
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      keyboardIndex = event.key === 'Home' ? -1 : 0
      cycleFocus(event.key === 'Home' ? 1 : -1)
      return
    }
    if (event.key !== 'Enter' && event.key !== ' ') return
    const id = renderer.domElement.dataset.focus as FocusId | undefined
    if (!id || !FOCUS_IDS.includes(id)) return
    event.preventDefault()
    focus(id)
  }
  const onReset = (event: Event) => {
    if ((event.target as Element).closest('[data-reset]')) reset()
  }
  const onZoom = (event: Event) => {
    const button = (event.target as Element).closest<HTMLElement>('[data-zoom]')
    if (!button) return
    animation = null
    camera.zoom = THREE.MathUtils.clamp(
      camera.zoom * (button.dataset.zoom === 'in' ? 1.18 : 1 / 1.18),
      0.65,
      2.6
    )
    camera.updateProjectionMatrix()
    controls.update()
    useActivePixelRatio()
    invalidate(false)
  }
  const onControlChange = () => {
    useActivePixelRatio()
    invalidate(false)
  }
  const onWheel = () => {
    animation = null
  }

  const resize = () => {
    const width = stage.clientWidth
    const height = stage.clientHeight
    if (!width || !height) return
    const aspect = width / height
    const viewHeight = Math.max(8.4, 14.2 / aspect)
    camera.left = (-viewHeight * aspect) / 2
    camera.right = (viewHeight * aspect) / 2
    camera.top = viewHeight / 2
    camera.bottom = -viewHeight / 2
    camera.updateProjectionMatrix()
    renderPixelRatio = maxPixelRatio()
    dynamicPixelRatio = software ? 0.85 : renderPixelRatio
    renderer.setPixelRatio(renderPixelRatio)
    renderer.setSize(width, height, false)
    invalidate(false)
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(stage)
  resize()

  const onVisibility = () => {
    visible = !document.hidden
    if (visible) invalidate()
  }
  const onMotionChange = () => invalidate()
  document.addEventListener('visibilitychange', onVisibility)
  reducedMotion.addEventListener('change', onMotionChange)
  renderer.domElement.addEventListener('pointermove', onPointerMove)
  renderer.domElement.addEventListener('pointerleave', onPointerLeave)
  renderer.domElement.addEventListener('pointerdown', onPointerDown)
  renderer.domElement.addEventListener('pointerup', onPointerUp)
  renderer.domElement.addEventListener('pointercancel', onPointerCancel)
  renderer.domElement.addEventListener('keydown', onCanvasKeydown)
  renderer.domElement.addEventListener('wheel', onWheel, { passive: true })
  showDetail(null)
  root.addEventListener('click', onReset)
  root.addEventListener('click', onZoom)
  lighting.addEventListener('click', toggleLighting)
  controls.addEventListener('change', onControlChange)

  function render(now: number) {
    frame = 0
    if (disposed || !visible) return
    rendering = true
    let active = settling
    settling = false

    if (animation) {
      active = true
      const amount = 1 - Math.exp(-(now - (previousTime || now)) / 130)
      camera.position.lerp(animation.position, Math.max(amount, 0.12))
      controls.target.lerp(animation.target, Math.max(amount, 0.12))
      camera.zoom = THREE.MathUtils.lerp(camera.zoom, animation.zoom, Math.max(amount, 0.12))
      camera.updateProjectionMatrix()
      if (
        camera.position.distanceToSquared(animation.position) < 0.0001 &&
        controls.target.distanceToSquared(animation.target) < 0.0001 &&
        Math.abs(camera.zoom - animation.zoom) < 0.001
      ) {
        camera.position.copy(animation.position)
        controls.target.copy(animation.target)
        camera.zoom = animation.zoom
        camera.updateProjectionMatrix()
        animation = null
      }
    }
    const changed = controls.update()
    if (changed) active = true

    const elapsed = previousTime ? now - previousTime : 0
    if (previousActive && active && elapsed > 0 && elapsed < 250) {
      slowFrames = elapsed > (software ? 50 : 34) ? slowFrames + 1 : 0
      fastFrames = slowFrames === 0 && elapsed < 20 ? fastFrames + 1 : 0
      const minimumRatio = software ? 0.85 : lowPower ? 0.65 : 0.75
      if (slowFrames >= 4 && dynamicPixelRatio > minimumRatio) {
        dynamicPixelRatio = Math.max(minimumRatio, dynamicPixelRatio * 0.8)
        renderer.setPixelRatio(dynamicPixelRatio)
        slowFrames = 0
        fastFrames = 0
      } else if (fastFrames >= 12 && dynamicPixelRatio < renderPixelRatio) {
        dynamicPixelRatio = Math.min(renderPixelRatio, dynamicPixelRatio * 1.1)
        renderer.setPixelRatio(dynamicPixelRatio)
        fastFrames = 0
      }
    } else {
      slowFrames = 0
      fastFrames = 0
    }
    previousTime = now
    previousActive = active
    if (active) idleFrames = 0

    if (!active && dynamicPixelRatio < renderPixelRatio) {
      idleFrames += 1
      if (idleFrames >= 30) {
        dynamicPixelRatio = renderPixelRatio
        renderer.setPixelRatio(dynamicPixelRatio)
        needsRender = true
        idleFrames = 0
      }
      frame = requestAnimationFrame(render)
    }

    if (needsRender || active) {
      renderer.render(scene, camera)
      renderer.domElement.dataset.loaded = String(loaded)
      renderer.domElement.dataset.calls = String(renderer.info.render.calls)
      renderer.domElement.dataset.triangles = String(renderer.info.render.triangles)
      renderer.domElement.dataset.zoom = camera.zoom.toFixed(3)
      renderer.domElement.dataset.cameraPosition = camera.position
        .toArray()
        .map((value) => value.toFixed(3))
        .join(',')
      renderer.domElement.dataset.cameraTarget = controls.target
        .toArray()
        .map((value) => value.toFixed(3))
        .join(',')
      needsRender = false
    }
    rendering = false
    renderer.domElement.dataset.animating = String(active || settling)
    if (active || settling) frame = requestAnimationFrame(render)
  }

  for (const id of LOAD_ORDER) void loadModel(id)
  await coreReady
  renderer.shadowMap.needsUpdate = true
  status()
  invalidate()

  return () => {
    disposed = true
    visible = false
    cancelAnimationFrame(frame)
    resizeObserver.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
    reducedMotion.removeEventListener('change', onMotionChange)
    renderer.domElement.removeEventListener('pointermove', onPointerMove)
    renderer.domElement.removeEventListener('pointerleave', onPointerLeave)
    renderer.domElement.removeEventListener('pointerdown', onPointerDown)
    renderer.domElement.removeEventListener('pointerup', onPointerUp)
    renderer.domElement.removeEventListener('pointercancel', onPointerCancel)
    renderer.domElement.removeEventListener('keydown', onCanvasKeydown)
    renderer.domElement.removeEventListener('wheel', onWheel)
    root.removeEventListener('click', onReset)
    root.removeEventListener('click', onZoom)
    lighting.removeEventListener('click', toggleLighting)
    controls.removeEventListener('change', onControlChange)
    controls.dispose()
    disposeObject(scene)
    environment?.dispose()
    sun.shadow.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    renderer.domElement.remove()
  }
}
