import type { CollectionEntry } from 'astro:content'

import { featuredPostIds } from '../data/featured-posts'
import { startHereEntries } from '../components/blog/start-here'
import { articleLanguage, compareArticlesByPublication, originalArticleId } from './article-translations'
import { writingGroups, type WritingKind } from './writing'

export type WritingPost = CollectionEntry<'blog'>

export interface WritingRouteOptions {
  language?: 'zh-CN' | 'en-US'
  kind?: WritingKind
  value?: string
}

export const publishedPosts = (posts: WritingPost[]) =>
  posts.filter((post) => !post.data.draft).sort(compareArticlesByPublication)

const matchesKind = (post: WritingPost, kind: WritingKind, value: string) => {
  const data = post.data
  return kind === 'type'
    ? data.contentType === value
    : kind === 'topic'
      ? data.topics.some((topic) => topic === value)
      : data.series === value
}

export function summarizeWriting(posts: WritingPost[]) {
  const editions = publishedPosts(posts)
  const works = new Map<string, WritingPost[]>()
  for (const post of editions) {
    const id = originalArticleId(post)
    works.set(id, [...(works.get(id) ?? []), post])
  }
  const bilingualPairs = [...works.values()].filter((group) => group.length > 1).length
  return {
    editions: editions.length,
    works: works.size,
    bilingualPairs,
    byLanguage: {
      'zh-CN': editions.filter((post) => articleLanguage(post) === 'zh-CN').length,
      'en-US': editions.filter((post) => articleLanguage(post) === 'en-US').length
    }
  }
}

export function buildWritingRoute(posts: WritingPost[], options: WritingRouteOptions = {}) {
  const sorted = publishedPosts(posts)
  const { language, kind, value } = options
  const scoped = sorted.filter(
    (post) =>
      (!language || articleLanguage(post) === language) &&
      (!kind || !value || matchesKind(post, kind, value))
  )
  const featuredPool = kind ? scoped : sorted
  const featuredPosts = featuredPostIds
    .map((id) => featuredPool.find((post) => post.id === id))
    .filter((post): post is WritingPost => Boolean(post))
    .filter((post) => !language || articleLanguage(post) === language)
  const featuredBaseIds = new Set(featuredPosts.map(originalArticleId))
  const startHere =
    !kind && language !== 'en-US'
      ? startHereEntries
          .filter((entry) => !featuredBaseIds.has(entry.id))
          .flatMap((entry) => {
            const post = scoped.find(
              (candidate) => candidate.id === entry.id && articleLanguage(candidate) === 'zh-CN'
            )
            return post ? [{ post, whyRead: entry.whyRead['zh-CN'] }] : []
          })
      : []
  const curatedIds = new Set([
    ...featuredPosts.map((post) => post.id),
    ...startHere.map(({ post }) => post.id)
  ])
  const archiveRows = scoped.filter((post) => !curatedIds.has(post.id))
  const summary = summarizeWriting(scoped)
  return {
    scoped,
    featuredPosts,
    startHere,
    archiveRows,
    counts: {
      ...summary,
      curated: featuredPosts.length + startHere.length,
      archive: archiveRows.length,
      listed: featuredPosts.length + startHere.length + archiveRows.length
    }
  }
}

export const writingKindOptions = Object.entries(writingGroups).flatMap(([kind, values]) =>
  Object.keys(values).map((value) => ({ kind: kind as WritingKind, value }))
)
