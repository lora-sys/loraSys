export type DayPeriod = 'morning' | 'noon' | 'dusk' | 'night'

export type PostcardLocale = 'zh-CN' | 'en-US'

export const FOCUS_DURATION_SECONDS = 25 * 60

export const POSTCARD_STORAGE_KEY = 'lora-postcards-v1'
export const POSTCARD_COLLECTION_LIMIT = 24
export const POSTCARD_NOTE_LIMIT = 60

export const periodCopy: Record<DayPeriod, Record<PostcardLocale, string>> = {
  morning: { 'zh-CN': '晨', 'en-US': 'Morning' },
  noon: { 'zh-CN': '午', 'en-US': 'Noon' },
  dusk: { 'zh-CN': '暮', 'en-US': 'Dusk' },
  night: { 'zh-CN': '夜', 'en-US': 'Night' }
}

export const periodForDate = (date: Date): DayPeriod => {
  const hour = date.getHours()
  if (hour >= 5 && hour < 11) return 'morning'
  if (hour >= 11 && hour < 15) return 'noon'
  if (hour >= 15 && hour < 19) return 'dusk'
  return 'night'
}

export const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

export const smooth = (value: number): number => {
  const t = clamp01(value)
  return t * t * (3 - 2 * t)
}

export const developProgress = (remainingSeconds: number): number => {
  if (!Number.isFinite(remainingSeconds)) return 0
  return clamp01(1 - remainingSeconds / FOCUS_DURATION_SECONDS)
}

export const formatRemaining = (seconds: number): string => {
  const safe = Math.max(0, Math.ceil(Number.isFinite(seconds) ? seconds : 0))
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}

export const sanitizePostcardNote = (input: string): string =>
  input
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, POSTCARD_NOTE_LIMIT)

export const postcardExportNote = (input: string): string => sanitizePostcardNote(input)

export const postcardInitial = (now: Date = new Date()): { period: DayPeriod; date: string } => ({
  period: periodForDate(now),
  date: formatPostcardDate(now)
})

export const formatPostcardDate = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export interface SavedPostcard {
  id: string
  createdAt: string
  date: string
  note: string
  period: DayPeriod
}

const isPeriod = (value: unknown): value is DayPeriod =>
  value === 'morning' || value === 'noon' || value === 'dusk' || value === 'night'

export const parsePostcardCollection = (raw: string | null): SavedPostcard[] => {
  if (!raw) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []
  const items: SavedPostcard[] = []
  for (const entry of parsed) {
    if (!entry || typeof entry !== 'object') continue
    const record = entry as Record<string, unknown>
    if (
      typeof record.id !== 'string' ||
      typeof record.createdAt !== 'string' ||
      typeof record.date !== 'string' ||
      typeof record.note !== 'string' ||
      !isPeriod(record.period)
    ) {
      continue
    }
    items.push({
      id: record.id.slice(0, 64),
      createdAt: record.createdAt.slice(0, 40),
      date: record.date.slice(0, 10),
      note: sanitizePostcardNote(record.note),
      period: record.period
    })
    if (items.length >= POSTCARD_COLLECTION_LIMIT) break
  }
  return items
}

export const serializePostcardCollection = (items: SavedPostcard[]): string =>
  JSON.stringify(items.slice(0, POSTCARD_COLLECTION_LIMIT))

export const createPostcardRecord = (
  period: DayPeriod,
  date: string,
  note: string,
  now: Date = new Date()
): SavedPostcard => ({
  id: `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
  createdAt: now.toISOString(),
  date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : formatPostcardDate(now),
  note: sanitizePostcardNote(note),
  period
})

export const addPostcardRecord = (
  items: SavedPostcard[],
  record: SavedPostcard
): SavedPostcard[] => [record, ...items].slice(0, POSTCARD_COLLECTION_LIMIT)

export const removePostcardRecord = (
  items: SavedPostcard[],
  id: string
): SavedPostcard[] => items.filter((item) => item.id !== id)

export const postcardPalettes: Record<DayPeriod, Record<string, string>> = {
  dusk: {
    '--pc-sky-1': '#ecbe88',
    '--pc-sky-2': '#fedaaa',
    '--pc-sky-3': '#f1b37e',
    '--pc-sun': '#e65d3f',
    '--pc-sun-glow': '#ffd59d',
    '--pc-cloud': '#fdf0ca',
    '--pc-cloud-2': '#ffedc6',
    '--pc-cloud-3': '#b7a999',
    '--pc-haze-1': '#78949c',
    '--pc-haze-2': '#4f7680',
    '--pc-sea-1': '#79aaa4',
    '--pc-sea-2': '#43868b',
    '--pc-sea-3': '#15546a',
    '--pc-rock-1': '#305775',
    '--pc-rock-2': '#123949',
    '--pc-ridge-light': '#476c83',
    '--pc-ridge-warm': '#bf8069',
    '--pc-ridge-gold': '#f5bb82',
    '--pc-town-1': '#113c50',
    '--pc-town-2': '#102f40',
    '--pc-dot': '#213752',
    '--pc-boat-hull': '#132f43',
    '--pc-boat-stripe': '#d65338',
    '--pc-boat-cabin': '#fff1cb',
    '--pc-boat-dark': '#193f53',
    '--pc-boat-line': '#ffefcc',
    '--pc-ripple-1': '#e5e7c6',
    '--pc-ripple-2': '#102b44',
    '--pc-glint-1': '#fbe2a2',
    '--pc-glint-2': '#ffab64',
    '--pc-town-warm': '#f2d197',
    '--pc-town-roof': '#b4704e',
    '--pc-frame': '#f7eed7',
    '--pc-matte': '#e2d5b9',
    '--pc-pencil': '#36576b',
    '--pc-hatch': '#f9deb4',
    '--pc-smoke': '#ffedc6',
    '--pc-smoke-shadow': '#b7a999',
    '--pc-bird': '#163947',
    '--pc-dock': '#123443',
    '--pc-art-text': '#1b3942',
    '--pc-art-num': '#426068',
    '--pc-seal': '#a52f22',
    '--pc-seal-bg': '#f5e8c6',
    '--pc-ink': '#173643',
    '--pc-paper': '#faf0d5'
  },
  morning: {
    '--pc-sky-1': '#b9d8e8',
    '--pc-sky-2': '#f2e6d4',
    '--pc-sky-3': '#f8d8b8',
    '--pc-sun': '#f4a261',
    '--pc-sun-glow': '#ffe0b3',
    '--pc-cloud': '#fff6e4',
    '--pc-cloud-2': '#fff3dd',
    '--pc-cloud-3': '#c9b7a4',
    '--pc-haze-1': '#a7c2cd',
    '--pc-haze-2': '#7d9eae',
    '--pc-sea-1': '#9dc6cf',
    '--pc-sea-2': '#5d98ab',
    '--pc-sea-3': '#2c6f87',
    '--pc-rock-1': '#5d819d',
    '--pc-rock-2': '#33576d',
    '--pc-ridge-light': '#7b9cb2',
    '--pc-ridge-warm': '#d3a48e',
    '--pc-ridge-gold': '#f4d2ad',
    '--pc-town-1': '#3e647c',
    '--pc-town-2': '#2c4e64',
    '--pc-dot': '#3a5870',
    '--pc-boat-hull': '#274a60',
    '--pc-boat-stripe': '#d8613f',
    '--pc-boat-cabin': '#fff6de',
    '--pc-boat-dark': '#2f566e',
    '--pc-boat-line': '#fff3d8',
    '--pc-ripple-1': '#eef1dc',
    '--pc-ripple-2': '#2c5a70',
    '--pc-glint-1': '#fff0c9',
    '--pc-glint-2': '#ffcf96',
    '--pc-town-warm': '#f7ddb5',
    '--pc-town-roof': '#c07a56',
    '--pc-frame': '#f8f1e2',
    '--pc-matte': '#e6dcc7',
    '--pc-pencil': '#5a7c8e',
    '--pc-hatch': '#fff1d6',
    '--pc-smoke': '#fff4e0',
    '--pc-smoke-shadow': '#c3b3a1',
    '--pc-bird': '#2b566b',
    '--pc-dock': '#2d5568',
    '--pc-art-text': '#1b3942',
    '--pc-art-num': '#426068',
    '--pc-seal': '#b23a2a',
    '--pc-seal-bg': '#f8eed2',
    '--pc-ink': '#1d4050',
    '--pc-paper': '#fbf3df'
  },
  noon: {
    '--pc-sky-1': '#7fc4ef',
    '--pc-sky-2': '#b7e0f4',
    '--pc-sky-3': '#e4f3f1',
    '--pc-sun': '#ffd166',
    '--pc-sun-glow': '#fff2bd',
    '--pc-cloud': '#ffffff',
    '--pc-cloud-2': '#f4fbff',
    '--pc-cloud-3': '#b9c9d4',
    '--pc-haze-1': '#9fc6d8',
    '--pc-haze-2': '#6da4bb',
    '--pc-sea-1': '#7fd3c8',
    '--pc-sea-2': '#2f9bb0',
    '--pc-sea-3': '#10617f',
    '--pc-rock-1': '#3a6e90',
    '--pc-rock-2': '#1a4a63',
    '--pc-ridge-light': '#4f85a8',
    '--pc-ridge-warm': '#c99c80',
    '--pc-ridge-gold': '#ffe0a8',
    '--pc-town-1': '#1d5873',
    '--pc-town-2': '#123f56',
    '--pc-dot': '#1f4964',
    '--pc-boat-hull': '#153f57',
    '--pc-boat-stripe': '#d9553a',
    '--pc-boat-cabin': '#fffbe8',
    '--pc-boat-dark': '#1c4a63',
    '--pc-boat-line': '#fffbe8',
    '--pc-ripple-1': '#f0f7ea',
    '--pc-ripple-2': '#175573',
    '--pc-glint-1': '#ffffff',
    '--pc-glint-2': '#ffe9a8',
    '--pc-town-warm': '#ffe3a8',
    '--pc-town-roof': '#c47d58',
    '--pc-frame': '#f7f2e4',
    '--pc-matte': '#e3dfd0',
    '--pc-pencil': '#4a7689',
    '--pc-hatch': '#fff4da',
    '--pc-smoke': '#ffffff',
    '--pc-smoke-shadow': '#bccbd4',
    '--pc-bird': '#1f4d5f',
    '--pc-dock': '#16465c',
    '--pc-art-text': '#1b3942',
    '--pc-art-num': '#426068',
    '--pc-seal': '#a8382a',
    '--pc-seal-bg': '#f6eed6',
    '--pc-ink': '#143c4a',
    '--pc-paper': '#fbf6e6'
  },
  night: {
    '--pc-sky-1': '#14223d',
    '--pc-sky-2': '#263a60',
    '--pc-sky-3': '#3e4f72',
    '--pc-sun': '#f3ecd4',
    '--pc-sun-glow': '#c9d4e8',
    '--pc-cloud': '#cdd9ec',
    '--pc-cloud-2': '#b9c8e0',
    '--pc-cloud-3': '#6f7f9c',
    '--pc-haze-1': '#3a506b',
    '--pc-haze-2': '#253852',
    '--pc-sea-1': '#2c506b',
    '--pc-sea-2': '#183753',
    '--pc-sea-3': '#0c2238',
    '--pc-rock-1': '#1d334d',
    '--pc-rock-2': '#0c1b2c',
    '--pc-ridge-light': '#2c4560',
    '--pc-ridge-warm': '#6c5c6b',
    '--pc-ridge-gold': '#c9a87a',
    '--pc-town-1': '#0e2233',
    '--pc-town-2': '#081722',
    '--pc-dot': '#0b1b2c',
    '--pc-boat-hull': '#0b1d2e',
    '--pc-boat-stripe': '#c94f3a',
    '--pc-boat-cabin': '#f1e6c8',
    '--pc-boat-dark': '#122c3f',
    '--pc-boat-line': '#e8dcc0',
    '--pc-ripple-1': '#c9d6d8',
    '--pc-ripple-2': '#0a1c2e',
    '--pc-glint-1': '#f6e7b8',
    '--pc-glint-2': '#e8b878',
    '--pc-town-warm': '#d9bd88',
    '--pc-town-roof': '#8c5c4c',
    '--pc-frame': '#f2ecdc',
    '--pc-matte': '#d9d4c6',
    '--pc-pencil': '#8ea3bd',
    '--pc-hatch': '#d9c9a8',
    '--pc-smoke': '#dbe6f5',
    '--pc-smoke-shadow': '#7f8ca6',
    '--pc-bird': '#c3d0e0',
    '--pc-dock': '#0d2233',
    '--pc-art-text': '#1b3942',
    '--pc-art-num': '#426068',
    '--pc-seal': '#a83a2e',
    '--pc-seal-bg': '#efe3c6',
    '--pc-ink': '#d9e2ee',
    '--pc-paper': '#f3ecd8'
  }
}

export interface DevelopVisuals {
  wash: number
  silhouette: number
  detail: number
  pencil: number
  boatX: number
  postmark: boolean
}

export const developVisuals = (progress: number, reducedMotion = false): DevelopVisuals => {
  const p = clamp01(progress)
  return {
    wash: 0.085 + 0.915 * smooth(p / 0.62),
    silhouette: 0.08 + 0.92 * smooth((p - 0.1) / 0.64),
    detail: smooth((p - 0.36) / 0.53),
    pencil: 0.59 * (1 - smooth(p / 0.67)),
    boatX: reducedMotion ? 501 : 300 + 201 * smooth((p - 0.35) / 0.65),
    postmark: p >= 1
  }
}

export interface StorageLike {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

export const getStorage = (win: Pick<Window, 'localStorage'> | undefined): StorageLike | null => {
  try {
    const storage = win?.localStorage
    if (!storage) return null
    return storage
  } catch {
    return null
  }
}

export const readCollection = (
  storage: StorageLike | null
): { items: SavedPostcard[]; ok: boolean } => {
  if (!storage) return { items: [], ok: false }
  try {
    return { items: parsePostcardCollection(storage.getItem(POSTCARD_STORAGE_KEY)), ok: true }
  } catch {
    return { items: [], ok: false }
  }
}

export const writeCollection = (storage: StorageLike | null, items: SavedPostcard[]): boolean => {
  if (!storage) return false
  try {
    storage.setItem(POSTCARD_STORAGE_KEY, serializePostcardCollection(items))
    return true
  } catch {
    return false
  }
}

export const savePostcardCollection = (
  storage: StorageLike | null,
  previous: SavedPostcard[],
  next: SavedPostcard[]
): { ok: boolean; items: SavedPostcard[] } => {
  if (writeCollection(storage, next)) return { ok: true, items: next }
  return { ok: false, items: previous }
}
