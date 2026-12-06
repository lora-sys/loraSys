import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  mapSourceClassification,
  normalizeSourceTopics,
  readFrontmatter,
  validateClassification,
  validateSourceClassification
} from '../scripts/lib/writing-classification.mjs'

const valid = { contentType: 'technical', topics: ['agents', 'evaluation'] }

test('accepts reviewed classification', () => {
  assert.deepEqual(validateClassification(valid), [])
  assert.deepEqual(validateClassification({ contentType: 'projects', topics: ['agents'] }), [])
})

test('rejects unreviewed or malformed classification', () => {
  for (const data of [
    { topics: ['agents'] },
    { ...valid, contentType: 'AI' },
    { ...valid, contentType: 'news' },
    { ...valid, topics: [] },
    { ...valid, topics: ['AI Agent'] },
    { ...valid, topics: ['agents', 'agents'] },
    { ...valid, series: 'unknown' }
  ])
    assert.ok(validateClassification(data).length, JSON.stringify(data))
})

test('maps known source labels and rejects unmapped ones', () => {
  assert.deepEqual(mapSourceClassification('editorial', '有趣项目介绍'), { contentType: 'projects' })
  assert.throws(() => mapSourceClassification('editorial', '产品机会雷达'), /Unmapped/)
  assert.throws(() => mapSourceClassification('engineering-news', '周报'), /Unmapped/)
  assert.throws(() => mapSourceClassification('unknown', '周报'), /Unmapped/)
})

test('reads frontmatter without rewriting the article', () => {
  const article =
    '---\ntitle: "Project: a title"\ncontentType: projects\ntopics:\n  - agents\n---\n# Body\n\n![Image](./unchanged.webp)\n'
  const parsed = readFrontmatter(article)
  assert.equal(parsed.data.title, 'Project: a title')
  assert.deepEqual(validateClassification(parsed.data), [])
  assert.equal(parsed.prefix + parsed.body, article)
})

test('normalizes reviewed source topics and rejects unmapped ones', () => {
  assert.deepEqual(normalizeSourceTopics(['AI Agent', 'MCP', 'Harness', 'AI 软件工程']), [
    'agents',
    'mcp-skills',
    'agent-harness'
  ])
  assert.throws(() => normalizeSourceTopics(['unreviewed topic']), /Unmapped/)
})

test('rejects a source ledger that disagrees with the reviewed classification', () => {
  assert.ok(
    validateSourceClassification('editorial', '有趣项目介绍', {
      contentType: 'technical',
      topics: ['agents']
    }).length
  )
  assert.deepEqual(
    validateSourceClassification('editorial', '有趣项目介绍', {
      contentType: 'projects',
      topics: ['agents']
    }),
    []
  )
})
