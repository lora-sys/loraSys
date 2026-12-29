const FOCUS_DURATION_SECONDS = 25 * 60

export const POSTCARD_STORAGE_KEY = 'lora-postcards-v1'
const POSTCARD_COLLECTION_LIMIT = 24
export const POSTCARD_NOTE_LIMIT = 60

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

const smooth = (value: number): number => {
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
}

const parsePostcardCollection = (raw: string | null): SavedPostcard[] => {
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
      typeof record.note !== 'string'
    ) {
      continue
    }
    items.push({
      id: record.id.slice(0, 64),
      createdAt: record.createdAt.slice(0, 40),
      date: record.date.slice(0, 10),
      note: sanitizePostcardNote(record.note)
    })
    if (items.length >= POSTCARD_COLLECTION_LIMIT) break
  }
  return items
}

const postcardPalette: Record<string, string> = {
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
}

export const postcardStyle = (): string =>
  Object.entries(postcardPalette)
    .map(([key, value]) => `${key}:${value}`)
    .join(';')

interface DevelopVisuals {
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

export const readCollection = (): { items: SavedPostcard[]; ok: boolean } => {
  try {
    return { items: parsePostcardCollection(localStorage.getItem(POSTCARD_STORAGE_KEY)), ok: true }
  } catch {
    return { items: [], ok: false }
  }
}

export const savePostcardCollection = (next: SavedPostcard[]): SavedPostcard[] | null => {
  const items = next.slice(0, POSTCARD_COLLECTION_LIMIT)
  try {
    localStorage.setItem(POSTCARD_STORAGE_KEY, JSON.stringify(items))
    return items
  } catch {
    return null
  }
}
