import { profile } from '@/data/profile'
import { socialLinks } from '@/data/social'
import type { SiteLocale } from '@/i18n/site'

import config from '@/site-config'

const siteOrigin = import.meta.env.SITE.replace(/\/$/, '')
const baseUrl = import.meta.env.BASE_URL.replace(/\/?$/, '/')

export const siteUrl = `${siteOrigin}${baseUrl}`
export const websiteId = `${siteUrl}#website`
export const personId = `${siteUrl}#person`
export const socialProfiles = socialLinks
  .filter((link) => link.href.startsWith('http'))
  .map((link) => link.href)

const personDescription = (locale: SiteLocale) =>
  locale === 'zh-CN'
    ? 'AI Agent 开发者与全栈工程师的个人网站，记录项目、技术写作、公开构建与正在进行的实验。'
    : config.description

const personJobTitle = (locale: SiteLocale) =>
  locale === 'zh-CN' ? 'AI Agent 开发者与全栈工程师' : 'AI Agent Developer & Full-stack Engineer'

export const personNode = (locale: SiteLocale) => ({
  '@type': 'Person' as const,
  '@id': personId,
  name: config.author,
  alternateName: [...profile.alternateName],
  url: siteUrl,
  image: new URL('favicon/lora-mark-512.png', siteUrl).href,
  jobTitle: personJobTitle(locale),
  description: personDescription(locale),
  sameAs: socialProfiles
})

export const websiteNode = (locale: SiteLocale) => ({
  '@type': 'WebSite' as const,
  '@id': websiteId,
  name: config.title,
  url: siteUrl,
  description: personDescription(locale),
  inLanguage: locale,
  publisher: {
    '@type': 'Person' as const,
    '@id': personId,
    name: config.author,
    url: siteUrl
  }
})
