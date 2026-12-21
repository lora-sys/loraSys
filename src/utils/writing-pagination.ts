import type { GetStaticPaths } from 'astro'
import type { CollectionEntry } from 'astro:content'
import config from '@/site-config'
import { featuredPostIds } from '@/data/featured-posts'
import { startHereEntries } from '@/components/blog/start-here'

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
