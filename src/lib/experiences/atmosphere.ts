import { isDayPeriod, periodForDate, type DayPeriod } from './day-period'

export type AtmoMode = 'auto' | 'manual' | 'off'

export const ATMO_STORAGE_KEY = 'lora-atmosphere-v1'

export interface AtmoState {
  mode: AtmoMode
  manualPhase: DayPeriod
  rain: boolean
}

const createAtmoState = (): AtmoState => ({
  mode: 'auto',
  manualPhase: periodForDate(new Date()),
  rain: false
})

const isMode = (value: unknown): value is AtmoMode =>
  value === 'auto' || value === 'manual' || value === 'off'

const parseAtmosphere = (raw: string | null): AtmoState => {
  const fallback = createAtmoState()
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
    manualPhase: isDayPeriod(record.manualPhase) ? record.manualPhase : fallback.manualPhase,
    rain: record.rain === true
  }
}

interface AtmoLight {
  lightX: string
  lightY: string
  lightRgb: string
  shadowRgb: string
  lightOpacity: number
  shadowOpacity: number
  rainOpacity: number
}

const phaseLight: Record<DayPeriod, AtmoLight> = {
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
  phase: DayPeriod,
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

export const readAtmosphere = (): { state: AtmoState; ok: boolean } => {
  try {
    return { state: parseAtmosphere(localStorage.getItem(ATMO_STORAGE_KEY)), ok: true }
  } catch {
    return { state: createAtmoState(), ok: false }
  }
}

export const writeAtmosphere = (state: AtmoState): boolean => {
  try {
    localStorage.setItem(ATMO_STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}
