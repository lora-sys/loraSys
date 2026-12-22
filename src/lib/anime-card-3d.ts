import * as THREE from 'three'

import {
  PHASE2_MODEL,
  createPhase2Stage,
  fitPhase2Model,
  loadPhase2Model,
} from './phase2-common'

export interface AnimeCard3DHandle {
  setImage: (url: string) => void
  flip: () => void
  setFlipped: (flipped: boolean) => void
  dispose: () => void
}

const FLIP_DURATION = 340
const FRONT_TINT = new THREE.MeshStandardMaterial({
  color: '#f7efdd',
  roughness: 0.78,
  flatShading: true
})
const BACK_TINT = new THREE.MeshStandardMaterial({
  color: '#f2e9d6',
  roughness: 0.8,
  flatShading: true
})
const INK = new THREE.MeshStandardMaterial({ color: '#2b2620', roughness: 0.72, flatShading: true })
const VERMILION = new THREE.MeshStandardMaterial({ color: '#c73e2e', roughness: 0.62, flatShading: true })

function createPlumTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 716
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#f7efdd'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = '#2b2620'
  ctx.lineCap = 'round'
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.moveTo(60, 650)
  ctx.bezierCurveTo(160, 520, 260, 340, 440, 130)
  ctx.stroke()
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(210, 430)
  ctx.bezierCurveTo(300, 400, 370, 350, 450, 290)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(310, 280)
  ctx.bezierCurveTo(270, 220, 220, 170, 160, 140)
  ctx.stroke()
  const blossoms = [
    [148, 545, 14], [232, 420, 18], [352, 280, 16], [420, 170, 20],
    [285, 385, 12], [380, 335, 15], [210, 190, 13], [165, 145, 10], [440, 285, 11]
  ]
  for (const [x, y, size] of blossoms) {
    ctx.fillStyle = '#c73e2e'
    for (let i = 0; i < 5; i += 1) {
      const angle = (i * Math.PI * 2) / 5
      ctx.beginPath()
      ctx.arc(x + Math.cos(angle) * size * 0.72, y + Math.sin(angle) * size * 0.72, size * 0.62, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#f7efdd'
    ctx.beginPath()
    ctx.arc(x, y, size * 0.28, 0, Math.PI * 2)
    ctx.fill()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function mountAnimeCard3D(
  container: HTMLElement,
  options: { image: string; label: (zh: string, en: string) => string; onFlip?: (flipped: boolean) => void }
): AnimeCard3DHandle | null {
  const stageOrNull = createPhase2Stage(container, { lowPower: false })
  if (!stageOrNull || !stageOrNull.ensureSize()) {
    stageOrNull?.teardown()
    return null
  }
  const stage = stageOrNull
  const { scene, camera, renderer } = stage
  camera.position.set(0.55, 0.42, 4.2)
  camera.lookAt(0, 0, 0)

  const card = new THREE.Group()
  scene.add(card)
  const frontTexture = new THREE.TextureLoader().load(options.image)
  frontTexture.colorSpace = THREE.SRGBColorSpace
  frontTexture.anisotropy = 4
  const backTexture = createPlumTexture()
  const frontMaterial = new THREE.MeshStandardMaterial({ map: frontTexture, roughness: 0.72 })
  const backMaterial = new THREE.MeshStandardMaterial({ map: backTexture, roughness: 0.78 })
  const edgeMaterial = new THREE.MeshStandardMaterial({ color: '#2b2620', roughness: 0.72, flatShading: true })

  const toggle = document.createElement('button')
  toggle.type = 'button'
  toggle.className = 'anime-card-3d__flip'
  toggle.setAttribute('aria-label', options.label('翻转卡片', 'Flip card'))
  toggle.innerHTML = `
    <svg class='lora-icon' width='16' height='16' viewBox='0 0 24 24' aria-hidden='true'><use href='#li-reset'/></svg>
    <span>${options.label('翻转', 'Flip')}</span>
  `
  container.appendChild(toggle)

  let disposed = false
  let flipped = false
  let flipStart = -1
  let fromAngle = 0
  let frame = 0
  let active = !document.hidden
  let contextLost = false
  let frontLoaded = false
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  const render = () => renderer.render(scene, camera)
  const cancelFrame = () => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    flipStart = -1
  }
  const schedule = () => {
    if (frame || disposed || !active || contextLost || !stage.resized) return
    frame = requestAnimationFrame(animate)
  }
  function animate(now: number) {
    frame = 0
    if (disposed || !active || contextLost || !stage.resized) return
    if (flipStart >= 0) {
      const progress = Math.min(1, (now - flipStart) / FLIP_DURATION)
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2
      card.rotation.y = fromAngle + (flipped ? Math.PI : 0) * eased
      card.position.x = Math.sin(progress * Math.PI) * 0.18
      if (progress >= 1) {
        card.rotation.y = flipped ? Math.PI : 0
        card.position.x = 0
        flipStart = -1
      }
    }
    render()
    if (flipStart >= 0) schedule()
  }

  const setFlipped = (next: boolean) => {
    flipped = next
    toggle.setAttribute('aria-pressed', String(flipped))
    toggle.setAttribute('aria-label', options.label(flipped ? '查看正面' : '翻转卡片', flipped ? 'Show front' : 'Flip card'))
    if (reducedMotion.matches) {
      card.rotation.y = flipped ? Math.PI : 0
      card.position.x = 0
      flipStart = -1
      render()
      return
    }
    fromAngle = card.rotation.y
    flipStart = performance.now()
    schedule()
    options.onFlip?.(flipped)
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
  const onContextRestored = () => {
    contextLost = false
    render()
  }
  const resizeObserver = new ResizeObserver(() => {
    if (!stage.ensureSize()) return
    const ratio = container.clientWidth / Math.max(1, container.clientHeight)
    camera.position.z = ratio < 0.8 ? 5.1 : 4.2
    camera.updateProjectionMatrix()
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
  toggle.addEventListener('click', () => setFlipped(!flipped))

  void loadPhase2Model(PHASE2_MODEL.animeCard, FRONT_TINT).then((model) => {
    if (disposed) return
    const fitted = fitPhase2Model(model, 2.6, 'z')
    card.add(fitted)
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 2.45), frontMaterial)
    front.position.set(0, 0, 0.11)
    front.rotation.y = 0
    const back = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 2.45), backMaterial)
    back.position.set(0, 0, -0.11)
    back.rotation.y = Math.PI
    const seal = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), VERMILION)
    seal.position.set(0.58, -0.92, -0.115)
    seal.rotation.y = Math.PI
    card.add(front, back, seal)
    void edgeMaterial
    void INK
    void BACK_TINT
    container.dataset.animeCardReady = 'true'
    render()
  }).catch(() => {
    if (!disposed) container.dataset.animeCardReady = 'error'
  })

  return {
    setImage(url: string) {
      frontLoaded = false
      const loader = new THREE.TextureLoader()
      loader.load(url, (texture) => {
        if (disposed) { texture.dispose(); return }
        texture.colorSpace = THREE.SRGBColorSpace
        frontMaterial.map?.dispose()
        frontMaterial.map = texture
        frontMaterial.needsUpdate = true
        frontLoaded = true
        render()
      }, undefined, () => {
        frontLoaded = false
      })
    },
    flip: () => setFlipped(!flipped),
    setFlipped,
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
      frontTexture.dispose()
      backTexture.dispose()
      frontMaterial.dispose()
      backMaterial.dispose()
      edgeMaterial.dispose()
      INK.dispose()
      VERMILION.dispose()
      FRONT_TINT.dispose()
      BACK_TINT.dispose()
      void frontLoaded
      stage.teardown()
    }
  }
}
