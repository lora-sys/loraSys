import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import type { CharacterRig, SpeechBubble } from './characters'
import { ROOM_BOUNDS } from './layout'

declare module './characters' {
  interface CharacterRig {
    react(action: 'run' | 'dance' | 'laugh' | 'look'): void
  }
}

export type RiggedCharacterId = 'boy' | 'mai' | 'girl' | 'new-boy'
export type CharacterReaction = 'run' | 'dance' | 'laugh' | 'look'
export type CharacterClipName =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'sit'
  | 'talk'
  | 'wave'
  | CharacterReaction

export type ReactiveCharacterRig = CharacterRig

const TARGET_HEIGHT = 2.1

const WALK_SPEED = 1.35
const MIN_WALK_DURATION = 0.45
const MIN_WALK_DISTANCE = 0.05
const STRIDE_LENGTH = 0.9
const WAVE_DURATION = 2.4
const WAVE_FREQUENCY = 9
const JUMP_DURATION = 0.7
const TALK_DURATION = 2.8
const SPEAK_DEFAULT_DURATION = 3.5
const SIT_BLEND_RATE = 3.2
const MAX_DELTA = 0.1
const SIT_THIGH = 0.5
const SIT_SHIN = 0.75
const SIT_LEAN = 0.12
const SIT_ANTICIPATION = 0.16
const CLIP_FADE = 0.25
const SIT_CLIP_FADE = 0.35

const REACTION_DURATIONS: Record<CharacterReaction, number> = {
  run: 1.8,
  dance: 3.2,
  laugh: 1.8,
  look: 2.8
}

const HIP_Y = TARGET_HEIGHT * 0.5
const SPINE_Y = TARGET_HEIGHT * 0.05
const HEAD_Y = TARGET_HEIGHT * 0.26
const SHOULDER_Y = TARGET_HEIGHT * 0.23
const UPPER_ARM_LENGTH = TARGET_HEIGHT * 0.18
const THIGH_LENGTH = TARGET_HEIGHT * 0.24
const SHOULDER_X = TARGET_HEIGHT * 0.142
const HIP_X = TARGET_HEIGHT * 0.06
const SIT_HIP = HIP_Y * 0.5
const JUMP_HEIGHT = HIP_Y * 0.5
const SPEECH_ANCHOR_Y = TARGET_HEIGHT * 0.3
const WALK_BOUNCE = TARGET_HEIGHT * 0.016
const TALK_DIP = TARGET_HEIGHT * 0.011
const SHIN_LENGTH = TARGET_HEIGHT * 0.22
const WALK_CONTACT = 0.55
const JUMP_CROUCH = TARGET_HEIGHT * 0.045
const JUMP_LAND = TARGET_HEIGHT * 0.06
const SKIN_SMOOTH_ITERATIONS = 2
const SKIN_SMOOTH_FACTOR = 0.4
const SKIN_WELD_PRECISION = 10000

// Vertex-weight bands for the static auto-rig. Bands are fractions of the normalized height so
// Tripo's quantized unit-scale exports and taller exports rig the same way.
const ARM_INNER_X = TARGET_HEIGHT * 0.135
const ARM_OUTER_X = TARGET_HEIGHT * 0.185
const ARM_LOW_Y = TARGET_HEIGHT * 0.29
const ARM_HIGH_Y = TARGET_HEIGHT * 0.38
const SHOULDER_TOP_Y = TARGET_HEIGHT * 0.77
const SHOULDER_END_Y = TARGET_HEIGHT * 0.83
const HEAD_START_Y = TARGET_HEIGHT * 0.79
const HEAD_FULL_Y = TARGET_HEIGHT * 0.86
const HIP_BLEND_START_Y = TARGET_HEIGHT * 0.43
const HIP_BLEND_END_Y = TARGET_HEIGHT * 0.53
const CENTER_X = TARGET_HEIGHT * 0.055
const ELBOW_START_Y = TARGET_HEIGHT * 0.56
const ELBOW_END_Y = TARGET_HEIGHT * 0.65
const KNEE_START_Y = TARGET_HEIGHT * 0.215
const KNEE_END_Y = TARGET_HEIGHT * 0.3
const SPINE_START_Y = TARGET_HEIGHT * 0.56
const SPINE_END_Y = TARGET_HEIGHT * 0.66

const BONE_ORDER = [
  'root',
  'hips',
  'spine',
  'head',
  'upperArmL',
  'upperArmR',
  'forearmL',
  'forearmR',
  'thighL',
  'thighR',
  'shinL',
  'shinR'
] as const

const BONE_HIPS = 1
const BONE_SPINE = 2
const BONE_HEAD = 3
const BONE_UPPER_ARM_L = 4
const BONE_UPPER_ARM_R = 5
const BONE_FOREARM_L = 6
const BONE_FOREARM_R = 7
const BONE_THIGH_L = 8
const BONE_THIGH_R = 9
const BONE_SHIN_L = 10
const BONE_SHIN_R = 11
const BONE_COUNT = BONE_ORDER.length

interface CharacterStyle {
  stride: number
  idlePhase: number
}

const CHARACTER_STYLES: Record<RiggedCharacterId, CharacterStyle> = {
  boy: { stride: 0.5, idlePhase: 0 },
  mai: { stride: 0.42, idlePhase: 1.7 },
  girl: { stride: 0.44, idlePhase: 0.9 },
  'new-boy': { stride: 0.48, idlePhase: 2.4 }
}

interface RigPose {
  hips: THREE.Object3D | null
  spine: THREE.Object3D | null
  head: THREE.Object3D | null
  upperArmL: THREE.Object3D | null
  upperArmR: THREE.Object3D | null
  forearmL: THREE.Object3D | null
  forearmR: THREE.Object3D | null
  thighL: THREE.Object3D | null
  thighR: THREE.Object3D | null
  shinL: THREE.Object3D | null
  shinR: THREE.Object3D | null
}

const POSE_KEYS = [
  'hips',
  'spine',
  'head',
  'upperArmL',
  'upperArmR',
  'forearmL',
  'forearmR',
  'thighL',
  'thighR',
  'shinL',
  'shinR'
] as const

interface RestTransform {
  position: THREE.Vector3
  quaternion: THREE.Quaternion
}

interface RigBuild {
  object: THREE.Group
  pose: RigPose
  rest: Map<THREE.Object3D, RestTransform>
  speechAnchor: THREE.Object3D
  mixer: THREE.AnimationMixer | null
  mixerRoot: THREE.Object3D | null
  actions: Map<CharacterClipName, THREE.AnimationAction>
  clips: Map<CharacterClipName, THREE.AnimationClip>
  hipOffsetScale: number
}

const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = THREE.MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

const shortestAngle = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle))

const emptyPose = (): RigPose => ({
  hips: null,
  spine: null,
  head: null,
  upperArmL: null,
  upperArmR: null,
  forearmL: null,
  forearmR: null,
  thighL: null,
  thighR: null,
  shinL: null,
  shinR: null
})

function disposeSceneResources(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  const skeletons = new Set<THREE.Skeleton>()
  root.traverse((node) => {
    if (node instanceof THREE.SkinnedMesh) skeletons.add(node.skeleton)
    if (!(node instanceof THREE.Mesh)) return
    geometries.add(node.geometry)
    const list = Array.isArray(node.material) ? node.material : [node.material]
    for (const material of list) {
      materials.add(material)
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) textures.add(value)
      }
    }
  })
  skeletons.forEach((skeleton) => skeleton.dispose())
  geometries.forEach((geometry) => geometry.dispose())
  materials.forEach((material) => material.dispose())
  textures.forEach((texture) => texture.dispose())
}

function matchClipName(name: string): CharacterClipName | null {
  const key = name.toLowerCase().replace(/[^a-z]/g, '')
  if (/lookaround|look|glance/.test(key)) return 'look'
  if (/laugh|giggle|chuckle/.test(key)) return 'laugh'
  if (/dance|groove|party/.test(key)) return 'dance'
  if (/run|jog|sprint/.test(key)) return 'run'
  if (/walk|stroll/.test(key)) return 'walk'
  if (/jump|hop|leap/.test(key)) return 'jump'
  if (/sit|seated/.test(key)) return 'sit'
  if (/talk|speak|chat|convers/.test(key)) return 'talk'
  if (/wave|hello|greet/.test(key)) return 'wave'
  if (/idle|breath|stand/.test(key)) return 'idle'
  return null
}

/**
 * Tripo and Mixamo walk clips often carry forward root motion. The runtime moves the rig group
 * itself, so a translating root track would double the displacement and fight `walkTo`.
 */
function stripRootTranslation(clip: THREE.AnimationClip): THREE.AnimationClip {
  const tracks = clip.tracks.filter((track) => {
    const dot = track.name.lastIndexOf('.')
    if (dot < 0) return true
    const property = track.name.slice(dot + 1)
    if (property !== 'position') return true
    const nodeName = track.name
      .slice(0, dot)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
    return !/^(?:root|rootnode|rootbone|armature|rig|scene|sceneorigin|world)$/.test(nodeName)
  })
  if (tracks.length === clip.tracks.length) return clip
  return new THREE.AnimationClip(clip.name, clip.duration, tracks)
}

function mapClips(
  animations: readonly THREE.AnimationClip[]
): Map<CharacterClipName, THREE.AnimationClip> {
  const mapped = new Map<CharacterClipName, THREE.AnimationClip>()
  for (const clip of animations) {
    const name = matchClipName(clip.name)
    if (!name || mapped.has(name)) continue
    const grounded =
      name === 'walk' || name === 'run' || name === 'dance' || name === 'laugh' || name === 'look'
    mapped.set(name, grounded ? stripRootTranslation(clip) : clip)
  }
  return mapped
}

function findPoseBones(scene: THREE.Object3D): RigPose {
  const pose = emptyPose()
  let neck: THREE.Object3D | null = null
  scene.traverse((node) => {
    if (!(node instanceof THREE.Bone) && node.type !== 'Bone') return
    const raw = node.name.toLowerCase()
    const key = raw.replace(/[^a-z0-9]/g, '')
    if (!key) return
    const left = raw.includes('left') || /(^|[^a-z])l($|[^a-z])/.test(raw) || key.endsWith('l')
    const right = raw.includes('right') || /(^|[^a-z])r($|[^a-z])/.test(raw) || key.endsWith('r')
    const isForearm = /forearm|lowerarm|elbow/.test(key)
    const isUpperArm =
      !isForearm && /arm/.test(key) && !/hand|finger|thumb|shoulder|clavicle|twist/.test(key)
    const isThigh = /upleg|upperleg|thigh/.test(key)
    const isShin = !isThigh && /shin|calf|lowerleg|leg/.test(key)

    if (!pose.hips && /hips|pelvis/.test(key)) {
      pose.hips = node
      return
    }
    if (!pose.spine && /spine|chest|torso|waist/.test(key)) {
      pose.spine = node
      return
    }
    if (!pose.head && /head/.test(key) && !/forehead/.test(key)) {
      pose.head = node
      return
    }
    if (!neck && /neck/.test(key)) neck = node
    if (isForearm) {
      if (left && !pose.forearmL) pose.forearmL = node
      else if (right && !pose.forearmR) pose.forearmR = node
      return
    }
    if (isUpperArm) {
      if (left && !pose.upperArmL) pose.upperArmL = node
      else if (right && !pose.upperArmR) pose.upperArmR = node
      return
    }
    if (isThigh) {
      if (left && !pose.thighL) pose.thighL = node
      else if (right && !pose.thighR) pose.thighR = node
      return
    }
    if (isShin) {
      if (left && !pose.shinL) pose.shinL = node
      else if (right && !pose.shinR) pose.shinR = node
    }
  })
  if (!pose.head) pose.head = neck
  return pose
}

function captureRest(pose: RigPose): Map<THREE.Object3D, RestTransform> {
  const rest = new Map<THREE.Object3D, RestTransform>()
  for (const key of POSE_KEYS) {
    const node = pose[key]
    if (!node || rest.has(node)) continue
    rest.set(node, { position: node.position.clone(), quaternion: node.quaternion.clone() })
  }
  return rest
}

function attachSpeechAnchor(object: THREE.Group, pose: RigPose): THREE.Object3D {
  const anchor = new THREE.Object3D()
  anchor.name = 'speech-anchor'
  if (pose.head) {
    object.updateMatrixWorld(true)
    const scale = pose.head.getWorldScale(new THREE.Vector3())
    const scaleY = Math.abs(scale.y) > 1e-6 ? Math.abs(scale.y) : 1
    anchor.position.set(0, SPEECH_ANCHOR_Y / scaleY, 0)
    pose.head.add(anchor)
  } else {
    anchor.position.set(0, TARGET_HEIGHT, 0)
    object.add(anchor)
  }
  return anchor
}

function wrapLoadedScene(id: RiggedCharacterId, scene: THREE.Object3D): THREE.Group {
  scene.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(scene)
  if (bounds.isEmpty()) throw new Error(`Rigged character ${id} has no bounds`)
  const size = bounds.getSize(new THREE.Vector3())
  if (!(size.y > 0)) throw new Error(`Rigged character ${id} has zero height`)
  const scale = TARGET_HEIGHT / size.y
  const centerX = (bounds.min.x + bounds.max.x) / 2
  const centerZ = (bounds.min.z + bounds.max.z) / 2

  const object = new THREE.Group()
  object.name = id
  object.userData.characterId = id
  object.userData.visualScale = scale
  const visual = new THREE.Group()
  visual.name = `${id}-visual`
  visual.scale.setScalar(scale)
  visual.position.set(-centerX * scale, -bounds.min.y * scale, -centerZ * scale)
  object.add(visual)
  visual.add(scene)
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    node.castShadow = true
    node.receiveShadow = true
    if (node instanceof THREE.SkinnedMesh) node.frustumCulled = false
  })
  return object
}

function buildLoadedRig(
  id: RiggedCharacterId,
  scene: THREE.Object3D,
  animations: readonly THREE.AnimationClip[]
): RigBuild {
  const object = wrapLoadedScene(id, scene)
  const pose = findPoseBones(scene)
  const rest = captureRest(pose)
  const speechAnchor = attachSpeechAnchor(object, pose)
  const clips = mapClips(animations)
  const actions = new Map<CharacterClipName, THREE.AnimationAction>()
  let mixer: THREE.AnimationMixer | null = null
  if (clips.size > 0) {
    mixer = new THREE.AnimationMixer(scene)
    for (const [name, clip] of clips) {
      const action = mixer.clipAction(clip)
      action.enabled = true
      actions.set(name, action)
    }
  }
  return {
    object,
    pose,
    rest,
    speechAnchor,
    mixer,
    mixerRoot: mixer ? scene : null,
    actions,
    clips,
    hipOffsetScale: 1 / Number(object.userData.visualScale)
  }
}

function computeSkinWeights(x: number, y: number, out: Float32Array): void {
  out.fill(0)
  const absX = Math.abs(x)
  const sideLeft = smoothstep(-CENTER_X, CENTER_X, x)
  const sideRight = 1 - sideLeft

  const armness =
    smoothstep(ARM_INNER_X, ARM_OUTER_X, absX) *
    smoothstep(ARM_LOW_Y, ARM_HIGH_Y, y) *
    (1 - smoothstep(SHOULDER_TOP_Y, SHOULDER_END_Y, y))
  const headness = smoothstep(HEAD_START_Y, HEAD_FULL_Y, y) * (1 - armness)
  const legness = (1 - smoothstep(HIP_BLEND_START_Y, HIP_BLEND_END_Y, y)) * (1 - armness)
  const torso = Math.max(0, 1 - armness - headness - legness)
  const elbowUpper = smoothstep(ELBOW_START_Y, ELBOW_END_Y, y)
  const kneeThigh = smoothstep(KNEE_START_Y, KNEE_END_Y, y)
  const spinePart = smoothstep(SPINE_START_Y, SPINE_END_Y, y)

  out[BONE_HEAD] += headness
  out[BONE_UPPER_ARM_L] += armness * sideLeft * elbowUpper
  out[BONE_FOREARM_L] += armness * sideLeft * (1 - elbowUpper)
  out[BONE_UPPER_ARM_R] += armness * sideRight * elbowUpper
  out[BONE_FOREARM_R] += armness * sideRight * (1 - elbowUpper)
  out[BONE_THIGH_L] += legness * sideLeft * kneeThigh
  out[BONE_SHIN_L] += legness * sideLeft * (1 - kneeThigh)
  out[BONE_THIGH_R] += legness * sideRight * kneeThigh
  out[BONE_SHIN_R] += legness * sideRight * (1 - kneeThigh)
  out[BONE_SPINE] += torso * spinePart
  out[BONE_HIPS] += torso * (1 - spinePart)
}

interface WeightEntry {
  index: number
  weight: number
}

function writeSkinAttributes(
  rowOffset: number,
  vertex: number,
  sourceWeights: Float32Array,
  entries: WeightEntry[],
  indices: Uint16Array,
  weights: Float32Array
): void {
  entries.length = 0
  let total = 0
  for (let index = 0; index < BONE_COUNT; index += 1) {
    const weight = sourceWeights[rowOffset + index] ?? 0
    if (weight <= 1e-4) continue
    entries.push({ index, weight })
    total += weight
  }
  const offset = vertex * 4
  if (total <= 1e-6) {
    indices[offset] = BONE_HIPS
    weights[offset] = 1
    return
  }
  entries.sort((a, b) => b.weight - a.weight)
  const count = Math.min(4, entries.length)
  let chosen = 0
  for (let slot = 0; slot < count; slot += 1) {
    const entry = entries[slot]
    if (entry) chosen += entry.weight
  }
  for (let slot = 0; slot < 4; slot += 1) {
    const entry = slot < count ? entries[slot] : undefined
    if (!entry) {
      indices[offset + slot] = 0
      weights[offset + slot] = 0
      continue
    }
    indices[offset + slot] = entry.index
    weights[offset + slot] = entry.weight / chosen
  }
}

function smoothSkinWeights(
  positions: Float32Array,
  index: THREE.BufferAttribute | null,
  count: number,
  weights: Float32Array
): void {
  const representative = new Int32Array(count)
  const welded = new Map<string, number>()
  for (let i = 0; i < count; i += 1) {
    const key = `${Math.round(positions[i * 3] * SKIN_WELD_PRECISION)},${Math.round(
      positions[i * 3 + 1] * SKIN_WELD_PRECISION
    )},${Math.round(positions[i * 3 + 2] * SKIN_WELD_PRECISION)}`
    const existing = welded.get(key)
    if (existing === undefined) {
      welded.set(key, i)
      representative[i] = i
    } else {
      representative[i] = existing
    }
  }

  const neighborSets = new Map<number, Set<number>>()
  const link = (a: number, b: number): void => {
    const rootA = representative[a] ?? a
    const rootB = representative[b] ?? b
    if (rootA === rootB) return
    let setA = neighborSets.get(rootA)
    if (!setA) {
      setA = new Set()
      neighborSets.set(rootA, setA)
    }
    setA.add(rootB)
    let setB = neighborSets.get(rootB)
    if (!setB) {
      setB = new Set()
      neighborSets.set(rootB, setB)
    }
    setB.add(rootA)
  }
  const indices = index ? (index.array as ArrayLike<number>) : null
  if (indices) {
    for (let i = 0; i + 2 < indices.length; i += 3) {
      link(indices[i] ?? 0, indices[i + 1] ?? 0)
      link(indices[i + 1] ?? 0, indices[i + 2] ?? 0)
      link(indices[i + 2] ?? 0, indices[i] ?? 0)
    }
  } else {
    for (let i = 0; i + 2 < count; i += 3) {
      link(i, i + 1)
      link(i + 1, i + 2)
      link(i + 2, i)
    }
  }

  const neighborLists = new Map<number, number[]>()
  neighborSets.forEach((set, id) => neighborLists.set(id, [...set]))
  if (neighborLists.size === 0) return
  const snapshot = new Float32Array(weights.length)
  for (let iteration = 0; iteration < SKIN_SMOOTH_ITERATIONS; iteration += 1) {
    snapshot.set(weights)
    neighborLists.forEach((neighbors, id) => {
      const base = id * BONE_COUNT
      const neighborScale = SKIN_SMOOTH_FACTOR / neighbors.length
      for (let bone = 0; bone < BONE_COUNT; bone += 1) {
        let sum = 0
        for (const neighbor of neighbors) sum += snapshot[neighbor * BONE_COUNT + bone] ?? 0
        weights[base + bone] =
          (snapshot[base + bone] ?? 0) * (1 - SKIN_SMOOTH_FACTOR) + sum * neighborScale
      }
    })
    for (let i = 0; i < count; i += 1) {
      const root = representative[i] ?? i
      if (root === i) continue
      const from = root * BONE_COUNT
      const to = i * BONE_COUNT
      for (let bone = 0; bone < BONE_COUNT; bone += 1) {
        weights[to + bone] = weights[from + bone] ?? 0
      }
    }
  }
}

function buildSkinnedGeometry(
  source: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  normalMatrix: THREE.Matrix3
): THREE.BufferGeometry {
  const position = source.getAttribute('position')
  if (!position) throw new Error('Static character mesh has no position attribute')
  const normal = source.getAttribute('normal')
  const uv = source.getAttribute('uv')
  const count = position.count
  const positions = new Float32Array(count * 3)
  const normals = normal ? new Float32Array(count * 3) : null
  const uvs = uv ? new Float32Array(count * 2) : null
  const skinIndices = new Uint16Array(count * 4)
  const skinWeights = new Float32Array(count * 4)
  const rawWeights = new Float32Array(count * BONE_COUNT)
  const vertex = new THREE.Vector3()
  const vertexNormal = new THREE.Vector3()
  const scratch = new Float32Array(BONE_COUNT)
  const entries: WeightEntry[] = []

  for (let i = 0; i < count; i += 1) {
    vertex.set(position.getX(i), position.getY(i), position.getZ(i)).applyMatrix4(matrix)
    positions[i * 3] = vertex.x
    positions[i * 3 + 1] = vertex.y
    positions[i * 3 + 2] = vertex.z
    if (normals && normal) {
      vertexNormal
        .set(normal.getX(i), normal.getY(i), normal.getZ(i))
        .applyMatrix3(normalMatrix)
        .normalize()
      normals[i * 3] = vertexNormal.x
      normals[i * 3 + 1] = vertexNormal.y
      normals[i * 3 + 2] = vertexNormal.z
    }
    if (uvs && uv) {
      uvs[i * 2] = uv.getX(i)
      uvs[i * 2 + 1] = uv.getY(i)
    }
    computeSkinWeights(vertex.x, vertex.y, scratch)
    rawWeights.set(scratch, i * BONE_COUNT)
  }

  smoothSkinWeights(positions, source.getIndex(), count, rawWeights)
  for (let i = 0; i < count; i += 1) {
    writeSkinAttributes(i * BONE_COUNT, i, rawWeights, entries, skinIndices, skinWeights)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  if (normals) geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  if (uvs) geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4))
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4))
  const index = source.getIndex()
  if (index) geometry.setIndex(new THREE.BufferAttribute(index.array.slice(), 1))
  for (const group of source.groups) {
    geometry.addGroup(group.start, group.count, group.materialIndex)
  }
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

function buildStaticRig(
  id: RiggedCharacterId,
  scene: THREE.Object3D,
  meshes: readonly THREE.Mesh[]
): RigBuild {
  if (meshes.length === 0) throw new Error(`Rigged character ${id} has no mesh`)
  scene.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(scene)
  if (bounds.isEmpty()) throw new Error(`Rigged character ${id} has no bounds`)
  const size = bounds.getSize(new THREE.Vector3())
  if (!(size.y > 0)) throw new Error(`Rigged character ${id} has zero height`)
  const scale = TARGET_HEIGHT / size.y
  const centerX = (bounds.min.x + bounds.max.x) / 2
  const centerZ = (bounds.min.z + bounds.max.z) / 2
  const normalize = new THREE.Matrix4()
    .makeTranslation(-centerX, -bounds.min.y, -centerZ)
    .premultiply(new THREE.Matrix4().makeScale(scale, scale, scale))
  const sceneInverse = scene.matrixWorld.clone().invert()

  const object = new THREE.Group()
  object.name = id
  object.userData.characterId = id
  const characterRoot = new THREE.Group()
  characterRoot.name = `${id}-rig`
  object.add(characterRoot)

  const bone = (name: string, parent: THREE.Object3D, x: number, y: number): THREE.Bone => {
    const node = new THREE.Bone()
    node.name = name
    node.position.set(x, y, 0)
    parent.add(node)
    return node
  }
  const rootBone = bone('root', characterRoot, 0, 0)
  const hips = bone('hips', rootBone, 0, HIP_Y)
  const spine = bone('spine', hips, 0, SPINE_Y)
  const head = bone('head', spine, 0, HEAD_Y)
  const upperArmL = bone('upperArmL', spine, SHOULDER_X, SHOULDER_Y)
  const upperArmR = bone('upperArmR', spine, -SHOULDER_X, SHOULDER_Y)
  const forearmL = bone('forearmL', upperArmL, 0, -UPPER_ARM_LENGTH)
  const forearmR = bone('forearmR', upperArmR, 0, -UPPER_ARM_LENGTH)
  const thighL = bone('thighL', hips, HIP_X, 0)
  const thighR = bone('thighR', hips, -HIP_X, 0)
  const shinL = bone('shinL', thighL, 0, -THIGH_LENGTH)
  const shinR = bone('shinR', thighR, 0, -THIGH_LENGTH)
  const boneList = [
    rootBone,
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

  characterRoot.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(boneList)

  const sourceGeometries = new Set<THREE.BufferGeometry>()
  for (const mesh of meshes) {
    sourceGeometries.add(mesh.geometry)
    const local = new THREE.Matrix4().multiplyMatrices(sceneInverse, mesh.matrixWorld)
    const matrix = new THREE.Matrix4().multiplyMatrices(normalize, local)
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix)
    const geometry = buildSkinnedGeometry(mesh.geometry, matrix, normalMatrix)
    const skinned = new THREE.SkinnedMesh(geometry, mesh.material)
    skinned.name = mesh.name || `${id}-mesh`
    skinned.castShadow = true
    skinned.receiveShadow = true
    skinned.frustumCulled = false
    characterRoot.add(skinned)
    skinned.bind(skeleton, new THREE.Matrix4())
  }
  sourceGeometries.forEach((geometry) => geometry.dispose())

  const pose: RigPose = {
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
  }
  const rest = captureRest(pose)
  const speechAnchor = attachSpeechAnchor(object, pose)
  return {
    object,
    pose,
    rest,
    speechAnchor,
    mixer: null,
    mixerRoot: null,
    actions: new Map(),
    clips: new Map(),
    hipOffsetScale: 1
  }
}

function createRuntime(id: RiggedCharacterId, build: RigBuild): ReactiveCharacterRig {
  const { object, pose, rest, speechAnchor, mixer, mixerRoot, actions, clips, hipOffsetScale } =
    build
  const style = CHARACTER_STYLES[id]

  const hasClip = (name: CharacterClipName): boolean => actions.has(name)
  const hasIdleClip = hasClip('idle')
  const hasWalkClip = hasClip('walk')
  const hasJumpClip = hasClip('jump')
  const hasSitClip = hasClip('sit')
  const hasTalkClip = hasClip('talk')
  const hasWaveClip = hasClip('wave')
  const clipDuration = (name: CharacterClipName, fallback: number): number => {
    const duration = clips.get(name)?.duration ?? 0
    return duration > 0.05 ? duration : fallback
  }

  const baseQuats = new Map<THREE.Object3D, THREE.Quaternion>()
  const basePositions = new Map<THREE.Object3D, THREE.Vector3>()
  for (const node of rest.keys()) {
    const transform = rest.get(node)
    baseQuats.set(node, transform ? transform.quaternion.clone() : new THREE.Quaternion())
    basePositions.set(node, transform ? transform.position.clone() : new THREE.Vector3())
  }

  const rotationDeltas = new Map<THREE.Object3D, THREE.Euler>()
  const quatScratch = new THREE.Quaternion()
  let hipOffset = 0
  let hipShiftX = 0
  let hipShiftZ = 0

  const addRotation = (node: THREE.Object3D | null, x: number, y: number, z: number): void => {
    if (!node) return
    let euler = rotationDeltas.get(node)
    if (!euler) {
      euler = new THREE.Euler()
      rotationDeltas.set(node, euler)
    }
    euler.x += x
    euler.y += y
    euler.z += z
  }
  const addHipOffset = (amount: number): void => {
    hipOffset += amount
  }
  const addHipShift = (x: number, z: number): void => {
    hipShiftX += x
    hipShiftZ += z
  }

  const resetToRest = (): void => {
    for (const [node, transform] of rest) {
      node.position.copy(transform.position)
      node.quaternion.copy(transform.quaternion)
    }
    for (const [node, quat] of baseQuats) {
      const transform = rest.get(node)
      if (transform) quat.copy(transform.quaternion)
    }
    for (const [node, position] of basePositions) {
      const transform = rest.get(node)
      if (transform) position.copy(transform.position)
    }
  }

  // The mixer skips writing a track whose sampled value did not change, so procedural overlays
  // must start from the cached mixer pose instead of the already-offset pose from last frame.
  const restoreBase = (): void => {
    for (const [node, quat] of baseQuats) node.quaternion.copy(quat)
    for (const [node, position] of basePositions) node.position.copy(position)
  }

  const captureBase = (): void => {
    for (const [node, quat] of baseQuats) quat.copy(node.quaternion)
    for (const [node, position] of basePositions) position.copy(node.position)
  }

  const applyAccumulated = (): void => {
    for (const [node, euler] of rotationDeltas) {
      quatScratch.setFromEuler(euler)
      const base = baseQuats.get(node)
      if (base) node.quaternion.copy(base).multiply(quatScratch)
      else node.quaternion.copy(quatScratch)
    }
    rotationDeltas.clear()
    if (pose.hips) {
      const basePosition = basePositions.get(pose.hips)
      if (basePosition) pose.hips.position.copy(basePosition)
      pose.hips.position.x += hipShiftX * hipOffsetScale
      pose.hips.position.y += hipOffset * hipOffsetScale
      pose.hips.position.z += hipShiftZ * hipOffsetScale
    }
    hipOffset = 0
    hipShiftX = 0
    hipShiftZ = 0
  }

  const applyIdle = (elapsed: number): void => {
    const phase = elapsed + style.idlePhase
    const breath = Math.sin(phase * 1.5)
    const breathLag = Math.sin(phase * 1.5 - 0.55)
    const shift = Math.sin(phase * 0.37)
    const shiftLag = Math.sin(phase * 0.37 - 0.5)
    const look = Math.sin(phase * 0.58)
    const nod = Math.sin(phase * 0.9)
    addRotation(pose.hips, 0, shift * 0.012, shiftLag * 0.018)
    addRotation(pose.spine, breath * 0.022 + breathLag * 0.006, shift * 0.03, -shift * 0.014)
    addRotation(pose.head, breathLag * 0.01 + nod * 0.018, look * 0.095, shiftLag * 0.02)
    addRotation(pose.upperArmL, breathLag * 0.012, 0, 0.045 + breath * 0.016 + shift * 0.02)
    addRotation(pose.upperArmR, breathLag * 0.012, 0, -0.045 - breath * 0.016 + shift * 0.02)
    addRotation(pose.forearmL, breathLag * 0.01, 0, 0.02 + shiftLag * 0.012)
    addRotation(pose.forearmR, breathLag * 0.01, 0, -0.02 - shiftLag * 0.012)
    addHipShift(shift * 0.012, 0)
  }

  const legVerticalReach = (thigh: number, knee: number): number =>
    THIGH_LENGTH * Math.cos(thigh) + SHIN_LENGTH * Math.cos(thigh + knee)

  const applyWalkPose = (phase: number): void => {
    const swing = Math.sin(phase)
    const stride = style.stride
    const thighL = -swing * stride
    const thighR = swing * stride
    const kneeL = Math.pow(Math.max(0, Math.cos(phase - 0.15)), 1.4) * 0.7
    const kneeR = Math.pow(Math.max(0, Math.cos(phase + Math.PI - 0.15)), 1.4) * 0.7
    addRotation(pose.thighL, thighL, 0, 0)
    addRotation(pose.thighR, thighR, 0, 0)
    addRotation(pose.shinL, kneeL, 0, 0)
    addRotation(pose.shinR, kneeR, 0, 0)
    const restReach = THIGH_LENGTH + SHIN_LENGTH
    const reach = Math.max(legVerticalReach(thighL, kneeL), legVerticalReach(thighR, kneeR))
    addHipOffset(Math.max(-WALK_BOUNCE * 2.5, (reach - restReach) * WALK_CONTACT))
    addRotation(pose.upperArmL, swing * 0.42, 0, 0.06 + Math.cos(phase) * 0.015)
    addRotation(pose.upperArmR, -swing * 0.42, 0, -0.06 + Math.cos(phase) * 0.015)
    addRotation(pose.forearmL, -0.22 - Math.max(0, swing) * 0.2, 0, 0)
    addRotation(pose.forearmR, -0.22 - Math.max(0, -swing) * 0.2, 0, 0)
    addRotation(pose.hips, 0, swing * 0.08, Math.cos(phase) * 0.03)
    addRotation(pose.spine, 0.04, -swing * 0.11, -Math.cos(phase) * 0.018)
    addRotation(pose.head, -0.01, swing * 0.045, Math.cos(phase) * 0.01)
  }

  const applyWavePose = (time: number, duration: number): void => {
    const envelope = smoothstep(0, 0.28, time) * (1 - smoothstep(duration - 0.4, duration, time))
    if (envelope <= 0) return
    const oscillate = Math.sin(time * WAVE_FREQUENCY)
    const oscillateDelayed = Math.sin(time * WAVE_FREQUENCY + 0.7)
    addRotation(pose.upperArmL, -0.18 * envelope, 0, (2.05 + oscillate * 0.1) * envelope)
    addRotation(pose.forearmL, -0.12 * envelope, 0, (0.32 + oscillateDelayed * 0.5) * envelope)
    addRotation(pose.head, 0, 0, 0.05 * envelope)
  }

  const applySitPose = (amount: number): void => {
    const raw = THREE.MathUtils.clamp(amount, 0, 1)
    const t = raw * raw * (3 - 2 * raw)
    const anticipation = Math.sin(Math.PI * raw)
    addHipOffset((SIT_HIP - HIP_Y) * t)
    addRotation(pose.thighL, -SIT_THIGH * t, 0, 0)
    addRotation(pose.thighR, -SIT_THIGH * t, 0, 0)
    addRotation(pose.shinL, SIT_SHIN * t, 0, 0)
    addRotation(pose.shinR, SIT_SHIN * t, 0, 0)
    addRotation(pose.spine, SIT_LEAN * t + SIT_ANTICIPATION * anticipation, 0, 0)
    addRotation(pose.head, -0.06 * t + 0.05 * anticipation, 0, 0)
    addRotation(pose.upperArmL, -0.1 * anticipation, 0, 0.03 * anticipation)
    addRotation(pose.upperArmR, -0.1 * anticipation, 0, -0.03 * anticipation)
    addRotation(pose.forearmL, -0.18 * anticipation, 0, 0)
    addRotation(pose.forearmR, -0.18 * anticipation, 0, 0)
  }

  const bumpWindow = (
    value: number,
    riseStart: number,
    riseEnd: number,
    fallStart: number,
    fallEnd: number
  ): number => smoothstep(riseStart, riseEnd, value) * (1 - smoothstep(fallStart, fallEnd, value))

  const applyJumpPose = (progress: number): void => {
    const p = THREE.MathUtils.clamp(progress, 0, 1)
    const takeoff = 0.16
    const landing = 0.82
    const airTime = THREE.MathUtils.clamp((p - takeoff) / (landing - takeoff), 0, 1)
    const arc = Math.sin(Math.PI * airTime)
    const crouch = bumpWindow(p, 0, 0.12, 0.16, 0.28)
    const tuck = bumpWindow(p, 0.26, 0.4, 0.6, 0.78)
    const absorb = bumpWindow(p, 0.8, 0.86, 0.9, 1)
    addHipOffset(JUMP_HEIGHT * arc - JUMP_CROUCH * crouch - JUMP_LAND * absorb)
    addRotation(pose.thighL, -0.38 * crouch - 0.5 * tuck - 0.42 * absorb, 0, 0)
    addRotation(pose.thighR, -0.38 * crouch - 0.5 * tuck - 0.42 * absorb, 0, 0)
    addRotation(pose.shinL, 0.68 * crouch + 0.8 * tuck + 0.72 * absorb, 0, 0)
    addRotation(pose.shinR, 0.68 * crouch + 0.8 * tuck + 0.72 * absorb, 0, 0)
    addRotation(pose.spine, 0.16 * crouch + 0.06 * tuck + 0.2 * absorb, 0, 0)
    addRotation(pose.head, -0.05 * crouch - 0.05 * tuck - 0.04 * absorb, 0, 0)
    const armBack = 0.34 * crouch + 0.42 * tuck - 0.32 * absorb
    const armOut = 0.35 * crouch + 0.9 * tuck + 0.3 * absorb
    addRotation(pose.upperArmL, armBack, 0, armOut)
    addRotation(pose.upperArmR, armBack, 0, -armOut)
    addRotation(pose.forearmL, -0.34 * tuck - 0.18 * absorb, 0, 0.5 * tuck + 0.15 * crouch)
    addRotation(pose.forearmR, -0.34 * tuck - 0.18 * absorb, 0, -0.5 * tuck - 0.15 * crouch)
  }

  const applyTalkPose = (time: number, duration: number): void => {
    const envelope = smoothstep(0, 0.32, time) * (1 - smoothstep(duration - 0.45, duration, time))
    if (envelope <= 0) return
    const beat = Math.sin(time * 5.6)
    const beatLag = Math.sin(time * 5.6 - 0.7)
    const phrase = Math.sin(time * 2.3)
    const phraseLag = Math.sin(time * 2.3 - 0.6)
    const leftLift = 0.42 + 0.3 * beat + 0.12 * phrase
    const rightLift = 0.42 - 0.3 * beatLag + 0.1 * phraseLag
    addRotation(pose.upperArmL, -0.3 * envelope, 0, leftLift * envelope)
    addRotation(pose.upperArmR, -0.3 * envelope, 0, -rightLift * envelope)
    addRotation(
      pose.forearmL,
      (-0.2 - 0.08 * phrase) * envelope,
      0,
      (0.3 + 0.22 * beatLag) * envelope
    )
    addRotation(
      pose.forearmR,
      (-0.2 + 0.08 * phraseLag) * envelope,
      0,
      (-0.3 - 0.22 * beat) * envelope
    )
    addRotation(
      pose.head,
      (0.05 + 0.025 * beat) * envelope,
      0.3 * phrase * envelope,
      0.045 * phraseLag * envelope
    )
    addRotation(pose.spine, 0.03 * envelope, -0.06 * phrase * envelope, 0.02 * phraseLag * envelope)
    addRotation(pose.hips, 0, 0.02 * phraseLag * envelope, 0)
    addHipOffset(-TALK_DIP * envelope * (0.7 + 0.3 * Math.abs(beat)))
  }

  const applyReactionPose = (kind: CharacterReaction, time: number, duration: number): void => {
    const envelope = smoothstep(0, 0.22, time) * (1 - smoothstep(duration - 0.35, duration, time))
    if (envelope <= 0) return
    if (kind === 'run') {
      const phase = time * 12
      const swing = Math.sin(phase)
      const stride = Math.min(0.72, style.stride * 1.45)
      const thighL = -swing * stride
      const thighR = swing * stride
      const kneeL = Math.pow(Math.max(0, Math.cos(phase - 0.15)), 1.3) * 1.05
      const kneeR = Math.pow(Math.max(0, Math.cos(phase + Math.PI - 0.15)), 1.3) * 1.05
      addRotation(pose.thighL, thighL * envelope, 0, 0)
      addRotation(pose.thighR, thighR * envelope, 0, 0)
      addRotation(pose.shinL, kneeL * envelope, 0, 0)
      addRotation(pose.shinR, kneeR * envelope, 0, 0)
      const restReach = THIGH_LENGTH + SHIN_LENGTH
      const reach = Math.max(legVerticalReach(thighL, kneeL), legVerticalReach(thighR, kneeR))
      addHipOffset(Math.max(-TARGET_HEIGHT * 0.035, (reach - restReach) * 0.5) * envelope)
      addRotation(pose.hips, 0, swing * 0.08 * envelope, 0)
      addRotation(pose.spine, 0.16 * envelope, -swing * 0.12 * envelope, 0)
      addRotation(pose.head, -0.08 * envelope, swing * 0.05 * envelope, 0)
      addRotation(pose.upperArmL, -swing * 0.62 * envelope, 0, 0.14 * envelope)
      addRotation(pose.upperArmR, swing * 0.62 * envelope, 0, -0.14 * envelope)
      addRotation(pose.forearmL, (-1.1 + 0.15 * swing) * envelope, 0, 0.1 * envelope)
      addRotation(pose.forearmR, (-1.1 - 0.15 * swing) * envelope, 0, -0.1 * envelope)
      return
    }
    if (kind === 'dance') {
      const beat = time * 4.4
      const sway = Math.sin(beat)
      const swayLag = Math.sin(beat - 0.55)
      const bounce = Math.sin(beat * 2)
      addHipShift(sway * 0.03 * envelope, 0)
      addHipOffset(-TARGET_HEIGHT * 0.012 * (0.5 + 0.5 * Math.abs(bounce)) * envelope)
      addRotation(pose.hips, 0, sway * 0.12 * envelope, swayLag * 0.1 * envelope)
      addRotation(
        pose.spine,
        (0.04 + 0.03 * bounce) * envelope,
        -sway * 0.12 * envelope,
        -swayLag * 0.12 * envelope
      )
      addRotation(
        pose.head,
        0.03 * bounce * envelope,
        swayLag * 0.12 * envelope,
        swayLag * 0.09 * envelope
      )
      addRotation(pose.thighL, (-0.12 - Math.max(0, sway) * 0.18) * envelope, 0, 0)
      addRotation(pose.thighR, (-0.12 - Math.max(0, -sway) * 0.18) * envelope, 0, 0)
      addRotation(pose.shinL, (0.18 + Math.max(0, sway) * 0.22) * envelope, 0, 0)
      addRotation(pose.shinR, (0.18 + Math.max(0, -sway) * 0.22) * envelope, 0, 0)
      addRotation(pose.upperArmL, -0.3 * envelope, 0, (1.25 + 0.55 * sway) * envelope)
      addRotation(pose.upperArmR, -0.3 * envelope, 0, (-1.25 + 0.55 * sway) * envelope)
      addRotation(
        pose.forearmL,
        (-0.55 + 0.25 * swayLag) * envelope,
        0,
        (0.35 + 0.3 * sway) * envelope
      )
      addRotation(
        pose.forearmR,
        (-0.55 - 0.25 * swayLag) * envelope,
        0,
        (-0.35 + 0.3 * sway) * envelope
      )
      return
    }
    if (kind === 'laugh') {
      const chuckle = Math.sin(time * 10.5) * (0.65 + 0.35 * Math.sin(time * 2.4))
      const sway = Math.sin(time * 2.2)
      addHipOffset(-TARGET_HEIGHT * 0.008 * (0.5 + 0.5 * Math.abs(chuckle)) * envelope)
      addRotation(
        pose.spine,
        (-0.05 + 0.05 * chuckle) * envelope,
        sway * 0.04 * envelope,
        sway * 0.03 * envelope
      )
      addRotation(
        pose.head,
        (-0.12 - 0.05 * chuckle) * envelope,
        sway * 0.07 * envelope,
        0.06 * Math.sin(time * 2.2 - 0.4) * envelope
      )
      addRotation(
        pose.upperArmL,
        0.08 * chuckle * envelope,
        0,
        (0.12 + 0.06 * Math.abs(chuckle)) * envelope
      )
      addRotation(
        pose.upperArmR,
        0.08 * chuckle * envelope,
        0,
        -(0.12 + 0.06 * Math.abs(chuckle)) * envelope
      )
      addRotation(pose.forearmL, (-0.28 + 0.06 * chuckle) * envelope, 0, 0.16 * envelope)
      addRotation(pose.forearmR, (-0.28 + 0.06 * chuckle) * envelope, 0, -0.16 * envelope)
      addRotation(pose.hips, 0, sway * 0.03 * envelope, 0)
      return
    }
    const sweep = Math.sin(time * 2.1)
    const sweepLag = Math.sin(time * 2.1 - 0.45)
    addRotation(
      pose.head,
      (0.03 + 0.025 * Math.sin(time * 3.4)) * envelope,
      0.62 * sweep * envelope,
      0.05 * sweepLag * envelope
    )
    addRotation(pose.spine, 0.01 * envelope, 0.2 * sweepLag * envelope, 0.015 * sweepLag * envelope)
    addRotation(pose.hips, 0, 0.05 * sweepLag * envelope, 0)
    addRotation(pose.upperArmL, 0, 0, 0.02 * envelope)
    addRotation(pose.upperArmR, 0, 0, -0.02 * envelope)
  }

  let currentAction: THREE.AnimationAction | null = null

  const playAction = (name: CharacterClipName, loop: boolean, fade: number): void => {
    if (!mixer) return
    const next = actions.get(name)
    if (!next) return
    if (currentAction === next && loop) return
    if (currentAction && currentAction !== next) currentAction.fadeOut(fade)
    next.reset()
    next.enabled = true
    next.setEffectiveTimeScale(1)
    next.setEffectiveWeight(1)
    if (loop) {
      next.setLoop(THREE.LoopRepeat, Infinity)
    } else {
      next.setLoop(THREE.LoopOnce, 1)
      next.clampWhenFinished = true
    }
    if (fade > 0) next.fadeIn(fade)
    next.play()
    currentAction = next
  }

  const fadeToIdle = (fade = CLIP_FADE): void => {
    if (!mixer) {
      currentAction = null
      return
    }
    if (hasIdleClip) {
      playAction('idle', true, fade)
      return
    }
    if (currentAction) currentAction.fadeOut(fade)
    currentAction = null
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
  let walkPhase = 0
  let waveElapsed = -1
  let waveDuration = WAVE_DURATION
  let lastReducedMotion = false
  let sitAmount = 0
  let sitting = false
  let sitTarget = 0
  let sitTransition = false
  let clipTransition = 0
  let action: 'jump' | 'talk' | null = null
  let actionElapsed = 0
  let actionDuration = JUMP_DURATION
  let reactionState: CharacterReaction | null = null
  let reactionElapsed = 0
  let reactionDuration = REACTION_DURATIONS.run
  let speech: SpeechBubble | null = null
  let disposed = false

  if (mixer && hasIdleClip) playAction('idle', true, 0)

  const returnToBase = (fade = CLIP_FADE): void => {
    if (sitting && hasSitClip) playAction('sit', false, fade)
    else fadeToIdle(fade)
  }

  const clearReaction = (): void => {
    if (!reactionState) return
    const previous = reactionState
    reactionState = null
    reactionElapsed = 0
    if (currentAction === actions.get(previous)) {
      if (sitting && hasSitClip) playAction('sit', false, CLIP_FADE)
      else fadeToIdle(CLIP_FADE)
    }
  }

  const snapToWalkTarget = (): void => {
    object.position.x = walkTargetX
    object.position.z = walkTargetZ
    object.rotation.y = walkYaw
    walking = false
    walkElapsed = 0
  }

  const update = (delta: number, elapsed: number, reducedMotion: boolean): boolean => {
    if (disposed) return false
    if (reducedMotion) {
      if (!lastReducedMotion && mixer) {
        mixer.stopAllAction()
        currentAction = null
      }
      if (walking) snapToWalkTarget()
      if (action) {
        action = null
        actionElapsed = 0
      }
      reactionState = null
      reactionElapsed = 0
      waveElapsed = -1
      clipTransition = 0
      if (sitTransition) {
        sitAmount = sitTarget
        sitting = sitTarget === 1
        sitTransition = false
      }
      if (hasSitClip) sitAmount = sitting ? 1 : 0
      lastReducedMotion = true
      resetToRest()
      rotationDeltas.clear()
      hipOffset = 0
      if (sitting) applySitPose(1)
      applyAccumulated()
      return false
    }
    if (lastReducedMotion) {
      lastReducedMotion = false
      if (mixer && hasIdleClip) {
        if (sitting && hasSitClip) playAction('sit', false, 0)
        else playAction('idle', true, 0)
      }
    }
    const dt = THREE.MathUtils.clamp(delta, 0, MAX_DELTA)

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
        if (hasWalkClip && currentAction === actions.get('walk')) returnToBase(CLIP_FADE)
      } else {
        walkPhase = ((walkDistance * eased) / STRIDE_LENGTH) * Math.PI * 2
      }
    }
    if (waveElapsed >= 0) {
      waveElapsed += dt
      if (waveElapsed >= waveDuration) {
        waveElapsed = -1
        if (currentAction === actions.get('wave')) returnToBase(CLIP_FADE)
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
    if (clipTransition > 0) clipTransition = Math.max(0, clipTransition - dt)
    if (action) {
      actionElapsed += dt
      if (actionElapsed >= actionDuration) {
        const finished = action
        action = null
        actionElapsed = 0
        if (currentAction === actions.get(finished)) returnToBase(CLIP_FADE)
      }
    }
    if (reactionState) {
      reactionElapsed += dt
      if (reactionElapsed >= reactionDuration) {
        const finishedReaction = reactionState
        reactionState = null
        reactionElapsed = 0
        if (currentAction === actions.get(finishedReaction)) returnToBase(CLIP_FADE)
      }
    }

    let proceduralIdle = true
    if (mixer) {
      if (currentAction) {
        restoreBase()
        mixer.update(dt)
        captureBase()
        proceduralIdle = false
      } else {
        mixer.update(dt)
        resetToRest()
      }
    } else {
      resetToRest()
    }

    rotationDeltas.clear()
    hipOffset = 0
    if (proceduralIdle) applyIdle(elapsed)
    if (walking && !hasWalkClip) applyWalkPose(walkPhase)
    if (waveElapsed >= 0 && !hasWaveClip) applyWavePose(waveElapsed, waveDuration)
    if (!hasSitClip && (sitAmount > 0 || sitting)) applySitPose(sitAmount)
    if (action === 'jump' && !hasJumpClip) {
      applyJumpPose(THREE.MathUtils.clamp(actionElapsed / actionDuration, 0, 1))
    } else if (action === 'talk' && !hasTalkClip) {
      applyTalkPose(actionElapsed, actionDuration)
    }
    if (reactionState && !hasClip(reactionState)) {
      applyReactionPose(reactionState, reactionElapsed, reactionDuration)
    }
    applyAccumulated()

    return (
      walking ||
      waveElapsed >= 0 ||
      sitTransition ||
      clipTransition > 0 ||
      action !== null ||
      reactionState !== null
    )
  }

  const wave = (): void => {
    if (disposed || lastReducedMotion) return
    clearReaction()
    waveDuration = hasWaveClip ? clipDuration('wave', WAVE_DURATION) : WAVE_DURATION
    waveElapsed = 0
    if (hasWaveClip) playAction('wave', false, 0.2)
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
    if (hasWalkClip) playAction('walk', true, 0.2)
  }

  const isWalking = (): boolean => walking

  const jump = (): void => {
    if (disposed || lastReducedMotion) return
    clearReaction()
    action = 'jump'
    actionElapsed = 0
    waveElapsed = -1
    if (hasJumpClip) {
      actionDuration = clipDuration('jump', JUMP_DURATION)
      playAction('jump', false, 0.15)
    } else {
      actionDuration = JUMP_DURATION
    }
  }

  const stopClips = (): void => {
    if (!mixer) return
    mixer.stopAllAction()
    currentAction = null
  }

  const sit = (): void => {
    if (disposed) return
    clearReaction()
    action = null
    actionElapsed = 0
    if (hasSitClip) {
      waveElapsed = -1
      sitting = true
      sitAmount = 1
      sitTarget = 1
      sitTransition = false
      if (lastReducedMotion) {
        stopClips()
        clipTransition = 0
      } else {
        playAction('sit', false, CLIP_FADE)
        clipTransition = SIT_CLIP_FADE
      }
      return
    }
    sitTarget = 1
    if (lastReducedMotion) {
      sitAmount = 1
      sitting = true
      sitTransition = false
    } else {
      sitTransition = true
    }
  }

  const stand = (): void => {
    if (disposed) return
    clearReaction()
    if (hasSitClip) {
      action = null
      actionElapsed = 0
      sitting = false
      sitAmount = 0
      sitTarget = 0
      sitTransition = false
      if (lastReducedMotion) {
        stopClips()
        clipTransition = 0
      } else if (currentAction) {
        fadeToIdle(CLIP_FADE)
        clipTransition = SIT_CLIP_FADE
      }
      return
    }
    sitTarget = 0
    sitting = false
    if (lastReducedMotion) {
      sitAmount = 0
      sitTransition = false
    } else {
      sitTransition = true
    }
  }

  const talk = (): void => {
    if (disposed || lastReducedMotion) return
    clearReaction()
    action = 'talk'
    actionElapsed = 0
    waveElapsed = -1
    if (hasTalkClip) {
      actionDuration = clipDuration('talk', TALK_DURATION)
      playAction('talk', false, 0.2)
    } else {
      actionDuration = TALK_DURATION
    }
  }

  const react = (kind: CharacterReaction): void => {
    if (disposed) return
    if (lastReducedMotion) {
      reactionState = null
      reactionElapsed = 0
      return
    }
    if ((kind === 'run' || kind === 'dance') && (sitting || sitTarget === 1)) stand()
    action = null
    actionElapsed = 0
    waveElapsed = -1
    reactionState = kind
    reactionElapsed = 0
    if (hasClip(kind)) {
      reactionDuration = clipDuration(kind, REACTION_DURATIONS[kind])
      playAction(kind, false, 0.2)
    } else {
      reactionDuration = REACTION_DURATIONS[kind]
    }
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
    reactionState = null
    reactionElapsed = 0
    sitTransition = false
    clipTransition = 0
    sitting = false
    speech = null
    if (mixer) {
      mixer.stopAllAction()
      actions.forEach((clipAction) => clipAction.stop())
      if (mixerRoot) mixer.uncacheRoot(mixerRoot)
      clips.forEach((clip) => mixer.uncacheClip(clip))
    }
    currentAction = null
    actions.clear()
    clips.clear()
    object.removeFromParent()
    disposeSceneResources(object)
    rotationDeltas.clear()
    rest.clear()
    baseQuats.clear()
    basePositions.clear()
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

/**
 * Builds a CharacterRig from an already loaded scene graph. Exported so the static auto-rig and
 * the animation mixer path can be exercised without a browser GLTF fetch.
 */
export function createRiggedCharacterFromScene(
  id: RiggedCharacterId,
  scene: THREE.Object3D,
  animations: readonly THREE.AnimationClip[] = []
): ReactiveCharacterRig {
  scene.updateMatrixWorld(true)
  let hasSkin = false
  const staticMeshes: THREE.Mesh[] = []
  scene.traverse((node) => {
    if (node instanceof THREE.SkinnedMesh) {
      hasSkin = true
      return
    }
    if (node instanceof THREE.Mesh) staticMeshes.push(node)
  })
  const clips = mapClips(animations)
  let build: RigBuild
  if (clips.size > 0 || hasSkin) {
    build = buildLoadedRig(id, scene, animations)
  } else {
    build = buildStaticRig(id, scene, staticMeshes)
  }
  return createRuntime(id, build)
}

export async function loadRiggedCharacter(
  id: RiggedCharacterId,
  url: string
): Promise<ReactiveCharacterRig> {
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  const gltf = await loader.loadAsync(url)
  try {
    return createRiggedCharacterFromScene(id, gltf.scene, gltf.animations)
  } catch (error) {
    disposeSceneResources(gltf.scene)
    throw error
  }
}
