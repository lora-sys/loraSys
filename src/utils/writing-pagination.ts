import type { GetStaticPaths } from 'astro'
import type { CollectionEntry } from 'astro:content'
import config from '@/site-config'
import { featuredPostIds } from '@/data/featured-posts'
import { startHereEntries } from '@/components/blog/start-here'
import { writingGroups, type WritingKind } from '@/utils/writing'

import { getBlogCollection } from 'astro-pure/server'
import { compareArticlesByPublication } from '@/utils/article-translations'

export const writingPaths = (async ({ paginate }: Parameters<GetStaticPaths>[0]) => {
  const collections = (await getBlogCollection()).sort(compareArticlesByPublication)
  const featuredPosts = featuredPostIds
    .map((id) => collections.find((post) => post.id === id))
    .filter((post): post is CollectionEntry<'blog'> => Boolean(post))
  const featuredBaseIds = new Set(featuredPosts.map((post) => post.data.translationOf ?? post.id))
  const startHerePosts = startHereEntries
    .filter((entry) => !featuredBaseIds.has(entry.id))
    .map((entry) =>
      collections.find((post) => post.id === entry.id && post.data.language === 'zh-CN')
    )
    .filter((post): post is CollectionEntry<'blog'> => Boolean(post))
  const curatedIds = new Set([
    ...featuredPosts.map((post) => post.id),
    ...startHerePosts.map((post) => post.id)
  ])
  const pages = paginate(
    collections.filter((post) => !curatedIds.has(post.id)),
    {
      pageSize: config.content.blogPageSize,
      props: { collectionsCount: collections.length, featuredPosts }
    }
  )
  return pages.map((path) => {
    for (const key of ['prev', 'next'] as const) {
      const url = path.props.page.url[key]
      if (url) path.props.page.url[key] = url.replace(/^\/blog/, '/writing')
    }
    return path
  })
})

export const writingLanguagePaths = (async ({ paginate }: Parameters<GetStaticPaths>[0]) => {
  const collections = (await getBlogCollection()).sort(compareArticlesByPublication)
  return (['zh-CN', 'en-US'] as const).flatMap((language) => {
    const posts = collections.filter((post) => post.data.language === language)
    const featuredPosts = featuredPostIds
      .map((id) => collections.find((post) => post.id === id))
      .filter((post): post is NonNullable<typeof post> => Boolean(post))
    const featuredForView = featuredPosts.filter((post) => post.data.language === language)
    const featuredBaseIds = new Set(
      featuredForView.map((post) => post.data.translationOf ?? post.id)
    )
    const startHerePosts =
      language === 'zh-CN'
        ? startHereEntries
            .filter((entry) => !featuredBaseIds.has(entry.id))
            .map((entry) => posts.find((post) => post.id === entry.id))
            .filter((post): post is NonNullable<typeof post> => Boolean(post))
        : []
    const curatedIds = new Set([
      ...featuredForView.map((post) => post.id),
      ...startHerePosts.map((post) => post.id)
    ])
    return paginate(
      posts.filter((post) => !curatedIds.has(post.id)),
      {
        params: { language },
        props: { collectionsCount: posts.length, featuredPosts, activeLanguage: language },
        pageSize: 10
      }
    )
  })
}) satisfies GetStaticPaths

export const writingKindPaths = (async ({ paginate }: Parameters<GetStaticPaths>[0]) => {
  const all = (await getBlogCollection()).sort(compareArticlesByPublication)
  return (Object.keys(writingGroups) as WritingKind[]).flatMap((kind) =>
    Object.keys(writingGroups[kind]).flatMap((value) => {
      const posts = all.filter((post) => {
        const data = post.data
        return kind === 'type'
          ? data.contentType === value
          : kind === 'topic'
            ? data.topics.some((topic) => topic === value)
            : data.series === value
      })
      const featuredPosts = featuredPostIds
        .map((id) => posts.find((post) => post.id === id))
        .filter((post): post is NonNullable<typeof post> => Boolean(post))
      const featuredIds = new Set(featuredPosts.map((post) => post.id))
      return paginate(
        posts.filter((post) => !featuredIds.has(post.id)),
        {
          params: { kind, value },
          props: {
            collectionsCount: posts.length,
            featuredPosts,
            activeKind: kind,
            activeValue: value
          },
          pageSize: 10
        }
      )
    })
  )
}) satisfies GetStaticPaths
