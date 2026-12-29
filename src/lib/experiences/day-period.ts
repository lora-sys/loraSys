import type { SiteLocale } from '@/i18n/site'

export const dayPeriods = ['morning', 'noon', 'dusk', 'night'] as const
export type DayPeriod = (typeof dayPeriods)[number]

export const periodCopy: Record<DayPeriod, Record<SiteLocale, string>> = {
  morning: { 'zh-CN': '晨', 'en-US': 'Morning' },
  noon: { 'zh-CN': '午', 'en-US': 'Noon' },
  dusk: { 'zh-CN': '暮', 'en-US': 'Dusk' },
  night: { 'zh-CN': '夜', 'en-US': 'Night' }
}

export const isDayPeriod = (value: unknown): value is DayPeriod =>
  dayPeriods.some((period) => period === value)

export const periodForDate = (date: Date): DayPeriod => {
  const hour = date.getHours()
  if (hour < 5) return 'night'
  if (hour < 11) return 'morning'
  if (hour < 15) return 'noon'
  if (hour < 19) return 'dusk'
  return 'night'
}
