import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { runDir } from './paths.mjs'

const ids = ['A-1', 'A-2', 'A-3', 'B-1', 'B-2', 'B-3', 'C-1', 'C-2', 'C-3']
const rows = []

for (const id of ids) {
  const score = JSON.parse(await readFile(path.join(runDir(id), 'score.json'), 'utf8'))
  let run = {}
  try {
    const raw = await readFile(path.join(runDir(id), 'agent.json'), 'utf8')
    const cleaned = raw
      .split('\n')
      .filter((line) => !line.startsWith('[claude-code:'))
      .join('\n')
    run = JSON.parse(cleaned.slice(cleaned.indexOf('{')))
  } catch {
    run = {}
  }
  rows.push({
    id,
    automated: score.score,
    cjk: score.cjk,
    turns: run.num_turns ?? null,
    cost: run.total_cost_usd ?? null,
    denials: run.permission_denials?.length ?? null,
    maxTurns: run.terminal_reason === 'max_turns'
  })
}

console.log('id\tauto\tcjk\tturns\tcost\tdenials\tmax_turns')
for (const row of rows) {
  console.log(
    `${row.id}\t${row.automated}\t${row.cjk}\t${row.turns ?? '-'}\t${row.cost?.toFixed(2) ?? '-'}\t${row.denials ?? '-'}\t${row.maxTurns}`
  )
}

for (const condition of ['A', 'B', 'C']) {
  const group = rows.filter((row) => row.id.startsWith(condition))
  const average = (key) => group.reduce((total, row) => total + (row[key] ?? 0), 0) / group.length
  console.log(
    `${condition}: auto ${average('automated').toFixed(2)}  cjk ${average('cjk').toFixed(0)}  turns ${average('turns').toFixed(1)}  cost $${average('cost').toFixed(2)}`
  )
}
