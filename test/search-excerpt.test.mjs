import assert from 'node:assert/strict'
import { test } from 'node:test'

import { completePagefindExcerpt, completePagefindResult } from '../src/utils/search-excerpt.ts'

test('Chinese excerpt expands to complete sentences and keeps the match highlight', () => {
  const content =
    '在地图上，看看我在哪。 西安是起点，鹿儿岛是下一段旅程。拖拽地图，或切换右侧地点。 西安. 现在生活的地方.'
  const excerpt = '哪。 西安是起点，<mark>鹿儿</mark>岛是下一段旅程'
  assert.equal(
    completePagefindExcerpt(excerpt, content),
    '在地图上，看看我在哪。 西安是起点，<mark>鹿儿</mark>岛是下一段旅程。 …'
  )
})

test('English excerpt expands on both sides to sentence boundaries', () => {
  const content = 'Alpha beta gamma. Delta epsilon zeta. Eta theta.'
  assert.equal(completePagefindExcerpt('epsilon <mark>zeta</mark>', content), '… Delta epsilon <mark>zeta</mark>. …')
  assert.equal(
    completePagefindExcerpt('The <mark>workflow</mark> uses local tools and clear tests', 'Notes on building agents. The workflow uses local tools and clear tests. Next section.'),
    '… The <mark>workflow</mark> uses local tools and clear tests. …'
  )
})

test('missing excerpt anchors fall back to the original HTML', () => {
  assert.equal(completePagefindExcerpt('<mark>absent</mark>', 'Only this sentence.'), '<mark>absent</mark>')
})

test('Chinese and English excerpts skip closing quotes before the next sentence', () => {
  assert.equal(
    completePagefindExcerpt('然后<mark>结束</mark>', '他说：“开始。”然后结束。下一句。'),
    '… 然后<mark>结束</mark>。 …'
  )
  assert.equal(
    completePagefindExcerpt('Then <mark>go</mark>', 'He said "Stop." Then go.'),
    '… Then <mark>go</mark>.'
  )
})

test('duplicate excerpt text uses Pagefind locations to pick the matched occurrence', () => {
  const content = 'Alpha beta. Gamma beta. Delta.'
  assert.equal(
    completePagefindExcerpt('<mark>beta</mark>', content, [3], content),
    '… Gamma <mark>beta</mark>. …'
  )
  assert.equal(
    completePagefindExcerpt('<mark>beta</mark>', content, [1], content),
    'Alpha <mark>beta</mark>. …'
  )
  assert.equal(completePagefindExcerpt('<mark>beta</mark>', content), 'Alpha <mark>beta</mark>. …')
  assert.equal(
    completePagefindExcerpt('<mark>beta</mark>', content, [1, 3], content),
    'Alpha <mark>beta</mark>. …'
  )
  assert.equal(
    completePagefindExcerpt('<mark>beta</mark>', content, [3], 'mismatched raw'),
    'Alpha <mark>beta</mark>. …'
  )
  assert.equal(
    completePagefindExcerpt('<mark>beta</mark>', content, [3], 'Alpha  beta. Gamma beta. Delta.'),
    'Alpha <mark>beta</mark>. …'
  )
  assert.equal(
    completePagefindExcerpt('<mark>beta</mark>', content, [1.5], content),
    'Alpha <mark>beta</mark>. …'
  )
  assert.equal(
    completePagefindExcerpt('<mark>beta</mark>', content, [99], content),
    'Alpha <mark>beta</mark>. …'
  )
  assert.equal(
    completePagefindExcerpt('<mark>beta</mark>', content, [-1], content),
    'Alpha <mark>beta</mark>. …'
  )
  assert.equal(
    completePagefindExcerpt(
      '<mark>beta</mark>',
      'x > y. First beta. Second beta.',
      [6],
      'x &gt; y. First beta. Second beta.'
    ),
    '… Second <mark>beta</mark>.'
  )
})

test('Chinese zero-width-space raw content still maps locations', () => {
  const content = '甲项目。 乙项目。 丙项目。'
  const rawContent = '甲\u200b项目。 \u200b乙\u200b项目。 \u200b丙\u200b项目。'
  assert.equal(
    completePagefindExcerpt('<mark>项目</mark>', content, [3], rawContent),
    '… 乙<mark>项目</mark>。 …'
  )
  assert.equal(
    completePagefindExcerpt('<mark>项目</mark>', content, [1], rawContent),
    '甲<mark>项目</mark>。 …'
  )
})

test('completePagefindResult maps main and sub results with their own locations', () => {
  const content = 'Alpha beta. Gamma beta. Delta.'
  const result = completePagefindResult({
    url: '/a',
    excerpt: '<mark>beta</mark>',
    content,
    raw_content: content,
    locations: [1],
    sub_results: [{ url: '/a#two', excerpt: '<mark>beta</mark>', locations: [3] }]
  })
  assert.equal(result.excerpt, 'Alpha <mark>beta</mark>. …')
  assert.equal(result.sub_results?.[0]?.excerpt, '… Gamma <mark>beta</mark>. …')
})

test('completed results drop nested excerpts that duplicate a displayed excerpt', () => {
  const content = 'Alpha beta. Gamma delta.'
  const withRoot = completePagefindResult({
    url: '/a',
    excerpt: '<mark>beta</mark>',
    content,
    sub_results: [
      { url: '/a', excerpt: '<mark>beta</mark>' },
      { url: '/a#one', excerpt: '<mark>beta</mark>' },
      { url: '/a#two', excerpt: '<mark>delta</mark>' }
    ]
  })
  assert.equal(withRoot.excerpt, 'Alpha <mark>beta</mark>. …')
  assert.deepEqual(withRoot.sub_results, [
    { url: '/a', excerpt: 'Alpha <mark>beta</mark>. …' },
    { url: '/a#two', excerpt: '… Gamma <mark>delta</mark>.' }
  ])

  const withoutRoot = completePagefindResult({
    url: '/a',
    excerpt: '<mark>beta</mark>',
    content,
    sub_results: [
      { url: '/a#one', excerpt: '<mark>beta</mark>' },
      { url: '/a#two', excerpt: '<mark>beta</mark>' }
    ]
  })
  assert.deepEqual(withoutRoot.sub_results, [
    { url: '/a#one', excerpt: 'Alpha <mark>beta</mark>. …' }
  ])
})
