export type RewindLocale = 'zh-CN' | 'en-US'

type Localized = Record<RewindLocale, string>

export interface RewindTimelineLink {
  href: Localized
  label: Localized
  external?: boolean
}

export interface RewindTimelineInput {
  date: string
  title: Localized
  description: Localized
  links: RewindTimelineLink[]
}

export interface RewindArticleInput {
  id: string
  title: string
  date: string
  language: string
}

export interface RewindProjectInput {
  repository: string
  title: string
  pushedAt: string
  url: string
}

export interface RewindArticle {
  id: string
  title: string
  date: string
  language: string
  href: string
}

export interface RewindProject {
  repository: string
  title: string
  pushedAt: string
  href: string
  url: string
}

export interface RewindGap {
  kind: 'timeline' | 'articles' | 'projects' | 'desk'
  text: Localized
}

export interface RewindPeriod {
  month: string
  timeline: RewindTimelineInput[]
  articles: RewindArticle[]
  projects: RewindProject[]
  gaps: RewindGap[]
  total: number
}

export interface RewindDeskTrack {
  name: string
  artist: string
  release: string
}

export interface RewindInput {
  timeline: RewindTimelineInput[]
  articles: RewindArticleInput[]
  projects: RewindProjectInput[]
  locale: RewindLocale
}

export const REWIND_PERIOD_LIMIT = 8

const monthPattern = /^(\d{4})-(\d{2})/

export const monthOf = (date: string): string | null => {
  const match = monthPattern.exec(date)
  if (!match) return null
  const month = Number(match[2])
  if (month < 1 || month > 12) return null
  return `${match[1]}-${match[2]}`
}

export const monthLabel = (month: string, locale: RewindLocale): string =>
  new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(`${month}-01T00:00:00Z`)
  )

export const parseRewindDate = (date: string): Date | null => {
  const parsed = new Date(date.includes('T') ? date : `${date}T00:00:00Z`)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export const dayLabel = (date: string, locale: RewindLocale): string => {
  const parsed = parseRewindDate(date)
  if (!parsed) return date
  return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(
    parsed
  )
}

export const buildRewindPeriods = (input: RewindInput): RewindPeriod[] => {
  const projectHref = input.locale === 'en-US' ? '/en/work' : '/work'
  const buckets = new Map<
    string,
    { timeline: RewindTimelineInput[]; articles: RewindArticle[]; projects: RewindProject[] }
  >()
  const bucket = (month: string) => {
    let entry = buckets.get(month)
    if (!entry) {
      entry = { timeline: [], articles: [], projects: [] }
      buckets.set(month, entry)
    }
    return entry
  }

  for (const entry of input.timeline) {
    const month = monthOf(entry.date)
    if (!month) continue
    bucket(month).timeline.push(entry)
  }
  for (const article of input.articles) {
    const month = monthOf(article.date)
    if (!month) continue
    bucket(month).articles.push({
      ...article,
      href: `/blog/${article.id}`
    })
  }
  for (const project of input.projects) {
    const month = monthOf(project.pushedAt)
    if (!month) continue
    bucket(month).projects.push({
      repository: project.repository,
      title: project.title,
      pushedAt: project.pushedAt,
      href: projectHref,
      url: project.url
    })
  }

  const months = [...buckets.keys()].sort((a, b) => b.localeCompare(a)).slice(0, REWIND_PERIOD_LIMIT)
  return months.map((month) => {
    const entry = buckets.get(month)!
    const timeline = [...entry.timeline].sort((a, b) => b.date.localeCompare(a.date))
    const articles = [...entry.articles].sort((a, b) => b.date.localeCompare(a.date))
    const projects = [...entry.projects].sort((a, b) => b.pushedAt.localeCompare(a.pushedAt))
    const gaps: RewindGap[] = []
    if (timeline.length === 0) {
      gaps.push({
        kind: 'timeline',
        text: {
          'zh-CN': '该月没有近况时间线条目。',
          'en-US': 'No Now timeline entry is recorded for this month.'
        }
      })
    }
    if (articles.length === 0) {
      gaps.push({
        kind: 'articles',
        text: {
          'zh-CN': '该月没有已发表文章记录。',
          'en-US': 'No published article is recorded for this month.'
        }
      })
    }
    if (projects.length === 0) {
      gaps.push({
        kind: 'projects',
        text: {
          'zh-CN': '该月没有项目推送记录。',
          'en-US': 'No project push is recorded for this month.'
        }
      })
    }
    return {
      month,
      timeline,
      articles,
      projects,
      gaps,
      total: timeline.length + articles.length + projects.length
    }
  })
}

export const stepRewindIndex = (index: number, delta: number, total: number): number => {
  if (total <= 0) return 0
  return Math.min(total - 1, Math.max(0, index + delta))
}

/** Knob rotation in degrees: newest period sits at the right, oldest at the left. */
export const knobAngle = (index: number, total: number): number => {
  if (total <= 1) return 0
  const clamped = Math.min(total - 1, Math.max(0, index))
  return -120 + ((total - 1 - clamped) / (total - 1)) * 240
}

export const rewindDeskNote: Localized = {
  'zh-CN': '桌面书与音乐来自站点当前内容，没有历史日期，只作视觉重构，不能证明当月状态。',
  'en-US': 'The desk book and music come from the current site and have no historical dates. They are visual reconstruction only and do not prove what was on the desk that month.'
}

export const rewindScopeNote: Localized = {
  'zh-CN':
    '历史记录只使用站内真实日期：近况时间线条目、文章发布日期和 GitHub 最近推送时间。没有记录的年月不虚构，也不把现在的资料倒填到过去。',
  'en-US':
    'Historical records use only real site dates: Now timeline entries, article publish dates, and latest GitHub push timestamps. Months without records are not invented, and current material is never backfilled into the past.'
}
