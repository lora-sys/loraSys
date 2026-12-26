import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export interface RoomProps {
  object: THREE.Group
  /**
   * Advances active prop motion. `delta` and `elapsed` are in seconds. Returns true while any prop
   * needs another frame. Reduced motion disables continuous motion but keeps state changes visible.
   */
  update: (delta: number, elapsed: number, reducedMotion: boolean) => boolean
  setAlarm: (active: boolean) => void
  setRadio: (active: boolean) => void
  cycleNote: () => void
  getNote: () => string
  dispose: () => void
}

type Note = { zh: readonly [string, string]; en: readonly [string, string] }

const NOTES: readonly Note[] = [
  {
    zh: ['修复：花瓣漂移', '调整正弦系数'],
    en: ['fix: petal drift', 'tune the sine coefficient']
  },
  {
    zh: ['发布：TBT 接近 0', 'CLS 保持低于 0.03'],
    en: ['ship: TBT near 0', 'keep CLS under 0.03']
  },
  {
    zh: ['下一步：缩小包体', '审查依赖，按需加载地图'],
    en: ['next: shrink bundle', 'audit deps. lazy the maps']
  }
]

const PALETTE = {
  cream: '#f1e4c9',
  paper: '#f7f1e4',
  ink: '#4a4037',
  wood: '#a96f43',
  woodLight: '#c99a63',
  woodDark: '#65452f',
  charcoal: '#303236',
  orange: '#d97b4f',
  orangeDeep: '#b85c32',
  orangeLight: '#efb27d',
  clay: '#bd7863',
  clayDeep: '#a56550',
  brass: '#b7884e'
} as const

const LED_ON = 2.2
const LED_PULSE = 1.6

export function createRoomProps(lang: 'zh' | 'en' = 'zh'): RoomProps {
  const materials = new Set<THREE.Material>()
  const geometries = new Set<THREE.BufferGeometry>()
  const textures = new Set<THREE.Texture>()
  const materialCache = new Map<string, THREE.MeshStandardMaterial>()

  const mat = (color: string, roughness = 0.82): THREE.MeshStandardMaterial => {
    const key = `${color}:${roughness}`
    let value = materialCache.get(key)
    if (!value) {
      value = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 })
      materialCache.set(key, value)
      materials.add(value)
    }
    return value
  }

  const trackGeometry = <T extends THREE.BufferGeometry>(geometry: T): T => {
    geometries.add(geometry)
    return geometry
  }
  const shapeCache = new Map<string, THREE.BufferGeometry>()
  const shape = <T extends THREE.BufferGeometry>(key: string, make: () => T): T => {
    let cached = shapeCache.get(key) as T | undefined
    if (!cached) {
      cached = make()
      shapeCache.set(key, cached)
      geometries.add(cached)
    }
    return cached
  }

  const boxShape = shape('box', () => new THREE.BoxGeometry(1, 1, 1))
  const sphereShape = shape('sphere', () => new THREE.SphereGeometry(0.5, 16, 12))
  const cylinderShape = shape('cylinder', () => new THREE.CylinderGeometry(0.5, 0.5, 1, 18))

  interface PartOptions {
    rx?: number
    ry?: number
    rz?: number
    castShadow?: boolean
  }

  const part = (
    parent: THREE.Object3D,
    kind: 'box' | 'sphere' | 'cylinder' | 'rounded-box' | 'plane' | 'circle' | 'torus',
    material: THREE.Material,
    position: [number, number, number],
    size: [number, number, number],
    options: PartOptions = {}
  ): THREE.Mesh => {
    let geometry: THREE.BufferGeometry
    if (kind === 'box') geometry = boxShape
    else if (kind === 'sphere') geometry = sphereShape
    else if (kind === 'cylinder') geometry = cylinderShape
    else if (kind === 'rounded-box')
      geometry = trackGeometry(new RoundedBoxGeometry(1, 1, 1, 2, 0.03))
    else if (kind === 'plane') geometry = trackGeometry(new THREE.PlaneGeometry(1, 1))
    else if (kind === 'circle') geometry = trackGeometry(new THREE.CircleGeometry(1, 28))
    else geometry = trackGeometry(new THREE.TorusGeometry(1, 0.14, 10, 28))
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(position[0], position[1], position[2])
    mesh.scale.set(size[0], size[1], size[2])
    mesh.rotation.set(options.rx ?? 0, options.ry ?? 0, options.rz ?? 0)
    mesh.castShadow = options.castShadow ?? true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  const canvasTexture = (
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D) => void
  ): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Room props textures require a 2D canvas context.')
    draw(ctx)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    textures.add(texture)
    return texture
  }

  const drawClockFace = (ctx: CanvasRenderingContext2D): void => {
    const size = 256
    ctx.fillStyle = PALETTE.paper
    ctx.fillRect(0, 0, size, size)
    ctx.strokeStyle = PALETTE.charcoal
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.arc(size / 2, size / 2, 112, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 5
    for (let tick = 0; tick < 12; tick++) {
      const angle = (tick / 12) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(128 + Math.sin(angle) * 86, 128 - Math.cos(angle) * 86)
      ctx.lineTo(128 + Math.sin(angle) * 102, 128 - Math.cos(angle) * 102)
      ctx.stroke()
    }
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.moveTo(128, 128)
    ctx.lineTo(128, 92)
    ctx.moveTo(128, 128)
    ctx.lineTo(156, 128)
    ctx.stroke()
    ctx.fillStyle = PALETTE.orange
    ctx.beginPath()
    ctx.arc(128, 128, 9, 0, Math.PI * 2)
    ctx.fill()
  }

  const clockFaceMaterial = new THREE.MeshStandardMaterial({
    map: canvasTexture(256, 256, drawClockFace),
    roughness: 0.55
  })
  materials.add(clockFaceMaterial)

  const clock = new THREE.Group()
  clock.name = 'prop-alarm'
  clock.userData.propId = 'alarm'
  // Rest on the desk's left-front corner so the alarm clears the CRT glass and keyboard.
  clock.position.set(-3.62, 1.38, -1.02)
  const clockBody = new THREE.Group()
  clock.add(clockBody)
  const caseCenterY = 0.116
  const caseHalfDepth = 0.06
  for (const [fx, fz] of [
    [0.07, 0.05],
    [-0.07, 0.05],
    [0.07, -0.05],
    [-0.07, -0.05]
  ] as const) {
    part(clockBody, 'box', mat(PALETTE.charcoal), [fx, 0.008, fz], [0.03, 0.016, 0.03])
  }
  part(clockBody, 'cylinder', mat(PALETTE.cream, 0.72), [0, caseCenterY, 0], [0.3, 0.12, 0.2], {
    rx: Math.PI / 2
  })
  part(
    clockBody,
    'torus',
    mat(PALETTE.woodDark, 0.8),
    [0, caseCenterY, caseHalfDepth - 0.006],
    [0.1, 0.1, 0.025]
  )
  const clockFace = part(
    clockBody,
    'circle',
    clockFaceMaterial,
    [0, caseCenterY, caseHalfDepth + 0.002],
    [0.085, 0.085, 1]
  )
  clockFace.castShadow = false
  const topOfCase = caseCenterY + 0.1
  for (const side of [1, -1] as const) {
    part(
      clockBody,
      'sphere',
      mat(PALETTE.orange, 0.8),
      [0.07 * side, topOfCase + 0.012, 0],
      [0.08, 0.07, 0.09]
    )
  }
  const clockLedMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.orange,
    emissive: PALETTE.orangeLight,
    emissiveIntensity: 0,
    roughness: 0.5
  })
  materials.add(clockLedMaterial)
  const clockLed = part(
    clockBody,
    'box',
    clockLedMaterial,
    [0, caseCenterY - 0.055, caseHalfDepth + 0.004],
    [0.02, 0.016, 0.01]
  )
  clockLed.castShadow = false

  const drawGrid = (ctx: CanvasRenderingContext2D): void => {
    ctx.fillStyle = '#efe4d2'
    ctx.fillRect(0, 0, 256, 176)
    ctx.fillStyle = PALETTE.woodDark
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 9; col++) {
        ctx.beginPath()
        ctx.arc(14 + col * 28, 20 + row * 34, 9, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  const drawDial = (ctx: CanvasRenderingContext2D): void => {
    ctx.fillStyle = '#f0e7d2'
    ctx.fillRect(0, 0, 128, 96)
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 3
    for (let tick = 0; tick < 7; tick++) {
      const y = 84 - tick * 11
      ctx.beginPath()
      ctx.moveTo(10 + (tick % 2) * 6, y)
      ctx.lineTo(62, y)
      ctx.stroke()
    }
    ctx.fillStyle = PALETTE.orange
    ctx.fillRect(70, 20, 4, 56)
    ctx.fillStyle = PALETTE.ink
    ctx.font = '600 26px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('FM', 96, 34)
  }

  const grilleMaterial = new THREE.MeshStandardMaterial({
    map: canvasTexture(256, 176, drawGrid),
    roughness: 0.9
  })
  materials.add(grilleMaterial)
  const dialMaterial = new THREE.MeshStandardMaterial({
    map: canvasTexture(128, 96, drawDial),
    roughness: 0.9
  })
  materials.add(dialMaterial)

  const radio = new THREE.Group()
  radio.name = 'prop-radio'
  radio.userData.propId = 'radio'
  radio.position.set(4.1, 1.35, -1.7)
  const radioBody = new THREE.Group()
  radio.add(radioBody)
  part(radioBody, 'rounded-box', mat(PALETTE.woodLight, 0.74), [0, 0.15, 0], [0.5, 0.3, 0.16])
  const grille = part(radioBody, 'plane', grilleMaterial, [-0.1, 0, 0.084], [0.26, 0.18, 1])
  grille.name = 'prop-radio-grille'
  grille.castShadow = false
  const dial = part(radioBody, 'plane', dialMaterial, [0.17, 0.05, 0.082], [0.13, 0.1, 1])
  dial.name = 'prop-radio-dial'
  dial.castShadow = false
  for (const x of [-0.14, 0.06] as const) {
    part(
      radioBody,
      'cylinder',
      mat(PALETTE.woodDark, 0.68),
      [x, 0.06, 0.086],
      [0.05, 0.035, 0.05],
      {
        rx: Math.PI / 2
      }
    )
  }
  const radioLedMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.orange,
    emissive: PALETTE.orangeLight,
    emissiveIntensity: 0,
    roughness: 0.5
  })
  materials.add(radioLedMaterial)
  const radioLed = part(radioBody, 'box', radioLedMaterial, [0, 0.115, 0.082], [0.02, 0.018, 0.01])
  radioLed.castShadow = false

  const beanbag = new THREE.Group()
  beanbag.name = 'prop-beanbag'
  beanbag.userData.propId = 'beanbag'
  beanbag.position.set(3.7, 0, 1.9)
  const beanMain = part(beanbag, 'sphere', mat(PALETTE.clay, 0.96), [0, 0.36, 0], [1, 0.72, 1])
  beanMain.rotation.set(0.06, 0.2, -0.04)
  const beanBack = part(
    beanbag,
    'sphere',
    mat(PALETTE.clayDeep, 0.96),
    [0.02, 0.36, -0.3],
    [0.85, 0.68, 0.62]
  )
  beanBack.rotation.set(0.1, 0.08, 0.02)
  part(beanbag, 'sphere', mat(PALETTE.clayDeep, 0.96), [0.04, 0.7, 0.08], [0.2, 0.22, 0.2])

  let noteIndex = 0
  const drawNote = (ctx: CanvasRenderingContext2D, note: readonly [string, string]): void => {
    ctx.fillStyle = PALETTE.paper
    ctx.fillRect(0, 0, 512, 352)
    ctx.strokeStyle = PALETTE.orangeLight
    ctx.lineWidth = 8
    ctx.strokeRect(14, 14, 484, 324)
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(14, 96)
    ctx.lineTo(498, 96)
    ctx.stroke()
    ctx.fillStyle = PALETTE.orange
    ctx.beginPath()
    ctx.arc(38, 56, 10, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = PALETTE.ink
    ctx.font = 'italic 600 44px Georgia, serif'
    ctx.textBaseline = 'middle'
    ctx.fillText(note[0], 66, 56)
    ctx.fillStyle = '#6b5d4d'
    ctx.font = 'italic 400 32px Georgia, serif'
    ctx.fillText(note[1], 38, 160)
  }
  let noteMaterial = new THREE.MeshStandardMaterial({
    map: canvasTexture(512, 352, (ctx) => drawNote(ctx, NOTES[noteIndex][lang])),
    roughness: 0.78
  })
  materials.add(noteMaterial)

  const whiteboard = new THREE.Group()
  whiteboard.name = 'prop-whiteboard'
  whiteboard.userData.propId = 'whiteboard'
  whiteboard.position.set(-4.55, 1.55, -2.55)
  part(whiteboard, 'rounded-box', mat(PALETTE.woodDark, 0.8), [0, 0, -0.02], [0.66, 0.5, 0.035])
  const board = part(whiteboard, 'plane', noteMaterial, [0, 0, 0.012], [0.6, 0.44, 1])
  board.name = 'prop-whiteboard-note'
  board.castShadow = false
  part(whiteboard, 'box', mat(PALETTE.orange, 0.8), [0.25, 0.195, 0.026], [0.12, 0.05, 0.02])
  part(whiteboard, 'box', mat(PALETTE.woodLight, 0.8), [0, -0.245, 0.03], [0.52, 0.03, 0.05])
  part(
    whiteboard,
    'cylinder',
    mat(PALETTE.orangeDeep, 0.7),
    [0.16, -0.245, 0.06],
    [0.03, 0.02, 0.03],
    {
      rx: Math.PI / 2,
      rz: Math.PI / 2
    }
  )
  whiteboard.rotation.y = Math.PI / 2

  const root = new THREE.Group()
  root.name = 'room-props'
  root.add(clock, radio, beanbag, whiteboard)

  const cycleNote = (): void => {
    noteIndex = (noteIndex + 1) % NOTES.length
    const replaced = noteMaterial.map
    noteMaterial.map = canvasTexture(512, 352, (ctx) => drawNote(ctx, NOTES[noteIndex][lang]))
    noteMaterial.needsUpdate = true
    if (replaced) {
      textures.delete(replaced)
      replaced.dispose()
    }
  }

  let dirty = false
  let alarmActive = false
  let radioActive = false
  const grilleBaseScale = grille.scale.clone()

  const update = (_delta: number, elapsed: number, reducedMotion: boolean): boolean => {
    let motion = false

    if (alarmActive) {
      if (reducedMotion) {
        if (clockBody.rotation.x !== 0 || clockBody.rotation.z !== 0) {
          clockBody.rotation.set(0, 0, 0)
          dirty = true
        }
      } else {
        clockBody.rotation.z = Math.sin(elapsed * 9) * 0.05
        clockBody.rotation.x = Math.sin(elapsed * 13 + 1) * 0.02
        motion = true
      }
      if (clockLedMaterial.emissiveIntensity !== LED_ON) {
        clockLedMaterial.emissiveIntensity = LED_ON
        dirty = true
      }
    } else {
      if (clockBody.rotation.x !== 0 || clockBody.rotation.z !== 0) {
        clockBody.rotation.set(0, 0, 0)
        dirty = true
      }
      if (clockLedMaterial.emissiveIntensity !== 0) {
        clockLedMaterial.emissiveIntensity = 0
        dirty = true
      }
    }

    if (radioActive) {
      if (reducedMotion) {
        if (grille.scale.x !== grilleBaseScale.x || grille.scale.y !== grilleBaseScale.y) {
          grille.scale.copy(grilleBaseScale)
          dirty = true
        }
        if (radioLedMaterial.emissiveIntensity !== LED_ON) {
          radioLedMaterial.emissiveIntensity = LED_ON
          dirty = true
        }
      } else {
        const phase = 0.5 + 0.5 * Math.sin(elapsed * 5)
        grille.scale.set(
          grilleBaseScale.x * (1 + phase * 0.03),
          grilleBaseScale.y * (1 + phase * 0.03),
          1
        )
        radioLedMaterial.emissiveIntensity = LED_ON + phase * LED_PULSE
        motion = true
      }
    } else {
      if (grille.scale.x !== grilleBaseScale.x || grille.scale.y !== grilleBaseScale.y) {
        grille.scale.copy(grilleBaseScale)
        dirty = true
      }
      if (radioLedMaterial.emissiveIntensity !== 0) {
        radioLedMaterial.emissiveIntensity = 0
        dirty = true
      }
    }

    const needsFrame = dirty || motion
    dirty = false
    return needsFrame
  }

  const dispose = (): void => {
    root.removeFromParent()
    geometries.forEach((geometry) => geometry.dispose())
    geometries.clear()
    materials.forEach((material) => material.dispose())
    materials.clear()
    materialCache.clear()
    shapeCache.clear()
    textures.forEach((texture) => texture.dispose())
    textures.clear()
  }

  return {
    object: root,
    update,
    setAlarm: (active: boolean): void => {
      alarmActive = active
      dirty = true
    },
    setRadio: (active: boolean): void => {
      radioActive = active
      dirty = true
    },
    cycleNote,
    getNote: () => NOTES[noteIndex][lang].join(' · '),
    dispose
  }
}
