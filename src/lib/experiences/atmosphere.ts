export type AtmoPhase = 'morning' | 'noon' | 'dusk' | 'night'
export type AtmoMode = 'auto' | 'manual' | 'off'
export type AtmoLocale = 'zh-CN' | 'en-US'

export const ATMO_STORAGE_KEY = 'lora-atmosphere-v1'

export interface AtmoState {
  mode: AtmoMode
  manualPhase: AtmoPhase
  rain: boolean
}

export const atmoPhases: AtmoPhase[] = ['morning', 'noon', 'dusk', 'night']

export const phaseLabels: Record<AtmoPhase, Record<AtmoLocale, string>> = {
  morning: { 'zh-CN': '晨', 'en-US': 'Morning' },
  noon: { 'zh-CN': '午', 'en-US': 'Noon' },
  dusk: { 'zh-CN': '暮', 'en-US': 'Dusk' },
  night: { 'zh-CN': '夜', 'en-US': 'Night' }
}

/** Local wall-clock period; never reads location or network. */
export const phaseForDate = (date: Date): AtmoPhase => {
  const hour = date.getHours()
  if (hour >= 5 && hour < 11) return 'morning'
  if (hour >= 11 && hour < 15) return 'noon'
  if (hour >= 15 && hour < 19) return 'dusk'
  return 'night'
}

export const nextPhase = (phase: AtmoPhase): AtmoPhase => {
  const index = atmoPhases.indexOf(phase)
  return atmoPhases[(index + 1) % atmoPhases.length]
}

export const createAtmoState = (now: Date = new Date()): AtmoState => ({
  mode: 'auto',
  manualPhase: phaseForDate(now),
  rain: false
})

const isPhase = (value: unknown): value is AtmoPhase =>
  value === 'morning' || value === 'noon' || value === 'dusk' || value === 'night'

const isMode = (value: unknown): value is AtmoMode =>
  value === 'auto' || value === 'manual' || value === 'off'

export const parseAtmosphere = (raw: string | null, now: Date = new Date()): AtmoState => {
  const fallback = createAtmoState(now)
  if (!raw) return fallback
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return fallback
  }
  if (!parsed || typeof parsed !== 'object') return fallback
  const record = parsed as Record<string, unknown>
  return {
    mode: isMode(record.mode) ? record.mode : fallback.mode,
    manualPhase: isPhase(record.manualPhase) ? record.manualPhase : fallback.manualPhase,
    rain: record.rain === true
  }
}

export const serializeAtmosphere = (state: AtmoState): string => JSON.stringify(state)

export interface ResolvedAtmosphere {
  active: boolean
  phase: AtmoPhase | null
  rain: boolean
  source: 'auto' | 'manual' | 'off'
}

export const resolveAtmosphere = (state: AtmoState, now: Date = new Date()): ResolvedAtmosphere => {
  if (state.mode === 'off') {
    return { active: false, phase: null, rain: false, source: 'off' }
  }
  if (state.mode === 'manual') {
    return { active: true, phase: state.manualPhase, rain: state.rain, source: 'manual' }
  }
  return { active: true, phase: phaseForDate(now), rain: state.rain, source: 'auto' }
}

export interface AtmoLight {
  lightX: string
  lightY: string
  lightRgb: string
  shadowRgb: string
  lightOpacity: number
  shadowOpacity: number
  rainOpacity: number
}

const phaseLight: Record<AtmoPhase, AtmoLight> = {
  morning: {
    lightX: '0%',
    lightY: '0%',
    lightRgb: '255 214 150',
    shadowRgb: '52 62 82',
    lightOpacity: 0.3,
    shadowOpacity: 0.2,
    rainOpacity: 0.4
  },
  noon: {
    lightX: '50%',
    lightY: '0%',
    lightRgb: '255 238 196',
    shadowRgb: '70 64 52',
    lightOpacity: 0.24,
    shadowOpacity: 0.16,
    rainOpacity: 0.36
  },
  dusk: {
    lightX: '100%',
    lightY: '100%',
    lightRgb: '255 150 92',
    shadowRgb: '30 44 68',
    lightOpacity: 0.36,
    shadowOpacity: 0.28,
    rainOpacity: 0.46
  },
  night: {
    lightX: '82%',
    lightY: '6%',
    lightRgb: '150 182 232',
    shadowRgb: '8 14 28',
    lightOpacity: 0.26,
    shadowOpacity: 0.34,
    rainOpacity: 0.5
  }
}

export const atmosphereVars = (
  phase: AtmoPhase,
  darkTheme: boolean,
  rain: boolean
): Record<string, string> => {
  const base = phaseLight[phase]
  const soft = darkTheme ? 0.55 : 1
  return {
    '--atmo-light-x': base.lightX,
    '--atmo-light-y': base.lightY,
    '--atmo-light-rgb': base.lightRgb,
    '--atmo-shadow-rgb': base.shadowRgb,
    '--atmo-light-o': (base.lightOpacity * soft).toFixed(2),
    '--atmo-shadow-o': (base.shadowOpacity * soft).toFixed(2),
    '--atmo-rain-o': rain ? (base.rainOpacity * (darkTheme ? 0.7 : 1)).toFixed(2) : '0'
  }
}

export interface AtmoStorageLike {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

export const getAtmoStorage = (
  win: Pick<Window, 'localStorage'> | undefined
): AtmoStorageLike | null => {
  try {
    return win?.localStorage ?? null
  } catch {
    return null
  }
}

export const readAtmosphere = (
  storage: AtmoStorageLike | null,
  now: Date = new Date()
): { state: AtmoState; ok: boolean } => {
  if (!storage) return { state: createAtmoState(now), ok: false }
  try {
    return { state: parseAtmosphere(storage.getItem(ATMO_STORAGE_KEY), now), ok: true }
  } catch {
    return { state: createAtmoState(now), ok: false }
  }
}

export const writeAtmosphere = (storage: AtmoStorageLike | null, state: AtmoState): boolean => {
  if (!storage) return false
  try {
    storage.setItem(ATMO_STORAGE_KEY, serializeAtmosphere(state))
    return true
  } catch {
    return false
  }
}

export const isExplicitDarkTheme = (storage: AtmoStorageLike | null): boolean => {
  try {
    return storage?.getItem('theme') === 'dark'
  } catch {
    return false
  }
}
