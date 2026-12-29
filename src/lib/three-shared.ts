import * as THREE from 'three'

export const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|lavapipe/i

export interface RendererProfile {
  software: boolean
  lowPower: boolean
  available: boolean
}

export function detectRendererProfile(): RendererProfile {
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

export interface WebGLRendererStage {
  renderer: THREE.WebGLRenderer
  software: boolean
}

/**
 * Creates the transparent ACES renderer every 3D surface shares, including the
 * software-rasterizer check. Callers own exposure, shadow, camera and cleanup policy.
 */
export function createWebGLRenderer(profile?: RendererProfile): WebGLRendererStage | null {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !profile?.lowPower,
      alpha: true,
      powerPreference: profile?.lowPower ? 'low-power' : 'high-performance'
    })
  } catch {
    return null
  }

  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const rendererName = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : ''
  const software = profile?.software || SOFTWARE_RENDERER.test(rendererName)
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  return { renderer, software }
}

export function disposeSceneResources(root: THREE.Object3D): void {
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

export function makeRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
