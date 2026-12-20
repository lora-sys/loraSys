import * as THREE from 'three'

import { ROOM_BOUNDS } from './layout'

export type CharacterId = 'boy' | 'mai' | 'girl' | 'new-boy'
type ProceduralCharacterId = CharacterId

export interface SpeechBubble {
  /** Localized text the caller renders into a bubble; the rig never touches the DOM. */
  text: string
  /** Seconds the bubble should stay visible; the caller owns the bubble timer. */
  duration: number
}

export interface CharacterRig {
  object: THREE.Group
  /**
   * Advances motion. `delta` and `elapsed` are in seconds. Returns true while a walk, wave, or
   * action (jump/sit/stand/talk) is active so the caller can render on demand.
   */
  update(delta: number, elapsed: number, reducedMotion: boolean): boolean
  /** Point at the head, kept in world space, suitable for projecting an HTML speech bubble. */
  speechAnchor: THREE.Object3D
  /** The last bubble stored via `speak`; the caller renders it and owns the timer. */
  readonly speech: SpeechBubble | null
  /** Plays a timed wave; reduced motion completes it immediately at rest. */
  wave(): void
  /** Walks the rig to room-space floor coordinates, clamped to the usable bounds. */
  walkTo(x: number, z: number): void
  isWalking(): boolean
  jump(): void
  sit(): void
  stand(): void
  talk(): void
  /** One-shot reaction. */
  react(action: 'run' | 'dance' | 'laugh' | 'look'): void
  /** Never creates DOM; the caller renders it. */
  speak(text: string, duration?: number): void
  isSitting(): boolean
  dispose(): void
}

const WALK_SPEED = 1.35
const MIN_WALK_DURATION = 0.45
const MIN_WALK_DISTANCE = 0.05
const STRIDE_LENGTH = 0.9
const WAVE_DURATION = 2.4
const WAVE_FREQUENCY = 9
const JUMP_DURATION = 0.7
const TALK_DURATION = 2.8
const REACTION_DURATION = { dance: 3.4, laugh: 2.1, look: 2.8 } as const
const SPEAK_DEFAULT_DURATION = 3.5
const SIT_BLEND_RATE = 9
const MAX_DELTA = 0.1
const SIT_THIGH = 0.5
const SIT_SHIN = 0.75
const SIT_LEAN = 0.12

const HEAD_Y = 0.5
const HIP_Y = 0.96
const THIGH_LENGTH = 0.46
const SHIN_LENGTH = 0.42
const SHOE_HEIGHT = 0.12
const SHOE_SOLE_OFFSET = SHOE_HEIGHT / 2
const SPINE_Y = 0.1
const SHOULDER_Y = 0.44
const UPPER_ARM_LENGTH = 0.34
const FOREARM_LENGTH = 0.32

const SIT_HIP = HIP_Y * 0.5
const JUMP_HEIGHT = HIP_Y * 0.5
const SPEECH_ANCHOR_Y = HEAD_Y + 0.62

interface CharacterStyle {
  scale: number
  skin: string
  hair: string
  top: string
  topTrim: string
  bottom: string
  shoes: string
  accent: string
  shoulderX: number
  hipX: number
  torsoWidth: number
  torsoDepth: number
  longHair: boolean
  skirt: boolean
  stride: number
  idlePhase: number
}

const STYLES: Record<ProceduralCharacterId, CharacterStyle> = {
  boy: {
    scale: 1,
    skin: '#d9a47c',
    hair: '#2f241f',
    top: '#5e7558',
    topTrim: '#e8d8bc',
    bottom: '#2f343b',
    shoes: '#9a6a3f',
    accent: '#b65f4b',
    shoulderX: 0.27,
    hipX: 0.115,
    torsoWidth: 0.42,
    torsoDepth: 0.26,
    longHair: false,
    skirt: false,
    stride: 0.5,
    idlePhase: 0
  },
  mai: {
    scale: 0.93,
    skin: '#e5b28d',
    hair: '#2c2023',
    top: '#e7d6b8',
    topTrim: '#fff3e0',
    bottom: '#a95743',
    shoes: '#3f2d26',
    accent: '#d98fa6',
    shoulderX: 0.22,
    hipX: 0.095,
    torsoWidth: 0.34,
    torsoDepth: 0.22,
    longHair: true,
    skirt: true,
    stride: 0.42,
    idlePhase: 1.7
  },
  girl: {
    scale: 0.96,
    skin: '#e7b891',
    hair: '#302526',
    top: '#d8c7a8',
    topTrim: '#f7ead2',
    bottom: '#4c5b50',
    shoes: '#3a2d28',
    accent: '#c97855',
    shoulderX: 0.22,
    hipX: 0.095,
    torsoWidth: 0.35,
    torsoDepth: 0.23,
    longHair: true,
    skirt: true,
    stride: 0.4,
    idlePhase: 3.1
  },
  'new-boy': {
    scale: 1,
    skin: '#d7a17a',
    hair: '#2b2522',
    top: '#6d7656',
    topTrim: '#e4d4b6',
    bottom: '#343840',
    shoes: '#76543d',
    accent: '#c36b4d',
    shoulderX: 0.27,
    hipX: 0.115,
    torsoWidth: 0.43,
    torsoDepth: 0.27,
    longHair: false,
    skirt: false,
    stride: 0.52,
    idlePhase: 4.2
  }
}

type GeometryKind = 'box' | 'sphere' | 'cylinder' | 'taper'
type Vec3Tuple = readonly [number, number, number]

const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = THREE.MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

const shortestAngle = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle))

export function createCharacter(id: ProceduralCharacterId): CharacterRig {
  const style = STYLES[id]

  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.MeshStandardMaterial>()
  const track = <T extends THREE.BufferGeometry>(geometry: T): T => {
    geometries.add(geometry)
    return geometry
  }

  const shapes: Record<GeometryKind, THREE.BufferGeometry> = {
    box: track(new THREE.BoxGeometry(1, 1, 1)),
    sphere: track(new THREE.SphereGeometry(0.5, 10, 8)),
    cylinder: track(new THREE.CylinderGeometry(0.5, 0.5, 1, 10)),
    taper: track(new THREE.CylinderGeometry(0.31, 0.5, 1, 10))
  }

  const materialCache = new Map<string, THREE.MeshStandardMaterial>()
  const mat = (color: string, roughness = 0.84): THREE.MeshStandardMaterial => {
    const key = `${color}:${roughness}`
    const cached = materialCache.get(key)
    if (cached) return cached
    const material = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness: 0,
      flatShading: true
    })
    materialCache.set(key, material)
    materials.add(material)
    return material
  }

  const skin = mat(style.skin, 0.78)
  const hair = mat(style.hair, 0.72)
  const top = mat(style.top)
  const topTrim = mat(style.topTrim)
  const bottom = mat(style.bottom)
  const shoes = mat(style.shoes, 0.7)
  const accent = mat(style.accent)
  const eye = mat('#2b2623', 0.6)
  const blush = mat('#e89a8c', 0.85)

  const part = (
    parent: THREE.Object3D,
    kind: GeometryKind,
    material: THREE.Material,
    position: Vec3Tuple,
    scale: Vec3Tuple,
    rotation: Vec3Tuple = [0, 0, 0]
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(shapes[kind], material)
    mesh.position.set(position[0], position[1], position[2])
    mesh.scale.set(scale[0], scale[1], scale[2])
    mesh.rotation.set(rotation[0], rotation[1], rotation[2])
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  const bone = (name: string, parent: THREE.Object3D, x: number, y: number): THREE.Bone => {
    const node = new THREE.Bone()
    node.name = name
    node.position.set(x, y, 0)
    parent.add(node)
    return node
  }

  const object = new THREE.Group()
  object.name = id
  object.userData.characterId = id
  object.scale.setScalar(style.scale)

  const rootBone = bone('root', object, 0, 0)
  const hips = bone('hips', rootBone, 0, HIP_Y)
  const spine = bone('spine', hips, 0, SPINE_Y)
  const head = bone('head', spine, 0, HEAD_Y)
  const upperArmL = bone('upperArmL', spine, style.shoulderX, SHOULDER_Y)
  const upperArmR = bone('upperArmR', spine, -style.shoulderX, SHOULDER_Y)
  const forearmL = bone('forearmL', upperArmL, 0, -UPPER_ARM_LENGTH)
  const forearmR = bone('forearmR', upperArmR, 0, -UPPER_ARM_LENGTH)
  const thighL = bone('thighL', hips, style.hipX, 0)
  const thighR = bone('thighR', hips, -style.hipX, 0)
  const shinL = bone('shinL', thighL, 0, -THIGH_LENGTH)
  const shinR = bone('shinR', thighR, 0, -THIGH_LENGTH)

  part(hips, 'box', bottom, [0, 0.02, 0], [style.torsoWidth * 0.8, 0.2, style.torsoDepth * 0.85])

  if (style.skirt) {
    part(spine, 'cylinder', top, [0, 0.23, 0], [style.torsoWidth, 0.46, style.torsoDepth])
    part(spine, 'cylinder', topTrim, [0, 0.47, 0], [0.22, 0.08, 0.2])
    part(hips, 'taper', bottom, [0, -0.12, 0], [0.64, 0.44, 0.5])
    part(hips, 'cylinder', topTrim, [0, 0.07, 0], [0.38, 0.07, 0.3])
  } else {
    part(spine, 'box', top, [0, 0.23, 0], [style.torsoWidth, 0.46, style.torsoDepth])
    part(spine, 'box', topTrim, [0, 0.22, style.torsoDepth * 0.5 + 0.008], [0.06, 0.32, 0.02])
    part(spine, 'cylinder', accent, [0, 0.485, 0.01], [0.25, 0.1, 0.23])
    part(
      spine,
      'box',
      accent,
      [0.07, 0.37, style.torsoDepth * 0.5 + 0.018],
      [0.09, 0.2, 0.045],
      [0, 0, -0.08]
    )
  }

  part(head, 'cylinder', skin, [0, 0.03, 0], [0.13, 0.12, 0.13])
  part(head, 'sphere', skin, [0, 0.24, 0], [0.4, 0.42, 0.39])
  part(head, 'sphere', skin, [0.2, 0.23, 0], [0.07, 0.09, 0.07])
  part(head, 'sphere', skin, [-0.2, 0.23, 0], [0.07, 0.09, 0.07])
  part(head, 'sphere', eye, [0.075, 0.26, 0.178], [0.05, 0.06, 0.04])
  part(head, 'sphere', eye, [-0.075, 0.26, 0.178], [0.05, 0.06, 0.04])
  part(head, 'box', hair, [0.075, 0.305, 0.175], [0.075, 0.016, 0.025])
  part(head, 'box', hair, [-0.075, 0.305, 0.175], [0.075, 0.016, 0.025])
  if (style.skirt) {
    part(head, 'sphere', blush, [0.12, 0.2, 0.158], [0.055, 0.03, 0.03])
    part(head, 'sphere', blush, [-0.12, 0.2, 0.158], [0.055, 0.03, 0.03])
  }

  if (style.longHair) {
    part(head, 'sphere', hair, [0, 0.35, -0.03], [0.47, 0.34, 0.45])
    part(head, 'box', hair, [0, 0.08, -0.14], [0.38, 0.54, 0.14])
    part(head, 'box', hair, [0.185, 0.13, 0.03], [0.075, 0.36, 0.11])
    part(head, 'box', hair, [-0.185, 0.13, 0.03], [0.075, 0.36, 0.11])
    part(head, 'box', hair, [0, 0.35, 0.18], [0.3, 0.09, 0.06], [0.1, 0, 0])
    part(head, 'box', hair, [0.155, 0.325, 0.11], [0.09, 0.13, 0.09], [0.1, 0, 0.12])
    part(head, 'box', hair, [-0.155, 0.325, 0.11], [0.09, 0.13, 0.09], [0.1, 0, -0.12])
    part(head, 'sphere', accent, [0.17, 0.42, 0.1], [0.085, 0.085, 0.06])
    part(head, 'sphere', accent, [0.13, 0.46, 0.11], [0.065, 0.065, 0.05])
  } else {
    part(head, 'sphere', hair, [0, 0.35, -0.03], [0.46, 0.34, 0.44])
    part(head, 'box', hair, [0.02, 0.5, 0.03], [0.16, 0.12, 0.2], [0, 0, 0.18])
    part(head, 'box', hair, [-0.09, 0.47, 0], [0.11, 0.1, 0.16], [0, 0, -0.25])
    part(head, 'box', hair, [0.11, 0.46, -0.02], [0.1, 0.09, 0.14], [0, 0, 0.3])
    part(head, 'box', hair, [0, 0.355, 0.175], [0.27, 0.075, 0.07], [0.1, 0, 0])
    part(head, 'box', hair, [0.188, 0.3, 0.02], [0.045, 0.14, 0.09])
    part(head, 'box', hair, [-0.188, 0.3, 0.02], [0.045, 0.14, 0.09])
  }

  for (const [upperArm, forearm] of [
    [upperArmL, forearmL],
    [upperArmR, forearmR]
  ] as const) {
    part(upperArm, 'sphere', top, [0, 0, 0], [0.18, 0.16, 0.17])
    part(upperArm, 'cylinder', top, [0, -UPPER_ARM_LENGTH / 2, 0], [0.15, UPPER_ARM_LENGTH, 0.15])
    part(forearm, 'cylinder', top, [0, -FOREARM_LENGTH / 2, 0], [0.13, FOREARM_LENGTH, 0.13])
    part(forearm, 'cylinder', topTrim, [0, -FOREARM_LENGTH + 0.03, 0], [0.145, 0.06, 0.145])
    part(forearm, 'sphere', skin, [0, -FOREARM_LENGTH - 0.01, 0], [0.12, 0.12, 0.11])
  }

  for (const [thigh, shin] of [
    [thighL, shinL],
    [thighR, shinR]
  ] as const) {
    const legMaterial = style.skirt ? skin : bottom
    part(thigh, 'cylinder', legMaterial, [0, -THIGH_LENGTH / 2, 0], [0.16, THIGH_LENGTH, 0.16])
    part(shin, 'cylinder', legMaterial, [0, -SHIN_LENGTH / 2, 0], [0.13, SHIN_LENGTH, 0.13])
    if (style.skirt) {
      part(shin, 'cylinder', topTrim, [0, -SHIN_LENGTH + 0.08, 0], [0.14, 0.16, 0.14])
    }
    part(shin, 'box', shoes, [0, -SHIN_LENGTH - SHOE_SOLE_OFFSET, 0.055], [0.15, SHOE_HEIGHT, 0.28])
  }

  const poseBones = [
    hips,
    spine,
    head,
    upperArmL,
    upperArmR,
    forearmL,
    forearmR,
    thighL,
    thighR,
    shinL,
    shinR
  ]

  const speechAnchor = new THREE.Object3D()
  speechAnchor.name = `${id}-speech-anchor`
  speechAnchor.position.y = SPEECH_ANCHOR_Y
  head.add(speechAnchor)

  const resetPose = (): void => {
    hips.position.y = HIP_Y
    for (const node of poseBones) node.rotation.set(0, 0, 0)
  }

  const applyIdle = (elapsed: number): void => {
    const phase = elapsed + style.idlePhase
    const breath = Math.sin(phase * 1.5)
    spine.rotation.x = breath * 0.018
    head.rotation.y = Math.sin(phase * 0.62) * 0.085
    head.rotation.x = Math.sin(phase * 0.9) * 0.02
    upperArmL.rotation.z = 0.04 + breath * 0.015
    upperArmR.rotation.z = -0.04 - breath * 0.015
  }

  const applyWalkPose = (phase: number): void => {
    const swing = Math.sin(phase)
    const stride = style.stride
    thighL.rotation.x = -swing * stride
    thighR.rotation.x = swing * stride
    shinL.rotation.x = Math.max(0, Math.sin(phase + 0.5)) * 0.62
    shinR.rotation.x = Math.max(0, Math.sin(phase + Math.PI + 0.5)) * 0.62
    upperArmL.rotation.x = swing * 0.42
    upperArmR.rotation.x = -swing * 0.42
    upperArmL.rotation.z = 0.06
    upperArmR.rotation.z = -0.06
    forearmL.rotation.x = -0.22 - Math.max(0, swing) * 0.18
    forearmR.rotation.x = -0.22 - Math.max(0, -swing) * 0.18
    hips.rotation.y = swing * 0.07
    hips.rotation.z = Math.cos(phase) * 0.025
    spine.rotation.y = -swing * 0.1
    spine.rotation.x = 0.03
    head.rotation.y = swing * 0.04
    hips.position.y = HIP_Y - (1 - Math.abs(Math.cos(phase))) * 0.03
  }

  const applyWavePose = (time: number): void => {
    const envelope =
      smoothstep(0, 0.28, time) * (1 - smoothstep(WAVE_DURATION - 0.4, WAVE_DURATION, time))
    if (envelope <= 0) return
    const oscillate = Math.sin(time * WAVE_FREQUENCY)
    const oscillateDelayed = Math.sin(time * WAVE_FREQUENCY + 0.7)
    upperArmL.rotation.z = (2.05 + oscillate * 0.1) * envelope
    upperArmL.rotation.x = -0.18 * envelope
    forearmL.rotation.z = (0.32 + oscillateDelayed * 0.5) * envelope
    forearmL.rotation.x = -0.12 * envelope
    head.rotation.z = 0.05 * envelope
  }

  const applySitPose = (amount: number): void => {
    const t = THREE.MathUtils.clamp(amount, 0, 1)
    hips.position.y = THREE.MathUtils.lerp(HIP_Y, SIT_HIP, t)
    thighL.rotation.x = -SIT_THIGH * t
    thighR.rotation.x = -SIT_THIGH * t
    shinL.rotation.x = SIT_SHIN * t
    shinR.rotation.x = SIT_SHIN * t
    spine.rotation.x = SIT_LEAN * t
    head.rotation.x = -0.06 * t
  }

  const applyJumpPose = (progress: number): void => {
    const arc = Math.sin(Math.PI * progress)
    const tuck = THREE.MathUtils.smoothstep(progress, 0.15, 0.7)
    const baseHeight = sitting ? SIT_HIP : HIP_Y
    hips.position.y = baseHeight + JUMP_HEIGHT * arc
    upperArmL.rotation.z = 0.35 + 0.9 * tuck
    upperArmR.rotation.z = -0.35 - 0.9 * tuck
    upperArmL.rotation.x = -0.42 * tuck
    upperArmR.rotation.x = -0.42 * tuck
    forearmL.rotation.z = 0.5 * tuck
    forearmR.rotation.z = -0.5 * tuck
    forearmL.rotation.x = -0.34 * tuck
    forearmR.rotation.x = -0.34 * tuck
    thighL.rotation.x = -0.5 * tuck
    thighR.rotation.x = -0.5 * tuck
    shinL.rotation.x = 0.8 * tuck
    shinR.rotation.x = 0.8 * tuck
    head.rotation.x = -0.05 * tuck
  }

  const applyTalkPose = (time: number): void => {
    const envelope =
      smoothstep(0, 0.25, time) * (1 - smoothstep(TALK_DURATION - 0.35, TALK_DURATION, time))
    if (envelope <= 0) return
    const baseHeight = sitting ? SIT_HIP : HIP_Y
    const sway = Math.sin(time * 6.5)
    upperArmL.rotation.z = (0.45 + 0.38 * sway) * envelope
    upperArmR.rotation.z = (-0.45 - 0.38 * Math.sin(time * 6.5 + Math.PI)) * envelope
    upperArmL.rotation.x = -0.32 * envelope
    upperArmR.rotation.x = -0.32 * envelope
    const elbowSway = Math.sin(time * 6.5 + 0.6)
    forearmL.rotation.z = (0.3 + 0.26 * elbowSway) * envelope
    forearmR.rotation.z = (-0.3 - 0.26 * elbowSway) * envelope
    forearmL.rotation.x = -0.2 * envelope
    forearmR.rotation.x = -0.2 * envelope
    head.rotation.y = 0.32 * envelope * Math.sin(time * 3.1)
    head.rotation.x = 0.05 * envelope
    spine.rotation.x = 0.02 * envelope
    hips.position.y = baseHeight - 0.02 * envelope
  }

  const applyReactionPose = (reaction: 'dance' | 'laugh' | 'look', time: number): void => {
    const duration = REACTION_DURATION[reaction]
    const progress = THREE.MathUtils.clamp(time / duration, 0, 1)
    const envelope = smoothstep(0, 0.18, progress) * (1 - smoothstep(0.78, 1, progress))
    if (reaction === 'dance') {
      const beat = Math.sin(time * 7.2)
      hips.rotation.z = beat * 0.12 * envelope
      hips.position.y = HIP_Y - Math.abs(beat) * 0.035 * envelope
      spine.rotation.z = -beat * 0.1 * envelope
      head.rotation.z = beat * 0.08 * envelope
      upperArmL.rotation.z = (1.15 + beat * 0.35) * envelope
      upperArmR.rotation.z = (-1.15 + beat * 0.35) * envelope
      forearmL.rotation.x = -0.5 * envelope
      forearmR.rotation.x = -0.5 * envelope
      thighL.rotation.x = beat * 0.18 * envelope
      thighR.rotation.x = -beat * 0.18 * envelope
      return
    }
    if (reaction === 'laugh') {
      const bounce = Math.abs(Math.sin(time * 10.5))
      hips.position.y = HIP_Y - bounce * 0.045 * envelope
      spine.rotation.x = -0.12 * envelope
      head.rotation.x = -0.18 * envelope
      upperArmL.rotation.z = 0.35 * envelope
      upperArmR.rotation.z = -0.35 * envelope
      forearmL.rotation.x = -0.65 * envelope
      forearmR.rotation.x = -0.65 * envelope
      return
    }
    const sweep = Math.sin(time * 2.4)
    head.rotation.y = sweep * 0.65 * envelope
    spine.rotation.y = sweep * 0.16 * envelope
    upperArmL.rotation.x = -0.12 * envelope
    upperArmR.rotation.x = 0.08 * envelope
  }

  let walking = false
  let walkElapsed = 0
  let walkDuration = 0
  let walkDistance = 0
  let walkStartX = 0
  let walkStartZ = 0
  let walkTargetX = 0
  let walkTargetZ = 0
  let walkYaw = 0
  let waveElapsed = -1
  let lastReducedMotion = false
  let sitAmount = 0
  let sitting = false
  let sitTarget = 0
  let sitTransition = false
  let action: 'jump' | 'talk' | 'dance' | 'laugh' | 'look' | null = null
  let actionElapsed = 0
  let speech: SpeechBubble | null = null
  let disposed = false

  const snapToWalkTarget = (): void => {
    object.position.x = walkTargetX
    object.position.z = walkTargetZ
    object.rotation.y = walkYaw
    walking = false
    walkElapsed = 0
  }

  const update = (delta: number, elapsed: number, reducedMotion: boolean): boolean => {
    if (disposed) return false
    lastReducedMotion = reducedMotion
    if (reducedMotion) {
      if (walking) snapToWalkTarget()
      if (action) {
        action = null
        actionElapsed = 0
      }
      waveElapsed = -1
      if (sitTransition) {
        sitAmount = sitTarget
        sitting = sitTarget === 1
        sitTransition = false
      }
      resetPose()
      if (sitting) applySitPose(sitAmount)
      return false
    }
    const dt = THREE.MathUtils.clamp(delta, 0, MAX_DELTA)
    resetPose()
    applyIdle(elapsed)
    if (walking) {
      walkElapsed = Math.min(walkDuration, walkElapsed + dt)
      const progress = walkElapsed / walkDuration
      const eased = progress * progress * (3 - 2 * progress)
      object.position.x = walkStartX + (walkTargetX - walkStartX) * eased
      object.position.z = walkStartZ + (walkTargetZ - walkStartZ) * eased
      const yawDelta = shortestAngle(walkYaw - object.rotation.y)
      object.rotation.y += yawDelta * Math.min(1, dt * 12)
      if (progress >= 1) {
        snapToWalkTarget()
      } else {
        const phase = ((walkDistance * eased) / STRIDE_LENGTH) * Math.PI * 2
        applyWalkPose(phase)
      }
    }
    if (waveElapsed >= 0) {
      waveElapsed += dt
      if (waveElapsed >= WAVE_DURATION) {
        waveElapsed = -1
      } else {
        applyWavePose(waveElapsed)
      }
    }
    if (sitTransition) {
      const direction = sitTarget * 2 - 1
      sitAmount = THREE.MathUtils.clamp(sitAmount + direction * SIT_BLEND_RATE * dt, 0, 1)
      if (Math.abs(sitAmount - sitTarget) < 0.001) {
        sitAmount = sitTarget
        sitting = sitTarget === 1
        sitTransition = false
      }
    }
    if (sitAmount > 0 || sitting) applySitPose(sitAmount)
    if (action) {
      actionElapsed += dt
      const duration =
        action === 'jump'
          ? JUMP_DURATION
          : action === 'talk'
            ? TALK_DURATION
            : action
              ? REACTION_DURATION[action]
              : 0
      const finished = actionElapsed >= duration
      if (finished) {
        action = null
        actionElapsed = 0
      } else if (action === 'jump') {
        applyJumpPose(THREE.MathUtils.clamp(actionElapsed / JUMP_DURATION, 0, 1))
      } else if (action === 'talk') {
        applyTalkPose(actionElapsed)
      } else if (action) {
        applyReactionPose(action, actionElapsed)
      }
    }
    return walking || waveElapsed >= 0 || sitTransition || action !== null
  }

  const applySeatedBlend = (target: 0 | 1): void => {
    sitTarget = target
    sitTransition = true
    if (target === 0) {
      sitting = false
      sitAmount = Math.max(0, sitAmount - 0.35)
    }
  }

  const wave = (): void => {
    if (disposed) return
    if (lastReducedMotion) {
      waveElapsed = -1
      return
    }
    waveElapsed = 0
  }

  const walkTo = (x: number, z: number): void => {
    if (disposed) return
    const targetX = THREE.MathUtils.clamp(x, ROOM_BOUNDS.minX, ROOM_BOUNDS.maxX)
    const targetZ = THREE.MathUtils.clamp(z, ROOM_BOUNDS.minZ, ROOM_BOUNDS.maxZ)
    const dx = targetX - object.position.x
    const dz = targetZ - object.position.z
    const distance = Math.hypot(dx, dz)
    walkTargetX = targetX
    walkTargetZ = targetZ
    if (distance < MIN_WALK_DISTANCE) {
      object.position.x = targetX
      object.position.z = targetZ
      walking = false
      return
    }
    walkYaw = Math.atan2(dx, dz)
    if (lastReducedMotion) {
      object.position.x = targetX
      object.position.z = targetZ
      object.rotation.y = walkYaw
      walking = false
      return
    }
    walkStartX = object.position.x
    walkStartZ = object.position.z
    walkDistance = distance
    walkDuration = Math.max(MIN_WALK_DURATION, distance / WALK_SPEED)
    walkElapsed = 0
    walking = true
  }

  const isWalking = (): boolean => walking

  const jump = (): void => {
    if (disposed) return
    if (lastReducedMotion) return
    action = 'jump'
    actionElapsed = 0
    waveElapsed = -1
  }

  const sit = (): void => {
    if (disposed) return
    action = null
    actionElapsed = 0
    applySeatedBlend(1)
  }

  const stand = (): void => {
    if (disposed) return
    applySeatedBlend(0)
  }

  const talk = (): void => {
    if (disposed) return
    if (lastReducedMotion) return
    action = 'talk'
    actionElapsed = 0
    waveElapsed = -1
  }

  const react = (reaction: 'run' | 'dance' | 'laugh' | 'look'): void => {
    if (disposed) return
    if (reaction === 'run') {
      const angle = object.rotation.y + Math.PI * 0.65
      walkTo(object.position.x + Math.sin(angle) * 1.4, object.position.z + Math.cos(angle) * 1.4)
      return
    }
    if (lastReducedMotion) return
    action = reaction
    actionElapsed = 0
    waveElapsed = -1
  }

  const speak = (text: string, duration: number = SPEAK_DEFAULT_DURATION): void => {
    if (disposed) return
    speech = { text, duration: Math.max(0, duration) }
  }

  const isSitting = (): boolean => sitting

  const dispose = (): void => {
    if (disposed) return
    disposed = true
    walking = false
    waveElapsed = -1
    action = null
    actionElapsed = 0
    sitTransition = false
    sitting = false
    speech = null
    object.removeFromParent()
    geometries.forEach((geometry) => geometry.dispose())
    geometries.clear()
    materials.forEach((material) => material.dispose())
    materials.clear()
    materialCache.clear()
  }

  return {
    object,
    update,
    wave,
    walkTo,
    isWalking,
    speechAnchor,
    get speech() {
      return speech
    },
    jump,
    sit,
    stand,
    talk,
    react,
    speak,
    isSitting,
    dispose
  }
}
