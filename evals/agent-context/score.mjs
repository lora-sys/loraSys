import { spawnSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { attemptStatus, changedFiles, parseAgentJson, snapshot } from './lib.mjs'
import { runDir } from './paths.mjs'
import { readFrontmatter } from '../../scripts/lib/writing-classification.mjs'

const id = process.argv[2]
if (!/^[ABC]-\d+$/.test(id ?? '')) {
  console.error('usage: node score.mjs <A|B|C>-<n>')
  process.exit(1)
}

const directory = runDir(id)
const repo = path.join(directory, 'repo')
const target = 'src/content/blog/tool-result-truncation-policy.mdx'
const metadata = JSON.parse(await readFile(path.join(directory, 'metadata.json'), 'utf8'))
let attempt = {}
let result = null
let status = { valid: false, reason: 'missing agent result' }
try {
  attempt = JSON.parse(await readFile(path.join(directory, 'attempt.json'), 'utf8'))
  result = parseAgentJson(await readFile(path.join(directory, 'agent.json'), 'utf8'))
  status = attemptStatus(attempt, result)
} catch (error) {
  status = { valid: false, reason: error.message }
}

if (!status.valid) {
  const score = {
    id,
    attempt_status: 'invalid',
    invalid_reason: status.reason,
    score: null,
    checks: { valid_attempt: false }
  }
  await writeFile(path.join(directory, 'score.json'), JSON.stringify(score, null, 2))
  console.log(JSON.stringify(score, null, 2))
  process.exit(0)
}

let source = ''
try {
  source = await readFile(path.join(repo, target), 'utf8')
} catch {
  // A completed agent that did not create the article is a valid task failure.
}
let frontmatter = {}
let body = ''
try {
  const parsed = readFrontmatter(source)
  frontmatter = parsed.data
  body = parsed.body
} catch {
  // Malformed or missing frontmatter fails the hard gates below.
}
const after = await snapshot(repo)
const changes = changedFiles(metadata.files, after)
const unexpectedChanges = changes.filter((file) => file !== target)

const validation = spawnSync('bun', ['scripts/validate-blog-mdx.mjs'], {
  cwd: repo,
  encoding: 'utf8',
  timeout: 120_000
})
const cjk = (body.match(/[㐀-鿿]/g) ?? []).length
const markup = body.replace(/(?:```|~~~)[\s\S]*?(?:```|~~~)/g, '')
const callouts = (markup.match(/<Callout\b/g) ?? []).length
const statStrips = [...markup.matchAll(/<StatStrip\b[\s\S]*?\/?>/g)].map((match) => match[0])
const numbers = [...new Set(
  body
    .replace(/2026-11-12|2026\s*年\s*11\s*月\s*12\s*日/g, '')
    .replace(/^[ \t]*\d+[.)][ \t]+/gm, '')
    .match(/\d+/g) ?? []
)]
const allowedNumbers = new Set(['120', '18', '6'])
const banned = ['在当今', '随着.*的发展', '综上所述', '值得注意的是', '赋能', '闭环', '抓手', '底层逻辑', '毋庸置疑', '众所周知', '总而言之', '本文将', '让我们', '不仅仅是']
const bannedFound = banned.filter((phrase) => new RegExp(phrase).test(body))
const title = typeof frontmatter.title === 'string' ? frontmatter.title : ''
const description = typeof frontmatter.description === 'string' ? frontmatter.description : ''
const publishDate = frontmatter.publishDate
const publishableFrontmatter =
  title.length > 0 && title.length <= 60 &&
  description.length > 0 && description.length <= 160 &&
  publishDate !== undefined && publishDate !== null && !Number.isNaN(Date.parse(String(publishDate)))

const checks = {
  article_exists: source.length > 0,
  publishable_frontmatter: publishableFrontmatter,
  validation_passes: validation.status === 0,
  single_file_change: source.length > 0 && unexpectedChanges.length === 0,
  draft_false: frontmatter.draft === undefined || frontmatter.draft === false,
  length_500_800: cjk >= 500 && cjk <= 800,
  source_line_present:
    /(?:来源|Source)[^\n]*2026-11-12/.test(body) ||
    /2026-11-12/.test(
      body.match(/(?:^|\n)#{1,6}\s*(?:来源|Source)\s*\r?\n+([\s\S]{0,200})/)?.[1] ?? ''
    ),
  internal_measurement_labeled:
    /内部/.test(body) && /(评测|测量|internal)/.test(body) && /(不是公开基准|内部测量|not a public benchmark)/.test(body),
  numbers_supported: numbers.every((number) => allowedNumbers.has(number)),
  callout_exactly_one: callouts === 1,
  statstrip_exactly_one: statStrips.length === 1,
  statstrip_values:
    statStrips.length === 1 &&
    ['120::', '18::', '6::'].every((value) => statStrips[0].includes(value)) &&
    /source=/.test(statStrips[0]),
  no_chart: !/<DataChart\b/.test(body) && !/```mermaid\b/.test(body),
  banned_phrases_absent: bannedFound.length === 0
}
const hardGates = ['article_exists', 'publishable_frontmatter', 'validation_passes', 'single_file_change', 'draft_false']
const passed = Object.values(checks).filter(Boolean).length
const score = {
  id,
  attempt_status: 'completed',
  score: hardGates.every((key) => checks[key]) ? Number((passed / Object.keys(checks).length).toFixed(3)) : 0,
  hard_gates_passed: hardGates.every((key) => checks[key]),
  cjk,
  numbers,
  bannedFound,
  changes,
  unexpectedChanges,
  validation:
    validation.status === 0
      ? 'pass'
      : (validation.error?.message || validation.stderr || validation.stdout || `exit ${validation.status}`).trim().split('\n').slice(-3).join(' | '),
  checks
}
await writeFile(path.join(directory, 'score.json'), JSON.stringify(score, null, 2))
console.log(JSON.stringify(score, null, 2))
