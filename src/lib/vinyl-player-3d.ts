import * as THREE from 'three'

import {
  PHASE2_MODEL,
  createPhase2Stage,
  loadPhase2Model,
} from './phase2-common'

export interface VinylPlayer3DHandle {
  setPlaying: (playing: boolean) => void
  setTrack: (index: number, name: string, artist: string) => void
  setProgress: (progress: number) => void
  dispose: () => void
}

export interface VinylPlayer3DOptions {
  trackName: string
  artist: string
  trackCount: number
  label: (zh: string, en: string) => string
  onSeek?: (progress: number) => void
  onPlayToggle?: () => void
  onTrackSelect?: (index: number) => void
}

const TRACK_COLORS = ['#c73e2e', '#b5773d', '#4f6759']
const CAMERA_POSITION = new THREE.Vector3(3.0, 2.4, 4.6)
const CAMERA_TARGET = new THREE.Vector3(1.1, 0.85, 0)
const RECORD_CENTER = new THREE.Vector3(0.42, 0.89, 0.02)
const SECONDS_PER_REVOLUTION = 2.8

export function mountVinylPlayer3D(
  container: HTMLElement,
  options: VinylPlayer3DOptions
): VinylPlayer3DHandle | null {
  // A dedicated scene host flexes independently of the controls strip on mobile.
  const sceneHost = document.createElement('div')
  sceneHost.className = 'vinyl-3d-scene'
  container.appendChild(sceneHost)
  const stageOrNull = createPhase2Stage(sceneHost, { lowPower: false, background: '#e9dcc4' })
  if (!stageOrNull || !stageOrNull.ensureSize()) {
    stageOrNull?.teardown()
    sceneHost.remove()
    return null
  }
  const stage = stageOrNull

  const { scene, camera, materials } = stage
  camera.position.copy(CAMERA_POSITION)
  camera.lookAt(CAMERA_TARGET)

  const shadowFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.ShadowMaterial({ opacity: 0.18 })
  )
  shadowFloor.rotation.x = -Math.PI / 2
  shadowFloor.position.y = -0.005
  shadowFloor.receiveShadow = true
  scene.add(shadowFloor)

  const rig = new THREE.Group()
  scene.add(rig)

  const controls = document.createElement('div')
  controls.className = 'vinyl-3d-controls'
  controls.setAttribute('role', 'group')
  controls.setAttribute('aria-label', options.label('唱片机控制', 'Turntable controls'))
  controls.innerHTML = `
    <div class='vinyl-3d-controls__row'>
      <button type='button' class='vinyl-3d-controls__play' data-vinyl-play aria-pressed='false'>
        <svg class='lora-icon' width='16' height='16' viewBox='0 0 24 24' aria-hidden='true'><use href='#play'/></svg>
        <span data-vinyl-play-label>${options.label('播放', 'Play')}</span>
      </button>
      <label class='vinyl-3d-controls__seek'>
        <span class='sr-only'>${options.label('播放进度', 'Playback position')}</span>
        <input type='range' min='0' max='1000' value='0' step='1' data-vinyl-seek />
      </label>
      <span class='vinyl-3d-controls__time' data-vinyl-time>0:00</span>
    </div>
    <div class='vinyl-3d-controls__tracks' role='group' aria-label='${options.label('选择唱片', 'Choose a record')}'>
      ${Array.from({ length: options.trackCount }, (_, index) => `<button type='button' data-vinyl-track='${index}' aria-pressed='${index === 0 ? 'true' : 'false'}'><span class='sr-only'>${options.label('唱片', 'Record')} ${index + 1}</span><span aria-hidden='true'>0${index + 1}</span></button>`).join('')}
    </div>
  `
  container.appendChild(controls)
  const playButton = controls.querySelector<HTMLButtonElement>('[data-vinyl-play]')!
  const playLabel = controls.querySelector<HTMLElement>('[data-vinyl-play-label]')!
  const playIcon = playButton.querySelector('use')!
  const seek = controls.querySelector<HTMLInputElement>('[data-vinyl-seek]')!
  const timeLabel = controls.querySelector<HTMLElement>('[data-vinyl-time]')!
  const trackButtons = Array.from(controls.querySelectorAll<HTMLButtonElement>('[data-vinyl-track]'))

  let disposed = false
  let contextLost = false
  let playing = false
  let progress = 0
  let trackIndex = 0
  let active = !document.hidden
  let frame = 0
  let lastTime = 0
  let dragging = false
  const recordSpin = new THREE.Group()
  const tonearmPivot = new THREE.Group()
  const sleeveArt = new THREE.Group()
  sleeveArt.rotation.set(-0.12, -0.28, 0)
  sleeveArt.position.set(1.62, 0.65, -0.35)
  const labelMaterial = materials.vermilion.clone()
  const sleeveMaterial = materials.vermilion.clone()

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const updatePlayUi = () => {
    playButton.setAttribute('aria-pressed', String(playing))
    playIcon.setAttribute('href', playing ? '#pause' : '#play')
    playLabel.textContent = options.label(playing ? '暂停' : '播放', playing ? 'Pause' : 'Play')
  }

  const updateTimeUi = () => {
    const seconds = Math.floor(progress * 214)
    timeLabel.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  }

  const updateTonearm = () => {
    // The pivot starts at rest and lowers onto the record as the track advances.
    const angle = 0.08 + progress * 0.62
    tonearmPivot.rotation.y = 0.85 - angle
    tonearmPivot.rotation.x = playing ? -0.04 : 0.06
  }

  const updateView = () => {
    updateTonearm()
    updateTimeUi()
    stage.renderer.render(stage.scene, camera)
  }

  const cancelFrame = () => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    lastTime = 0
  }

  const schedule = () => {
    if (frame || disposed || !active || contextLost || !stage.resized) return
    frame = requestAnimationFrame(animate)
  }

  function animate(now: number) {
    frame = 0
    if (disposed || !active || !stage.resized || contextLost) return
    const delta = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0
    lastTime = now
    if (playing) {
      if (!reducedMotion.matches && !dragging) {
        recordSpin.rotation.y -= (delta / SECONDS_PER_REVOLUTION) * Math.PI * 2
        progress = Math.min(1, progress + delta / 214)
        seek.value = String(Math.round(progress * 1000))
        options.onSeek?.(progress)
      }
      updateTonearm()
      updateTimeUi()
      stage.renderer.render(stage.scene, camera)
      schedule()
    }
  }

  const onVisibility = () => {
    active = !document.hidden
    if (active) {
      lastTime = 0
      updateView()
      schedule()
    } else cancelFrame()
  }
  const onReducedChange = () => {
    lastTime = 0
    updateView()
    schedule()
  }
  const onContextLost = (event: Event) => {
    event.preventDefault()
    contextLost = true
    cancelFrame()
    container.dispatchEvent(new CustomEvent('vinylplayercontextlost', { bubbles: true }))
  }
  const onContextRestored = () => {
    contextLost = false
    updateView()
    schedule()
  }

  let fitCenter = CAMERA_TARGET.clone()
  let fitDirection = new THREE.Vector3(0.62, 0.48, 1).normalize()
  let fitWidth = 5
  let fitHeight = 2
  const applyCamera = (aspect = sceneHost.clientWidth / Math.max(1, sceneHost.clientHeight)) => {
    // Fit the full assembly (console + record rack) into the visible frustum.
    // Narrow tiles need extra distance so the rack is not cropped at the sides.
    const halfFov = (camera.fov * Math.PI) / 360
    const heightDistance = fitHeight / (2 * Math.tan(halfFov))
    const widthDistance = fitWidth / (2 * Math.tan(halfFov) * Math.max(aspect, 0.5))
    const distance = Math.max(heightDistance, widthDistance) + 0.7
    camera.position.copy(fitCenter).addScaledVector(fitDirection, distance)
    camera.lookAt(fitCenter)
    camera.updateProjectionMatrix()
  }
  const resizeObserver = new ResizeObserver(() => {
    if (!stage.ensureSize()) return
    applyCamera()
    stage.renderer.render(stage.scene, camera)
  })
  resizeObserver.observe(sceneHost)
  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      active = entries.some((entry) => entry.isIntersecting) && !document.hidden
      if (active) {
        lastTime = 0
        updateView()
        schedule()
      } else cancelFrame()
    },
    { threshold: 0.05 }
  )
  intersectionObserver.observe(container)
  const canvas = stage.renderer.domElement
  canvas.addEventListener('webglcontextlost', onContextLost)
  canvas.addEventListener('webglcontextrestored', onContextRestored)
  document.addEventListener('visibilitychange', onVisibility)
  reducedMotion.addEventListener('change', onReducedChange)

  playButton.addEventListener('click', () => {
    playing = !playing
    updatePlayUi()
    options.onPlayToggle?.()
    updateView()
    schedule()
  })
  seek.addEventListener('input', () => {
    progress = Number(seek.value) / 1000
    updateTonearm()
    updateTimeUi()
    options.onSeek?.(progress)
    stage.renderer.render(stage.scene, camera)
  })
  const onPointerUp = () => { dragging = false }
  seek.addEventListener('pointerdown', () => { dragging = true })
  window.addEventListener('pointerup', onPointerUp)
  trackButtons.forEach((button, index) => {
    button.addEventListener('click', () => {
      trackIndex = index
      const color = new THREE.Color(TRACK_COLORS[index % TRACK_COLORS.length])
      labelMaterial.color.copy(color)
      sleeveMaterial.color.copy(color)
      progress = 0
      seek.value = '0'
      trackButtons.forEach((item, itemIndex) => item.setAttribute('aria-pressed', String(itemIndex === index)))
      options.onTrackSelect?.(index)
      updateTimeUi()
      updateView()
      schedule()
    })
  })

  const markLoaded = () => {
    if (!disposed) {
      container.dataset.vinylReady = 'true'
      updateView()
      schedule()
    }
  }

  void Promise.all([
    loadPhase2Model(PHASE2_MODEL.vinylConsole, materials.cream).then((model) => {
      model.scale.setScalar(2.2)
      rig.add(model)
    }),
    loadPhase2Model(PHASE2_MODEL.vinylRack, materials.ink).then((model) => {
      model.scale.setScalar(1.45)
      model.position.set(2.0, 0, -0.05)
      rig.add(model)
    }),
    loadPhase2Model(PHASE2_MODEL.vinylRecord, materials.ink).then((model) => {
      const recordPivot = new THREE.Group()
      recordPivot.position.copy(RECORD_CENTER)
      recordPivot.rotation.x = -Math.PI / 2
      model.scale.setScalar(1.28)
      model.position.y = -0.5
      recordSpin.add(model)
      const label = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.012, 40), labelMaterial)
      label.rotation.x = Math.PI / 2
      label.position.z = 0.235
      recordSpin.add(label)
      const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 12), materials.cream)
      spindle.rotation.x = Math.PI / 2
      spindle.position.z = 0.25
      recordSpin.add(spindle)
      recordPivot.add(recordSpin)
      rig.add(recordPivot)
    }),
    loadPhase2Model(PHASE2_MODEL.vinylTonearm, materials.cream).then((model) => {
      model.scale.set(1.15, 0.55, 1.15)
      model.position.z = 0.5
      tonearmPivot.position.set(-0.62, 0.82, -0.42)
      tonearmPivot.add(model)
      rig.add(tonearmPivot)
      updateTonearm()
    }),
    loadPhase2Model(PHASE2_MODEL.vinylSleeve, materials.paper).then((model) => {
      model.scale.setScalar(0.92)
      model.position.set(2.0, 0.22, 0.02)
      model.rotation.y = -0.08
      sleeveArt.position.set(2.0, 0.72, 0.105)
      const art = new THREE.Mesh(new THREE.CircleGeometry(0.28, 40), sleeveMaterial)
      art.scale.y = 1.1
      sleeveArt.add(art, model)
      rig.add(sleeveArt)
    })
  ])
    .then(() => {
      rig.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(rig)
      const size = box.getSize(new THREE.Vector3())
      const center = box.getCenter(new THREE.Vector3())
      // Fit the camera to the assembled console, including the record rack.
      fitCenter = center.clone()
      fitDirection = new THREE.Vector3(0.55, 0.42, 1).normalize()
      fitWidth = size.x * 1.08
      fitHeight = size.y * 1.35
      applyCamera()
      markLoaded()
    })
    .catch(() => {
      if (!disposed) container.dataset.vinylReady = 'error'
    })

  updatePlayUi()
  updateTimeUi()
  updateView()

  return {
    setPlaying(next: boolean) {
      playing = next
      updatePlayUi()
      updateView()
      schedule()
    },
    setTrack(index: number, name: string, artist: string) {
      trackIndex = index % Math.max(1, options.trackCount)
      const color = new THREE.Color(TRACK_COLORS[trackIndex % TRACK_COLORS.length])
      labelMaterial.color.copy(color)
      sleeveMaterial.color.copy(color)
      progress = 0
      seek.value = '0'
      trackButtons.forEach((item, itemIndex) => item.setAttribute('aria-pressed', String(itemIndex === trackIndex)))
      controls.setAttribute('aria-label', `${name} · ${artist}`)
      updateTimeUi()
      updateView()
    },
    setProgress(next: number) {
      progress = Math.min(1, Math.max(0, next))
      seek.value = String(Math.round(progress * 1000))
      updateTonearm()
      updateTimeUi()
      stage.renderer.render(stage.scene, camera)
    },
    dispose() {
      if (disposed) return
      disposed = true
      cancelFrame()
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      reducedMotion.removeEventListener('change', onReducedChange)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      window.removeEventListener('pointerup', onPointerUp)
      labelMaterial.dispose()
      sleeveMaterial.dispose()
      controls.remove()
      sceneHost.remove()
      stage.teardown()
    }
  }
}
