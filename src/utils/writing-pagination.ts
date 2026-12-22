import type { GetStaticPaths } from 'astro'
import config from '@/site-config'

import { getBlogCollection } from 'astro-pure/server'
import { buildWritingRoute, writingKindOptions } from '@/utils/writing-index'

const routeProps = (
  route: ReturnType<typeof buildWritingRoute>,
  extra: Record<string, unknown> = {}
) => ({
  collectionsCount: route.counts.listed,
  archiveCount: route.counts.archive,
  bilingualPairs: route.counts.bilingualPairs,
  featuredPosts: route.featuredPosts,
  startHere: route.startHere,
  ...extra
})

export const writingPaths = (async ({ paginate }: Parameters<GetStaticPaths>[0]) => {
  const collections = await getBlogCollection()
  const route = buildWritingRoute(collections)
  const pages = paginate(route.archiveRows, {
    pageSize: config.content.blogPageSize,
    props: routeProps(route)
  })
  return pages.map((path) => {
    for (const key of ['prev', 'next'] as const) {
      const url = path.props.page.url[key]
      if (url) path.props.page.url[key] = url.replace(/^\/blog/, '/writing')
    }
    return path
  })
})

export const writingLanguagePaths = (async ({ paginate }: Parameters<GetStaticPaths>[0]) => {
  const collections = await getBlogCollection()
  return (['zh-CN', 'en-US'] as const).flatMap((language) => {
    const route = buildWritingRoute(collections, { language })
    return paginate(route.archiveRows, {
      params: { language },
      props: routeProps(route, { activeLanguage: language }),
      pageSize: 10
    })
  })
}) satisfies GetStaticPaths

export const writingKindPaths = (async ({ paginate }: Parameters<GetStaticPaths>[0]) => {
  const collections = await getBlogCollection()
  return writingKindOptions.flatMap(({ kind, value }) => {
    const route = buildWritingRoute(collections, { kind, value })
    return paginate(route.archiveRows, {
      params: { kind, value },
      props: routeProps(route, { activeKind: kind, activeValue: value }),
      pageSize: 10
    })
  })
}) satisfies GetStaticPaths
