import * as THREE from 'three'

import {
  PHASE2_MODEL,
  createPhase2Stage,
  fitPhase2Model,
  loadPhase2Model,
} from './phase2-common'

export type ObjectArtifactKind = 'glassbox' | 'trustops'

export interface ObjectArtifactHandle {
  setHovered: (hovered: boolean) => void
  dispose: () => void
}

export function mountObjectArtifact(
  container: HTMLElement,
  options: { kind: ObjectArtifactKind; lowPower?: boolean }
): ObjectArtifactHandle | null {
  const stageOrNull = createPhase2Stage(container, { lowPower: options.lowPower })
  if (!stageOrNull || !stageOrNull.ensureSize()) {
    stageOrNull?.teardown()
    return null
  }
  const stage = stageOrNull
  const { scene, camera, renderer, materials, lowPower } = stage
  camera.position.set(2.3, 2.1, 3.3)
  camera.lookAt(0, 0.72, 0)

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.16 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.01
  floor.receiveShadow = true
  scene.add(floor)

  const rig = new THREE.Group()
  scene.add(rig)
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.5), materials.vermilion)
  base.position.y = 0.04
  base.castShadow = true
  base.receiveShadow = true
  rig.add(base)

  const objectMaterial = options.kind === 'glassbox' ? materials.glass : materials.ink
  const accentMaterial = options.kind === 'glassbox' ? materials.ink : materials.vermilion
  let disposed = false
  let active = !document.hidden
  let contextLost = false
  let hovered = false
  let frame = 0
  let currentYaw = 0.35

  const render = () => renderer.render(scene, camera)
  const cancelFrame = () => { if (frame) cancelAnimationFrame(frame); frame = 0 }
  const schedule = () => {
    if (frame || disposed || !active || contextLost || !stage.resized) return
    frame = requestAnimationFrame(animate)
  }
  function animate() {
    frame = 0
    if (disposed || !active || contextLost || !stage.resized) return
    const targetYaw = hovered ? 0.72 : 0.35
    currentYaw += (targetYaw - currentYaw) * 0.12
    rig.rotation.y = currentYaw
    render()
    if (Math.abs(targetYaw - currentYaw) > 0.004) schedule()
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

  const url = options.kind === 'glassbox' ? PHASE2_MODEL.glassbox : PHASE2_MODEL.trustopsStamp
  void loadPhase2Model(url, objectMaterial).then((model) => {
    if (disposed) return
    const fitted = fitPhase2Model(model, 1.15)
    fitted.position.y = 0.08
    rig.add(fitted)
    if (options.kind === 'glassbox') {
      const inkFrame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.16, 1.06), accentMaterial)
      inkFrame.position.y = 0.66
      inkFrame.material = new THREE.MeshStandardMaterial({
        color: '#2b2620',
        roughness: 0.72,
        flatShading: true,
        wireframe: true
      })
      rig.add(inkFrame)
    } else {
      const vermilionBand = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 0.92), accentMaterial)
      vermilionBand.position.y = 0.14
      vermilionBand.castShadow = true
      rig.add(vermilionBand)
    }
    container.dataset.objectArtifactReady = 'true'
    render()
  }).catch(() => {
    if (!disposed) container.dataset.objectArtifactReady = 'error'
  })

  void lowPower
  void materials
  return {
    setHovered(next: boolean) {
      hovered = next
      schedule()
    },
    dispose() {
      if (disposed) return
      disposed = true
      cancelFrame()
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      stage.teardown()
    }
  }
}
