import * as THREE from 'three'
import type { TravelPlace } from '@/data/travel-places'

import {
  PHASE2_MODEL,
  createPhase2Stage,
  disposePhase2Object,
  fitPhase2Model,
  loadPhase2Model,
} from './phase2-common'
import { createFrameLoop, createVisibilityGate } from './phase2/visibility'

type City = TravelPlace['id']

export interface MapDiorama3DHandle {
  setCity: (city: City) => void
  dispose: () => void
}

const CAMERA_HOME = new THREE.Vector3(2.4, 2.6, 3.8)
const TARGET_HOME = new THREE.Vector3(0, 0.85, 0)
const CAMERA_SHIFT_XIAN = new THREE.Vector3(-0.4, 0, 0)
const CAMERA_SHIFT_KAGOSHIMA = new THREE.Vector3(0.4, -0.08, -0.2)

export function mountMapDiorama3D(
  container: HTMLElement,
  initialCity: City
): MapDiorama3DHandle | null {
  const stage = createPhase2Stage(container)
  if (!stage) return null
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
  let contextLost = false
  let currentCity = initialCity
  let moveStart = -1
  const fromCamera = CAMERA_HOME.clone()
  const toCamera = CAMERA_HOME.clone()
  let landmark: THREE.Group | null = null
  const models = new Map<City, THREE.Group>()
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  const loop = createFrameLoop(
    () => gate.active && !contextLost && !!landmark,
    () => {
      renderer.render(scene, camera)
      if (container.dataset.dioramaCity !== currentCity) container.dataset.dioramaCity = currentCity
    },
    (now) => {
      if (moveStart < 0) return false
      const progress = Math.min(1, (now - moveStart) / 360)
      camera.position.lerpVectors(fromCamera, toCamera, 1 - (1 - progress) ** 3)
      camera.lookAt(TARGET_HOME)
      if (progress >= 1) moveStart = -1
      return progress < 1
    }
  )

  const showCity = (animateMove: boolean) => {
    const next = models.get(currentCity) ?? null
    if (next === landmark) return
    landmark?.removeFromParent()
    landmark = next
    moveStart = -1
    if (!landmark) {
      delete container.dataset.dioramaCity
      return
    }
    rig.add(landmark)
    if (!reducedMotion.matches && animateMove) {
      fromCamera.copy(camera.position)
      toCamera.copy(CAMERA_HOME).add(currentCity === 'xian' ? CAMERA_SHIFT_XIAN : CAMERA_SHIFT_KAGOSHIMA)
      moveStart = performance.now()
    } else {
      camera.position.copy(CAMERA_HOME)
      camera.lookAt(TARGET_HOME)
    }
    loop.schedule()
  }

  const gate = createVisibilityGate(container, {
    onActivate: loop.schedule,
    onDeactivate: loop.cancel,
    onResize: () => {
      if (!stage.ensureSize()) return
      const ratio = container.clientWidth / Math.max(1, container.clientHeight)
      camera.position.z = ratio < 0.8 ? 4.6 : 3.8
      camera.updateProjectionMatrix()
      loop.schedule()
    }
  })
  const onContextLost = (event: Event) => {
    event.preventDefault()
    contextLost = true
    loop.cancel()
    delete container.dataset.dioramaCity
  }
  const onContextRestored = () => {
    contextLost = false
    loop.schedule()
  }
  const canvas = renderer.domElement
  canvas.addEventListener('webglcontextlost', onContextLost)
  canvas.addEventListener('webglcontextrestored', onContextRestored)

  const loadCity = async (city: City) => {
    const xian = city === 'xian'
    const model = await loadPhase2Model(
      xian ? PHASE2_MODEL.xianTower : PHASE2_MODEL.kagoshimaTorii,
      xian ? materials.landmarkStone : materials.landmarkVermilion
    ).catch(() => null)
    if (!model) return
    if (disposed) return disposePhase2Object(model)
    const fitted = fitPhase2Model(model, xian ? 1.85 : 1.75)
    fitted.position.y = 0.22
    models.set(city, fitted)
    if (city === currentCity) showCity(false)
  }
  void loadCity('xian')
  void loadCity('kagoshima')

  return {
    setCity(city) {
      currentCity = city
      showCity(true)
    },
    dispose() {
      if (disposed) return
      disposed = true
      loop.cancel()
      delete container.dataset.dioramaCity
      gate.dispose()
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      models.forEach(disposePhase2Object)
      models.clear()
      stage.teardown()
    }
  }
}
