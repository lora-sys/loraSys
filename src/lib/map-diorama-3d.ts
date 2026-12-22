import * as THREE from 'three'

import {
  PHASE2_MODEL,
  createPhase2Stage,
  disposePhase2Object,
  fitPhase2Model,
  loadPhase2Model,
} from './phase2-common'

export interface MapDiorama3DHandle {
  setCity: (city: 'xian' | 'kagoshima') => void
  dispose: () => void
}

const CAMERA_HOME = new THREE.Vector3(2.4, 2.6, 3.8)
const TARGET_HOME = new THREE.Vector3(0, 0.85, 0)
const CAMERA_SHIFT_XIAN = new THREE.Vector3(-0.4, 0, 0)
const CAMERA_SHIFT_KAGOSHIMA = new THREE.Vector3(0.4, -0.08, -0.2)

export function mountMapDiorama3D(
  container: HTMLElement,
  options: { city: 'xian' | 'kagoshima'; label: (zh: string, en: string) => string }
): MapDiorama3DHandle | null {
  const stageOrNull = createPhase2Stage(container, { lowPower: false })
  if (!stageOrNull || !stageOrNull.ensureSize()) {
    stageOrNull?.teardown()
    return null
  }
  const stage = stageOrNull
  const { scene, camera, renderer, materials } = stage
  // Match the shared phase-2 stage exposure so the Xi'an tower keeps its carved
  // detail and cream/vermilion separation instead of blowing out in light mode.
  renderer.toneMappingExposure = 1.05
  scene.add(new THREE.AmbientLight(0xfff6e8, 0.55))
  scene.add(new THREE.HemisphereLight(0xfff8ee, 0xbda98c, 0.62))
  const landmarkKey = new THREE.DirectionalLight(0xfff0dc, 0.95)
  landmarkKey.position.set(2.5, 4.5, 5)
  scene.add(landmarkKey)
  camera.position.copy(CAMERA_HOME)
  camera.lookAt(TARGET_HOME)

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.2 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.01
  floor.receiveShadow = true
  scene.add(floor)

  const rig = new THREE.Group()
  scene.add(rig)
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 2.4), materials.cream)
  base.position.y = 0.11
  base.castShadow = true
  base.receiveShadow = true
  rig.add(base)
  const rim = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.06, 2.48), materials.vermilion)
  rim.position.y = 0.04
  rim.receiveShadow = true
  rig.add(rim)

  let disposed = false
  let active = !document.hidden
  let contextLost = false
  let frame = 0
  let currentCity: 'xian' | 'kagoshima' = options.city
  let moveStart = -1
  let fromCamera = CAMERA_HOME.clone()
  let toCamera = CAMERA_HOME.clone()
  let fromTarget = TARGET_HOME.clone()
  let landmark: THREE.Group | null = null
  const models = new Map<string, THREE.Group>()
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  const render = () => renderer.render(scene, camera)
  const cancelFrame = () => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    moveStart = -1
  }
  const schedule = () => {
    if (frame || disposed || !active || contextLost || !stage.resized) return
    frame = requestAnimationFrame(animate)
  }
  function animate(now: number) {
    frame = 0
    if (disposed || !active || contextLost || !stage.resized) return
    if (moveStart >= 0) {
      const progress = Math.min(1, (now - moveStart) / 360)
      const eased = 1 - Math.pow(1 - progress, 3)
      camera.position.lerpVectors(fromCamera, toCamera, eased)
      const target = fromTarget.clone().lerp(TARGET_HOME, eased)
      camera.lookAt(target)
      if (progress >= 1) moveStart = -1
    }
    render()
    if (moveStart >= 0) schedule()
  }

  const applyCity = (city: 'xian' | 'kagoshima', animateMove: boolean) => {
    if (disposed || city === currentCity && landmark) return
    const next = models.get(city)
    if (!next) return
    currentCity = city
    if (landmark) disposePhase2Object(landmark)
    landmark = next.clone(true)
    landmark.position.set(0, 0.22, 0)
    rig.add(landmark)
    if (!reducedMotion.matches && animateMove) {
      fromCamera = camera.position.clone()
      toCamera = CAMERA_HOME.clone().add(city === 'xian' ? CAMERA_SHIFT_XIAN : CAMERA_SHIFT_KAGOSHIMA)
      fromTarget = TARGET_HOME.clone()
      moveStart = performance.now()
      schedule()
    } else {
      camera.position.copy(CAMERA_HOME)
      camera.lookAt(TARGET_HOME)
      render()
    }
    container.dataset.dioramaCity = city
  }

  const onVisibility = () => {
    active = !document.hidden
    if (active) { schedule(); render() } else cancelFrame()
  }
  const onContextLost = (event: Event) => {
    event.preventDefault()
    contextLost = true
    cancelFrame()
  }
  const onContextRestored = () => { contextLost = false; render() }
  const resizeObserver = new ResizeObserver(() => {
    if (!stage.ensureSize()) return
    const ratio = container.clientWidth / Math.max(1, container.clientHeight)
    camera.position.z = ratio < 0.8 ? 4.6 : 3.8
    camera.updateProjectionMatrix()
    render()
  })
  resizeObserver.observe(container)
  const intersectionObserver = new IntersectionObserver((entries) => {
    active = entries.some((entry) => entry.isIntersecting) && !document.hidden
    if (active) { schedule(); render() } else cancelFrame()
  }, { threshold: 0.05 })
  intersectionObserver.observe(container)
  const canvas = renderer.domElement
  canvas.addEventListener('webglcontextlost', onContextLost)
  canvas.addEventListener('webglcontextrestored', onContextRestored)
  document.addEventListener('visibilitychange', onVisibility)

  void Promise.all([
    loadPhase2Model(PHASE2_MODEL.xianTower, materials.landmarkStone).then((model) => {
      models.set('xian', fitPhase2Model(model, 1.85))
    }),
    loadPhase2Model(PHASE2_MODEL.kagoshimaTorii, materials.landmarkVermilion).then((model) => {
      models.set('kagoshima', fitPhase2Model(model, 1.75))
    })
  ]).then(() => {
    if (disposed) return
    applyCity(options.city, false)
    container.dataset.dioramaReady = 'true'
    render()
  }).catch(() => {
    if (!disposed) container.dataset.dioramaReady = 'error'
  })

  void materials
  void options.label
  return {
    setCity(city) { applyCity(city, true) },
    dispose() {
      if (disposed) return
      disposed = true
      cancelFrame()
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      models.forEach(disposePhase2Object)
      models.clear()
      stage.teardown()
    }
  }
}
