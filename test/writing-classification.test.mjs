import assert from 'node:assert/strict'
import { test } from 'node:test'

import { readFrontmatter, validateClassification } from '../scripts/lib/writing-classification.mjs'

const valid = { contentType: 'guides', topics: ['agent-harness', 'evaluation'] }

test('accepts reviewed classification', () => {
  assert.deepEqual(validateClassification(valid), [])
  assert.deepEqual(validateClassification({ contentType: 'projects', topics: ['agent-harness'] }), [])
})

test('rejects unreviewed or malformed classification', () => {
  for (const data of [
    { topics: ['agent-harness'] },
    { ...valid, contentType: 'AI' },
    { ...valid, contentType: 'news' },
    { ...valid, topics: [] },
    { ...valid, topics: ['AI Agent'] },
    { ...valid, topics: ['agent-harness', 'agent-harness'] },
    { ...valid, series: 'unknown' }
  ])
    assert.ok(validateClassification(data).length, JSON.stringify(data))
})

test('reads frontmatter without rewriting the article', () => {
  const article =
    '---\ntitle: "Project: a title"\ncontentType: projects\ntopics:\n  - agent-harness\n---\n# Body\n\n![Image](./unchanged.webp)\n'
  const parsed = readFrontmatter(article)
  assert.equal(parsed.data.title, 'Project: a title')
  assert.deepEqual(validateClassification(parsed.data), [])
  assert.equal(parsed.prefix + parsed.body, article)
})
