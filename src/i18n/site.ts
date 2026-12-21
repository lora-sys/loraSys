export type SiteLocale = 'zh-CN' | 'en-US'

const siteBase = import.meta.env.BASE_URL.replace(/\/$/, '')
export const withBasePath = (href: string): string => {
  if (!href.startsWith('/') || href.startsWith('//')) return href
  if (href === '/') return siteBase || '/'
  return `${siteBase}${href}`
}

export const isEnglishPath = (pathname: string) => /^\/en(?:\/|$)/.test(pathname)
export const getLocale = (pathname: string): SiteLocale =>
  isEnglishPath(pathname) ? 'en-US' : 'zh-CN'

export type WritingKind = 'type' | 'topic' | 'series'
export const canonicalWritingPath = (
  kind: WritingKind,
  id: string,
  locale: SiteLocale = 'zh-CN'
): string => `${locale === 'en-US' ? '/en/writing' : '/writing'}/${kind}/${id}`
export const canonicalLanguagePath = (language: SiteLocale, locale: SiteLocale = 'zh-CN'): string =>
  `${locale === 'en-US' ? '/en/writing' : '/writing'}/language/${language}`

const zhToEn: Record<string, string> = {
  '/': '/en',
  '/work': '/en/work',
  '/writing': '/en/writing',
  '/now': '/en/now',
  '/map': '/en/map',
  '/about': '/en/about',
  '/room': '/en/room',
  '/lab': '/en/lab',
  '/contact': '/en/contact',
  '/resume': '/en/resume',
  '/search': '/en/search',
  '/projects/zhihu-threads': '/en/projects/zhihu-threads'
}

const enToZh = Object.fromEntries(
  Object.entries(zhToEn).map(([zh, en]) => [en.replace(/\/$/, ''), zh])
)

const normalizePath = (pathname: string) => {
  const clean = pathname.replace(/\/+$|^$/g, '')
  return clean || '/'
}

export const localizedPath = (pathname: string, target: SiteLocale): string => {
  const normalized = normalizePath(pathname)
  if (target === 'en-US') {
    if (/^\/(?:blog|writing)\/(type|topic|series)\/[^/]+/.test(normalized))
      return normalized.replace(/^\/(?:blog|writing)/, '/en/writing').replace(/\/\d+$/, '')
    if (/^\/(?:blog|writing)\/language\//.test(normalized))
      return normalized.replace(/^\/(?:blog|writing)/, '/en/writing').replace(/\/\d+$/, '')
    if (/^\/writing\/\d+$/.test(normalized)) return '/en/writing'
    if (/^\/lab\/[^/]+$/.test(normalized)) return `/en${normalized}`
    if (normalized in zhToEn) return zhToEn[normalized]
    return normalized.startsWith('/blog/') ? normalized : '/en'
  }
  if (/^\/en\/writing\/(type|topic|series)\/[^/]+$/.test(normalized))
    return normalized.replace(/^\/en\/writing/, '/writing')
  if (/^\/en\/writing\/language\/[^/]+$/.test(normalized))
    return normalized.replace(/^\/en\/writing/, '/writing')
  if (normalized in enToZh) return enToZh[normalized]
  if (/^\/en\/lab\/[^/]+$/.test(normalized)) return normalized.replace(/^\/en/, '')
  if (normalized.startsWith('/en/writing/'))
    return `/blog/${normalized.slice('/en/writing/'.length)}`
  return '/'
}

export const hasAlternate = (pathname: string, target: SiteLocale): boolean => {
  const normalized = normalizePath(pathname)
  if (target === 'en-US')
    return (
      normalized in zhToEn ||
      /^\/lab\/[^/]+$/.test(normalized) ||
      /^\/writing\/\d+$/.test(normalized) ||
      /^\/(?:blog|writing)\/language\//.test(normalized) ||
      /^\/(?:blog|writing)\/(type|topic|series)\/[^/]+/.test(normalized)
    )
  return (
    normalized in enToZh ||
    /^\/en\/lab\/[^/]+$/.test(normalized) ||
    /^\/en\/writing\/(type|topic|series)\/[^/]+$/.test(normalized) ||
    /^\/en\/writing\/language\/[^/]+$/.test(normalized)
  )
}

export type NavigationIcon =
  | 'folder-open'
  | 'file-text'
  | 'clock-3'
  | 'map'
  | 'circle-user-round'
  | 'armchair'

export interface NavigationItem {
  title: string
  href: string
  icon: NavigationIcon
}

export const primaryNavigation = (locale: SiteLocale): NavigationItem[] =>
  locale === 'en-US'
    ? [
        { title: 'Work', href: '/en/work', icon: 'folder-open' },
        { title: 'Writing', href: '/en/writing', icon: 'file-text' },
        { title: 'Now', href: '/en/now', icon: 'clock-3' },
        { title: 'Map', href: '/en/map', icon: 'map' },
        { title: 'About', href: '/en/about', icon: 'circle-user-round' }
      ]
    : [
        { title: '作品', href: '/work', icon: 'folder-open' },
        { title: '写作', href: '/writing', icon: 'file-text' },
        { title: '近况', href: '/now', icon: 'clock-3' },
        { title: '地图', href: '/map', icon: 'map' },
        { title: '关于', href: '/about', icon: 'circle-user-round' }
      ]

export const localeMeta = (locale: SiteLocale) =>
  locale === 'en-US'
    ? {
        htmlLang: 'en-US',
        ogLocale: 'en_US',
        switchLabel: '中文',
        searchLabel: 'Search'
      }
    : {
        htmlLang: 'zh-CN',
        ogLocale: 'zh_CN',
        switchLabel: 'EN',
        searchLabel: '搜索'
      }
