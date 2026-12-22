import * as THREE from 'three'

import {
  PHASE2_MODEL,
  createPhase2Stage,
  fitPhase2Model,
  loadPhase2Model,
} from './phase2-common'

export interface MochiAvatar3DHandle {
  turn: (active: boolean) => void
  dispose: () => void
}

/** Header Mochi identity: separate head mesh turns on hover/focus; reduced-motion skips the turn. */
export function mountMochiAvatar3D(
  container: HTMLElement,
  options: { reducedMotion?: boolean } = {}
): MochiAvatar3DHandle | null {
  const stageOrNull = createPhase2Stage(container, { lowPower: true })
  if (!stageOrNull || !stageOrNull.ensureSize()) {
    stageOrNull?.teardown()
    return null
  }
  const stage = stageOrNull
  const { scene, camera, renderer, materials } = stage
  camera.position.set(0, 0.25, 2.6)
  camera.lookAt(0, 0, 0)

  const body = new THREE.Group()
  const head = new THREE.Group()
  head.position.set(0, 0.1, 0)
  scene.add(body, head)

  let disposed = false
  let active = !document.hidden
  let contextLost = false
  let frame = 0
  let targetYaw = 0
  let yaw = 0
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  const render = () => renderer.render(scene, camera)
  const cancelFrame = () => { if (frame) cancelAnimationFrame(frame); frame = 0 }
  const schedule = () => {
    if (frame || disposed || !active || contextLost || !stage.resized) return
    frame = requestAnimationFrame(animate)
  }
  function animate() {
    frame = 0
    if (disposed || !active || contextLost || !stage.resized) return
    yaw += (targetYaw - yaw) * 0.18
    head.rotation.y = yaw
    render()
    if (Math.abs(targetYaw - yaw) > 0.004) schedule()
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

  void Promise.all([
    loadPhase2Model(PHASE2_MODEL.mochiAwake, materials.cream).then((model) => {
      const fitted = fitPhase2Model(model, 0.9)
      body.add(fitted)
    }),
    loadPhase2Model(PHASE2_MODEL.mochiHead, materials.cream).then((model) => {
      const fitted = fitPhase2Model(model, 0.42)
      head.add(fitted)
      head.visible = true
    })
  ]).then(() => {
    if (disposed) return
    container.dataset.mochiReady = 'true'
    render()
    schedule()
  }).catch(() => {
    if (!disposed) container.dataset.mochiReady = 'error'
  })

  void options
  return {
    turn(active: boolean) {
      targetYaw = reducedMotion.matches ? 0 : active ? 0.42 : 0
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
