import type { WritingKind } from '@/utils/writing'

export type SiteLocale = 'zh-CN' | 'en-US'

export const siteBase = (import.meta.env?.BASE_URL ?? '').replace(/\/$/, '')
export const withBasePath = (href: string): string => {
  if (!href.startsWith('/') || href.startsWith('//')) return href
  if (href === '/') return siteBase || '/'
  return `${siteBase}${href}`
}

export const withoutBasePath = (pathname: string) =>
  pathname === siteBase || pathname.startsWith(`${siteBase}/`)
    ? pathname.slice(siteBase.length) || '/'
    : pathname

export const localizedPath = (path: string, locale: SiteLocale) =>
  locale === 'en-US' ? `/en${path === '/' ? '' : path}` : path

export const canonicalWritingPath = (
  kind: WritingKind,
  id: string,
  locale: SiteLocale = 'zh-CN'
): string => localizedPath(`/writing/${kind}/${id}`, locale)

const bilingualPages = new Set([
  '/', '/work', '/writing', '/now', '/map', '/about', '/lab', '/games',
  '/model-eval', '/contact', '/resume', '/search', '/projects/zhihu-threads'
])

export function alternatePage(pathname: string, locale: SiteLocale) {
  const path = pathname.replace(/^\/en(?=\/|$)/, '').replace(/\/+$/, '') || '/'
  const target = locale === 'en-US' ? 'zh-CN' : 'en-US'
  if (bilingualPages.has(path) || /^\/lab\/[^/]+$/.test(path)) return localizedPath(path, target)
  if (/^\/writing\/\d+$/.test(path)) return '/en/writing'
  if (/^\/(?:blog|writing)\/(?:language|type|topic|series)\/[^/]+(?:\/\d+)?$/.test(path)) {
    return localizedPath(path.replace(/^\/blog/, '/writing').replace(/\/\d+$/, ''), target)
  }
}

export function primaryNavigation(locale: SiteLocale) {
  const en = locale === 'en-US'
  return [
    { path: '/work', title: en ? 'Work' : '作品', icon: 'folder-open' },
    { path: '/writing', title: en ? 'Writing' : '写作', icon: 'file-text', footerIcon: 'notebook-pen' },
    { path: '/now', title: en ? 'Now' : '近况', icon: 'clock-3', footerIcon: 'activity' },
    { path: '/map', title: en ? 'Map' : '地图', icon: 'map' }
  ]
}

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
