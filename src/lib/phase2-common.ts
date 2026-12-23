import * as THREE from 'three'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const BASE = `${import.meta.env.BASE_URL.replace(/\/$/, '')}/room/phase2`
const DRACO_PATH = `${import.meta.env.BASE_URL.replace(/\/$/, '')}/draco/`

const dracoLoader = new DRACOLoader()
dracoLoader.setDecoderPath(DRACO_PATH)

const loader = new GLTFLoader()
loader.setMeshoptDecoder(MeshoptDecoder)
loader.setDRACOLoader(dracoLoader)

export const PHASE2_MODEL = {
  vinylBase: `${BASE}/lora-vinyl-base.glb`,
  vinylDisc: `${BASE}/lora-vinyl-disc.glb`,
  vinylTonearm: `${BASE}/lora-vinyl-tonearm.glb`,
  vinylCrate: `${BASE}/lora-vinyl-crate.glb`,
  animeCard: `${BASE}/lora-anime-card.glb`,
  xianTower: `${BASE}/lora-map-xian-tower.glb`,
  kagoshimaTorii: `${BASE}/lora-map-kagoshima-torii.glb`,
  glassbox: `${BASE}/lora-glassbox.glb`,
  trustopsStamp: `${BASE}/lora-trustops-stamp.glb`,
  bookshelf: `${BASE}/lora-bookshelf.glb`,
  bookSpine: `${BASE}/lora-book-spine.glb`,
  mochiHead: `${BASE}/lora-mochi-head.glb`,
  mochiAwake: `${BASE}/lora-mochi-body-awake.glb`,
  mochiSleep: `${BASE}/lora-mochi-body-sleep.glb`
} as const

export type Phase2ModelUrl = (typeof PHASE2_MODEL)[keyof typeof PHASE2_MODEL]

/** Load one compressed Tripo GLB, keeping its authored textures unless a flat material is given. */
export async function loadPhase2Model(
  url: Phase2ModelUrl,
  material?: THREE.Material
): Promise<THREE.Group> {
  const gltf = await loader.loadAsync(url)
  const root = gltf.scene
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (material) child.material = material
      child.castShadow = true
      child.receiveShadow = true
    }
  })
  return root
}

/** Center the model horizontally and place its base on y = 0, then scale to targetHeight. */
export function fitPhase2Model(
  root: THREE.Object3D,
  targetHeight: number,
  flatAxis?: 'x' | 'y' | 'z'
): THREE.Group {
  root.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(root)
  const size = bounds.getSize(new THREE.Vector3())
  const center = bounds.getCenter(new THREE.Vector3())
  const wrapper = new THREE.Group()
  root.position.set(-center.x, -bounds.min.y, -center.z)
  if (flatAxis) {
    const scale = new THREE.Vector3(1, 1, 1)
    scale[flatAxis] = 0.14
    root.scale.set(scale.x, scale.y, scale.z)
    root.position[flatAxis] = 0
  }
  wrapper.add(root)
  const scaled = flatAxis ? new THREE.Box3().setFromObject(wrapper).getSize(new THREE.Vector3()) : size
  const ratio = scaled.y > 0 ? targetHeight / scaled.y : 1
  wrapper.scale.setScalar(ratio)
  return wrapper
}

export interface Phase2Materials {
  cream: THREE.MeshStandardMaterial
  paper: THREE.MeshStandardMaterial
  ink: THREE.MeshStandardMaterial
  vermilion: THREE.MeshStandardMaterial
  landmarkStone: THREE.MeshStandardMaterial
  landmarkVermilion: THREE.MeshStandardMaterial
  glass: THREE.MeshPhysicalMaterial
}

export function createPhase2Materials(): Phase2Materials {
  const standard = (color: string, roughness = 0.78, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true })
  return {
    cream: standard('#e9e2d2'),
    paper: standard('#f7efdd'),
    ink: standard('#2b2620', 0.72),
    vermilion: standard('#c73e2e', 0.62),
    // Landmark surfaces stay warm and high-roughness so silhouette details read
    // under ambient light in both light and dark themes.
    landmarkStone: standard('#baa992', 0.94),
    landmarkVermilion: standard('#d35036', 0.78),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#f0e7d6',
      roughness: 0.12,
      metalness: 0,
      transparent: true,
      opacity: 0.34,
      transmission: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
      flatShading: true
    })
  }
}

export interface Phase2StageOptions {
  lowPower?: boolean
  reducedMotion?: boolean
  alpha?: boolean
  background?: string
}

export interface Phase2Stage {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  keyLight: THREE.DirectionalLight
  materials: Phase2Materials
  lowPower: boolean
  resized: boolean
  ensureSize(): boolean
  teardown(): void
}

/** Shared renderer, lighting, shadow and observer-ready teardown for phase-2 scenes. */
export function createPhase2Stage(
  container: HTMLElement,
  options: Phase2StageOptions = {}
): Phase2Stage | null {
  const lowPower = Boolean(options.lowPower)
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !lowPower,
      alpha: options.alpha ?? true,
      powerPreference: lowPower ? 'low-power' : 'high-performance'
    })
  } catch {
    return null
  }
  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const software = /swiftshader|llvmpipe|softpipe|software|lavapipe/i.test(
    debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : ''
  )
  const coarse = window.matchMedia('(pointer: coarse)').matches
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, software || lowPower ? 1 : coarse ? 1.5 : 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = !lowPower
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  if (options.background) renderer.setClearColor(options.background, 1)
  else renderer.setClearColor(0x000000, 0)

  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')
  canvas.setAttribute('role', 'presentation')
  canvas.style.display = 'block'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  container.appendChild(canvas)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100)
  scene.add(new THREE.HemisphereLight(0xfff5e6, 0x9c876b, 0.95))
  const keyLight = new THREE.DirectionalLight(0xffe6c4, 2.2)
  keyLight.position.set(-3.4, 5.6, 4.2)
  keyLight.castShadow = !lowPower
  keyLight.shadow.mapSize.set(1024, 1024)
  keyLight.shadow.camera.left = -6
  keyLight.shadow.camera.right = 6
  keyLight.shadow.camera.top = 6
  keyLight.shadow.camera.bottom = -6
  keyLight.shadow.bias = -0.0006
  const fillLight = new THREE.DirectionalLight(0xd8e4ff, 0.55)
  fillLight.position.set(3.6, 2.4, -2.4)
  scene.add(keyLight, fillLight)

  const materials = createPhase2Materials()
  let resized = false

  const ensureSize = (): boolean => {
    const width = container.clientWidth
    const height = container.clientHeight
    if (width <= 0 || height <= 0) return false
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    resized = true
    return true
  }

  const teardown = (): void => {
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose()
        const list = Array.isArray(object.material) ? object.material : [object.material]
        for (const material of list) material.dispose()
      }
    })
    keyLight.shadow.dispose()
    Object.values(materials).forEach((material) => material.dispose())
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }

  return { renderer, scene, camera, keyLight, materials, lowPower, get resized() { return resized }, ensureSize, teardown }
}

/** Dispose a single object subtree, leaving shared stage materials alone. */
export function disposePhase2Object(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) object.geometry.dispose()
  })
  root.removeFromParent()
}
