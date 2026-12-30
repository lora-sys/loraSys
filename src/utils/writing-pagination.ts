import type { GetStaticPaths } from 'astro'

import { getBlogCollection } from '@/utils/blog'
import { buildWritingRoute, writingKindOptions } from '@/utils/writing-index'
import config from '@/site-config'

export const writingPaths = (async ({ paginate }) => {
  const { archiveRows, props } = buildWritingRoute(await getBlogCollection())
  return paginate(archiveRows, { pageSize: config.blogPageSize, props })
}) satisfies GetStaticPaths

export const writingLanguagePaths = (async ({ paginate }) => {
  const collections = await getBlogCollection()
  return (['zh-CN', 'en-US'] as const).flatMap((language) => {
    const { archiveRows, props } = buildWritingRoute(collections, { activeLanguage: language })
    return paginate(archiveRows, { params: { language }, props, pageSize: config.blogPageSize })
  })
}) satisfies GetStaticPaths

export const writingKindPaths = (async ({ paginate }) => {
  const collections = await getBlogCollection()
  return writingKindOptions.flatMap(({ kind, value }) => {
    const { archiveRows, props } = buildWritingRoute(collections, {
      activeKind: kind,
      activeValue: value
    })
    return paginate(archiveRows, { params: { kind, value }, props, pageSize: config.blogPageSize })
  })
}) satisfies GetStaticPaths
