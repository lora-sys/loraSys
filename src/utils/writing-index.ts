import type { CollectionEntry } from 'astro:content'
import type { SiteLocale } from '@/i18n/site'

import { featuredPostIds } from '../data/featured-posts'
import { startHereEntries } from '../components/blog/start-here'
import { articleLanguage, compareArticlesByPublication, originalArticleId } from './article-translations'
import { writingGroups, type WritingKind } from './writing'

type WritingPost = CollectionEntry<'blog'>

export interface WritingFilter {
  activeLanguage?: SiteLocale
  activeKind?: WritingKind
  activeValue?: string
}

export function selectWriting(posts: WritingPost[], filter: WritingFilter) {
  const { activeLanguage, activeKind, activeValue } = filter
  const editions = posts.filter((post) => {
    const { data } = post
    if (data.draft || (activeLanguage && articleLanguage(post) !== activeLanguage)) return false
    if (activeKind === 'type') return data.contentType === activeValue
    if (activeKind === 'topic') return data.topics.some((topic) => topic === activeValue)
    if (activeKind === 'series') return data.series === activeValue
    return true
  }).sort(compareArticlesByPublication)

  const works = new Set<string>()
  const pairs = new Set<string>()
  let englishCount = 0
  for (const post of editions) {
    const id = originalArticleId(post)
    if (works.has(id)) pairs.add(id)
    works.add(id)
    if (articleLanguage(post) === 'en-US') englishCount++
  }
  return {
    posts: editions,
    workCount: works.size,
    bilingualPairs: pairs.size,
    englishCount
  }
}

export function buildWritingRoute(collection: WritingPost[], filter: WritingFilter = {}) {
  const { posts, bilingualPairs } = selectWriting(collection, filter)
  const featuredPosts = featuredPostIds
    .map((id) => posts.find((post) => post.id === id))
    .filter((post) => post !== undefined)
  const featuredBaseIds = new Set(featuredPosts.map(originalArticleId))
  const startHere =
    !filter.activeKind && filter.activeLanguage !== 'en-US'
      ? startHereEntries
          .filter((entry) => !featuredBaseIds.has(entry.id))
          .flatMap((entry) => {
            const post = posts.find(
              (candidate) => candidate.id === entry.id && articleLanguage(candidate) === 'zh-CN'
            )
            return post ? [{ post, whyRead: entry.whyRead['zh-CN'] }] : []
          })
      : []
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
      bilingualPairs,
      collectionsCount: posts.length,
      archiveCount: archiveRows.length
    }
  }
}

export const writingKindOptions = Object.entries(writingGroups).flatMap(([kind, values]) =>
  Object.keys(values).map((value) => ({ kind: kind as WritingKind, value }))
)
