import * as THREE from 'three'

import {
  PHASE2_MODEL,
  createPhase2Stage,
  loadPhase2Model,
  type Phase2Stage,
} from './phase2-common'
import { applyLabelToDiscTexture } from './phase2/label-texture'
import { createFrameLoop, createVisibilityGate, type VisibilityGate } from './phase2/visibility'
import {
  createTurntableState,
  isNeedleDown,
  stepTurntable,
  type TurntableState,
} from './phase2/state-machine'

export interface TurntableTrack {
  name: string
  artist: string
  image?: string
  accent?: string
}

export interface VinylTurntableOptions {
  tracks: TurntableTrack[]
  reducedMotion: boolean
  onNeedleDown: (trackIndex: number) => void
  onNeedleUp: () => void
  onTrackSettled: (trackIndex: number) => void
}

export interface VinylTurntableHandle {
  play: () => void
  pause: () => void
  selectTrack: (index: number) => void
  setReducedMotion: (reduced: boolean) => void
  dispose: () => void
  readonly state: TurntableState
  readonly gate: VisibilityGate
  readonly active: boolean
}

const ACCENTS = ['#c73e2e', '#b63b46', '#cc5a3c']
const DESK_TOP = 0.42

/** Mount the four independent Tripo parts as a storybook turntable object. */
export function mountVinylTurntable(
  host: HTMLElement,
  options: VinylTurntableOptions
): VinylTurntableHandle | null {
  const stageOrNull = createPhase2Stage(host, { lowPower: false })
  if (!stageOrNull || !stageOrNull.ensureSize()) {
    stageOrNull?.teardown()
    return null
  }
  const stage: Phase2Stage = stageOrNull
  const { scene, camera, renderer } = stage

  // Same warm exposure family as the Kagoshima torii, with a darker step in dark mode.
  const applyTheme = () => {
    const dark = document.documentElement.classList.contains('dark')
    renderer.toneMappingExposure = dark ? 0.88 : 1.05
    stage.keyLight.intensity = dark ? 1.55 : 2.1
    stage.keyLight.color.set(dark ? 0xffd8ad : 0xfff0dc)
  }
  applyTheme()
  const themeObserver = new MutationObserver(applyTheme)
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

  camera.position.set(1.8, 3.1, 4.6)
  camera.lookAt(0, 0.5, 0)

  scene.add(new THREE.AmbientLight(0xfff6e8, 0.55))
  scene.add(new THREE.HemisphereLight(0xfff8ee, 0xbda98c, 0.62))
  const key = new THREE.DirectionalLight(0xfff0dc, 0.95)
  key.position.set(2.5, 4.5, 5)
  scene.add(key)

  // Cream desk surface grounding the four pieces.
  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(6.4, 0.12, 4.4),
    new THREE.MeshStandardMaterial({ color: '#f2e8d5', roughness: 0.92, metalness: 0 })
  )
  desk.position.y = DESK_TOP - 0.06
  desk.receiveShadow = true
  scene.add(desk)

  const modelRoot = new THREE.Group()
  scene.add(modelRoot)

  // Four independent named nodes: never weld the tonearm or disc into the base.
  const baseNode = new THREE.Group()
  baseNode.name = 'turntable-base'
  const discNode = new THREE.Group()
  discNode.name = 'turntable-disc'
  const tonearmNode = new THREE.Group()
  tonearmNode.name = 'turntable-tonearm'
  const crateNode = new THREE.Group()
  crateNode.name = 'turntable-crate'
  modelRoot.add(baseNode, discNode, tonearmNode, crateNode)

  const discSpinNode = new THREE.Group()
  discSpinNode.name = 'turntable-disc-spin'
  discNode.add(discSpinNode)

  let state = createTurntableState(0)
  let reducedMotion = options.reducedMotion
  let disposed = false
  let needleDownNotified = false
  let lastNeedleDownPhase = false
  let hoverTilt = 0
  const destroyListeners: Array<() => void> = []
  let labelTexture: THREE.CanvasTexture | null = null
  let discBaseTexture: THREE.Texture | null = null
  let discMaterial: THREE.MeshStandardMaterial | null = null

  // Paint the active track's Mochi label onto the Tripo disc's own texture.
  const setLabel = (index: number) => {
    if (!discBaseTexture || !discMaterial) return
    const track = options.tracks[index] ?? options.tracks[0]
    const texture = applyLabelToDiscTexture(discBaseTexture, {
      title: track.name,
      artist: track.artist,
      accent: track.accent ?? ACCENTS[index % ACCENTS.length],
      coverUrl: track.image ? `${import.meta.env.BASE_URL.replace(/\/$/, '')}${track.image.replace(/^\//, '')}` : undefined
    })
    if (!texture) return
    labelTexture?.dispose()
    labelTexture = texture
    discMaterial.map = texture
    discMaterial.needsUpdate = true
  }

  const applyState = () => {
    // Needle rests on the arm support at 0 and lands on the outer groove at 1.
    tonearmNode.rotation.z = -0.06 + state.armDrop * 0.34
    tonearmNode.rotation.y = -0.04 + state.armDrop * 0.2
    discNode.position.x = state.slide * 1.15
    discNode.position.y = DESK_TOP + 0.14 + (state.slide > 0 ? 0.12 : 0)
    discSpinNode.rotation.y = state.spin
    const needleDown = isNeedleDown(state.phase)
    if (needleDown && needleDown !== lastNeedleDownPhase) {
      if (!needleDownNotified) {
        needleDownNotified = true
        options.onNeedleDown(state.trackIndex)
    options.onTrackSettled(state.trackIndex)
      }
    }
    if (!needleDown && lastNeedleDownPhase) {
      needleDownNotified = false
      options.onNeedleUp()
    }
    if (state.phase !== 'sliding-out' && state.phase !== 'sliding-in' && state.trackIndex !== lastSettledTrack) {
      lastSettledTrack = state.trackIndex
      options.onTrackSettled(state.trackIndex)
    }
    lastNeedleDownPhase = needleDown
  }
  let lastSettledTrack = 0

  const gate = createVisibilityGate(host, {
    threshold: 0.05,
    onActivate: () => {
      loop.schedule()
    },
    onDeactivate: () => {
      loop.cancel()
    },
    onResize: () => {
      if (!disposed && stage.ensureSize()) loop.schedule()
    }
  })

  let last = performance.now()
  const loop = createFrameLoop(
    gate,
    () => {
      applyState()
      if (!disposed) renderer.render(scene, camera)
    },
    (now) => {
      const dt = (now - last) / 1000
      last = now
      const before = state.phase
      state = stepTurntable(state, { type: 'TICK', dt, reducedMotion })
      if (reducedMotion && hoverTilt !== 0) {
        modelRoot.rotation.set(0, 0, 0)
        hoverTilt = 0
      } else if (hoverTilt !== 0) {
        modelRoot.rotation.y += (hoverTilt * 0.045 - modelRoot.rotation.y) * 0.15
        modelRoot.rotation.x += (-hoverTilt * 0.025 - modelRoot.rotation.x) * 0.15
      }
      return (
        state.phase !== 'resting' ||
        state.speed > 0.001 ||
        before !== state.phase ||
        hoverTilt !== 0 ||
        Math.abs(modelRoot.rotation.y) > 0.001 ||
        Math.abs(modelRoot.rotation.x) > 0.001
      )
    }
  )

  const onPointerMove = (event: PointerEvent) => {
    if (reducedMotion || event.pointerType !== 'mouse') return
    const rect = host.getBoundingClientRect()
    hoverTilt = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2))
    loop.schedule()
  }
  const onPointerLeave = () => {
    hoverTilt = 0
    loop.schedule()
  }
  host.addEventListener('pointermove', onPointerMove)
  host.addEventListener('pointerleave', onPointerLeave)
  destroyListeners.push(() => {
    host.removeEventListener('pointermove', onPointerMove)
    host.removeEventListener('pointerleave', onPointerLeave)
  })

  const loadModels = async () => {
    const [base, disc, tonearm, crate] = await Promise.all([
      loadPhase2Model(PHASE2_MODEL.vinylBase),
      loadPhase2Model(PHASE2_MODEL.vinylDisc),
      loadPhase2Model(PHASE2_MODEL.vinylTonearm),
      loadPhase2Model(PHASE2_MODEL.vinylCrate)
    ])
    if (disposed) return

    const centerAndScale = (model: THREE.Group, size: number, node: THREE.Group) => {
      const bounds = new THREE.Box3().setFromObject(model)
      const extent = bounds.getSize(new THREE.Vector3())
      const scale = size / Math.max(extent.x, extent.y, extent.z, 0.001)
      model.scale.setScalar(scale)
      model.updateMatrixWorld(true)
      const scaled = new THREE.Box3().setFromObject(model)
      const center = scaled.getCenter(new THREE.Vector3())
      model.position.set(-center.x, -scaled.min.y, -center.z)
      node.add(model)
      return scaled.getSize(new THREE.Vector3())
    }

    const baseBounds = centerAndScale(base, 1.55, baseNode)
    baseNode.position.y = DESK_TOP - baseBounds.y
    baseNode.position.z = 0.45
    baseNode.position.x = 0.15

    centerAndScale(disc, 0.95, discSpinNode)
    disc.rotation.set(0, 0, 0)
    discNode.position.z = 0.45
    discNode.position.x = 0.36
    disc.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
        discMaterial = child.material
        discBaseTexture = child.material.map
        child.material.roughness = 0.58
        child.material.metalness = 0.08
        child.material.flatShading = false
      }
    })

    centerAndScale(tonearm, 1.05, tonearmNode)
    tonearmNode.position.set(0.9, DESK_TOP + 0.14, 0.4)

    centerAndScale(crate, 1.0, crateNode)
    crateNode.position.set(-1.15, DESK_TOP - 0.22, -0.25)
    crateNode.rotation.y = 0

    setLabel(state.trackIndex)
    applyState()
    loop.schedule()
  }
  void loadModels().catch(() => {})

  const handle: VinylTurntableHandle = {
    get state() {
      return state
    },
    get gate() {
      return gate
    },
    get active() {
      return gate.active
    },
    play: () => {
      state = stepTurntable(state, { type: 'PLAY' })
      loop.schedule()
    },
    pause: () => {
      state = stepTurntable(state, { type: 'PAUSE' })
      loop.schedule()
    },
    selectTrack: (index: number) => {
      state = stepTurntable(state, { type: 'SELECT_TRACK', index })
      loop.schedule()
    },
    setReducedMotion: (reduced: boolean) => {
      reducedMotion = reduced
      if (reduced) hoverTilt = 0
      loop.schedule()
    },
    dispose: () => {
      disposed = true
      gate.dispose()
      loop.cancel()
      themeObserver.disconnect()
      destroyListeners.forEach((off) => off())
      labelTexture?.dispose()
      stage.teardown()
    }
  }
  return handle
}
