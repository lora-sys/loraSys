import type { GetStaticPaths } from 'astro'
import config from '@/site-config'

import { getBlogCollection } from '@/utils/blog'
import { buildWritingRoute, writingKindOptions } from '@/utils/writing-index'

export const writingPaths = (async ({ paginate }) => {
  const { archiveRows, props } = buildWritingRoute(await getBlogCollection())
  return paginate(archiveRows, { pageSize: config.blogPageSize, props })
}) satisfies GetStaticPaths

export const writingLanguagePaths = (async ({ paginate }) => {
  const collections = await getBlogCollection()
  return (['zh-CN', 'en-US'] as const).flatMap((language) => {
    const { archiveRows, props } = buildWritingRoute(collections, { activeLanguage: language })
    return paginate(archiveRows, { params: { language }, props, pageSize: 10 })
  })
}) satisfies GetStaticPaths

export const writingKindPaths = (async ({ paginate }) => {
  const collections = await getBlogCollection()
  return writingKindOptions.flatMap(({ kind, value }) => {
    const { archiveRows, props } = buildWritingRoute(collections, {
      activeKind: kind,
      activeValue: value
    })
    return paginate(archiveRows, { params: { kind, value }, props, pageSize: 10 })
  })
}) satisfies GetStaticPaths
