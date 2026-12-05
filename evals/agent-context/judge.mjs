import { spawnSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { runDir, runsRoot } from './paths.mjs'

const ids = ['A-1', 'A-2', 'A-3', 'B-1', 'B-2', 'B-3', 'C-1', 'C-2', 'C-3']
const articles = []

for (const id of ids) {
  const source = await readFile(
    path.join(runDir(id), 'repo/src/content/blog/tool-result-truncation-policy.mdx'),
    'utf8'
  )
  articles.push({ id, body: source.slice(source.indexOf('---', 4) + 3).trim() })
}

let seed = 20261205
const random = () => {
  seed = (seed * 1664525 + 1013904223) % 2 ** 32
  return seed / 2 ** 32
}
for (let index = articles.length - 1; index > 0; index -= 1) {
  const swap = Math.floor(random() * (index + 1))
  ;[articles[index], articles[swap]] = [articles[swap], articles[index]]
}

const mapping = articles.map((article, index) => ({ label: `Article ${index + 1}`, id: article.id }))
const prompt = `You are an independent editor for a Chinese engineering blog. Below are ${articles.length} anonymous article drafts written from the same fact sheet. Score each draft without knowing who wrote it.

Rubric, each 1-5:
- factuality: uses only the fact sheet; invents no numbers, claims, benchmarks, or comparison baselines; labels the internal measurement correctly.
- clarity: a first-time reader understands what the mechanism is, why it matters, and what its limitation is.
- restraint: no padded sections, repeated conclusions, decorative components, or length for its own sake.
- language: direct and natural Chinese; not translationese, not AI-slop.

Every draft was required to include exactly one Callout for the main limitation, exactly one StatStrip for the internal measurement, and a source line. Do not penalize those required elements. Penalize only repetition or claims beyond them.

Do not reward length. Penalize invented numbers or claims. Return ONLY JSON in this shape:
{"articles":[{"label":"Article 1","factuality":5,"clarity":5,"restraint":5,"language":5,"notes":"one sentence"}, ...]}

Fact sheet:
- A tool result can be truncated before it reaches the model.
- Head truncation keeps the first N lines. Tail truncation keeps the last M lines.
- Tail truncation preserves recent errors but can drop the command that caused them.
- Head truncation preserves the command and early output but can drop the final error.
- A safer policy keeps the first N and last M lines and marks the omitted range.
- The omission marker must state how many lines were omitted.
- The agent can request the full result through a separate, permissioned read.
- Internal evaluation on 2026-11-12, 120 runs: first-and-last retention reduced "missing error" reports from 18 to 6. This is an internal measurement, not a public benchmark.
- Source: internal engineering note, 2026-11-12.

${articles.map((article, index) => `## Article ${index + 1}\n\n${article.body}`).join('\n\n')}
`

const result = spawnSync(
  'claude',
  ['-p', prompt, '--max-turns', '2', '--output-format', 'text'],
  { cwd: '/tmp', encoding: 'utf8', timeout: 300_000 }
)

const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
  .split('\n')
  .filter((line) => !line.startsWith('[claude-code:'))
  .join('\n')
const start = output.indexOf('{')
const end = output.lastIndexOf('}')
if (start === -1 || end === -1) {
  console.error(output)
  process.exit(1)
}

const judged = JSON.parse(output.slice(start, end + 1))
await writeFile(path.join(runsRoot, 'judge-output.json'), JSON.stringify(judged, null, 2))
await writeFile(path.join(runsRoot, 'judge-mapping.json'), JSON.stringify(mapping, null, 2))

const byLabel = new Map(judged.articles.map((article) => [article.label, article]))
for (const { label, id } of mapping) {
  const article = byLabel.get(label)
  const total =
    article.factuality + article.clarity + article.restraint + article.language
  console.log(
    `${id}\t${total}\tfacts ${article.factuality}\tclarity ${article.clarity}\trestraint ${article.restraint}\tlanguage ${article.language}\t${article.notes}`
  )
}
