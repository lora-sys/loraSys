const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
const FINE_POINTER = '(hover: hover) and (pointer: fine)'

export function initTilt(root: ParentNode = document): void {
  if (!matchMedia(FINE_POINTER).matches || matchMedia(REDUCED_MOTION).matches) return

  const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-tilt]'))
  for (const card of cards) {
    if (card.dataset.tiltReady === 'true') continue
    card.dataset.tiltReady = 'true'
    const max = Number.parseFloat(card.dataset.tilt ?? '3') || 3
    let frame = 0
    let targetX = 0
    let targetY = 0
    let currentX = 0
    let currentY = 0

    const apply = () => {
      frame = 0
      currentX += (targetX - currentX) * 0.18
      currentY += (targetY - currentY) * 0.18
      card.style.setProperty('--tilt-x', `${currentX.toFixed(2)}deg`)
      card.style.setProperty('--tilt-y', `${currentY.toFixed(2)}deg`)
      if (Math.abs(targetX - currentX) > 0.02 || Math.abs(targetY - currentY) > 0.02) {
        frame = requestAnimationFrame(apply)
      } else {
        card.classList.remove('is-tilting')
      }
    }

    card.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse') return
      const rect = card.getBoundingClientRect()
      const x = (event.clientX - rect.left) / rect.width - 0.5
      const y = (event.clientY - rect.top) / rect.height - 0.5
      targetX = -y * max
      targetY = x * max
      card.classList.add('is-tilting')
      if (!frame) frame = requestAnimationFrame(apply)
    })

    const reset = () => {
      targetX = 0
      targetY = 0
      card.classList.add('is-tilting')
      if (!frame) frame = requestAnimationFrame(apply)
    }
    card.addEventListener('pointerleave', reset)
    card.addEventListener('blur', reset, true)
  }
}
