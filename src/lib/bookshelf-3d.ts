import * as THREE from 'three'

import {
  PHASE2_MODEL,
  createPhase2Stage,
  disposePhase2Object,
  fitPhase2Model,
  loadPhase2Model,
} from './phase2-common'
import { readMochiAwake, writeMochiAwake } from './mochi-state'

export interface Bookshelf3DHandle {
  setPulled: (pulled: boolean) => void
  wake: () => void
  dispose: () => void
}

const SPINE_COLORS = ['#2b2620', '#c73e2e', '#f7efdd', '#4f6759', '#8c6d53', '#3d4650']
const SHELF_WIDTH = 2.35

export function mountBookshelf3D(
  container: HTMLElement,
  options: { label: (zh: string, en: string) => string }
): Bookshelf3DHandle | null {
  const stageOrNull = createPhase2Stage(container, { lowPower: false })
  if (!stageOrNull || !stageOrNull.ensureSize()) {
    stageOrNull?.teardown()
    return null
  }
  const stage = stageOrNull
  const { scene, camera, renderer, materials } = stage
  camera.position.set(1.2, 1.1, 3.9)
  camera.lookAt(0, 0.85, 0)

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.ShadowMaterial({ opacity: 0.16 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.01
  floor.receiveShadow = true
  scene.add(floor)

  const rig = new THREE.Group()
  scene.add(rig)
  const spineMaterials = SPINE_COLORS.map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.72, flatShading: true })
  )
  const spineBodies: THREE.Group[] = []
  const pulledGroup = new THREE.Group()
  let pulled = false
  let pullProgress = 0
  let awake = readMochiAwake() === true
  let wakeProgress = 0
  let disposed = false
  let active = !document.hidden
  let contextLost = false
  let frame = 0
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  const sleepBody = new THREE.Group()
  const awakeBody = new THREE.Group()
  const head = new THREE.Group()
  const mochiRig = new THREE.Group()
  mochiRig.position.set(0.84, 0.64, 0.34)
  mochiRig.add(sleepBody, awakeBody, head)
  rig.add(mochiRig)

  const toggle = document.createElement('button')
  toggle.type = 'button'
  toggle.className = 'bookshelf-3d__pull'
  toggle.setAttribute('aria-label', options.label('抽出一本书', 'Pull a book'))
  toggle.innerHTML = `
    <svg class='lora-icon' width='16' height='16' viewBox='0 0 24 24' aria-hidden='true'><use href='#li-book'/></svg>
    <span>${options.label('抽书', 'Pull book')}</span>
  `
  container.appendChild(toggle)

  const wakeButton = document.createElement('button')
  wakeButton.type = 'button'
  wakeButton.className = 'bookshelf-3d__wake'
  wakeButton.setAttribute('aria-label', options.label('叫醒 Mochi', 'Wake Mochi'))
  wakeButton.innerHTML = `
    <svg class='lora-icon' width='16' height='16' viewBox='0 0 24 24' aria-hidden='true'><use href='#li-sparkle'/></svg>
    <span>${options.label('叫醒 Mochi', 'Wake Mochi')}</span>
  `
  container.appendChild(wakeButton)

  const render = () => renderer.render(scene, camera)
  const cancelFrame = () => { if (frame) cancelAnimationFrame(frame); frame = 0 }
  const schedule = () => {
    if (frame || disposed || !active || contextLost || !stage.resized) return
    frame = requestAnimationFrame(animate)
  }
  function animate() {
    frame = 0
    if (disposed || !active || contextLost || !stage.resized) return
    const pullTarget = pulled ? 1 : 0
    const wakeTarget = awake ? 1 : 0
    pullProgress += (pullTarget - pullProgress) * (reducedMotion.matches ? 1 : 0.14)
    wakeProgress += (wakeTarget - wakeProgress) * (reducedMotion.matches ? 1 : 0.1)
    pulledGroup.position.z = pullProgress * 0.52
    pulledGroup.rotation.y = -pullProgress * 0.24
    // Neighbours lean toward the gap as a book leaves and settle back as it lands.
    const lean = reducedMotion.matches ? 0 : Math.sin(Math.min(1, Math.max(0, pullProgress)) * Math.PI)
    for (let i = 0; i < spineBodies.length; i += 1) {
      const weight = i === 0 ? -0.045 : i === 1 ? -0.11 : i === 2 ? 0.11 : i === 3 ? 0.045 : 0
      spineBodies[i].rotation.z = lean * weight
    }
    sleepBody.visible = wakeProgress < 0.99
    awakeBody.visible = wakeProgress > 0.01
    sleepBody.scale.setScalar(Math.max(0.001, 1 - wakeProgress))
    awakeBody.scale.setScalar(Math.max(0.001, wakeProgress))
    head.scale.setScalar(0.62)
    head.visible = wakeProgress > 0.35
    render()
    if (Math.abs(pullTarget - pullProgress) > 0.004 || Math.abs(wakeTarget - wakeProgress) > 0.004) schedule()
  }

  const syncWakeButton = () => {
    wakeButton.setAttribute('aria-pressed', String(awake))
    wakeButton.setAttribute('aria-label', options.label(awake ? '让 Mochi 睡下' : '叫醒 Mochi', awake ? 'Put Mochi to sleep' : 'Wake Mochi'))
    wakeButton.querySelector('span')!.textContent = options.label(
      awake ? 'Mochi 醒了' : '叫醒 Mochi',
      awake ? 'Mochi awake' : 'Wake Mochi'
    )
  }
  syncWakeButton()
  wakeButton.addEventListener('click', () => {
    awake = !awake
    writeMochiAwake(awake)
    syncWakeButton()
    schedule()
  })
  const onPageShow = () => {
    const stored = readMochiAwake() === true
    if (stored !== awake) {
      awake = stored
      syncWakeButton()
    }
    active = !document.hidden
    if (active) {
      schedule()
      render()
    }
  }
  window.addEventListener('pageshow', onPageShow)
  toggle.addEventListener('click', () => {
    pulled = !pulled
    toggle.setAttribute('aria-pressed', String(pulled))
    toggle.setAttribute('aria-label', options.label(pulled ? '放回书本' : '抽出一本书', pulled ? 'Return book' : 'Pull a book'))
    toggle.querySelector('span')!.textContent = options.label(pulled ? '放回' : '抽书', pulled ? 'Return' : 'Pull book')
    schedule()
  })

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
    loadPhase2Model(PHASE2_MODEL.bookshelf, materials.ink).then((model) => {
      const fitted = fitPhase2Model(model, 1.55)
      rig.add(fitted)
    }),
    loadPhase2Model(PHASE2_MODEL.bookSpine, spineMaterials[0]).then((model) => {
      const bounds = new THREE.Box3().setFromObject(model)
      const size = bounds.getSize(new THREE.Vector3())
      const width = size.x > 0 ? size.x : 0.16
      const count = 6
      for (let i = 0; i < count; i += 1) {
        const clone = model.clone(true)
        clone.traverse((child) => {
          if (child instanceof THREE.Mesh) child.material = spineMaterials[i % spineMaterials.length]
        })
        const fitted = fitPhase2Model(clone, 0.72)
        const x = -0.78 + i * (width * 1.15)
        if (i === 2) {
          fitted.position.set(x, 0.62, 0.16)
          pulledGroup.add(fitted)
        } else {
          fitted.position.set(x, 0.62, 0.16)
          spineBodies.push(fitted)
          rig.add(fitted)
        }
      }
      rig.add(pulledGroup)
      void SHELF_WIDTH
    }),
    loadPhase2Model(PHASE2_MODEL.mochiSleep, materials.cream).then((model) => {
      const fitted = fitPhase2Model(model, 0.3)
      sleepBody.add(fitted)
    }),
    loadPhase2Model(PHASE2_MODEL.mochiAwake, materials.cream).then((model) => {
      const fitted = fitPhase2Model(model, 0.46)
      awakeBody.add(fitted)
      awakeBody.visible = false
    }),
    loadPhase2Model(PHASE2_MODEL.mochiHead, materials.cream).then((model) => {
      const fitted = fitPhase2Model(model, 0.34)
      head.add(fitted)
      head.visible = false
    })
  ]).then(() => {
    if (disposed) return
    container.dataset.bookshelfReady = 'true'
    render()
    if (awake) schedule()
  }).catch(() => {
    if (!disposed) container.dataset.bookshelfReady = 'error'
  })

  void materials
  return {
    setPulled(next: boolean) { pulled = next; toggle.setAttribute('aria-pressed', String(pulled)); schedule() },
    wake() { awake = true; writeMochiAwake(true); syncWakeButton(); schedule() },
    dispose() {
      if (disposed) return
      disposed = true
      cancelFrame()
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      toggle.remove()
      window.removeEventListener('pageshow', onPageShow)
      wakeButton.remove()
      spineMaterials.forEach((material) => material.dispose())
      disposePhase2Object(rig)
      stage.teardown()
    }
  }
}
