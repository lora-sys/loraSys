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
  '/about': '/en/about',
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
    if (normalized in zhToEn) return zhToEn[normalized]
    return normalized.startsWith('/blog/') ? normalized : '/en'
  }
  if (/^\/en\/writing\/(type|topic|series)\/[^/]+$/.test(normalized))
    return normalized.replace(/^\/en\/writing/, '/writing')
  if (/^\/en\/writing\/language\/[^/]+$/.test(normalized))
    return normalized.replace(/^\/en\/writing/, '/writing')
  if (normalized in enToZh) return enToZh[normalized]
  if (normalized.startsWith('/en/writing/'))
    return `/blog/${normalized.slice('/en/writing/'.length)}`
  return '/'
}

// Article aliases are not translations. Only paired directory pages expose a language switch.
export const hasAlternate = (pathname: string, target: SiteLocale): boolean => {
  const normalized = normalizePath(pathname)
  if (target === 'en-US')
    return (
      normalized in zhToEn ||
      /^\/writing\/\d+$/.test(normalized) ||
      /^\/(?:blog|writing)\/language\//.test(normalized) ||
      /^\/(?:blog|writing)\/(type|topic|series)\/[^/]+/.test(normalized)
    )
  return (
    normalized in enToZh ||
    /^\/en\/writing\/(type|topic|series)\/[^/]+$/.test(normalized) ||
    /^\/en\/writing\/language\/[^/]+$/.test(normalized)
  )
}

export const primaryNavigation = (locale: SiteLocale) =>
  locale === 'en-US'
    ? [
        { title: 'Work', href: '/en/work' },
        { title: 'Writing', href: '/en/writing' },
        { title: 'Now', href: '/en/now' },
        { title: 'About', href: '/en/about' }
      ]
    : [
        { title: '作品', href: '/work' },
        { title: '写作', href: '/writing' },
        { title: '近况', href: '/now' },
        { title: '关于', href: '/about' }
      ]

export const footerNavigation = (locale: SiteLocale) =>
  locale === 'en-US'
    ? [
        { title: 'Lab in Chinese', href: '/lab' },
        { title: 'Writing archive in Chinese', href: '/archives' },
        { title: 'Résumé', href: '/en/resume' },
        { title: 'RSS', href: '/rss.xml' }
      ]
    : [
        { title: '实验室', href: '/lab' },
        { title: '归档', href: '/archives' },
        { title: '简历', href: '/resume' },
        { title: 'RSS', href: '/rss.xml' }
      ]

export const localeMeta = (locale: SiteLocale) =>
  locale === 'en-US'
    ? {
        htmlLang: 'en-US',
        ogLocale: 'en_US',
        switchLabel: '中文',
        contactLabel: 'Contact',
        searchLabel: 'Search'
      }
    : {
        htmlLang: 'zh-CN',
        ogLocale: 'zh_CN',
        switchLabel: 'EN',
        contactLabel: '联系',
        searchLabel: '搜索'
      }
