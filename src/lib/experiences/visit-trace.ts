export type TraceLocale = 'zh-CN' | 'en-US'

export const TRACE_STORAGE_KEY = 'lora-visit-trace-v1'
export const TRACE_PAGE_LIMIT = 40

export interface TracePage {
  path: string
  title: string
  count: number
}

export interface TraceState {
  startedAt: number
  pages: TracePage[]
  articlesRead: string[]
  tracksPlayed: string[]
}

export interface ReceiptLine {
  label: string
  value: string
}

const SENSITIVE_PREFIXES = ['/search', '/contact']

export const READING_THRESHOLD = 0.6
export const READING_VISIBLE_MS = 12000

const decodeTracePath = (value: string): string | null => {
  let current = value
  for (let i = 0; i < 8; i += 1) {
    let next: string
    try {
      next = decodeURIComponent(current)
    } catch {
      return null
    }
    if (next === current) return current
    current = next
  }
  return null
}

/** Keeps only a clean pathname: no query, no hash, no search or contact pages. */
export const normalizeTracePath = (raw: string): string | null => {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return null
  const decoded = decodeTracePath(raw)
  if (decoded === null) return null
  let pathname = decoded.split('?')[0].split('#')[0]
  pathname = pathname.replace(/\/{2,}/g, '/')
  if (pathname.length > 1) pathname = pathname.replace(/\/+$/, '')
  if (SENSITIVE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return null
  }
  return pathname.slice(0, 160)
}

export const hasReachedReadingThreshold = (
  scrollY: number,
  scrollHeight: number,
  innerHeight: number
): boolean => {
  const max = scrollHeight - innerHeight
  const ratio = max > 0 ? scrollY / max : 1
  return ratio >= READING_THRESHOLD
}

export const statusWithStorageFailure = (
  text: string,
  storageOk: boolean,
  failureText: string
): string => {
  if (storageOk || !failureText) return text
  return text && text !== failureText ? `${text} · ${failureText}` : failureText
}

export const sanitizeTraceTitle = (title: string): string =>
  title
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)

export const createTraceState = (now: number = Date.now()): TraceState => ({
  startedAt: now,
  pages: [],
  articlesRead: [],
  tracksPlayed: []
})

export const recordPageView = (
  state: TraceState,
  rawPath: string,
  rawTitle: string
): TraceState => {
  const path = normalizeTracePath(rawPath)
  if (!path) return state
  const title = sanitizeTraceTitle(rawTitle) || path
  const pages = state.pages.map((page) => ({ ...page }))
  const existing = pages.find((page) => page.path === path)
  if (existing) {
    existing.count += 1
    existing.title = title
  } else {
    pages.push({ path, title, count: 1 })
    if (pages.length > TRACE_PAGE_LIMIT) pages.shift()
  }
  return { ...state, pages }
}

export const isArticlePath = (rawPath: string): boolean => {
  const path = normalizeTracePath(rawPath)
  if (!path) return false
  return /^\/blog\/[a-z0-9][a-z0-9-]*$/i.test(path) || /^\/en\/writing\/[a-z][a-z0-9-]*$/i.test(path)
}

export const markArticleRead = (state: TraceState, rawPath: string): TraceState => {
  if (!isArticlePath(rawPath)) return state
  const path = normalizeTracePath(rawPath)!
  if (state.articlesRead.includes(path)) return state
  return { ...state, articlesRead: [...state.articlesRead, path].slice(-20) }
}

export const markTrackPlayed = (state: TraceState, rawName: string): TraceState => {
  const name = sanitizeTraceTitle(rawName)
  if (!name) return state
  const tracksPlayed = state.tracksPlayed.includes(name)
    ? state.tracksPlayed
    : [...state.tracksPlayed, name].slice(-20)
  return { ...state, tracksPlayed }
}

export interface TraceSummary {
  pageViews: number
  distinctPages: number
  articlesRead: number
  tracksPlayed: number
}

export const traceSummary = (state: TraceState): TraceSummary => ({
  pageViews: state.pages.reduce((total, page) => total + page.count, 0),
  distinctPages: state.pages.length,
  articlesRead: state.articlesRead.length,
  tracksPlayed: state.tracksPlayed.length
})

export const buildReceiptLines = (state: TraceState, locale: TraceLocale): ReceiptLine[] => {
  const en = locale === 'en-US'
  const summary = traceSummary(state)
  const lines: ReceiptLine[] = [
    {
      label: en ? 'Pages browsed' : '浏览页面',
      value: en
        ? `${summary.pageViews} views / ${summary.distinctPages} pages`
        : `${summary.pageViews} 次 / ${summary.distinctPages} 页`
    },
    {
      label: en ? 'Articles read through' : '读完文章',
      value: summary.articlesRead
        ? en
          ? `${summary.articlesRead}`
          : `${summary.articlesRead} 篇`
        : en
          ? '0 (none read through)'
          : '0 篇（未读完）'
    },
    {
      label: en ? 'Music actually played' : '实际播放音乐',
      value: summary.tracksPlayed
        ? en
          ? `${summary.tracksPlayed}`
          : `${summary.tracksPlayed} 首`
        : en
          ? '0 (none played)'
          : '0 首（未播放）'
    },
    {
      label: en ? 'Pages' : '页面明细',
      value: state.pages.length
        ? state.pages
            .slice(-6)
            .map((page) => `${page.title} ×${page.count}`)
            .join(' · ')
        : en
          ? 'Nothing recorded on this page'
          : '本页不记录'
    },
    {
      label: en ? 'Articles' : '文章',
      value: state.articlesRead.length ? state.articlesRead.join(' · ') : en ? 'None' : '无'
    },
    {
      label: en ? 'Music' : '音乐',
      value: state.tracksPlayed.length ? state.tracksPlayed.join(' · ') : en ? 'None' : '无'
    }
  ]
  return lines
}

export const parseTrace = (raw: string | null): TraceState | null => {
  if (!raw) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null
  const record = parsed as Record<string, unknown>
  const startedAt = typeof record.startedAt === 'number' && Number.isFinite(record.startedAt) ? record.startedAt : Date.now()
  const pages: TracePage[] = []
  if (Array.isArray(record.pages)) {
    for (const entry of record.pages) {
      if (!entry || typeof entry !== 'object') continue
      const page = entry as Record<string, unknown>
      if (typeof page.path !== 'string' || typeof page.title !== 'string') continue
      const path = normalizeTracePath(page.path)
      if (!path) continue
      const count = typeof page.count === 'number' && Number.isFinite(page.count) ? Math.max(1, Math.floor(page.count)) : 1
      pages.push({ path, title: sanitizeTraceTitle(page.title) || path, count })
      if (pages.length >= TRACE_PAGE_LIMIT) break
    }
  }
  const strings = (value: unknown): string[] =>
    Array.isArray(value)
      ? value.filter((item): item is string => typeof item === 'string').map(sanitizeTraceTitle).filter(Boolean).slice(-20)
      : []
  return {
    startedAt,
    pages,
    articlesRead: strings(record.articlesRead).filter((path) => isArticlePath(path)),
    tracksPlayed: strings(record.tracksPlayed)
  }
}

export const serializeTrace = (state: TraceState): string => JSON.stringify(state)

export interface TraceStorageLike {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

export const getTraceStorage = (
  win: Pick<Window, 'sessionStorage'> | undefined
): TraceStorageLike | null => {
  try {
    return win?.sessionStorage ?? null
  } catch {
    return null
  }
}

export const readTrace = (
  storage: TraceStorageLike | null
): { state: TraceState; ok: boolean } => {
  if (!storage) return { state: createTraceState(), ok: false }
  try {
    return { state: parseTrace(storage.getItem(TRACE_STORAGE_KEY)) ?? createTraceState(), ok: true }
  } catch {
    return { state: createTraceState(), ok: false }
  }
}

export const writeTrace = (storage: TraceStorageLike | null, state: TraceState): boolean => {
  if (!storage) return false
  try {
    storage.setItem(TRACE_STORAGE_KEY, serializeTrace(state))
    return true
  } catch {
    return false
  }
}

export const clearTrace = (storage: TraceStorageLike | null): boolean => {
  if (!storage) return false
  try {
    storage.removeItem(TRACE_STORAGE_KEY)
    return true
  } catch {
    return false
  }
}
