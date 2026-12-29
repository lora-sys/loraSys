const en = document.documentElement.lang.startsWith('en')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const root = document.querySelector<HTMLElement>('.studio')!
const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-project-card]'))
const others = root.querySelectorAll<HTMLElement>('.other')
let active = 0
if (cards.length > 1) {
  const navigation = root.querySelector<HTMLElement>('.project-nav')!
  const spotlight = root.querySelector<HTMLElement>('.spotlight')!
  navigation.hidden = false
  navigation.querySelectorAll('button').forEach((button) =>
    button.addEventListener('click', () => {
      const delta = Number(button.dataset.delta) || 1
      active = (active + delta + cards.length) % cards.length
      spotlight.classList.remove('switched')
      spotlight.dataset.direction = delta < 0 ? 'prev' : 'next'
      void spotlight.offsetWidth
      spotlight.classList.add('switched')
      cards.forEach((item, index) => {
        item.hidden = index !== active
        others[index].hidden = !item.hidden
      })
    })
  )
}

const library = document.querySelector<HTMLElement>('#library')
if (library) {
  const loadShelfType = () => {
    library.classList.add('shelf-type-ready')
  }
  if ('IntersectionObserver' in window) {
    const typeObserver = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        typeObserver.disconnect()
        loadShelfType()
      },
      { rootMargin: '400px 0px' }
    )
    typeObserver.observe(library)
    window.addEventListener('pagehide', () => typeObserver.disconnect(), { once: true })
  } else {
    loadShelfType()
  }
}

const clock = root.querySelector<HTMLElement>('[data-clock]')!
const signal = root.querySelector<HTMLElement>('[data-network]')!
function network() {
  signal.dataset.online = String(navigator.onLine)
  signal.textContent = navigator.onLine ? (en ? 'Online' : '网络在线') : en ? 'Offline' : '网络离线'
}
window.addEventListener('online', network)
window.addEventListener('offline', network)
network()
function tick() {
  const local = new Date()
  clock.textContent = local.toTimeString().slice(0, 5)
  ticker = window.setTimeout(tick, 60000 - (local.getTime() % 60000))
}

const processCard = root.querySelector<HTMLElement>('.process')!
const steps = processCard.querySelectorAll<HTMLElement>('[data-step]')
const controls = processCard.querySelector<HTMLElement>('.controls')!
const selectors = controls.querySelectorAll<HTMLButtonElement>('button[data-select]')
const pause = processCard.querySelector<HTMLButtonElement>('[data-pause]')!
let step = 0
let paused = true
let visible = false
let timer = 0
let ticker = 0
controls.hidden = false
pause.hidden = reduced.matches
choose(0)
function choose(index: number) {
  step = index
  steps.forEach((el, i) => {
    el.hidden = step !== i
    selectors[i].setAttribute('aria-pressed', String(i === step))
  })
}
function schedule() {
  clearInterval(timer)
  pause.dataset.paused = String(paused)
  pause.setAttribute(
    'aria-label',
    paused ? (en ? 'Play workflow' : '播放工作流程') : en ? 'Pause workflow' : '暂停工作流程'
  )
  if (visible && !paused && !document.hidden) {
    timer = window.setInterval(() => choose((step + 1) % steps.length), 4800)
  }
}
function stopRotation() {
  paused = true
  schedule()
}
selectors.forEach((button, i) => {
  button.addEventListener('click', () => {
    stopRotation()
    choose(i)
  })
  button.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const next = (i + (event.key === 'ArrowRight' ? 1 : -1) + steps.length) % steps.length
    selectors[next].focus()
    choose(next)
  })
})
pause.addEventListener('click', () => {
  paused = !paused
  schedule()
})
controls.addEventListener('focusin', stopRotation)
processCard.addEventListener('pointerenter', (event) => {
  if (event.pointerType === 'mouse') stopRotation()
})
reduced.addEventListener('change', () => {
  pause.hidden = reduced.matches
  stopRotation()
})
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting
  schedule()
}).observe(processCard)
function resume() {
  clearTimeout(ticker)
  if (!document.hidden) tick()
  schedule()
}
document.addEventListener('visibilitychange', resume)
resume()
