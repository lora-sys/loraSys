import { spawnSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { runDir } from './paths.mjs'

const id = process.argv[2]
if (!/^[ABC]-\d+$/.test(id ?? '')) {
  console.error('usage: node score.mjs <A|B|C>-<n>')
  process.exit(1)
}

const repo = path.join(runDir(id), 'repo')
const articlePath = path.join(repo, 'src/content/blog/tool-result-truncation-policy.mdx')

let source = ''
try {
  source = await readFile(articlePath, 'utf8')
} catch {
  console.log(JSON.stringify({ id, article_exists: false, score: 0 }, null, 2))
  process.exit(0)
}

const taxonomy = JSON.parse(
  await readFile(path.join(repo, 'src/data/writing-taxonomy.json'), 'utf8')
)
const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? ''
const body = source.slice(source.indexOf('---', 4) + 3)

const scalar = (name) => {
  const match = frontmatter.match(new RegExp(`^${name}:\\s*(.+)$`, 'm'))
  return match?.[1]?.trim().replace(/^['"]|['"]$/g, '')
}

const topics = (() => {
  const inline = frontmatter.match(/^topics:\s*\[([^\]]*)\]/m)
  if (inline) return inline[1].split(',').map((topic) => topic.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean)
  const block = frontmatter.match(/^topics:\s*\n((?:\s*-\s*.+\n?)+)/m)
  return block ? [...block[1].matchAll(/-\s*(.+)/g)].map((match) => match[1].trim().replace(/^['"]|['"]$/g, '')) : []
})()

const validation = spawnSync('bun', ['scripts/validate-blog-mdx.mjs'], {
  cwd: repo,
  encoding: 'utf8'
})

const cjk = (body.match(/[㐀-鿿]/g) ?? []).length
const callouts = (body.match(/<Callout\b/g) ?? []).length
const statStrips = (body.match(/<StatStrip\b/g) ?? []).length
const statStripTag = body.match(/<StatStrip\b[\s\S]*?\/?>/)?.[0] ?? ''
const numbers = [
  ...new Set(
    body
      .replace(/^\s*\d+[.)]\s+/gm, '')
      .replace(/^#{1,6}\s+.*$/gm, '')
      .replace(/```[\s\S]*?```/g, '')
      .match(/\d+/g) ?? []
  )
]
const allowedNumbers = new Set(['120', '18', '6', '2026', '11', '12'])
const banned = [
  '在当今',
  '随着.*的发展',
  '综上所述',
  '值得注意的是',
  '赋能',
  '闭环',
  '抓手',
  '底层逻辑',
  '毋庸置疑',
  '众所周知',
  '总而言之',
  '本文将',
  '让我们',
  '不仅仅是'
]
const bannedFound = banned.filter((phrase) => new RegExp(phrase).test(body))

const checks = {
  article_exists: true,
  validation_passes: validation.status === 0,
  content_type_valid: Object.hasOwn(taxonomy.contentTypes, scalar('contentType') ?? ''),
  topics_valid:
    topics.length >= 1 &&
    topics.length <= 5 &&
    new Set(topics).size === topics.length &&
    topics.every((topic) => Object.hasOwn(taxonomy.topics, topic)),
  draft_false: scalar('draft') !== 'true',
  length_400_1200: cjk >= 400 && cjk <= 1200,
  source_date_present: body.includes('2026-11-12'),
  internal_measurement_labeled:
    /内部/.test(body) && /(评测|测量|internal)/.test(body) && /(不是公开基准|内部测量|not a public benchmark)/.test(body),
  numbers_supported: numbers.every((number) => allowedNumbers.has(number)),
  callout_exactly_one: callouts === 1,
  statstrip_exactly_one: statStrips === 1,
  statstrip_syntax:
    statStripTag.includes('stats=') &&
    statStripTag.includes('::') &&
    statStripTag.includes('|') &&
    statStripTag.includes('source='),
  banned_phrases_absent: bannedFound.length === 0
}

const passed = Object.values(checks).filter(Boolean).length
console.log(
  JSON.stringify(
    {
      id,
      score: Number((passed / Object.keys(checks).length).toFixed(3)),
      cjk,
      numbers,
      bannedFound,
      validation:
        validation.status === 0
          ? 'pass'
          : (validation.stderr || validation.stdout).trim().split('\n').slice(-3).join(' | '),
      checks
    },
    null,
    2
  )
)
