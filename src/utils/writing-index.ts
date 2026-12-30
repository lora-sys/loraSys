import type { CollectionEntry } from 'astro:content'
import type { SiteLocale } from '@/i18n/site'

import { startHereEntries } from '../components/blog/start-here'
import { featuredPostIds } from '../data/featured-posts'
import {
  articleLanguage,
  compareArticlesByPublication,
  originalArticleId
} from './article-translations'
import { writingGroups, type WritingKind } from './writing'

type WritingPost = CollectionEntry<'blog'>

export interface WritingFilter {
  activeLanguage?: SiteLocale
  activeKind?: WritingKind
  activeValue?: string
}

export function buildWritingRoute(
  collection: WritingPost[],
  filter: WritingFilter = {},
  locale: SiteLocale = 'zh-CN'
) {
  const { activeLanguage, activeKind, activeValue } = filter
  const posts = collection
    .filter((post) => {
      const { data } = post
      if (data.draft || (activeLanguage && articleLanguage(post) !== activeLanguage)) return false
      if (activeKind === 'type') return data.contentType === activeValue
      if (activeKind === 'topic') return data.topics.some((topic) => topic === activeValue)
      if (activeKind === 'series') return data.series === activeValue
      return true
    })
    .sort(compareArticlesByPublication)

  const english = locale === 'en-US'
  const editionsFor = (id: string) =>
    posts
      .filter((post) => originalArticleId(post) === id)
      .sort((a, b) => Number(articleLanguage(b) === locale) - Number(articleLanguage(a) === locale))

  let featuredPosts: WritingPost[] = []
  if (!activeKind) {
    if (english) {
      const lead = featuredPostIds.find((id) =>
        editionsFor(id).some((post) => articleLanguage(post) === locale)
      )
      if (lead) featuredPosts = editionsFor(lead)
    } else {
      featuredPosts = featuredPostIds
        .flatMap((id) => posts.filter((post) => post.id === id))
        .slice(0, 3)
    }
  }
  const featuredBaseIds = new Set(featuredPosts.map(originalArticleId))
  const startHere = activeKind
    ? []
    : startHereEntries
        .filter((entry) => !featuredBaseIds.has(entry.id))
        .flatMap((entry) =>
          editionsFor(entry.id)
            .filter((post) => english || articleLanguage(post) === locale)
            .map((post) => ({ post, whyRead: entry.whyRead[articleLanguage(post)] }))
        )
  const curatedIds = new Set([
    ...featuredPosts.map((post) => post.id),
    ...startHere.map(({ post }) => post.id)
  ])
  const archiveRows = posts.filter((post) => !curatedIds.has(post.id))
  return {
    archiveRows,
    props: {
      ...filter,
      featuredPosts,
      startHere,
      englishCount: posts.filter((post) => articleLanguage(post) === 'en-US').length,
      collectionsCount: posts.length
    }
  }
}

export const writingKindOptions = Object.entries(writingGroups).flatMap(([kind, values]) =>
  Object.keys(values).map((value) => ({ kind: kind as WritingKind, value }))
)
