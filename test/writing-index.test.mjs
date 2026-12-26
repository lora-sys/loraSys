import assert from 'node:assert/strict'
import test from 'node:test'

import { buildWritingRoute, publishedPosts } from '../src/utils/writing-index.ts'

const post = (id, data = {}) => ({
  id,
  data: {
    draft: false,
    language: 'zh-CN',
    contentType: 'guides',
    topics: [],
    series: 'agent-systems',
    publishDate: new Date('2026-01-01T00:00:00Z'),
    ...data
  }
})

test('publishedPosts excludes drafts before English listing and featured selection', () => {
  const posts = [
    post('published-en', { language: 'en-US' }),
    post('draft-en', { language: 'en-US', draft: true }),
    post('wishlive', { draft: true })
  ]
  assert.deepEqual(
    publishedPosts(posts).map((entry) => entry.id),
    ['published-en']
  )
  const route = buildWritingRoute(posts, { language: 'en-US' })
  assert.deepEqual(
    route.scoped.map((entry) => entry.id),
    ['published-en']
  )
  assert.ok(!route.featuredPosts.some((entry) => entry.data.draft))
  assert.ok(!route.archiveRows.some((entry) => entry.data.draft))
})

test('buildWritingRoute keeps published featured posts and removes them from the archive', () => {
  const featured = post('wishlive', { publishDate: new Date('2026-01-02T00:00:00Z') })
  const archive = post('archive-post')
  const route = buildWritingRoute([featured, archive], { language: 'zh-CN' })
  assert.deepEqual(
    route.featuredPosts.map((entry) => entry.id),
    ['wishlive']
  )
  assert.deepEqual(
    route.archiveRows.map((entry) => entry.id),
    ['archive-post']
  )
})
