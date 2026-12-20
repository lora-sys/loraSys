import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export type CompanionId = 'robot' | 'cat'

export interface CompanionRig {
  object: THREE.Group
  speechAnchor: THREE.Object3D
  update: (delta: number, elapsed: number, reducedMotion: boolean) => boolean
  react: (action: 'wave' | 'dance' | 'walk' | 'pet') => void
  dispose: () => void
}

type CompanionReaction = 'wave' | 'dance' | 'walk' | 'pet'
type CompanionClipName = 'idle' | CompanionReaction
type ProceduralReaction = Exclude<CompanionReaction, 'walk'>

const TARGET_HEIGHT: Record<CompanionId, number> = { robot: 1.25, cat: 0.65 }
const SPEECH_ANCHOR_HEADROOM = 0.1
const CLIP_FADE = 0.25
const FADE_SETTLE = 0.05
const MAX_DELTA = 0.1
const WALK_TARGET_SECONDS = 2
const MAX_WALK_CYCLES = 4
const MIN_CLIP_DURATION = 0.2

const PROCEDURAL_DURATION: Record<ProceduralReaction, number> = {
  wave: 2,
  dance: 2.6,
  pet: 1.4
}

interface RestTransform {
  position: THREE.Vector3
  quaternion: THREE.Quaternion
  scale: THREE.Vector3
}

interface CompanionPose {
  head: THREE.Bone | null
  neck: THREE.Bone | null
  spine: THREE.Bone | null
  hips: THREE.Bone | null
  tail: THREE.Bone[]
}

type ActiveReaction =
  | { kind: CompanionReaction; elapsed: number; duration: number; mode: 'clip' }
  | { kind: ProceduralReaction; elapsed: number; duration: number; mode: 'procedural' }

const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = THREE.MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function disposeSceneResources(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  const skeletons = new Set<THREE.Skeleton>()
  const addTexture = (value: unknown): void => {
    if (value instanceof THREE.Texture) textures.add(value)
  }
  root.traverse((node) => {
    if (node instanceof THREE.SkinnedMesh) skeletons.add(node.skeleton)
    if (!(node instanceof THREE.Mesh)) return
    geometries.add(node.geometry)
    const list = Array.isArray(node.material) ? node.material : [node.material]
    for (const material of list) {
      materials.add(material)
      for (const value of Object.values(material)) addTexture(value)
      if (material instanceof THREE.ShaderMaterial) {
        for (const uniform of Object.values(material.uniforms)) {
          const value = (uniform as { value?: unknown } | undefined)?.value
          if (Array.isArray(value)) value.forEach(addTexture)
          else addTexture(value)
        }
      }
    }
  })
  skeletons.forEach((skeleton) => skeleton.dispose())
  geometries.forEach((geometry) => geometry.dispose())
  materials.forEach((material) => material.dispose())
  textures.forEach((texture) => texture.dispose())
}

function matchClipName(name: string): CompanionClipName | null {
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, '')
  if (!key) return null
  if (key === 'idle' || key === 'walk' || key === 'wave' || key === 'dance' || key === 'pet') {
    return key
  }
  if (/pet|purr|nuzzle|cuddle|affection/.test(key)) return 'pet'
  if (/wave|hello|greet|salute/.test(key)) return 'wave'
  if (/dance|groove|party|celebrat|boogie/.test(key)) return 'dance'
  if (/walk|stroll|trot|jog|run/.test(key)) return 'walk'
  if (/idle|breath|stand|rest/.test(key)) return 'idle'
  return null
}

function mapClips(
  animations: readonly THREE.AnimationClip[]
): Map<CompanionClipName, THREE.AnimationClip> {
  const mapped = new Map<CompanionClipName, THREE.AnimationClip>()
  const pending: THREE.AnimationClip[] = []
  for (const clip of animations) {
    if (clip.tracks.length === 0) continue
    const key = clip.name.toLowerCase().replace(/[^a-z0-9]/g, '')
    if (key === 'idle' || key === 'walk' || key === 'wave' || key === 'dance' || key === 'pet') {
      if (!mapped.has(key)) mapped.set(key, prepareClip(clip, key))
      continue
    }
    pending.push(clip)
  }
  for (const clip of pending) {
    const name = matchClipName(clip.name)
    if (!name || mapped.has(name)) continue
    mapped.set(name, prepareClip(clip, name))
  }
  return mapped
}

/**
 * Tripo clips often carry root motion. The caller places and moves the companion group itself, so
 * root tracks are dropped and a walk clip keeps its hips on a fixed horizontal spot while still
 * preserving the vertical bounce.
 */
function prepareClip(clip: THREE.AnimationClip, name: CompanionClipName): THREE.AnimationClip {
  const withoutRoot = stripRootTranslation(clip)
  if (name !== 'walk') return withoutRoot
  const tracks = withoutRoot.tracks.map((track) => neutralizeHorizontalHipsMotion(track))
  if (tracks.every((track, index) => track === withoutRoot.tracks[index])) return withoutRoot
  return new THREE.AnimationClip(withoutRoot.name, withoutRoot.duration, tracks)
}

function neutralizeHorizontalHipsMotion(track: THREE.KeyframeTrack): THREE.KeyframeTrack {
  if (!track.name.endsWith('.position')) return track
  const dot = track.name.lastIndexOf('.')
  const nodeName = track.name.slice(0, dot).toLowerCase()
  // Loader sanitizes node names ("mixamorig:Hips" becomes "mixamorigHips"), so match suffixes.
  if (!/(?:hips|pelvis|root|rootnode|rootbone)$/.test(nodeName)) return track
  const values = track.values
  if (values.length < 3) return track
  const baseX = values[0] ?? 0
  const baseZ = values[2] ?? 0
  let changed = false
  const next = new Float32Array(values.length)
  for (let index = 0; index + 2 < values.length; index += 3) {
    const x = values[index] ?? 0
    const y = values[index + 1] ?? 0
    const z = values[index + 2] ?? 0
    if (Math.abs(x - baseX) > 1e-6 || Math.abs(z - baseZ) > 1e-6) changed = true
    next[index] = baseX
    next[index + 1] = y
    next[index + 2] = baseZ
  }
  if (!changed || !(track instanceof THREE.VectorKeyframeTrack)) return track
  return new THREE.VectorKeyframeTrack(track.name, track.times, next, track.getInterpolation())
}
function stripRootTranslation(clip: THREE.AnimationClip): THREE.AnimationClip {
  const tracks = clip.tracks.filter((track) => {
    const dot = track.name.lastIndexOf('.')
    if (dot < 0) return true
    const property = track.name.slice(dot + 1)
    if (property !== 'position') return true
    // Tripo prefixes root bones ("tripo::Root" becomes "tripoRoot"), so match the suffix.
    const nodeName = track.name.slice(0, dot).toLowerCase()
    return !/(?:root|rootnode|rootbone|armature|rig|scene|sceneorigin|world)$/.test(nodeName)
  })
  if (tracks.length === clip.tracks.length) return clip
  return new THREE.AnimationClip(clip.name, clip.duration, tracks)
}

function isBone(node: THREE.Object3D): node is THREE.Bone {
  return node instanceof THREE.Bone || node.type === 'Bone'
}

function nodeDepth(node: THREE.Object3D, root: THREE.Object3D): number {
  let depth = 0
  let parent = node.parent
  while (parent && parent !== root) {
    depth += 1
    parent = parent.parent
  }
  return depth
}

function normalizeBoneName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '')
}

function collectBoneTree(bone: THREE.Bone, out: THREE.Bone[]): void {
  bone.traverse((node) => {
    if (isBone(node) && !out.includes(node)) out.push(node)
  })
}

function findPoseBones(scene: THREE.Object3D): CompanionPose {
  const pose: CompanionPose = { head: null, neck: null, spine: null, hips: null, tail: [] }
  const unnamed: { bone: THREE.Bone; parentKey: string }[] = []
  scene.traverse((node) => {
    if (!isBone(node)) return
    const key = normalizeBoneName(node.name)
    if (!key) return
    if (/tail/.test(key)) {
      pose.tail.push(node)
      return
    }
    if (/head/.test(key) && !/forehead|overhead/.test(key)) {
      if (!pose.head) pose.head = node
      return
    }
    if (/neck/.test(key)) {
      if (!pose.neck) pose.neck = node
      return
    }
    if (/spine|chest|torso|waist|ribcage/.test(key)) {
      if (!pose.spine) pose.spine = node
      return
    }
    if (/hips|pelvis/.test(key)) {
      if (!pose.hips) pose.hips = node
      return
    }
    if (/^(?:bone|joint)\d*$/.test(key)) {
      unnamed.push({ bone: node, parentKey: normalizeBoneName(node.parent?.name ?? '') })
    }
  })
  if (!pose.head) pose.head = pose.neck
  // Tripo quadruped rigs name the tail "bone_N" and attach it to the spine opposite the neck.
  if (pose.tail.length === 0) {
    for (const candidate of unnamed) {
      if (/head|neck|ear|jaw|hand|foot|arm|leg/.test(candidate.parentKey)) continue
      if (/spine|hips|pelvis|root|torso|chest|back/.test(candidate.parentKey)) {
        collectBoneTree(candidate.bone, pose.tail)
      }
    }
  }
  pose.tail.sort((a, b) => nodeDepth(a, scene) - nodeDepth(b, scene))
  return pose
}

interface BoneFrame {
  worldRest: THREE.Quaternion
  parentInverse: THREE.Quaternion
}

function captureRest(scene: THREE.Object3D): Map<THREE.Object3D, RestTransform> {
  const rest = new Map<THREE.Object3D, RestTransform>()
  scene.traverse((node) => {
    rest.set(node, {
      position: node.position.clone(),
      quaternion: node.quaternion.clone(),
      scale: node.scale.clone()
    })
  })
  return rest
}

function createCompanion(
  id: CompanionId,
  scene: THREE.Object3D,
  animations: readonly THREE.AnimationClip[]
): CompanionRig {
  const targetHeight = TARGET_HEIGHT[id]
  scene.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(scene)
  if (bounds.isEmpty()) throw new Error(`Companion ${id} has no bounds`)
  const size = bounds.getSize(new THREE.Vector3())
  if (!(size.y > 0)) throw new Error(`Companion ${id} has zero height`)
  const scale = targetHeight / size.y
  const centerX = (bounds.min.x + bounds.max.x) / 2
  const centerZ = (bounds.min.z + bounds.max.z) / 2

  const object = new THREE.Group()
  object.name = id
  object.userData.companionId = id
  object.userData.visualScale = scale
  const motion = new THREE.Group()
  motion.name = `${id}-motion`
  const visual = new THREE.Group()
  visual.name = `${id}-visual`
  visual.scale.setScalar(scale)
  visual.position.set(-centerX * scale, -bounds.min.y * scale, -centerZ * scale)
  object.add(motion)
  motion.add(visual)
  visual.add(scene)

  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    node.castShadow = true
    node.receiveShadow = true
    if (node instanceof THREE.SkinnedMesh) node.frustumCulled = false
  })

  const pose = findPoseBones(scene)
  const restTransforms = captureRest(scene)
  const boneFrames = new Map<THREE.Bone, BoneFrame>()
  const captureBoneFrame = (bone: THREE.Bone | null): void => {
    if (!bone || boneFrames.has(bone)) return
    const worldRest = bone.getWorldQuaternion(new THREE.Quaternion())
    const parent = bone.parent
    const parentInverse = parent
      ? parent.getWorldQuaternion(new THREE.Quaternion()).invert()
      : new THREE.Quaternion()
    boneFrames.set(bone, { worldRest, parentInverse })
  }
  object.updateMatrixWorld(true)
  captureBoneFrame(pose.head)
  captureBoneFrame(pose.neck)
  captureBoneFrame(pose.spine)
  captureBoneFrame(pose.hips)
  pose.tail.forEach(captureBoneFrame)

  const speechAnchor = new THREE.Object3D()
  speechAnchor.name = `${id}-speech-anchor`
  const anchorHeight = targetHeight * (1 + SPEECH_ANCHOR_HEADROOM)
  if (pose.head) {
    object.updateMatrixWorld(true)
    const target = pose.head.getWorldPosition(new THREE.Vector3())
    // Place the bubble above the normalized silhouette; Tripo head bones sit well below the top.
    target.y = anchorHeight
    pose.head.worldToLocal(target)
    speechAnchor.position.copy(target)
    pose.head.add(speechAnchor)
  } else {
    speechAnchor.position.set(0, anchorHeight, 0)
    object.add(speechAnchor)
  }

  const clips = mapClips(animations)
  const actions = new Map<CompanionClipName, THREE.AnimationAction>()
  let mixer: THREE.AnimationMixer | null = null
  if (clips.size > 0) {
    mixer = new THREE.AnimationMixer(scene)
    for (const [name, clip] of clips) {
      const action = mixer.clipAction(clip)
      action.enabled = true
      actions.set(name, action)
    }
  }

  const resetToRest = (): void => {
    for (const [node, transform] of restTransforms) {
      node.position.copy(transform.position)
      node.quaternion.copy(transform.quaternion)
      node.scale.copy(transform.scale)
    }
  }

  const resetVisual = (): void => {
    motion.position.set(0, 0, 0)
    motion.rotation.set(0, 0, 0)
  }

  const scratchEuler = new THREE.Euler()
  const scratchQuat = new THREE.Quaternion()
  /**
   * Tripo bones carry arbitrary local orientations, so local Euler deltas twist the rig in
   * unpredictable directions. Convert a delta expressed in companion-space axes (X right,
   * Y up, Z front) into the bone's local frame using the rest world orientations.
   */
  const rotate = (node: THREE.Bone | null, x: number, y: number, z: number, weight = 1): void => {
    if (!node || weight === 0) return
    const frame = boneFrames.get(node)
    const rest = restTransforms.get(node)
    if (!frame || !rest) {
      if (rest) node.quaternion.copy(rest.quaternion)
      return
    }
    scratchEuler.set(x * weight, y * weight, z * weight)
    scratchQuat.setFromEuler(scratchEuler)
    scratchQuat.premultiply(frame.parentInverse).multiply(frame.worldRest)
    node.quaternion.copy(scratchQuat)
  }

  const applyProceduralIdle = (elapsed: number): void => {
    const phase = elapsed + (id === 'cat' ? 0.9 : 0)
    const breath = Math.sin(phase * 1.45)
    const breathLag = Math.sin(phase * 1.45 - 0.5)
    rotate(
      pose.spine,
      breath * 0.02 + breathLag * 0.006,
      Math.sin(phase * 0.42) * 0.018,
      Math.sin(phase * 0.5) * 0.012
    )
    rotate(
      pose.head,
      breathLag * 0.012 + Math.sin(phase * 0.85) * 0.04,
      Math.sin(phase * 0.55 + 0.6) * (id === 'cat' ? 0.22 : 0.12),
      Math.sin(phase * 0.4) * 0.035
    )
    for (let index = 0; index < pose.tail.length; index += 1) {
      const swing = phase * 1.15 - index * 0.55
      rotate(
        pose.tail[index] ?? null,
        Math.sin(swing * 0.6) * 0.05,
        Math.sin(swing) * 0.16,
        Math.sin(swing * 0.8) * 0.04
      )
    }
  }

  const applyProceduralAction = (
    kind: ProceduralReaction,
    elapsed: number,
    duration: number
  ): void => {
    const progress = THREE.MathUtils.clamp(elapsed / Math.max(duration, MIN_CLIP_DURATION), 0, 1)
    const envelope = smoothstep(0, 0.16, progress) * (1 - smoothstep(0.74, 1, progress))
    if (envelope <= 0) return
    if (kind === 'pet') {
      const hopT = THREE.MathUtils.clamp((progress - 0.1) / 0.55, 0, 1)
      const hop = Math.sin(Math.PI * hopT) * targetHeight * 0.06
      const nuzzle = Math.sin(Math.PI * THREE.MathUtils.clamp((progress - 0.06) / 0.7, 0, 1))
      motion.position.y += hop * envelope
      motion.rotation.x += 0.14 * nuzzle * envelope
      rotate(pose.spine, 0.1 * nuzzle, Math.sin(progress * Math.PI * 2) * 0.05, 0)
      rotate(pose.head, 0.12 * nuzzle, Math.sin(progress * Math.PI * 3) * 0.08, 0.16 * nuzzle)
      const wag = elapsed * 9
      for (let index = 0; index < pose.tail.length; index += 1) {
        const phase = wag - index * 0.6
        rotate(
          pose.tail[index] ?? null,
          0.16 + Math.sin(phase * 0.8) * 0.06,
          Math.sin(phase) * 0.24,
          0,
          envelope
        )
      }
      return
    }
    if (kind === 'wave') {
      const sway = Math.sin(elapsed * 2.6)
      motion.rotation.z += sway * 0.04 * envelope
      rotate(pose.spine, 0.03, sway * 0.07, Math.sin(elapsed * 2.6 + 0.4) * 0.04, envelope)
      rotate(pose.head, 0.02, sway * 0.12, 0.16 + Math.sin(elapsed * 6) * 0.12, envelope)
      for (let index = 0; index < pose.tail.length; index += 1) {
        rotate(pose.tail[index] ?? null, 0, Math.sin(elapsed * 8 - index * 0.5) * 0.2, 0, envelope)
      }
      return
    }
    const beat = elapsed * 6.4
    const sway = Math.sin(beat)
    const bounce = Math.abs(Math.sin(beat))
    motion.position.y += bounce * targetHeight * 0.035 * envelope
    motion.rotation.z += sway * 0.09 * envelope
    rotate(pose.spine, 0.04, sway * 0.16, -sway * 0.1, envelope)
    rotate(pose.head, 0, -sway * 0.12, sway * 0.1, envelope)
    for (let index = 0; index < pose.tail.length; index += 1) {
      rotate(pose.tail[index] ?? null, 0, sway * 0.18, 0, envelope)
    }
  }

  let currentAction: THREE.AnimationAction | null = null
  let active: ActiveReaction | null = null
  let idleWindow = 2.5
  let fadingToIdle = 0
  let lastReducedMotion = false
  let disposed = false

  const stopAllClips = (): void => {
    if (mixer) {
      mixer.stopAllAction()
      actions.forEach((clipAction) => clipAction.stop())
    }
    currentAction = null
  }

  const playClip = (name: CompanionClipName, loop: boolean, fade: number): void => {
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
      next.clampWhenFinished = false
    } else {
      next.setLoop(THREE.LoopOnce, 1)
      next.clampWhenFinished = true
    }
    if (fade > 0) next.fadeIn(fade)
    next.play()
    currentAction = next
  }

  const startProceduralReaction = (kind: ProceduralReaction): void => {
    stopAllClips()
    resetToRest()
    resetVisual()
    fadingToIdle = 0
    active = {
      kind,
      elapsed: 0,
      duration: PROCEDURAL_DURATION[kind],
      mode: 'procedural'
    }
  }

  const startClipReaction = (
    kind: CompanionReaction,
    clip: THREE.AnimationClip,
    loop: boolean
  ): void => {
    const action = actions.get(kind)
    if (!action) {
      if (kind === 'walk') return
      startProceduralReaction(kind)
      return
    }
    stopAllClips()
    resetToRest()
    resetVisual()
    fadingToIdle = 0
    const baseDuration = clip.duration > 0.05 ? clip.duration : MIN_CLIP_DURATION
    const cycles = loop
      ? Math.min(MAX_WALK_CYCLES, Math.max(1, Math.ceil(WALK_TARGET_SECONDS / baseDuration)))
      : 1
    playClip(kind, loop, CLIP_FADE)
    active = { kind, elapsed: 0, duration: baseDuration * cycles, mode: 'clip' }
  }

  const react = (action: CompanionReaction): void => {
    if (disposed || lastReducedMotion) return
    idleWindow = 2.5
    const clip = clips.get(action)
    if (action === 'walk') {
      if (clip) startClipReaction(action, clip, true)
      return
    }
    if (clip) {
      startClipReaction(action, clip, false)
      return
    }
    startProceduralReaction(action)
  }

  const update = (delta: number, elapsed: number, reducedMotion: boolean): boolean => {
    if (disposed) return false
    if (reducedMotion) {
      if (!lastReducedMotion || active || currentAction) {
        stopAllClips()
        active = null
        fadingToIdle = 0
        resetToRest()
        resetVisual()
      }
      lastReducedMotion = true
      idleWindow = 0
      return false
    }
    if (lastReducedMotion) {
      lastReducedMotion = false
      resetToRest()
      resetVisual()
      if (clips.has('idle')) playClip('idle', true, 0)
    }
    const dt = THREE.MathUtils.clamp(delta, 0, MAX_DELTA)
    if (active) {
      active.elapsed += dt
      if (active.elapsed >= active.duration) {
        const finished = active
        active = null
        idleWindow = 2.5
        if (finished.mode === 'clip') {
          if (clips.has('idle')) {
            playClip('idle', true, CLIP_FADE)
          } else if (currentAction) {
            currentAction.fadeOut(CLIP_FADE)
            fadingToIdle = CLIP_FADE + FADE_SETTLE
          }
        } else if (clips.has('idle')) {
          resetToRest()
          resetVisual()
          playClip('idle', true, CLIP_FADE)
        }
      }
    }
    if (fadingToIdle > 0) {
      fadingToIdle = Math.max(0, fadingToIdle - dt)
      if (fadingToIdle === 0) {
        stopAllClips()
        resetToRest()
        resetVisual()
      }
    }
    if (mixer && currentAction) mixer.update(dt)
    if (idleWindow > 0 && !active && fadingToIdle <= 0) {
      idleWindow = Math.max(0, idleWindow - dt)
    }
    const procedural = active
      ? active.mode === 'procedural'
      : currentAction === null && fadingToIdle === 0
    if (procedural) {
      resetToRest()
      resetVisual()
      applyProceduralIdle(elapsed)
      if (active && active.mode === 'procedural') {
        applyProceduralAction(active.kind, active.elapsed, active.duration)
      }
    }
    return active !== null || fadingToIdle > 0 || idleWindow > 0
  }

  const dispose = (): void => {
    if (disposed) return
    disposed = true
    active = null
    fadingToIdle = 0
    lastReducedMotion = false
    if (mixer) {
      mixer.stopAllAction()
      actions.forEach((clipAction) => clipAction.stop())
      mixer.uncacheRoot(scene)
      clips.forEach((clip) => mixer?.uncacheClip(clip))
    }
    currentAction = null
    actions.clear()
    clips.clear()
    restTransforms.clear()
    boneFrames.clear()
    pose.head = null
    pose.neck = null
    pose.spine = null
    pose.hips = null
    pose.tail.length = 0
    object.removeFromParent()
    disposeSceneResources(object)
  }

  if (clips.has('idle')) playClip('idle', true, 0)

  return { object, speechAnchor, update, react, dispose }
}

export async function loadCompanion(id: CompanionId, url: string): Promise<CompanionRig> {
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  const gltf = await loader.loadAsync(url)
  try {
    return createCompanion(id, gltf.scene, gltf.animations)
  } catch (error) {
    disposeSceneResources(gltf.scene)
    throw error
  }
}
