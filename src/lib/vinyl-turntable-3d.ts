import * as THREE from 'three'

import { createPhase2Stage, loadPhase2Model, PHASE2_MODEL, type Phase2Stage } from './phase2-common'
import { applyLabelToDiscTexture } from './phase2/label-texture'
import {
  TURNTABLE_SPIN_RATE,
  createTurntableState,
  stepTurntable,
  type TurntableState
} from './phase2/state-machine'
import { createFrameLoop, type VisibilityGate } from './phase2/visibility'

export interface TurntableTrack {
  name: string
  artist: string
  image?: string
  accent?: string
}

export interface VinylTurntableOptions {
  tracks: TurntableTrack[]
  reducedMotion: boolean
  initialTrack?: number
  onReady?: () => void
  onLoadError?: () => void
}

export interface VinylTurntableHandle {
  play: () => void
  pause: () => void
  selectTrack: (index: number) => void
  syncPlayback: (positionMs: number | null, durationMs?: number, playing?: boolean) => void
  setReducedMotion: (reduced: boolean) => void
  setActive: (active: boolean) => void
  dispose: () => void
  readonly state: TurntableState
  readonly gate: VisibilityGate
  readonly active: boolean
}

const ACCENTS = ['#c73e2e', '#b63b46', '#cc5a3c']
const DESK_TOP = 0.42
const DECK_TOP = 0.9
const DISC_RADIUS = 0.45
const DISC_THICKNESS = 0.045
const DISC_REST = { x: 0.28, y: DECK_TOP + 0.03, z: 0.54 }
const DISC_SLIDE_DISTANCE = 0.8
const TONEARM_PIVOT = { x: 0.84, y: DECK_TOP, z: 0.04 }
const TONEARM_POST_HEIGHT = 0.17
const TONEARM_LENGTH = 0.34
const TONEARM_ARM_LIFT = 0.045
const TONEARM_REST_ANGLE = -1.86
const TONEARM_PLAY_ANGLE = -2.48
const TONEARM_REST_POINT = { x: 0.747, z: 0.351 }

/**
 * Mount the storybook turntable: Tripo base and crate models, a flat record that
 * reuses the Tripo disc texture, and a procedural tonearm the state machine can move.
 */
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

  camera.position.set(1.35, 2.25, 3.25)
  camera.lookAt(-0.3, 0.95, 0.4)

  scene.add(new THREE.AmbientLight(0xfff6e8, 0.55))
  scene.add(new THREE.HemisphereLight(0xfff8ee, 0xbda98c, 0.62))
  const key = new THREE.DirectionalLight(0xfff0dc, 0.95)
  key.position.set(2.5, 4.5, 5)
  scene.add(key)
  // A small warm glint orbits the record with its spin, so the vinyl highlight
  // moves as real playback progress turns the disc.
  const glint = new THREE.PointLight(0xfff2da, 0, 2.8, 1.5)
  scene.add(glint)

  // Cream desk surface grounding the turntable.
  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(6.4, 0.12, 4.4),
    new THREE.MeshStandardMaterial({ color: '#f2e8d5', roughness: 0.92, metalness: 0 })
  )
  desk.position.y = DESK_TOP - 0.06
  desk.receiveShadow = true
  scene.add(desk)

  const modelRoot = new THREE.Group()
  scene.add(modelRoot)

  // Independent named nodes: the record and tonearm animate separately from the base.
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
  discNode.position.set(DISC_REST.x, DISC_REST.y, DISC_REST.z)

  const creamMaterial = new THREE.MeshStandardMaterial({
    color: '#f4ead8',
    roughness: 0.62,
    metalness: 0.08
  })
  const redMaterial = new THREE.MeshStandardMaterial({
    color: '#c73e2e',
    roughness: 0.55,
    metalness: 0.12
  })
  const darkMaterial = new THREE.MeshStandardMaterial({
    color: '#2c2a26',
    roughness: 0.58,
    metalness: 0.18
  })

  // Flat record: the Tripo disc mesh is a warped puck that hides its label, so keep
  // its 512px vinyl texture and map it onto a clean cylinder.
  const discFaceMaterial = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.5,
    metalness: 0.08
  })
  const discMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(DISC_RADIUS, DISC_RADIUS, DISC_THICKNESS, 64),
    [darkMaterial, discFaceMaterial, discFaceMaterial]
  )
  discMesh.name = 'turntable-record'
  discMesh.castShadow = true
  discMesh.receiveShadow = true
  discSpinNode.add(discMesh)

  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.05, 12), redMaterial)
  spindle.position.y = DISC_THICKNESS / 2 + 0.02
  spindle.castShadow = true
  discSpinNode.add(spindle)

  // Procedural tonearm: pivot post on the deck, arm rotating around Y, needle tip
  // landing on the outer groove at armDrop = 1 and resting beside the platter at 0.
  const tonearmPivot = new THREE.Group()
  tonearmPivot.name = 'turntable-tonearm-pivot'
  tonearmPivot.position.set(TONEARM_PIVOT.x, TONEARM_PIVOT.y + TONEARM_POST_HEIGHT, TONEARM_PIVOT.z)
  tonearmNode.add(tonearmPivot)

  const pivotBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.065, 0.025, 24),
    creamMaterial
  )
  pivotBase.position.set(TONEARM_PIVOT.x, DECK_TOP + 0.0125, TONEARM_PIVOT.z)
  pivotBase.castShadow = true
  pivotBase.receiveShadow = true
  tonearmNode.add(pivotBase)

  const pivotPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.026, TONEARM_POST_HEIGHT, 20),
    redMaterial
  )
  pivotPost.position.set(TONEARM_PIVOT.x, DECK_TOP + TONEARM_POST_HEIGHT / 2, TONEARM_PIVOT.z)
  pivotPost.castShadow = true
  tonearmNode.add(pivotPost)

  const armTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, TONEARM_LENGTH, 16),
    creamMaterial
  )
  armTube.rotation.z = -Math.PI / 2
  armTube.position.x = TONEARM_LENGTH / 2
  armTube.castShadow = true
  tonearmPivot.add(armTube)

  const counterweight = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.038, 0.075, 20),
    darkMaterial
  )
  counterweight.rotation.z = -Math.PI / 2
  counterweight.position.x = -0.06
  counterweight.castShadow = true
  tonearmPivot.add(counterweight)

  const headshell = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.04, 0.065), redMaterial)
  headshell.position.set(TONEARM_LENGTH - 0.015, -0.03, 0)
  headshell.castShadow = true
  tonearmPivot.add(headshell)

  const cartridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.045), creamMaterial)
  cartridge.position.set(TONEARM_LENGTH - 0.015, -0.06, 0)
  cartridge.castShadow = true
  tonearmPivot.add(cartridge)

  const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.035, 10), darkMaterial)
  needle.position.set(TONEARM_LENGTH - 0.015, -0.1, 0)
  tonearmPivot.add(needle)

  const restPost = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.06, 16), creamMaterial)
  restPost.position.set(TONEARM_REST_POINT.x, DECK_TOP + 0.03, TONEARM_REST_POINT.z)
  restPost.castShadow = true
  tonearmNode.add(restPost)

  const initialTrack = options.initialTrack ?? 0
  let state = createTurntableState(initialTrack)
  let progress: { positionMs: number; durationMs: number; at: number; playing: boolean } | null = null
  let reducedMotion = options.reducedMotion
  let disposed = false
  let lastTrackIndex = initialTrack
  let hoverTilt = 0
  const destroyListeners: Array<() => void> = []
  let labelTexture: THREE.CanvasTexture | null = null
  let discBaseTexture: THREE.Texture | null = null
  const discMaterial: THREE.MeshStandardMaterial = discFaceMaterial

  // Paint the active track's Mochi label onto the disc's own texture.
  const setLabel = (index: number) => {
    if (!discBaseTexture) return
    const track = options.tracks[index] ?? options.tracks[0]
    const texture = applyLabelToDiscTexture(discBaseTexture, {
      title: track.name,
      artist: track.artist,
      accent: track.accent ?? ACCENTS[index % ACCENTS.length],
      coverUrl: track.image
        ? `${import.meta.env.BASE_URL.replace(/\/$/, '')}${track.image.replace(/^\//, '')}`
        : undefined
    })
    if (!texture) return
    labelTexture?.dispose()
    labelTexture = texture
    discMaterial.map = texture
    discMaterial.needsUpdate = true
  }

  const applyState = () => {
    // Needle rests on the arm support at 0 and lands on the outer groove at 1.
    tonearmPivot.rotation.y =
      TONEARM_REST_ANGLE + state.armDrop * (TONEARM_PLAY_ANGLE - TONEARM_REST_ANGLE)
    tonearmPivot.position.y =
      TONEARM_PIVOT.y + TONEARM_POST_HEIGHT + (1 - state.armDrop) * TONEARM_ARM_LIFT
    discNode.position.x = DISC_REST.x + state.slide * DISC_SLIDE_DISTANCE
    discNode.position.y = DISC_REST.y + (state.slide > 0 ? 0.12 : 0)
    discNode.position.z = DISC_REST.z
    discSpinNode.rotation.y = state.spin
    const groove = Math.min(1, state.speed / TURNTABLE_SPIN_RATE)
    glint.intensity = groove * 1.35
    glint.position.set(
      DISC_REST.x + Math.cos(state.spin + 0.7) * 0.62,
      DISC_REST.y + 0.86,
      DISC_REST.z + Math.sin(state.spin + 0.7) * 0.62
    )
    discMaterial.roughness = 0.46 + 0.12 * Math.cos(state.spin * 2)
    discMaterial.metalness = 0.06 + 0.06 * (0.5 + 0.5 * Math.sin(state.spin))
    if (state.trackIndex !== lastTrackIndex) {
      lastTrackIndex = state.trackIndex
      setLabel(state.trackIndex)
    }
  }

  // Expansion owns the loop lifecycle: the IntersectionObserver gate can miss a
  // freshly revealed display:none stage and leave playback frozen on one frame.
  let active = true
  const gate: VisibilityGate = {
    get active() {
      return active && !disposed
    },
    dispose: () => {
      active = false
    }
  }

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
      if (progress && state.phase === 'playing' && !reducedMotion) {
        // Anchor the spin to Spotify's reported position, interpolated between updates.
        const position = progress.positionMs + (progress.playing ? now - progress.at : 0)
        const clamped = progress.durationMs > 0 ? Math.min(position, progress.durationMs) : position
        state.spin = ((clamped / 1000) * TURNTABLE_SPIN_RATE) % (Math.PI * 2)
      }
      if (reducedMotion) {
        hoverTilt = 0
        modelRoot.rotation.set(0, 0, 0)
      } else {
        modelRoot.rotation.y += (hoverTilt * 0.045 - modelRoot.rotation.y) * 0.15
        modelRoot.rotation.x += (-hoverTilt * 0.025 - modelRoot.rotation.x) * 0.15
      }
      if (Math.abs(modelRoot.rotation.y) > 0.001 || Math.abs(modelRoot.rotation.x) > 0.001) {
        host.dataset.hoverTilt = `${modelRoot.rotation.y.toFixed(3)},${modelRoot.rotation.x.toFixed(3)}`
      } else if (host.dataset.hoverTilt) {
        delete host.dataset.hoverTilt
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

  const setActive = (next: boolean) => {
    if (active === next) return
    active = next
    if (active) {
      last = performance.now()
      loop.schedule()
    } else {
      loop.cancel()
    }
  }

  const onPointerMove = (event: PointerEvent) => {
    if (!active || reducedMotion || event.pointerType !== 'mouse') return
    const rect = host.getBoundingClientRect()
    hoverTilt = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2))
    loop.schedule()
  }
  const onPointerLeave = () => {
    hoverTilt = 0
    loop.schedule()
  }
  // The play/pause hit button sits above the canvas; listen on the whole stage so hover still reaches the model.
  const hoverHost = host.parentElement ?? host
  hoverHost.addEventListener('pointermove', onPointerMove)
  hoverHost.addEventListener('pointerleave', onPointerLeave)
  destroyListeners.push(() => {
    hoverHost.removeEventListener('pointermove', onPointerMove)
    hoverHost.removeEventListener('pointerleave', onPointerLeave)
  })

  const resizeObserver = new ResizeObserver(() => {
    if (!disposed && stage.ensureSize()) loop.schedule()
  })
  resizeObserver.observe(host)
  const onVisibilityChange = () => {
    if (document.hidden) loop.cancel()
    else if (active) {
      last = performance.now()
      loop.schedule()
    }
  }
  document.addEventListener('visibilitychange', onVisibilityChange)
  destroyListeners.push(() => {
    resizeObserver.disconnect()
    document.removeEventListener('visibilitychange', onVisibilityChange)
  })

  const loadModels = async () => {
    const [base, discSource, crate] = await Promise.all([
      loadPhase2Model(PHASE2_MODEL.vinylBase),
      loadPhase2Model(PHASE2_MODEL.vinylDisc),
      loadPhase2Model(PHASE2_MODEL.vinylCrate)
    ])
    if (disposed) return

    discSource.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return
      if (
        !discBaseTexture &&
        child.material instanceof THREE.MeshStandardMaterial &&
        child.material.map
      ) {
        discBaseTexture = child.material.map
      }
      child.geometry.dispose()
    })
    discSource.clear()
    if (discBaseTexture) {
      discFaceMaterial.map = discBaseTexture
      discFaceMaterial.needsUpdate = true
    }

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

    centerAndScale(base, 1.55, baseNode)
    baseNode.position.set(0.15, DESK_TOP, 0.45)

    centerAndScale(crate, 1.0, crateNode)
    crateNode.position.set(-1.35, DESK_TOP, 0.35)
    crateNode.rotation.y = 0

    setLabel(state.trackIndex)
    applyState()
    renderer.render(scene, camera)
    loop.schedule()
    options.onReady?.()
  }
  void loadModels().catch(() => {
    if (!disposed) options.onLoadError?.()
  })

  const handle: VinylTurntableHandle = {
    get state() {
      return state
    },
    get gate() {
      return gate
    },
    get active() {
      return active && !disposed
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
      progress = null
      state = stepTurntable(state, { type: 'SELECT_TRACK', index })
      loop.schedule()
    },
    syncPlayback: (positionMs: number | null, durationMs = 0, playing = false) => {
      progress =
        positionMs === null ? null : { positionMs, durationMs, at: performance.now(), playing }
      loop.schedule()
    },
    setReducedMotion: (reduced: boolean) => {
      reducedMotion = reduced
      if (reduced) hoverTilt = 0
      loop.schedule()
    },
    setActive,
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
