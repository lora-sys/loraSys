import type { Book3DHandle, Book3DLayout, Book3DPlane } from '../../lib/book-3d'

type Mode = 'spread' | 'single'

function setup(root: HTMLElement) {
  const stage = root.querySelector<HTMLElement>('[data-fb-stage]')!
  const book = root.querySelector<HTMLButtonElement>('[data-fb-book]')!
  const book3dContainer = root.querySelector<HTMLElement>('[data-fb-3d]')!
  const reader = root.querySelector<HTMLElement>('[data-fb-reader]')!
  const rightPage = root.querySelector<HTMLElement>('[data-fb-page="right"]')!
  const leftPage = root.querySelector<HTMLElement>('[data-fb-page="left"]')!
  const rightSlot = root.querySelector<HTMLElement>('[data-fb-slot="right"]')!
  const leftSlot = root.querySelector<HTMLElement>('[data-fb-slot="left"]')!
  const leaf = root.querySelector<HTMLElement>('[data-fb-leaf]')!
  const leafFront = root.querySelector<HTMLElement>('[data-fb-leaf-face="front"]')!
  const leafBack = root.querySelector<HTMLElement>('[data-fb-leaf-face="back"]')!
  const leafFrontShade = root.querySelector<HTMLElement>('[data-fb-leaf-shade="front"]')!
  const leafBackShade = root.querySelector<HTMLElement>('[data-fb-leaf-shade="back"]')!
  const controls = root.querySelector<HTMLElement>('[data-fb-controls]')!
  const closeButton = root.querySelector<HTMLButtonElement>('[data-fb-close]')!
  const prevButton = root.querySelector<HTMLButtonElement>('[data-fb-prev]')!
  const nextButton = root.querySelector<HTMLButtonElement>('[data-fb-next]')!
  const live = root.querySelector<HTMLElement>('[data-fb-live]')!
  const inner = root.querySelector<HTMLElement>('.fb-inner')!
  const backdrop = root.querySelector<HTMLElement>('.fb-reader__backdrop')
  const openers = Array.from(root.querySelectorAll<HTMLElement>('[data-fb-open]'))

  if (
    !stage ||
    !book ||
    !book3dContainer ||
    !reader ||
    !rightPage ||
    !leftPage ||
    !rightSlot ||
    !leftSlot ||
    !leaf ||
    !leafFront ||
    !leafBack ||
    !controls ||
    !closeButton ||
    !prevButton ||
    !nextButton ||
    !live ||
    !inner
  ) {
    return
  }

  const en = root.lang === 'en-US'
  const t = (zh: string, english: string) => (en ? english : zh)

  const SPREADS: Array<{ left: number | null; right: number }> = [
    { left: null, right: 1 },
    { left: 2, right: 3 },
    { left: 4, right: 5 }
  ]
  const SINGLE_PAGE_MAX = 5
  const FLIP_MS = 360
  const CLOSE_FLIP_MS = 300
  const FLIGHT_MS = 560
  const RETURN_MS = 520

  const singleQuery = window.matchMedia('(max-width: 960px), (max-height: 640px)')
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

  const sheets = new Map<number, HTMLElement>()
  root.querySelectorAll<HTMLElement>('[data-fb-sheet]').forEach((sheet) => {
    sheets.set(Number(sheet.dataset.fbSheet), sheet)
  })

  let mode: Mode = singleQuery.matches ? 'single' : 'spread'
  let spread = 0
  let page = 1
  let presenting = false
  let closing = false
  let flipping = false
  let navigating = false
  let navigationToken = 0
  let book3d: Book3DHandle | null = null
  let book3dReady = false
  let book3dFailed = false
  let lastFocus: HTMLElement | null = null
  let placeholder: HTMLElement | null = null
  let flightAnimation: Animation | null = null
  let flipPromise: Promise<void> | null = null
  let scrollLocked = false
  let savedOverflow = ''
  let readerSize = { width: 0, height: 0 }
  let initialTransform = ''
  let centeredTransform = ''
  let moved = false
  let disposed = false

  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

  function lockScroll() {
    if (scrollLocked) return
    savedOverflow = document.documentElement.style.overflow
    scrollLocked = true
    document.documentElement.style.overflow = 'hidden'
  }

  function unlockScroll() {
    if (!scrollLocked) return
    document.documentElement.style.overflow = savedOverflow
    scrollLocked = false
  }

  function getDesignSize() {
    const style = getComputedStyle(root)
    const w = parseFloat(style.getPropertyValue('--fb-page-w')) || 480
    const h = parseFloat(style.getPropertyValue('--fb-page-h')) || 758
    return { w, h }
  }

  function setPlane(el: HTMLElement, plane: Book3DPlane, design: { w: number; h: number }) {
    const a = plane.u[0] / design.w
    const b = plane.u[1] / design.w
    const c = plane.v[0] / design.h
    const d = plane.v[1] / design.h
    el.style.transform = `matrix(${a.toFixed(6)}, ${b.toFixed(6)}, ${c.toFixed(6)}, ${d.toFixed(6)}, ${plane.origin[0].toFixed(2)}, ${plane.origin[1].toFixed(2)})`
  }

  function applyPlanes(layout: Book3DLayout) {
    const design = getDesignSize()
    setPlane(rightPage, layout.right, design)
    setPlane(leftPage, layout.left, design)
  }

  function applyFallbackLayout() {
    if (!presenting) return
    const w = stage.clientWidth
    const h = stage.clientHeight
    if (!w || !h) return
    if (mode === 'single') {
      const plane: Book3DPlane = {
        origin: [w * 0.015, h * 0.015],
        u: [w * 0.97, 0],
        v: [0, h * 0.97]
      }
      applyPlanes({ right: plane, left: plane, open: 1 })
    } else {
      const left: Book3DPlane = {
        origin: [w * 0.01, h * 0.02],
        u: [w * 0.49, 0],
        v: [0, h * 0.96]
      }
      const right: Book3DPlane = {
        origin: [w * 0.5, h * 0.02],
        u: [w * 0.49, 0],
        v: [0, h * 0.96]
      }
      applyPlanes({ right, left, open: 1 })
    }
  }

  function computeReaderSize(nextMode: Mode) {
    const vw = window.innerWidth
    const vh = window.innerHeight
    if (nextMode === 'single') {
      const aspect = 0.99 / 1.564
      const maxW = Math.min(vw - 32, 430)
      const maxH = vh - 96
      let width = maxW
      let height = width / aspect
      if (height > maxH) {
        height = maxH
        width = height * aspect
      }
      return {
        width: Math.max(200, Math.round(width)),
        height: Math.max(300, Math.round(height))
      }
    }
    const aspect = 2 / 1.588
    const maxW = Math.min(vw - 48, 980)
    const maxH = vh - 56
    let width = maxW
    let height = width / aspect
    if (height > maxH) {
      height = maxH
      width = height * aspect
    }
    return { width: Math.max(320, Math.round(width)), height: Math.max(260, Math.round(height)) }
  }

  function centeredFor(size: { width: number; height: number }) {
    const x = (window.innerWidth - size.width) / 2
    const y = (window.innerHeight - size.height) / 2
    return `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
  }

  function syncFit() {
    readerSize = computeReaderSize(mode)
    book3d?.setFocus(mode === 'single' ? 'right' : 'spread')
    book3d?.setFitSize(readerSize.width, readerSize.height)
  }

  function placeSheet(slot: HTMLElement, index: number, side: 'recto' | 'verso') {
    const sheet = sheets.get(index)
    if (!sheet) return
    sheet.classList.remove('is-recto', 'is-verso')
    sheet.classList.add(side === 'recto' ? 'is-recto' : 'is-verso')
    slot.replaceChildren(sheet)
  }

  function cloneSheet(index: number, side: 'recto' | 'verso') {
    const source = sheets.get(index)
    if (!source) return document.createElement('div')
    const clone = source.cloneNode(true) as HTMLElement
    clone.classList.remove('is-recto', 'is-verso')
    clone.classList.add(side === 'recto' ? 'is-recto' : 'is-verso')
    clone.removeAttribute('data-fb-sheet')
    clone.removeAttribute('aria-label')
    clone.querySelectorAll('[data-fb-goto]').forEach((el) => el.removeAttribute('aria-current'))
    clone.querySelectorAll('[data-fb-heading]').forEach((el) => el.removeAttribute('tabindex'))
    return clone
  }

  function blankSheet(side: 'recto' | 'verso') {
    const el = document.createElement('div')
    el.className = `fb-sheet is-${side}`
    el.setAttribute('aria-hidden', 'true')
    return el
  }

  function currentChapter() {
    if (mode === 'spread') return spread
    if (page === 0) return -1
    return Math.min(SPREADS.length - 1, Math.floor((page - 1) / 2))
  }

  function updateChrome() {
    const single = mode === 'single'
    const atStart = single ? page === 0 : spread === 0
    const atEnd = single ? page === SINGLE_PAGE_MAX : spread === SPREADS.length - 1
    prevButton.disabled = atStart
    nextButton.disabled = atEnd
    const chapter = currentChapter()
    sheets
      .get(1)
      ?.querySelectorAll<HTMLElement>('[data-fb-goto]')
      .forEach((item) => {
        if (Number(item.dataset.fbGoto) === chapter) item.setAttribute('aria-current', 'page')
        else item.removeAttribute('aria-current')
      })
    if (!presenting) return
    if (single) {
      live.textContent =
        page === 0
          ? t('扉页书票', 'Inside cover bookplate')
          : t(`第 ${page} 页，共 5 页`, `Page ${page} of 5`)
    } else {
      const leftIndex = SPREADS[spread].left
      const rightIndex = SPREADS[spread].right
      live.textContent =
        leftIndex === null
          ? t('第 1 页，共 5 页', 'Page 1 of 5')
          : t(`第 ${leftIndex}–${rightIndex} 页，共 5 页`, `Pages ${leftIndex}–${rightIndex} of 5`)
    }
  }

  function syncA11y() {
    const open = presenting && !closing
    rightPage.toggleAttribute('inert', !open)
    rightPage.setAttribute('aria-hidden', String(!open))
    const leftActive = open && !leftPage.hidden
    leftPage.toggleAttribute('inert', !leftActive)
    leftPage.setAttribute('aria-hidden', String(!leftActive))
  }

  function renderPages() {
    if (mode === 'single') {
      placeSheet(rightSlot, clamp(page, 0, SINGLE_PAGE_MAX), 'recto')
      leftSlot.replaceChildren()
      leftPage.hidden = true
      rightPage.hidden = false
    } else {
      const s = clamp(spread, 0, SPREADS.length - 1)
      placeSheet(rightSlot, SPREADS[s].right, 'recto')
      const leftIndex = SPREADS[s].left
      const showDomLeft = leftIndex !== null || (!book3dReady && presenting)
      if (showDomLeft) {
        placeSheet(leftSlot, leftIndex ?? 0, 'verso')
        leftPage.hidden = false
      } else {
        leftSlot.replaceChildren()
        leftPage.hidden = true
      }
      rightPage.hidden = false
    }
    updateChrome()
    syncA11y()
  }

  function focusIfNeeded() {
    if (closing) return
    const active = document.activeElement as HTMLElement | null
    const usableControl =
      active instanceof HTMLButtonElement && controls.contains(active) && !active.disabled
    if (usableControl || active === closeButton) return
    if (
      active &&
      active !== document.body &&
      (rightPage.contains(active) || (!leftPage.hidden && leftPage.contains(active)))
    ) {
      return
    }
    const sheetIndex = mode === 'single' ? page : SPREADS[spread].right
    const heading = sheets.get(sheetIndex)?.querySelector<HTMLElement>('[data-fb-heading]')
    if (heading) heading.focus({ preventScroll: true })
    else closeButton.focus({ preventScroll: true })
  }

  function getLeafRect() {
    const stageRect = stage.getBoundingClientRect()
    const pageRect = rightPage.getBoundingClientRect()
    const scaleX = stage.offsetWidth ? stageRect.width / stage.offsetWidth : 1
    const scaleY = stage.offsetHeight ? stageRect.height / stage.offsetHeight : 1
    return {
      left: (pageRect.left - stageRect.left) / scaleX,
      top: (pageRect.top - stageRect.top) / scaleY,
      width: pageRect.width / scaleX,
      height: pageRect.height / scaleY
    }
  }

  function prepareLeaf(rect: { left: number; top: number; width: number; height: number }) {
    const design = getDesignSize()
    leaf.style.left = `${rect.left.toFixed(2)}px`
    leaf.style.top = `${rect.top.toFixed(2)}px`
    leaf.style.width = `${rect.width.toFixed(2)}px`
    leaf.style.height = `${rect.height.toFixed(2)}px`
    leaf.style.setProperty('--fb-leaf-scale', (rect.width / design.w).toFixed(5))
  }

  async function animateLeaf(from: string, to: string, duration: number) {
    leaf.style.transform = from
    const easing = 'cubic-bezier(0.36, 0.04, 0.2, 1)'
    const main = leaf.animate([{ transform: from }, { transform: to }], {
      duration,
      easing,
      fill: 'forwards'
    })
    const frontAnim = leafFrontShade?.animate(
      [{ opacity: 0.04 }, { opacity: 0.34, offset: 0.55 }, { opacity: 0.12 }],
      { duration, easing: 'ease-in-out' }
    )
    const backAnim = leafBackShade?.animate(
      [{ opacity: 0.3 }, { opacity: 0.26, offset: 0.5 }, { opacity: 0.04 }],
      { duration, easing: 'ease-in-out' }
    )
    await main.finished.catch(() => {})
    frontAnim?.cancel()
    backAnim?.cancel()
  }

  function canNavigate() {
    return presenting && !closing && !flipping && !navigating
  }

  async function flipForward(duration = FLIP_MS) {
    if (flipping || mode !== 'spread' || spread >= SPREADS.length - 1) return false
    flipping = true
    const next = spread + 1
    const currentRight = SPREADS[spread].right
    const nextLeft = SPREADS[next].left
    const nextRight = SPREADS[next].right
    const rect = getLeafRect()
    prepareLeaf(rect)
    leafFront.replaceChildren(cloneSheet(currentRight, 'recto'))
    leafBack.replaceChildren(cloneSheet(nextLeft ?? 0, 'verso'))
    leaf.hidden = false
    placeSheet(rightSlot, nextRight, 'recto')
    syncA11y()
    const work = (async () => {
      if (!reduceQuery.matches) await animateLeaf('rotateY(0deg)', 'rotateY(-180deg)', duration)
      leaf.hidden = true
      leaf.style.transform = ''
      leafFront.replaceChildren()
      leafBack.replaceChildren()
      spread = next
      renderPages()
      focusIfNeeded()
    })()
    flipPromise = work
    try {
      await work
      return true
    } finally {
      flipPromise = null
      flipping = false
    }
  }

  async function flipBackward(duration = FLIP_MS) {
    if (flipping || mode !== 'spread' || spread <= 0) return false
    flipping = true
    const prev = spread - 1
    const prevLeft = SPREADS[prev].left
    const prevRight = SPREADS[prev].right
    const currentLeft = SPREADS[spread].left ?? 0
    const rect = getLeafRect()
    prepareLeaf(rect)
    leafFront.replaceChildren(cloneSheet(prevRight, 'recto'))
    leafBack.replaceChildren(cloneSheet(currentLeft, 'verso'))
    leaf.hidden = false
    leaf.style.transform = 'rotateY(-180deg)'
    if (prevLeft === null && book3dReady) {
      leftSlot.replaceChildren()
      leftPage.hidden = true
    } else {
      placeSheet(leftSlot, prevLeft ?? 0, 'verso')
      leftPage.hidden = false
    }
    syncA11y()
    const work = (async () => {
      if (!reduceQuery.matches) await animateLeaf('rotateY(-180deg)', 'rotateY(0deg)', duration)
      leaf.hidden = true
      leaf.style.transform = ''
      leafFront.replaceChildren()
      leafBack.replaceChildren()
      spread = prev
      renderPages()
      focusIfNeeded()
    })()
    flipPromise = work
    try {
      await work
      return true
    } finally {
      flipPromise = null
      flipping = false
    }
  }

  async function flipSingleForward(duration = FLIP_MS) {
    if (flipping || mode !== 'single' || page >= SINGLE_PAGE_MAX) return false
    flipping = true
    const next = page + 1
    const rect = getLeafRect()
    prepareLeaf(rect)
    leafFront.replaceChildren(cloneSheet(page, 'recto'))
    leafBack.replaceChildren(blankSheet('verso'))
    leaf.hidden = false
    placeSheet(rightSlot, next, 'recto')
    syncA11y()
    const work = (async () => {
      if (!reduceQuery.matches) await animateLeaf('rotateY(0deg)', 'rotateY(-180deg)', duration)
      leaf.hidden = true
      leaf.style.transform = ''
      leafFront.replaceChildren()
      leafBack.replaceChildren()
      page = next
      renderPages()
      focusIfNeeded()
    })()
    flipPromise = work
    try {
      await work
      return true
    } finally {
      flipPromise = null
      flipping = false
    }
  }

  async function flipSingleBackward(duration = FLIP_MS) {
    if (flipping || mode !== 'single' || page <= 0) return false
    flipping = true
    const prev = page - 1
    const rect = getLeafRect()
    prepareLeaf(rect)
    leafFront.replaceChildren(cloneSheet(prev, 'recto'))
    leafBack.replaceChildren(cloneSheet(page, 'verso'))
    leaf.hidden = false
    leaf.style.transform = 'rotateY(-180deg)'
    syncA11y()
    const work = (async () => {
      if (!reduceQuery.matches) await animateLeaf('rotateY(-180deg)', 'rotateY(0deg)', duration)
      leaf.hidden = true
      leaf.style.transform = ''
      leafFront.replaceChildren()
      leafBack.replaceChildren()
      page = prev
      renderPages()
      focusIfNeeded()
    })()
    flipPromise = work
    try {
      await work
      return true
    } finally {
      flipPromise = null
      flipping = false
    }
  }

  async function goToChapter(chapter: number) {
    if (!canNavigate()) return
    const token = ++navigationToken
    navigating = true
    try {
      if (mode === 'single') {
        const target = clamp(chapter * 2 + 1, 1, SINGLE_PAGE_MAX)
        while (page < target && token === navigationToken && !closing) {
          if (!(await flipSingleForward())) break
        }
        while (page > target && token === navigationToken && !closing) {
          if (!(await flipSingleBackward())) break
        }
        return
      }
      const target = clamp(chapter, 0, SPREADS.length - 1)
      while (spread < target && token === navigationToken && !closing) {
        if (!(await flipForward())) break
      }
      while (spread > target && token === navigationToken && !closing) {
        if (!(await flipBackward())) break
      }
    } finally {
      if (token === navigationToken) navigating = false
    }
  }

  function finishOpen() {
    controls.hidden = false
    updateChrome()
    if (!book3dReady) applyFallbackLayout()
    const active = document.activeElement as HTMLElement | null
    const focusOnDialog =
      !active ||
      active === document.body ||
      active === reader ||
      active === book ||
      !!active.closest('.fb-book')
    if (focusOnDialog) closeButton.focus({ preventScroll: true })
  }

  function open(event?: Event) {
    if (presenting || closing) return
    presenting = true
    closing = false
    navigationToken += 1
    navigating = false
    lastFocus = event?.currentTarget instanceof HTMLElement ? event.currentTarget : book
    mode = singleQuery.matches ? 'single' : 'spread'
    const size = computeReaderSize(mode)
    readerSize = size
    const rect = stage.getBoundingClientRect()
    const origCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    const scale0 = rect.height / size.height
    initialTransform = `translate(${(origCenter.x - size.width / 2).toFixed(1)}px, ${(origCenter.y - size.height / 2).toFixed(1)}px) scale(${scale0.toFixed(5)})`
    centeredTransform = centeredFor(size)

    placeholder = document.createElement('div')
    placeholder.className = 'fb-stage-placeholder'
    placeholder.setAttribute('aria-hidden', 'true')
    placeholder.style.width = `${rect.width}px`
    placeholder.style.height = `${rect.height}px`
    placeholder.style.justifySelf = getComputedStyle(stage).justifySelf
    inner.insertBefore(placeholder, stage)

    reader.appendChild(stage)
    stage.classList.add('is-presenting', 'is-reader')
    stage.classList.toggle('is-single', mode === 'single')
    stage.style.width = `${size.width}px`
    stage.style.height = `${size.height}px`
    stage.style.transform = reduceQuery.matches ? centeredTransform : initialTransform

    reader.hidden = false
    root.setAttribute('data-reader-open', '')
    book.inert = true
    book.setAttribute('aria-expanded', 'true')
    controls.hidden = true
    lockScroll()

    spread = 0
    page = 1
    syncFit()
    renderPages()
    reader.focus({ preventScroll: true })

    if (reduceQuery.matches) {
      book3d?.setPreview(false)
      book3d?.setOpen(true)
      if (!book3dReady) applyFallbackLayout()
      finishOpen()
      return
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!presenting || closing) return
        book3d?.setPreview(false)
        book3d?.setOpen(true)
        if (!book3dReady) applyFallbackLayout()
        flightAnimation = stage.animate(
          [{ transform: initialTransform }, { transform: centeredTransform }],
          { duration: FLIGHT_MS, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }
        )
        flightAnimation.finished
          .then(() => {
            if (!presenting || closing) return
            stage.style.transform = centeredTransform
            flightAnimation?.cancel()
            flightAnimation = null
            finishOpen()
          })
          .catch(() => {})
      })
    })
  }

  async function settleFlip() {
    const pending = flipPromise
    if (!pending) return
    try {
      await pending
    } catch {}
  }

  async function riffleBack() {
    if (mode === 'spread') {
      for (let step = 0; step < SPREADS.length && spread > 0; step += 1) {
        if (flipping) {
          await settleFlip()
          if (flipping) break
          continue
        }
        if (!(await flipBackward(CLOSE_FLIP_MS))) break
      }
      return
    }
    for (let step = 0; step < SINGLE_PAGE_MAX + 1 && page > 1; step += 1) {
      if (flipping) {
        await settleFlip()
        if (flipping) break
        continue
      }
      if (!(await flipSingleBackward(CLOSE_FLIP_MS))) break
    }
    if (page === 0 && !flipping) await flipSingleForward(CLOSE_FLIP_MS)
  }

  async function close() {
    if (!presenting || closing) return
    closing = true
    navigationToken += 1
    navigating = false
    syncA11y()
    controls.hidden = true
    if (flightAnimation) {
      const running = flightAnimation
      flightAnimation = null
      try {
        running.cancel()
      } catch {}
    }
    await settleFlip()
    if (!presenting) return
    if (reduceQuery.matches) {
      spread = 0
      page = 1
      renderPages()
    } else {
      await riffleBack()
    }
    if (!presenting) return
    const computed = getComputedStyle(stage).transform
    const from = computed && computed !== 'none' ? computed : centeredTransform
    book3d?.setPreview(false)
    book3d?.setOpen(false)
    if (reduceQuery.matches) {
      finishClose()
      return
    }
    const returnAnimation = stage.animate([{ transform: from }, { transform: initialTransform }], {
      duration: RETURN_MS,
      easing: 'cubic-bezier(0.3, 0.75, 0.3, 1)',
      fill: 'forwards'
    })
    flightAnimation = returnAnimation
    try {
      await returnAnimation.finished
    } catch {
      // Animation cancelled.
    }
    flightAnimation = null
    returnAnimation.cancel()
    finishClose()
  }

  function finishClose() {
    stage.classList.remove('is-presenting', 'is-reader', 'is-single')
    stage.style.removeProperty('width')
    stage.style.removeProperty('height')
    stage.style.removeProperty('transform')
    if (placeholder) {
      placeholder.replaceWith(stage)
      placeholder = null
    } else {
      inner.appendChild(stage)
    }
    reader.hidden = true
    root.removeAttribute('data-reader-open')
    unlockScroll()
    presenting = false
    closing = false
    book.inert = false
    book.setAttribute('aria-expanded', 'false')
    controls.hidden = true
    spread = 0
    page = 1
    syncFit()
    renderPages()
    book3d?.setOpen(false)
    book3d?.setPreview(false)
    const target = lastFocus && lastFocus.isConnected ? lastFocus : book
    target.focus({ preventScroll: true })
    lastFocus = null
  }

  function getFocusable() {
    const nodes = Array.from(
      stage.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    )
    return nodes.filter((el) => {
      if (el.closest('[inert]') || el.closest('[hidden]')) return false
      if (el.closest('.fb-book') || el.closest('[data-fb-leaf]')) return false
      if (
        !controls.contains(el) &&
        !rightPage.contains(el) &&
        !(!leftPage.hidden && leftPage.contains(el))
      ) {
        return false
      }
      return el.getClientRects().length > 0
    })
  }

  function previewBook(next: boolean) {
    if (presenting || closing) return
    if (next && reduceQuery.matches) return
    book3d?.setPreview(next)
  }

  book.addEventListener('pointerenter', () => previewBook(true))
  book.addEventListener('pointerleave', () => previewBook(false))

  openers.forEach((el) => el.addEventListener('click', open))
  backdrop?.addEventListener('click', () => void close())
  closeButton.addEventListener('click', () => void close())
  prevButton.addEventListener('click', () => {
    if (!canNavigate()) return
    if (mode === 'spread') void flipBackward()
    else void flipSingleBackward()
  })
  nextButton.addEventListener('click', () => {
    if (!canNavigate()) return
    if (mode === 'spread') void flipForward()
    else void flipSingleForward()
  })

  stage.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return
    const target = event.target.closest<HTMLElement>('[data-fb-goto]')
    if (!target || target.closest('[data-fb-leaf]')) return
    if (!canNavigate()) return
    const chapter = Number(target.dataset.fbGoto)
    if (!Number.isFinite(chapter)) return
    void goToChapter(chapter)
  })

  document.addEventListener('keydown', (event) => {
    if (!presenting) return
    if (event.key === 'Escape') {
      event.preventDefault()
      void close()
      return
    }
    if (event.key === 'ArrowRight') {
      if (!canNavigate()) return
      event.preventDefault()
      if (mode === 'spread') void flipForward()
      else void flipSingleForward()
      return
    }
    if (event.key === 'ArrowLeft') {
      if (!canNavigate()) return
      event.preventDefault()
      if (mode === 'spread') void flipBackward()
      else void flipSingleBackward()
      return
    }
    if (event.key === 'Tab') {
      const focusable = getFocusable()
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement as HTMLElement | null
      if (event.shiftKey && (active === first || !reader.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !reader.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }
  })

  const mountBook = async () => {
    if (disposed || book3d || book3dFailed) return
    try {
      const { mountBook3D } = await import('../../lib/book-3d')
      if (disposed) return
      book3dContainer.hidden = false
      const handle = mountBook3D(book3dContainer, {
        coverUrl: book3dContainer.dataset.coverUrl ?? '',
        spineUrl: book3dContainer.dataset.spineUrl ?? '',
        endpaperTitle: book3dContainer.dataset.endpaperTitle,
        endpaperLine: book3dContainer.dataset.endpaperLine,
        endpaperAuthor: book3dContainer.dataset.endpaperAuthor,
        onLayout: applyPlanes
      })
      if (disposed) {
        handle.dispose()
        book3dContainer.hidden = true
        return
      }
      if (book3dContainer.dataset.book3d === 'unavailable') {
        book3dFailed = true
        book3dContainer.hidden = true
        return
      }
      book3d = handle
      book3dReady = true
      book.classList.add('is-3d')
      stage.classList.add('has-3d')
      syncFit()
      if (presenting) renderPages()
    } catch {
      book3dFailed = true
      book3dContainer.hidden = true
    }
  }

  book3dContainer.addEventListener('bookcontextlost', () => {
    book3d?.dispose()
    book3d = null
    book3dReady = false
    book3dFailed = true
    book.classList.remove('is-3d')
    stage.classList.remove('has-3d')
    book3dContainer.hidden = true
    if (presenting) {
      renderPages()
      applyFallbackLayout()
    }
  })

  let observer: IntersectionObserver | null = null
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer?.disconnect()
        observer = null
        void mountBook()
      },
      { rootMargin: '200px' }
    )
    observer.observe(root)
  } else {
    void mountBook()
  }

  function onViewportResize() {
    if (!presenting) {
      const nextMode = singleQuery.matches ? 'single' : 'spread'
      if (nextMode !== mode) {
        mode = nextMode
        spread = 0
        page = 1
        renderPages()
      }
      syncFit()
      return
    }
    if (closing || flightAnimation || flipping) return
    const nextMode = singleQuery.matches ? 'single' : 'spread'
    if (nextMode !== mode) {
      mode = nextMode
      spread = 0
      page = 1
      stage.classList.toggle('is-single', mode === 'single')
    }
    const size = computeReaderSize(mode)
    readerSize = size
    stage.style.width = `${size.width}px`
    stage.style.height = `${size.height}px`
    centeredTransform = centeredFor(size)
    stage.style.transform = centeredTransform
    syncFit()
    renderPages()
    if (!book3dReady) applyFallbackLayout()
  }
  window.addEventListener('resize', onViewportResize)
  singleQuery.addEventListener('change', onViewportResize)

  const onReduceChange = () => {
    if (reduceQuery.matches) previewBook(false)
  }
  reduceQuery.addEventListener('change', onReduceChange)

  window.addEventListener('pagehide', () => {
    disposed = true
    book3d?.dispose()
    book3d = null
    book3dReady = false
    book.classList.remove('is-3d')
    stage.classList.remove('has-3d')
    book3dContainer.hidden = true
  })
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    disposed = false
    book3dFailed = false
    void mountBook()
  })

  const BASE = 20
  const MIN = -24
  const MAX = BASE + 22
  let pointerId: number | null = null
  let startX = 0
  let startY = 0
  let startRy = BASE
  let dragging = false
  let axis: '' | 'x' | 'y' = ''
  let lastX = 0
  let lastT = 0
  let velocity = 0

  const setRy = (value: number) => book.style.setProperty('--fb-ry', `${value.toFixed(2)}deg`)
  const cancelSettle = () => {
    book.classList.remove('is-settling')
    book.style.removeProperty('--fb-from-ry')
    book.style.removeProperty('--fb-inertia')
  }
  const resetRy = () => {
    cancelSettle()
    book.style.removeProperty('--fb-ry')
  }

  book.addEventListener('dragstart', (event) => event.preventDefault())
  book.addEventListener(
    'click',
    (event) => {
      if (moved && event.detail > 0) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
      moved = false
    },
    true
  )
  book.addEventListener('click', open)

  book.addEventListener('pointerdown', (event) => {
    if (book.classList.contains('is-3d')) return
    if (event.button !== 0 && event.pointerType === 'mouse') return
    cancelSettle()
    book.removeAttribute('data-keyboard')
    book.removeAttribute('data-dragging')
    pointerId = event.pointerId
    startX = event.clientX
    startY = event.clientY
    startRy = BASE
    dragging = false
    moved = false
    axis = ''
    lastX = event.clientX
    lastT = performance.now()
    velocity = 0
  })

  book.addEventListener(
    'pointermove',
    (event) => {
      if (pointerId === null || event.pointerId !== pointerId) return
      const dx = event.clientX - startX
      const dy = event.clientY - startY
      if (!axis) {
        if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return
        if (Math.abs(dy) > Math.abs(dx)) {
          axis = 'y'
          pointerId = null
          return
        }
        axis = 'x'
        dragging = true
        moved = true
        book.setAttribute('data-dragging', '')
        try {
          book.setPointerCapture(event.pointerId)
        } catch {
          book.releasePointerCapture?.(event.pointerId)
        }
      }
      if (axis !== 'x') return
      const now = performance.now()
      const dt = Math.max(1, now - lastT)
      velocity = ((event.clientX - lastX) / dt) * 16 * 0.3
      lastX = event.clientX
      lastT = now
      setRy(clamp(startRy + dx * 0.28, MIN, MAX))
      event.preventDefault()
    },
    { passive: false }
  )

  function endDrag(event?: PointerEvent) {
    if (event && (event.target !== book || event.pointerId !== pointerId)) return
    const wasDragging = dragging
    dragging = false
    pointerId = null
    axis = ''
    book.removeAttribute('data-dragging')
    if (!wasDragging) return
    if (reduceQuery.matches) {
      resetRy()
      return
    }
    const value = book.style.getPropertyValue('--fb-ry')
    const from = value ? parseFloat(value) : BASE
    const inertia = clamp(velocity * 0.8, -6, 6)
    book.style.setProperty('--fb-from-ry', `${from.toFixed(2)}deg`)
    book.style.setProperty('--fb-inertia', `${inertia.toFixed(2)}deg`)
    book.style.removeProperty('--fb-ry')
    void book.offsetWidth
    book.classList.add('is-settling')
  }

  book.addEventListener('animationend', (event) => {
    if (event.target === book && event.animationName === 'fb-book-settle') cancelSettle()
  })

  book.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    if (book.classList.contains('is-3d')) return
    event.preventDefault()
    cancelSettle()
    book.removeAttribute('data-dragging')
    book.setAttribute('data-keyboard', '')
    moved = false
    const value = book.style.getPropertyValue('--fb-ry')
    const current = value ? parseFloat(value) : BASE
    setRy(clamp(current + (event.key === 'ArrowLeft' ? -4 : 4), MIN, MAX))
  })
  book.addEventListener('blur', () => {
    book.removeAttribute('data-keyboard')
    if (!book.classList.contains('is-3d')) resetRy()
  })

  book.addEventListener('pointerup', endDrag)
  book.addEventListener('pointercancel', () => {
    moved = false
    endDrag()
  })
  book.addEventListener('lostpointercapture', endDrag)

  renderPages()
  syncFit()
}

document.querySelectorAll<HTMLElement>('[data-favorite-book]').forEach(setup)
