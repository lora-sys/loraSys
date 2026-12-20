import * as THREE from 'three'

export interface PetalField {
  object: THREE.InstancedMesh
  trigger: (duration?: number) => void
  update: (delta: number, reducedMotion: boolean) => boolean
  dispose: () => void
}

interface PetalState {
  x: number
  y: number
  z: number
  speed: number
  drift: number
  phase: number
  spin: number
}

export function createPetalField(): PetalField {
  const count = 42
  const shape = new THREE.Shape()
  shape.moveTo(0, -0.08)
  shape.bezierCurveTo(0.07, -0.03, 0.06, 0.06, 0, 0.09)
  shape.bezierCurveTo(-0.06, 0.06, -0.07, -0.03, 0, -0.08)
  const geometry = new THREE.ShapeGeometry(shape, 5)
  geometry.rotateX(-Math.PI / 2)
  const material = new THREE.MeshStandardMaterial({
    color: '#efb7b0',
    roughness: 0.72,
    metalness: 0,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9
  })
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  mesh.name = 'room-plum-petals'
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)

  let seed = 23
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const reset = (petal: PetalState, initial = false) => {
    petal.x = 4.18 + (random() - 0.5) * 2.4
    petal.y = initial ? 0.6 + random() * 2.8 : 2.7 + random() * 0.8
    petal.z = -2.08 + (random() - 0.5) * 2.1
    petal.speed = 0.18 + random() * 0.22
    petal.drift = 0.12 + random() * 0.2
    petal.phase = random() * Math.PI * 2
    petal.spin = 0.7 + random() * 1.5
  }
  const petals: PetalState[] = Array.from({ length: count }, () => {
    const petal: PetalState = { x: 0, y: 0, z: 0, speed: 0, drift: 0, phase: 0, spin: 0 }
    reset(petal, true)
    return petal
  })

  const dummy = new THREE.Object3D()
  const writeMatrices = (elapsed: number) => {
    petals.forEach((petal, index) => {
      dummy.position.set(
        petal.x + Math.sin(elapsed * petal.drift + petal.phase) * 0.18,
        petal.y,
        petal.z + Math.cos(elapsed * petal.drift + petal.phase) * 0.12
      )
      dummy.rotation.set(
        Math.sin(elapsed * petal.spin + petal.phase) * 0.8,
        elapsed * petal.spin + petal.phase,
        Math.cos(elapsed * petal.spin + petal.phase) * 0.7
      )
      dummy.updateMatrix()
      mesh.setMatrixAt(index, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  writeMatrices(0)
  mesh.visible = false

  let remaining = 0
  return {
    object: mesh,
    trigger(duration = 7) {
      if (remaining <= 0) {
        for (const petal of petals) reset(petal)
        writeMatrices(0)
      }
      remaining = Math.max(remaining, duration)
      mesh.visible = true
    },
    update(delta, reducedMotion) {
      if (reducedMotion || remaining <= 0) {
        if (remaining > 0) remaining = 0
        mesh.visible = false
        return false
      }
      remaining = Math.max(0, remaining - delta)
      for (const petal of petals) {
        petal.y -= petal.speed * delta
        if (petal.y < 0.05) reset(petal)
      }
      writeMatrices(remaining)
      if (remaining === 0) mesh.visible = false
      return true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      mesh.dispose()
    }
  }
}
