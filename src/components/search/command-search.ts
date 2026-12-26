import type { SiteLocale } from '@/i18n/site'

import { searchKindForPath } from '@/utils/search'
import { completePagefindResult, type PagefindResultData } from '@/utils/search-excerpt'

export type CommandResultKind = 'project' | 'article' | 'lab' | 'page'

export interface CommandAction {
  id: string
  label: string
  detail: string
  icon: string
  keywords: string[]
  href?: string
  external?: boolean
  copyEmail?: boolean
}

export interface CommandSearchResult {
  id: string
  title: string
  url: string
  excerpt: string
  kind: CommandResultKind
  external?: boolean
  direct?: boolean
  titlePrefix?: boolean
}

interface StaticCommandEntry {
  kind: 'project' | 'lab'
  title: string
  titleEn: string
  keywords: string
  url: string
  urlEn?: string
}

interface PagefindResultHandle {
  data: () => Promise<PagefindResultData>
}

interface PagefindSearchResponse {
  results: PagefindResultHandle[]
}

interface PagefindModule {
  options: (options: { baseUrl: string }) => Promise<void>
  search: (query: string) => Promise<PagefindSearchResponse>
}

let pagefindPromise: Promise<PagefindModule> | undefined
let commandIndexPromise: Promise<StaticCommandEntry[]> | undefined

const normalizeBase = (baseUrl: string): string => baseUrl.replace(/\/$/, '')

const withBase = (baseUrl: string, path: string): string => `${baseUrl}${path}`

const localizedPath = (locale: SiteLocale, path: string): string =>
  locale === 'en-US' ? `/en${path === '/' ? '' : path}` : path

const normalizeSearchText = (value: string): string =>
  value
    .toLocaleLowerCase()
    .replace(/[\s_-]+/g, ' ')
    .trim()

const isStaticCommandEntry = (value: unknown): value is StaticCommandEntry => {
  if (!value || typeof value !== 'object') return false
  const entry = value as Record<string, unknown>
  return (
    (entry.kind === 'project' || entry.kind === 'lab') &&
    typeof entry.title === 'string' &&
    typeof entry.titleEn === 'string' &&
    typeof entry.keywords === 'string' &&
    typeof entry.url === 'string'
  )
}

async function loadCommandIndex(baseUrl: string): Promise<StaticCommandEntry[]> {
  if (!commandIndexPromise) {
    commandIndexPromise = (async () => {
      const indexUrl = new URL(`${normalizeBase(baseUrl)}/command-index.json`, window.location.href)
      const response = await fetch(indexUrl, { headers: { Accept: 'application/json' } })
      if (!response.ok) throw new Error(`Command index request failed: ${response.status}`)
      const entries: unknown = await response.json()
      if (!Array.isArray(entries)) throw new Error('Command index response is not an array')
      return entries.filter(isStaticCommandEntry)
    })().catch((error: unknown) => {
      commandIndexPromise = undefined
      throw error
    })
  }
  return commandIndexPromise
}

export function createCommandActions(
  locale: SiteLocale,
  baseUrl: string,
  options: { email: string; alternateUrl: string }
): CommandAction[] {
  const zh = locale === 'zh-CN'
  const path = (value: string) => withBase(baseUrl, localizedPath(locale, value))
  const common = (zhLabel: string, enLabel: string, zhDetail: string, enDetail: string) => ({
    label: zh ? zhLabel : enLabel,
    detail: zh ? zhDetail : enDetail
  })

  return [
    {
      id: 'work',
      ...common('作品', 'Work', '项目与实验', 'Projects and experiments'),
      icon: 'folder',
      keywords: ['work', 'projects', 'portfolio', '作品', '项目', '实验'],
      href: path('/work')
    },
    {
      id: 'writing',
      ...common('写作', 'Writing', '文章与构建笔记', 'Articles and build notes'),
      icon: 'doc',
      keywords: ['writing', 'articles', 'blog', 'notes', '写作', '文章', '笔记'],
      href: path('/writing')
    },
    {
      id: 'now',
      ...common('近况', 'Now', '最近在做什么', 'What I am doing now'),
      icon: 'clock',
      keywords: ['now', 'status', 'updates', '近况', '最近', '动态'],
      href: path('/now')
    },
    {
      id: 'map',
      ...common('地图', 'Map', '西安与鹿儿岛', 'Xi’an and Kagoshima'),
      icon: 'map',
      keywords: ['map', 'travel', 'places', 'xian', 'kagoshima', '地图', '旅行', '西安', '鹿儿岛'],
      href: path('/map')
    },
    {
      id: 'about',
      ...common('关于', 'About', '经历与联系方式', 'Background and contact details'),
      icon: 'user',
      keywords: ['about', 'profile', 'bio', '关于', '经历', '个人'],
      href: path('/about')
    },
    {
      id: 'lora-lab',
      ...common(
        'Lora Lab',
        'Lora Lab',
        '来坐坐，看看我最近在读什么',
        'Come sit in my room and see what I am reading'
      ),
      icon: 'sofa',
      keywords: [
        'lora lab',
        'room',
        '3d',
        'home',
        '房间',
        '我的房间',
        '三维',
        '空间',
        '书架',
        '阅读'
      ],
      href: path('/room')
    },
    {
      id: 'lab',
      ...common('实验室', 'Lab', '工程实验与完整记录', 'Engineering experiments and full records'),
      icon: 'flask',
      keywords: ['lab', 'experiment', 'experiments', '实验', '实验室', '工程'],
      href: path('/lab')
    },
    {
      id: 'resume',
      ...common('简历', 'Résumé', '完整履历', 'Full résumé'),
      icon: 'doc',
      keywords: ['resume', 'cv', 'experience', '简历', '履历', '求职'],
      href: path('/resume')
    },
    {
      id: 'email',
      ...common('复制邮箱', 'Copy email', options.email, options.email),
      icon: 'mail',
      keywords: ['email', 'mail', 'contact', '邮箱', '邮件', '联系', options.email],
      copyEmail: true
    },
    {
      id: 'github',
      ...common('GitHub', 'GitHub', '公开项目与贡献', 'Public projects and contributions'),
      icon: 'brand-github',
      keywords: ['github', 'code', 'open source', '源码', '开源', '项目'],
      href: 'https://github.com/lora-sys',
      external: true
    },
    {
      id: 'language',
      label: zh ? 'Switch to English' : '切换到中文',
      detail: zh ? 'English site' : '中文站点',
      icon: 'globe',
      keywords: ['language', 'locale', 'english', 'chinese', '语言', '英文', '中文'],
      href: options.alternateUrl
    },
    {
      id: 'contact',
      ...common('联系', 'Contact', '发起对话', 'Start a conversation'),
      icon: 'arrow-right',
      keywords: ['contact', 'message', '联系', '留言', '沟通'],
      href: path('/contact')
    }
  ]
}

export function filterCommandActions(actions: CommandAction[], query: string): CommandAction[] {
  const terms = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean)
  if (!terms.length) return actions
  return actions.filter((action) => {
    const haystack = [action.label, action.detail, ...action.keywords].join(' ').toLocaleLowerCase()
    return terms.every((term) => haystack.includes(term))
  })
}

export function commandKindLabel(kind: CommandResultKind, locale: SiteLocale): string {
  const labels: Record<CommandResultKind, [string, string]> = {
    project: ['项目', 'Project'],
    article: ['文章', 'Article'],
    lab: ['实验', 'Experiment'],
    page: ['页面', 'Page']
  }
  return labels[kind][locale === 'en-US' ? 1 : 0]
}

function canonicalResultUrl(value: string, baseUrl: string): URL | undefined {
  const url = new URL(value, window.location.href)
  const base = normalizeBase(baseUrl)
  const path = url.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '') || '/'
  const inBase = !base || path === base || path.startsWith(`${base}/`)
  if (url.origin !== window.location.origin || !inBase) return undefined
  url.pathname = path
  url.search = ''
  return url
}

function plainExcerpt(value: string): string {
  const document = new DOMParser().parseFromString(value, 'text/html')
  return (document.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}

async function loadPagefind(baseUrl: string): Promise<PagefindModule> {
  if (!pagefindPromise) {
    pagefindPromise = (async () => {
      const moduleUrl = new URL(
        `${normalizeBase(baseUrl)}/pagefind/pagefind.js`,
        window.location.href
      )
      const pagefind = (await import(/* @vite-ignore */ moduleUrl.href)) as PagefindModule
      await pagefind.options({ baseUrl: `${normalizeBase(baseUrl)}/` })
      return pagefind
    })().catch((error: unknown) => {
      pagefindPromise = undefined
      throw error
    })
  }
  return pagefindPromise
}

async function searchPagefind(
  query: string,
  baseUrl: string,
  limit: number
): Promise<CommandSearchResult[]> {
  const pagefind = await loadPagefind(baseUrl)
  const response = await pagefind.search(query)
  const results = await Promise.all(
    response.results
      .slice(0, limit * 2)
      .map(async (result): Promise<CommandSearchResult | undefined> => {
        const data = completePagefindResult(await result.data())
        const url = canonicalResultUrl(data.url, baseUrl)
        if (!url) return undefined
        const kind = searchKindForPath(url.pathname, baseUrl)
        if (kind === 'archive') return undefined
        return {
          id: url.href.replace(/\/$/, ''),
          title:
            data.meta?.title?.trim() ||
            url.pathname.split('/').filter(Boolean).at(-1) ||
            url.hostname,
          url: `${url.pathname}${url.hash}`,
          excerpt: plainExcerpt(data.excerpt ?? ''),
          kind
        }
      })
  )

  const unique = new Map<string, CommandSearchResult>()
  for (const result of results) {
    if (result && !unique.has(result.id)) unique.set(result.id, result)
    if (unique.size >= limit) break
  }
  return [...unique.values()]
}

function searchStaticIndex(
  entries: StaticCommandEntry[],
  query: string,
  locale: SiteLocale
): CommandSearchResult[] {
  const normalizedQuery = normalizeSearchText(query)
  const terms = normalizedQuery.split(' ').filter(Boolean)
  const firstTerm = terms[0] ?? ''
  const matches: Array<{
    result: CommandSearchResult
    exact: boolean
    titlePrefix: boolean
  }> = []

  for (const entry of entries) {
    const title = locale === 'en-US' ? entry.titleEn || entry.title : entry.title
    const names = [entry.title, entry.titleEn].map(normalizeSearchText)
    const exact = names.includes(normalizedQuery)
    const haystack = normalizeSearchText(
      [title, entry.title, entry.titleEn, entry.keywords].join(' ')
    )
    if (!exact && !terms.every((term) => haystack.includes(term))) continue

    const url = new URL(
      locale === 'en-US' && entry.urlEn ? entry.urlEn : entry.url,
      window.location.href
    )
    const result: CommandSearchResult = {
      id: url.href.replace(/\/$/, ''),
      title,
      url: locale === 'en-US' && entry.urlEn ? entry.urlEn : entry.url,
      excerpt: '',
      kind: entry.kind,
      external: url.origin !== window.location.origin,
      direct: exact,
      titlePrefix: Boolean(names.some((name) => name.split(' ')[0]?.startsWith(firstTerm)))
    }
    matches.push({ result, exact, titlePrefix: result.titlePrefix === true })
  }

  return matches
    .sort((left, right) => {
      if (left.exact !== right.exact) return left.exact ? -1 : 1
      if (left.titlePrefix !== right.titlePrefix) return left.titlePrefix ? -1 : 1
      return left.result.title.localeCompare(right.result.title)
    })
    .map(({ result }) => result)
}

export async function searchStaticCommands(
  query: string,
  baseUrl: string,
  locale: SiteLocale,
  limit = 8
): Promise<CommandSearchResult[]> {
  const trimmedQuery = query.trim()
  if (!trimmedQuery) return []
  try {
    const entries = await loadCommandIndex(baseUrl)
    return searchStaticIndex(entries, trimmedQuery, locale).slice(0, limit)
  } catch {
    return []
  }
}

/** Warm the small static index and the pagefind bundle before the first keystroke. */
export function preloadSearch(baseUrl: string): void {
  void loadCommandIndex(baseUrl).catch(() => {})
  void loadPagefind(baseUrl).catch(() => {})
}

export async function searchCommandIndex(
  query: string,
  baseUrl: string,
  locale: SiteLocale,
  limit = 8
): Promise<CommandSearchResult[]> {
  const trimmedQuery = query.trim()
  if (!trimmedQuery) return []

  const [indexSettled, pagefindSettled] = await Promise.allSettled([
    loadCommandIndex(baseUrl),
    searchPagefind(trimmedQuery, baseUrl, limit)
  ])
  if (indexSettled.status === 'rejected' && pagefindSettled.status === 'rejected') {
    throw new Error('Search indexes are unavailable')
  }

  const staticResults =
    indexSettled.status === 'fulfilled'
      ? searchStaticIndex(indexSettled.value, trimmedQuery, locale)
      : []
  const directResults = staticResults.filter((result) => result.direct)
  const prefixResults = staticResults
    .filter((result) => !result.direct && result.titlePrefix)
    .slice(0, 2)
  const prioritizedResults = [...directResults, ...prefixResults]
  const prioritizedIds = new Set(prioritizedResults.map((result) => result.id))
  const pagefindResults =
    pagefindSettled.status === 'fulfilled'
      ? pagefindSettled.value.filter((result) => !prioritizedIds.has(result.id))
      : []
  const supplementalResults = staticResults.filter((result) => !prioritizedIds.has(result.id))
  const usedIds = new Set([...prioritizedResults, ...pagefindResults].map((result) => result.id))
  const mergedResults = [
    ...prioritizedResults,
    ...pagefindResults,
    ...supplementalResults.filter((result) => !usedIds.has(result.id)).slice(0, 3)
  ]

  if (
    !mergedResults.length &&
    (indexSettled.status === 'rejected' || pagefindSettled.status === 'rejected')
  ) {
    throw new Error('Search indexes are unavailable')
  }

  return mergedResults
}
