import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { createCharacter, type CharacterId, type CharacterRig } from './characters'
import { loadCompanion, type CompanionId, type CompanionRig } from './companions'
import { buildRoom, placements } from './layout'
import { findRoomPath, type NavPoint, type NavRect } from './navigation'
import { createPetalField } from './petals'
import { createRoomProps, type RoomProps } from './props'
import { loadRiggedCharacter } from './rigged-character'

const MODEL_IDS = [
  'boy',
  'mai',
  'girl',
  'new-boy',
  'robot',
  'cat',
  'atelier-crt',
  'stool',
  'rug',
  'tree',
  'sofa',
  'lamp-yellow',
  'lora',
  'mochi'
] as const

const CORE_MODEL_IDS: ReadonlySet<string> = new Set()
// Start every request immediately because GitHub Pages multiplexes over HTTP/2;
// serialized waves multiply per-request latency.
const LOAD_ORDER: readonly (typeof MODEL_IDS)[number][] = [
  'boy',
  'mai',
  'girl',
  'new-boy',
  'robot',
  'cat',
  'atelier-crt',
  'sofa',
  'tree',
  'stool',
  'rug',
  'lamp-yellow',
  'lora',
  'mochi'
]

const HOME_POSITION = new THREE.Vector3(4.8, 6.4, 13.2)
const HOME_TARGET = new THREE.Vector3(0, 1.35, 0)
// Frame the desk around the retro CRT so its shell, glass, wood, and red switch read at close range.
const DESK_TARGET = new THREE.Vector3(-2.18, 1.72, -1.48)
// Keep the home-preview hero angle mostly frontal so the desk sits at the frame edge.
const LORA_DIRECTION = new THREE.Vector3(0.15, 0.28, 1).normalize()
const LORA_TARGET = new THREE.Vector3(-1.65, 1.2, -0.35)
const FOCUS_IDS = [
  'boy',
  'mai',
  'girl',
  'new-boy',
  'desk',
  'books',
  'alarm',
  'radio',
  'beanbag',
  'whiteboard',
  'tree',
  'robot',
  'cat',
  'lora',
  'mochi'
] as const
type FocusId = (typeof FOCUS_IDS)[number]
const CHARACTER_IDS = new Set<CharacterId>(['boy', 'mai', 'girl', 'new-boy'])
const COMPANION_IDS = new Set<CompanionId>(['robot', 'cat', 'lora', 'mochi'])
const FIGURINE_IDS = new Set<string>(['lora', 'mochi'])
type ActorId = CharacterId | CompanionId
const NAV_OBSTACLES: readonly NavRect[] = [
  { minX: -4.05, maxX: -0.85, minZ: -2.3, maxZ: -0.8 },
  { minX: 1.55, maxX: 4.35, minZ: -1.1, maxZ: 0.55 },
  { minX: 3.5, maxX: 4.55, minZ: -2.7, maxZ: -1.55 },
  { minX: -5.25, maxX: -4.28, minZ: -3.05, maxZ: -1.72 },
  { minX: 3.35, maxX: 4.05, minZ: 1.55, maxZ: 2.05 },
  { minX: -1.95, maxX: -0.55, minZ: -0.25, maxZ: 0.8 }
]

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
  const probe = document.createElement('canvas')
  if (!probe.getContext('webgl2')) throw new Error('WebGL unavailable')
  const startedAt = performance.now()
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
      girl: lang === 'en' ? 'The new friend by the window' : '窗边的新朋友',
      'new-boy': lang === 'en' ? 'The new classmate' : '刚进门的同学',
      desk: lang === 'en' ? 'Workbench' : '工作台',
      books: lang === 'en' ? 'Bookshelf' : '书架',
      alarm: lang === 'en' ? 'Desk alarm' : '桌上的闹钟',
      radio: lang === 'en' ? 'Retro radio' : '旧收音机',
      beanbag: lang === 'en' ? 'Soft beanbag' : '软软的豆袋',
      whiteboard: lang === 'en' ? 'Whiteboard' : '小白板',
      tree: lang === 'en' ? 'Plum tree' : '梅树',
      robot: lang === 'en' ? 'Robot companion' : '桌面机器人',
      cat: lang === 'en' ? 'Sleepy cat' : '打盹的猫',
      lora: 'Lora',
      mochi: 'Mochi'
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

  const daylight = lowPower ? 0.74 : 0.5
  const hemisphere = new THREE.HemisphereLight(0xdce8ff, 0x8d6b4f, daylight)
  scene.add(hemisphere)
  const sun = new THREE.DirectionalLight(0xffd7ad, 2.75)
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
  const fill = new THREE.DirectionalLight(0xb9d4ff, 0.24)
  fill.position.set(7, 4, -6)
  scene.add(fill)
  const rim = new THREE.DirectionalLight(0xffb7c8, 0.2)
  rim.position.set(2, 5, -7)
  rim.visible = !lowPower
  scene.add(rim)

  buildRoom(scene, lang === 'en' ? 'en' : 'zh')
  const roomProps: RoomProps = createRoomProps(lang === 'en' ? 'en' : 'zh')
  scene.add(roomProps.object)

  const objects = new Map<string, RoomObject>()
  const crtMaterials: THREE.MeshStandardMaterial[] = []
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
  let lastMotion = ''
  let lastPositionTelemetry = 0
  let lastRenderTelemetry = 0
  let needsRender = true
  let settling = true
  let animation: { position: THREE.Vector3; target: THREE.Vector3; zoom: number; snap?: boolean } | null = null

  const hotspots = new Map<string, RoomObject>()
  scene.getObjectByName('room-props')?.traverse((node) => {
    const propId = node.userData.propId
    if (typeof propId === 'string') node.userData.hotspot = propId
  })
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

  for (const id of ['alarm', 'radio', 'beanbag', 'whiteboard'] as const) {
    const prop = hotspots.get(id)
    if (prop) objects.set(id, prop)
  }
  renderer.domElement.dataset.hotspots = [...hotspots.keys()].join(',')

  const bookMeshes: THREE.Mesh[] = []
  scene.getObjectByName('room-hotspot-books')?.traverse((node) => {
    if (node instanceof THREE.Mesh && node.userData.bookTopic) {
      node.userData.baseZ = node.position.z
      bookMeshes.push(node)
    }
  })
  const bookTitle = root.querySelector<HTMLElement>('[data-book-topic]')
  const defaultBookTitle = bookTitle?.textContent ?? ''
  renderer.domElement.dataset.characterRigs = ''
  renderer.domElement.dataset.bookCount = String(bookMeshes.length)
  renderer.domElement.dataset.petals = 'idle'
  let activeBookIndex = -1
  const showBookTitle = () => {
    if (!bookTitle) return
    const book = bookMeshes[activeBookIndex]
    const topic = book?.userData.bookTopic as { title: string; titleZh: string } | undefined
    bookTitle.textContent = topic ? (lang === 'en' ? topic.title : topic.titleZh) : defaultBookTitle
  }
  const cycleBook = (direction = 1) => {
    if (!bookMeshes.length) return
    activeBookIndex = (activeBookIndex + direction + bookMeshes.length) % bookMeshes.length
    showBookTitle()
    invalidate()
  }

  const bubbleElements = new Map<ActorId, HTMLElement>()
  const bubbleTimers = new Map<ActorId, number>()
  const actionTimers = new Set<number>()
  for (const id of ['boy', 'mai', 'girl', 'new-boy', 'robot', 'cat', 'lora', 'mochi'] as const) {
    const bubble = root.querySelector<HTMLElement>(
      `[data-character-bubble="${id}"], [data-companion-bubble="${id}"]`
    )
    if (bubble) bubbleElements.set(id, bubble)
  }
  const speechPoint = new THREE.Vector3()
  function getCharacterRig(id: CharacterId) {
    return characters.get(id) ?? placeholderRigs.get(id)?.rig
  }
  const showSpeech = (id: ActorId, text: string, duration = 3.5) => {
    const rig = CHARACTER_IDS.has(id as CharacterId)
      ? getCharacterRig(id as CharacterId)
      : companions.get(id as CompanionId)
    const bubble = bubbleElements.get(id)
    if (!rig || !bubble) return
    if ('speak' in rig) rig.speak(text, duration)
    bubble.textContent = text
    bubble.hidden = false
    const previous = bubbleTimers.get(id)
    if (previous) window.clearTimeout(previous)
    bubbleTimers.set(
      id,
      window.setTimeout(() => {
        bubble.hidden = true
        bubbleTimers.delete(id)
        invalidate(false)
      }, duration * 1000)
    )
    invalidate(false)
  }
  const updateBubbles = () => {
    const width = renderer.domElement.clientWidth
    const height = renderer.domElement.clientHeight
    for (const [id, bubble] of bubbleElements) {
      if (bubble.hidden) continue
      const rig = CHARACTER_IDS.has(id as CharacterId)
        ? getCharacterRig(id as CharacterId)
        : companions.get(id as CompanionId)
      if (!rig) continue
      rig.speechAnchor.getWorldPosition(speechPoint)
      speechPoint.project(camera)
      if (speechPoint.z > 1) {
        bubble.hidden = true
        continue
      }
      const rawLeft = (speechPoint.x * 0.5 + 0.5) * width
      const rawTop = (-speechPoint.y * 0.5 + 0.5) * height - 12
      const halfWidth = bubble.offsetWidth / 2
      const edge = 8
      const minLeft = halfWidth + edge
      const maxLeft = Math.max(minLeft, width - halfWidth - edge)
      bubble.style.left = `${Math.min(Math.max(rawLeft, minLeft), maxLeft)}px`
      bubble.style.top = `${Math.min(Math.max(rawTop, bubble.offsetHeight + edge), height - edge)}px`
    }
  }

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
  for (const [x, y, z, intensity] of [
    [-3.85, 1.92, -1.38, 3.2],
    [0.36, 0.94, 0.92, 1.8],
    [2.55, 1.65, -1.85, 4.8]
  ]) {
    const light = new THREE.PointLight(0xffac54, intensity, 4.5)
    light.position.set(x, y, z)
    lamps.add(light)
  }
  // Cool CRT phosphor glow balances the amber desk lamp and rims Lora and Mochi.
  const crtGlow = new THREE.PointLight(0x7fe8dc, 0.7, 2.8)
  crtGlow.position.set(-1.86, 1.84, -1.1)
  scene.add(crtGlow)
  const toggleLighting = () => {
    const night = !lamps.visible
    lamps.visible = night
    root.dataset.light = night ? 'night' : 'day'
    lighting.setAttribute('aria-pressed', String(night))
    hemisphere.intensity = night ? 0.28 : daylight
    sun.color.setHex(night ? 0x92aeff : 0xffd7ad)
    sun.intensity = night ? 0.62 : 2.75
    fill.intensity = night ? 0.26 : 0.24
    rim.intensity = night ? 0.62 : 0.2
    scene.environmentIntensity = night ? 0.08 : 0.2
    crtGlow.intensity = night ? 1.7 : 0.75
    for (const material of crtMaterials) material.emissiveIntensity = night ? 1.1 : 0.32
    if (night) triggerPetals(9)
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
      material.emissiveIntensity = active
        ? CHARACTER_IDS.has(object.id as CharacterId) || FIGURINE_IDS.has(object.id)
          ? 0.035
          : Math.max(original.intensity, 0.16)
        : original.intensity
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
        material.envMapIntensity = CHARACTER_IDS.has(id as CharacterId) || FIGURINE_IDS.has(id) ? 0.24 : 0.48
        material.side = THREE.FrontSide
        if (id === 'atelier-crt') {
          material.envMapIntensity = 0.72
          material.emissiveIntensity = 0.3
          crtMaterials.push(material)
        }
        if (CHARACTER_IDS.has(id as CharacterId))
          material.roughness = Math.max(material.roughness, 0.9)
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

  const characters = new Map<CharacterId, CharacterRig>()
  const companions = new Map<CompanionId, CompanionRig>()
  const characterMotion = new Map<CharacterId, boolean>()
  const placeholderRigs = new Map<
    CharacterId,
    { rig: ReturnType<typeof createCharacter>; pivot: THREE.Object3D }
  >()
  for (const placement of placements) {
    if (!CHARACTER_IDS.has(placement.id as CharacterId)) continue
    const id = placement.id as CharacterId
    const rig = createCharacter(id)
    const pivot = new THREE.Group()
    pivot.position.set(placement.x, placement.y, placement.z)
    rig.object.rotation.y = placement.yaw
    rig.object.scale.setScalar(placement.size / 2.1)
    pivot.add(rig.object)
    scene.add(pivot)
    placeholderRigs.set(id, { rig, pivot })
    objects.set(id, {
      id,
      object: pivot,
      bounds: new THREE.Box3().setFromObject(pivot),
      materials: materialList(rig.object)
    })
  }
  renderer.domElement.dataset.placeholders = [...placeholderRigs.keys()].join(',')
  let companionFrames = 0
  const petals = createPetalField()
  scene.add(petals.object)
  renderer.domElement.dataset.props = 'alarm,radio,beanbag,whiteboard'
  let alarmActive = false
  let radioActive = false
  const triggerPetals = (duration = 7) => {
    petals.trigger(duration)
    renderer.domElement.dataset.petals = 'active'
    invalidate()
  }
  const syncPropControls = () => {
    const statuses: Record<string, string> = {
      alarm:
        lang === 'en'
          ? `Alarm ${alarmActive ? 'on' : 'off'}.`
          : `闹钟${alarmActive ? '已开启' : '已关闭'}。`,
      radio:
        lang === 'en'
          ? `Radio ${radioActive ? 'on' : 'off'}.`
          : `收音机${radioActive ? '已打开' : '已关闭'}。`,
      beanbag: getCharacterRig('girl')?.isSitting()
        ? lang === 'en'
          ? 'The girl is sitting on the beanbag.'
          : '女孩正坐在豆袋上。'
        : lang === 'en'
          ? 'The beanbag is free.'
          : '豆袋现在空着。',
      whiteboard: roomProps.getNote(),
      tree: lang === 'en' ? 'Touch the tree to drop petals.' : '触碰梅树会落下花瓣。'
    }
    for (const [id, text] of Object.entries(statuses)) {
      const status = root.querySelector<HTMLElement>(`[data-prop-status="${id}"]`)
      if (status) status.textContent = text
    }
    root.querySelector('[data-prop-id="alarm"]')?.setAttribute('aria-pressed', String(alarmActive))
    root.querySelector('[data-prop-id="radio"]')?.setAttribute('aria-pressed', String(radioActive))
    root
      .querySelector('[data-prop-id="beanbag"]')
      ?.setAttribute('aria-pressed', String(Boolean(getCharacterRig('girl')?.isSitting())))
  }

  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/')
  let resolveCore = () => {}
  const coreReady = new Promise<void>((resolve) => {
    resolveCore = resolve
  })
  if (corePending === 0) {
    renderer.domElement.dataset.loadMs = String(Math.round(performance.now() - startedAt))
    resolveCore()
  }
  const settleCore = (id: string) => {
    if (!CORE_MODEL_IDS.has(id)) return
    corePending -= 1
    if (corePending <= 0) {
      renderer.domElement.dataset.loadMs = String(Math.round(performance.now() - startedAt))
      resolveCore()
    }
  }
  const markLoaded = () => {
    loaded += 1
    renderer.domElement.dataset.loaded = String(loaded)
    if (loaded === MODEL_IDS.length) {
      renderer.domElement.dataset.streamMs = String(Math.round(performance.now() - startedAt))
    }
  }
  const loadModel = async (id: (typeof MODEL_IDS)[number]): Promise<void> => {
    try {
      if (COMPANION_IDS.has(id as CompanionId)) {
        const companionId = id as CompanionId
        const companion = await loadCompanion(companionId, `${base}room/${id}.glb`)
        if (disposed) {
          companion.dispose()
          return
        }
        if (placeModel(id, companion.object)) {
          companions.set(companionId, companion)
          markLoaded()
        } else {
          companion.dispose()
          failed++
        }
        renderer.domElement.dataset.companions = [...companions.keys()].join(',')
      } else if (CHARACTER_IDS.has(id as CharacterId)) {
        const characterId = id as CharacterId
        let rig: CharacterRig
        try {
          rig = await loadRiggedCharacter(characterId, `${base}room/${id}.glb`)
        } catch (error) {
          console.warn(`[room] Keeping procedural fallback for ${id}`, error)
          if (!placeholderRigs.has(characterId)) {
            const fallback = createCharacter(characterId)
            const placed = placeModel(characterId, fallback.object)
            placeholderRigs.set(characterId, {
              rig: fallback,
              pivot: placed?.object ?? fallback.object
            })
          }
          return
        }
        if (disposed) {
          rig.dispose()
          return
        }
        if (placeModel(id, rig.object)) {
          const placeholder = placeholderRigs.get(characterId)
          if (placeholder) {
            scene.remove(placeholder.pivot)
            placeholder.rig.dispose()
            placeholderRigs.delete(characterId)
            renderer.domElement.dataset.placeholders = [...placeholderRigs.keys()].join(',')
          }
          characters.set(characterId, rig)
          markLoaded()
          renderer.domElement.dataset.characterRigs = [...characters.keys()].join(',')
          renderer.shadowMap.needsUpdate = true
        } else {
          rig.dispose()
          failed++
        }
      } else {
        const gltf = await loader.loadAsync(`${base}room/${id}.glb`)
        if (disposed) {
          disposeObject(gltf.scene)
          return
        }
        if (!placeModel(id, gltf.scene)) {
          failed++
          disposeObject(gltf.scene)
        } else {
          markLoaded()
          renderer.shadowMap.needsUpdate = true
        }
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
    if (hovered?.id === 'tree') triggerPetals(5)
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
  const pendingSit = new Set<CharacterId>()
  const navPaths = new Map<CharacterId, NavPoint[]>()
  const advanceNavPath = (id: CharacterId) => {
    const path = navPaths.get(id)
    if (!path?.length) {
      navPaths.delete(id)
      return
    }
    const next = path.shift()
    const rig = getCharacterRig(id)
    const pivot = objects.get(id)?.object
    if (!next || !rig) {
      navPaths.delete(id)
      return
    }
    characterMotion.set(id, true)
    rig.walkTo(next.x - (pivot?.position.x ?? 0), next.z - (pivot?.position.z ?? 0))
  }
  const walkCharacterTo = (id: CharacterId, x: number, z: number) => {
    const rig = getCharacterRig(id)
    const pivot = objects.get(id)?.object
    if (!rig || !pivot) return
    if (rig.isSitting()) {
      rig.stand()
      characterMotion.set(id, true)
      syncPropControls()
    }
    const startPoint = new THREE.Vector3()
    rig.object.getWorldPosition(startPoint)
    const path = findRoomPath({ x: startPoint.x, z: startPoint.z }, { x, z }, NAV_OBSTACLES)
    navPaths.set(id, path.slice(1))
    advanceNavPath(id)
    invalidate()
  }
  const toggleAlarm = () => {
    alarmActive = !alarmActive
    roomProps.setAlarm(alarmActive)
    if (alarmActive) {
      reactCharacter('boy', 'laugh')
      reactCompanion('cat', 'pet')
      showSpeech('mai', lang === 'en' ? 'That bell is very energetic.' : '那个铃铛也太有精神了。')
    }
    syncPropControls()
    invalidate()
  }
  const toggleRadio = () => {
    radioActive = !radioActive
    roomProps.setRadio(radioActive)
    if (radioActive) {
      reactCharacter('new-boy', 'look')
      reactCharacter('girl', 'look')
      reactCompanion('robot', 'dance')
      showSpeech('new-boy', lang === 'en' ? 'Now this is a proper soundtrack.' : '这才像样嘛。')
    }
    syncPropControls()
    invalidate()
  }
  const sitOnBeanbag = () => {
    const rig = getCharacterRig('girl')
    if (!rig) return
    if (rig.isSitting()) {
      rig.stand()
      characterMotion.set('girl', true)
    } else {
      pendingSit.add('girl')
      walkCharacterTo('girl', 3.7, 2.5)
    }
    syncPropControls()
    invalidate()
  }
  const talkTogether = () => {
    for (const id of ['boy', 'mai', 'girl', 'new-boy'] as const) {
      const rig = getCharacterRig(id)
      if (!rig) continue
      characterMotion.set(id, true)
      rig.talk()
    }
    showSpeech(
      'boy',
      lang === 'en' ? 'The petals finally stay in frame.' : '花瓣终于留在画面里了。'
    )
    const timer = window.setTimeout(() => {
      showSpeech('mai', lang === 'en' ? 'And the room feels alive.' : '房间也像活过来了。')
    }, 1100)
    actionTimers.add(timer)
    const girlTimer = window.setTimeout(() => {
      showSpeech('girl', lang === 'en' ? 'I found a quiet corner.' : '我找到一个安静的角落。')
    }, 2100)
    actionTimers.add(girlTimer)
    const boyTimer = window.setTimeout(() => {
      showSpeech('new-boy', lang === 'en' ? 'Can I read the whiteboard?' : '我可以看看小白板吗？')
    }, 3100)
    actionTimers.add(boyTimer)
    invalidate()
  }
  const reactCharacter = (id: CharacterId, action: 'run' | 'dance' | 'laugh' | 'look') => {
    const rig = getCharacterRig(id)
    if (!rig) return
    characterMotion.set(id, true)
    rig.react(action)
    const lines: Record<typeof action, [string, string]> = {
      run: ['Race you to the window!', '比比谁先到窗边！'],
      dance: ['This rhythm is not bad.', '这节奏还不错。'],
      laugh: ['Okay, that got me.', '好吧，我笑了。'],
      look: ['What changed over here?', '这边有什么变化？']
    }
    const line = lines[action]
    showSpeech(id, lang === 'en' ? line[0] : line[1])
    invalidate()
  }
  const reactCompanion = (id: CompanionId, action: 'wave' | 'dance' | 'walk' | 'pet') => {
    const companion = companions.get(id)
    if (!companion) return
    companion.react(action)
    const lines: Record<CompanionId, Record<typeof action, [string, string]>> = {
      robot: {
        wave: ['Systems online. Hello!', '系统上线。你好！'],
        dance: ['Dance protocol engaged.', '舞蹈协议启动。'],
        walk: ['Patrol mode.', '巡逻模式。'],
        pet: ['Affection module unavailable.', '亲和模块暂不可用。']
      },
      cat: {
        wave: ['Meow.', '喵。'],
        dance: ['The cat declines.', '猫选择拒绝。'],
        walk: ['Stretch mode.', '伸个懒腰。'],
        pet: ['Purr...', '呼噜……']
      },
      lora: {
        wave: ['Hi, come sit by the desk!', '嗨，来桌边坐坐！'],
        dance: ['Lora twirls once.', 'Lora 转了个圈。'],
        walk: ['Lora steps closer.', 'Lora 往前走了两步。'],
        pet: ['Lora smiles back.', 'Lora 笑着回应。']
      },
      mochi: {
        wave: ['Woof!', '汪！'],
        dance: ['Mochi spins on the spot.', 'Mochi 原地转了个圈。'],
        walk: ['Mochi pads forward.', 'Mochi 小跑两步。'],
        pet: ['Mochi leans into the pat.', 'Mochi 凑过来蹭了蹭。']
      }
    }
    const line = lines[id][action]
    showSpeech(id, lang === 'en' ? line[0] : line[1])
    invalidate()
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
    if (CHARACTER_IDS.has(object.id as CharacterId)) {
      const characterId = object.id as CharacterId
      characterMotion.set(characterId, true)
      getCharacterRig(characterId)?.wave()
      const greetings: Record<CharacterId, [string, string]> = {
        boy: ['Hey, welcome to my desk.', '嗨，欢迎来我的书桌。'],
        mai: ['Make yourself at home.', '把这里当成自己家吧。'],
        girl: ['I like the light by the window.', '我喜欢窗边的光。'],
        'new-boy': ['Where should I put my notes?', '我的笔记放哪里比较好？']
      }
      const greeting = greetings[characterId]
      showSpeech(characterId, lang === 'en' ? greeting[0] : greeting[1])
    }
    if (object.id === 'books') cycleBook()
    if (object.id === 'alarm') toggleAlarm()
    if (object.id === 'radio') toggleRadio()
    if (object.id === 'beanbag') sitOnBeanbag()
    if (object.id === 'whiteboard') {
      roomProps.cycleNote()
      for (const id of ['boy', 'mai', 'girl', 'new-boy'] as const) reactCharacter(id, 'look')
      syncPropControls()
      invalidate()
    }
    if (object.id === 'robot') reactCompanion('robot', 'wave')
    if (object.id === 'cat') reactCompanion('cat', 'pet')
    if (object.id === 'lora') reactCompanion('lora', 'wave')
    if (object.id === 'mochi') reactCompanion('mochi', 'pet')
    if (object.id === 'tree') {
      triggerPetals(7)
      reactCharacter('girl', 'look')
    }
    invalidate(false)
  }
  const onPointerCancel = () => {
    pointerId = null
  }

  const showDetail = (id: FocusId | null) => {
    syncPropControls()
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
      id === 'desk'
        ? DESK_TARGET.clone()
        : id === 'lora'
          ? LORA_TARGET.clone()
          : (object?.bounds.getCenter(new THREE.Vector3()) ?? new THREE.Vector3(2.7, 1.35, 0.2))
    if (object) target.y = Math.max(0.8, target.y)
    const direction =
      id === 'lora' || id === 'mochi'
        ? LORA_DIRECTION.clone()
        : camera.position.clone().sub(controls.target).normalize()
    const position = target
      .clone()
      .add(direction.multiplyScalar(HOME_POSITION.distanceTo(HOME_TARGET)))
    const zoom =
      CHARACTER_IDS.has(id as CharacterId)
        ? 1.9
        : id === 'desk'
          ? 2.6
          : id === 'lora'
            ? 1.9
            : id === 'mochi'
              ? 2.6
              : 1.55
    animation = { position, target, zoom, snap: reducedMotion.matches }
    if (selected && selected !== object) setHighlight(selected, false)
    selected = object ?? null
    if (selected) setHighlight(selected, true)
    keyboardIndex = FOCUS_IDS.indexOf(id)
    showDetail(id)
    useActivePixelRatio()
    invalidate()
  }

  const reset = () => {
    if (
      document.activeElement instanceof HTMLElement &&
      document.activeElement.closest('[data-detail]')
    ) {
      renderer.domElement.focus({ preventScroll: true })
    }
    showDetail(null)
    activeBookIndex = -1
    showBookTitle()
    keyboardIndex = -1
    if (hovered && hovered !== selected) setHighlight(hovered, false)
    hovered = null
    if (selected) setHighlight(selected, false)
    selected = null
    delete renderer.domElement.dataset.focus
    renderer.domElement.setAttribute(
      'aria-label',
      `${lang === 'en' ? 'Interactive 3D room' : '互动三维房间'}. ${copy.keyboardHint}`
    )
    renderer.domElement.style.cursor = 'grab'
    animation = {
      position: HOME_POSITION.clone(),
      target: HOME_TARGET.clone(),
      zoom: 1,
      snap: reducedMotion.matches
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
    const button = (event.target as Element).closest<HTMLElement>('button[data-zoom]')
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
  const walkSteps: Record<CharacterId, number> = { boy: 0, mai: 0, girl: 0, 'new-boy': 0 }
  const walkTargets: Record<CharacterId, readonly (readonly [number, number])[]> = {
    boy: [
      [-1.5, 1.55],
      [-3.85, 1.7],
      [-2.7, 0.85]
    ],
    mai: [
      [1.35, 1.85],
      [3.85, 0.15],
      [2.15, -0.75]
    ],
    girl: [
      [0.15, 1.65],
      [1.8, 2.2],
      [-0.4, 2.35]
    ],
    'new-boy': [
      [-1.15, 2.15],
      [-2.2, 2.35],
      [0.2, 2.6]
    ]
  }
  const onCharacterAction = (event: Event) => {
    const button = (event.target as Element).closest<HTMLElement>('[data-character-action]')
    if (!button) return
    const id = button.dataset.characterId
    if (!CHARACTER_IDS.has(id as CharacterId)) return
    const characterId = id as CharacterId
    const rig = getCharacterRig(characterId)
    if (!rig) return
    if (button.dataset.characterAction === 'walk') {
      const targets = walkTargets[characterId]
      const [x, z] = targets[walkSteps[characterId] % targets.length]
      walkSteps[characterId] += 1
      pendingSit.delete(characterId)
      walkCharacterTo(characterId, x, z)
    } else {
      characterMotion.set(characterId, true)
      const action = button.dataset.characterAction
      if (action === 'jump') {
        rig.jump()
        showSpeech(characterId, lang === 'en' ? 'Hop!' : '跳一下！')
      } else if (action === 'sit') {
        if (rig.isSitting()) rig.stand()
        else rig.sit()
        syncPropControls()
      } else if (action === 'talk') {
        talkTogether()
      } else if (action === 'dance' || action === 'laugh' || action === 'look') {
        reactCharacter(characterId, action)
      } else {
        rig.wave()
        showSpeech(characterId, lang === 'en' ? 'Hello there!' : '你好呀！')
      }
    }
    invalidate()
  }
  const onCompanionAction = (event: Event) => {
    const button = (event.target as Element).closest<HTMLElement>('[data-companion-action]')
    if (!button) return
    const id = button.dataset.companionId
    const action = button.dataset.companionAction
    if (!COMPANION_IDS.has(id as CompanionId)) return
    if (action === 'wave' || action === 'dance' || action === 'walk' || action === 'pet') {
      reactCompanion(id as CompanionId, action)
    }
  }
  const onPropAction = (event: Event) => {
    const button = (event.target as Element).closest<HTMLElement>('[data-prop-action]')
    if (!button) return
    const id = button.dataset.propId
    if (id === 'alarm') toggleAlarm()
    if (id === 'radio') toggleRadio()
    if (id === 'beanbag') sitOnBeanbag()
    if (id === 'whiteboard') {
      roomProps.cycleNote()
      for (const characterId of ['boy', 'mai', 'girl', 'new-boy'] as const) {
        reactCharacter(characterId, 'look')
      }
      syncPropControls()
      invalidate()
    }
    if (id === 'tree') {
      triggerPetals(7)
      reactCharacter('girl', 'look')
    }
  }
  const ambientButton = root.querySelector<HTMLButtonElement>('[data-ambient]')
  let ambientEnabled = !reducedMotion.matches
  let ambientTimer = 0
  let ambientTurn = 0
  const syncAmbient = () => {
    ambientButton?.setAttribute('aria-pressed', String(ambientEnabled))
    renderer.domElement.dataset.ambient = ambientEnabled ? 'on' : 'off'
  }
  const runAmbient = () => {
    if (!ambientEnabled || !visible || reducedMotion.matches) return
    const id = ['boy', 'mai', 'girl', 'new-boy'][ambientTurn % 4] as CharacterId
    ambientTurn += 1
    characterMotion.set(id, true)
    if (ambientTurn % 3 === 0) {
      getCharacterRig(id)?.jump()
      showSpeech(id, lang === 'en' ? 'A little stretch.' : '伸个懒腰。')
    } else {
      getCharacterRig(id)?.talk()
      const lines: Record<CharacterId, [string, string]> = {
        boy: ['Want to see what I am building?', '想看看我正在做什么吗？'],
        mai: ['The room is quiet today.', '今天房间挺安静的。'],
        girl: ['The window light is perfect.', '窗边的光刚刚好。'],
        'new-boy': ['I found a new note to read.', '我发现一条新笔记。']
      }
      const line = lines[id]
      showSpeech(id, lang === 'en' ? line[0] : line[1])
    }
    invalidate()
  }
  const onAmbientToggle = () => {
    ambientEnabled = !ambientEnabled
    syncAmbient()
    if (ambientEnabled) runAmbient()
  }
  syncAmbient()
  ambientTimer = window.setInterval(runAmbient, 12500)
  ambientButton?.addEventListener('click', onAmbientToggle)
  const onBookAction = (event: Event) => {
    const button = (event.target as Element).closest<HTMLElement>('[data-book-action]')
    if (!button) return
    cycleBook(button.dataset.bookAction === 'previous' ? -1 : 1)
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
    const viewHeight = Math.max(7.4, 13.2 / aspect)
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
  const onContextLost = (event: Event) => {
    event.preventDefault()
    visible = false
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    renderer.domElement.dispatchEvent(new CustomEvent('roomcontextlost', { bubbles: true }))
  }
  document.addEventListener('visibilitychange', onVisibility)
  reducedMotion.addEventListener('change', onMotionChange)
  renderer.domElement.addEventListener('webglcontextlost', onContextLost)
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
  root.addEventListener('click', onCharacterAction)
  root.addEventListener('click', onCompanionAction)
  root.addEventListener('click', onBookAction)
  root.addEventListener('click', onPropAction)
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
      if (animation.snap) {
        camera.position.copy(animation.position)
        controls.target.copy(animation.target)
        camera.zoom = animation.zoom
        camera.updateProjectionMatrix()
        animation = null
      }
    }
    if (animation) {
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
    const delta = elapsed / 1000
    for (const { rig } of placeholderRigs.values()) {
      if (rig.update(delta, now / 1000, reducedMotion.matches)) active = true
    }
    for (const [id, { rig }] of placeholderRigs) {
      if (!rig.isWalking()) advanceNavPath(id)
    }
    for (const companion of companions.values()) {
      if (companion.update(delta, now / 1000, reducedMotion.matches)) {
        companionFrames += 1
        active = true
      }
    }
    for (const [id, rig] of characters) {
      if (!characterMotion.get(id) && selected?.id !== id && hovered?.id !== id) continue
      const wasMoving = Boolean(characterMotion.get(id))
      const moving = rig.update(delta, now / 1000, reducedMotion.matches)
      const object = objects.get(id)
      object?.bounds.setFromObject(object.object)
      if (wasMoving || moving) {
        active = true
        renderer.shadowMap.needsUpdate = true
      }
      characterMotion.set(id, moving)
      if (!rig.isWalking()) advanceNavPath(id)
    }
    for (const id of pendingSit) {
      const rig = getCharacterRig(id)
      if (!rig || rig.isWalking()) continue
      rig.sit()
      characterMotion.set(id, true)
      pendingSit.delete(id)
      syncPropControls()
    }
    const motion = [...characters]
      .filter(([id]) => characterMotion.get(id))
      .map(([id]) => id)
      .join(',')
    if (motion !== lastMotion) {
      renderer.domElement.dataset.motion = motion || 'idle'
      lastMotion = motion
    }
    if (now - lastPositionTelemetry > 250) {
      lastPositionTelemetry = now
      renderer.domElement.dataset.companionFrames = String(companionFrames)
      renderer.domElement.dataset.navPaths = String(navPaths.size)
      renderer.domElement.dataset.characterPositions = [
        ...new Set([...placeholderRigs.keys(), ...characters.keys()])
      ]
        .map((id) => {
          const rig = getCharacterRig(id)
          if (!rig) return ''
          rig.object.getWorldPosition(speechPoint)
          return `${id}:${speechPoint.x.toFixed(2)},${speechPoint.z.toFixed(2)}`
        })
        .filter(Boolean)
        .join(';')
      renderer.domElement.dataset.characterPose = [...characters]
        .map(([id, rig]) => `${id}:${rig.isSitting() ? 'sitting' : 'standing'}`)
        .join(',')
      renderer.domElement.dataset.alarm = alarmActive ? 'on' : 'off'
      renderer.domElement.dataset.radio = radioActive ? 'on' : 'off'
      renderer.domElement.dataset.petals = petals.object.visible ? 'active' : 'idle'
    }
    let booksActive = false
    bookMeshes.forEach((book, index) => {
      const baseZ = Number(book.userData.baseZ)
      const targetZ = baseZ + (index === activeBookIndex ? 0.24 : 0)
      if (Math.abs(book.position.z - targetZ) < 0.001) return
      book.position.z = reducedMotion.matches
        ? targetZ
        : THREE.MathUtils.lerp(book.position.z, targetZ, 0.16)
      booksActive = true
    })
    if (booksActive) {
      active = true
      renderer.shadowMap.needsUpdate = true
    }
    if (petals.update(delta, reducedMotion.matches)) active = true
    if (roomProps.update(delta, now / 1000, reducedMotion.matches)) {
      active = true
      renderer.shadowMap.needsUpdate = true
    }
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
      updateBubbles()
      renderer.render(scene, camera)
      if (now - lastRenderTelemetry > 250) {
        lastRenderTelemetry = now
        renderer.domElement.dataset.drawCalls = String(renderer.info.render.calls)
        renderer.domElement.dataset.loaded = String(loaded)
        renderer.domElement.dataset.calls = String(renderer.info.render.calls)
        renderer.domElement.dataset.triangles = String(renderer.info.render.triangles)
        renderer.domElement.dataset.cameraZoom = camera.zoom.toFixed(3)
        renderer.domElement.dataset.cameraPosition = camera.position
          .toArray()
          .map((value) => value.toFixed(3))
          .join(',')
        renderer.domElement.dataset.cameraTarget = controls.target
          .toArray()
          .map((value) => value.toFixed(3))
          .join(',')
        renderer.domElement.dataset.animating = String(active || settling)
      }
      needsRender = false
    }
    rendering = false
    if (active || settling) frame = requestAnimationFrame(render)
  }

  for (const id of LOAD_ORDER) void loadModel(id)
  await coreReady
  renderer.shadowMap.needsUpdate = true
  triggerPetals(6)
  status()
  invalidate()

  return () => {
    disposed = true
    visible = false
    cancelAnimationFrame(frame)
    resizeObserver.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
    reducedMotion.removeEventListener('change', onMotionChange)
    renderer.domElement.removeEventListener('webglcontextlost', onContextLost)
    renderer.domElement.removeEventListener('pointermove', onPointerMove)
    renderer.domElement.removeEventListener('pointerleave', onPointerLeave)
    renderer.domElement.removeEventListener('pointerdown', onPointerDown)
    renderer.domElement.removeEventListener('pointerup', onPointerUp)
    renderer.domElement.removeEventListener('pointercancel', onPointerCancel)
    renderer.domElement.removeEventListener('keydown', onCanvasKeydown)
    renderer.domElement.removeEventListener('wheel', onWheel)
    root.removeEventListener('click', onReset)
    root.removeEventListener('click', onZoom)
    root.removeEventListener('click', onCharacterAction)
    root.removeEventListener('click', onCompanionAction)
    root.removeEventListener('click', onBookAction)
    root.removeEventListener('click', onPropAction)
    ambientButton?.removeEventListener('click', onAmbientToggle)
    lighting.removeEventListener('click', toggleLighting)
    controls.removeEventListener('change', onControlChange)
    controls.dispose()
    window.clearInterval(ambientTimer)
    for (const timer of bubbleTimers.values()) window.clearTimeout(timer)
    for (const timer of actionTimers) window.clearTimeout(timer)
    bubbleTimers.clear()
    actionTimers.clear()
    disposeObject(scene)
    roomProps.dispose()
    for (const { rig, pivot } of placeholderRigs.values()) {
      scene.remove(pivot)
      rig.dispose()
    }
    placeholderRigs.clear()
    companions.forEach((companion) => companion.dispose())
    characters.forEach((rig) => rig.dispose())
    petals.dispose()
    environment?.dispose()
    sun.shadow.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    renderer.domElement.remove()
  }
}
