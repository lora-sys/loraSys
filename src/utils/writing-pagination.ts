import type { GetStaticPaths } from 'astro'
import type { CollectionEntry } from 'astro:content'
import config from '@/site-config'
import { featuredPostIds } from '@/data/featured-posts'

import { getBlogCollection } from 'astro-pure/server'

export const writingPaths = (async ({ paginate }: Parameters<GetStaticPaths>[0]) => {
  const collections = (await getBlogCollection()).sort(
    (left, right) => right.data.publishDate.valueOf() - left.data.publishDate.valueOf()
  )
  const featuredPosts = featuredPostIds
    .map((id) => collections.find((post) => post.id === id))
    .filter((post): post is CollectionEntry<'blog'> => Boolean(post))
  const pages = paginate(collections, {
    pageSize: config.content.blogPageSize,
    props: { collectionsCount: collections.length, featuredPosts }
  })
  return pages.map((path) => {
    for (const key of ['prev', 'next'] as const) {
      const url = path.props.page.url[key]
      if (url) path.props.page.url[key] = url.replace(/^\/blog/, '/writing')
    }
    return path
  })
})
