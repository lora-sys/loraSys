import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { harnessFingerprint, parseAgentJson } from './lib.mjs'
import { runDir } from './paths.mjs'

const ids = process.argv.slice(2)
if (!ids.length) {
  for (const condition of ['A', 'B', 'C']) {
    for (let run = 1; run <= 3; run += 1) ids.push(`${condition}-${run}`)
  }
}
const digest = await harnessFingerprint()
const rows = []
for (const id of ids) {
  let score
  let metadata
  try {
    metadata = JSON.parse(await readFile(path.join(runDir(id), 'metadata.json'), 'utf8'))
    score = JSON.parse(await readFile(path.join(runDir(id), 'score.json'), 'utf8'))
  } catch (error) {
    rows.push({ id, status: 'missing', reason: error.message })
    continue
  }
  if (metadata.fingerprint !== digest || metadata.requestedModel !== (process.env.EVAL_MODEL ?? null)) {
    rows.push({ id, status: 'stale', reason: 'harness or requested model changed' })
    continue
  }
  let result = {}
  let attempt = {}
  try {
    result = parseAgentJson(await readFile(path.join(runDir(id), 'agent.json'), 'utf8'))
    attempt = JSON.parse(await readFile(path.join(runDir(id), 'attempt.json'), 'utf8'))
  } catch {
    // score.json remains the authority for attempt validity.
  }
  rows.push({
    id,
    status: score.attempt_status,
    auto: score.score,
    cjk: score.cjk ?? null,
    turns: result.num_turns ?? null,
    cost: result.total_cost_usd ?? null,
    model: Object.keys(result.modelUsage ?? {}).join(','),
    durationMs: attempt.durationMs,
    reason: score.invalid_reason ?? null
  })
}

console.log('id\tstatus\tauto\tcjk\tturns\tcost\tduration_s\tmodel')
for (const row of rows) {
  console.log(`${row.id}\t${row.status}\t${row.auto ?? '-'}\t${row.cjk ?? '-'}\t${row.turns ?? '-'}\t${row.cost?.toFixed(3) ?? '-'}\t${row.durationMs ? (row.durationMs / 1000).toFixed(0) : '-'}\t${row.model ?? '-'}${row.reason ? ` (${row.reason})` : ''}`)
}

const mean = (values) => values.reduce((total, value) => total + value, 0) / values.length
for (const condition of ['A', 'B', 'C']) {
  const group = rows.filter((row) => row.id.startsWith(`${condition}-`))
  const valid = group.filter((row) => row.status === 'completed')
  console.log(`\n${condition}: ${valid.length}/${group.length} valid attempts`)
  for (const key of ['auto', 'cjk', 'turns', 'cost', 'durationMs']) {
    const values = valid.map((row) => row[key]).filter((value) => typeof value === 'number')
    if (!values.length) continue
    const average = mean(values)
    const spread = Math.sqrt(mean(values.map((value) => (value - average) ** 2)))
    console.log(`  ${key}: mean ${average.toFixed(3)}, population sd ${spread.toFixed(3)}, range ${Math.min(...values).toFixed(3)}–${Math.max(...values).toFixed(3)}`)
  }
  for (const key of ['turns', 'cost', 'durationMs']) {
    const values = group.map((row) => row[key]).filter((value) => typeof value === 'number')
    if (!values.length) continue
    console.log(`  all-attempt ${key}: mean ${mean(values).toFixed(3)} across ${values.length} recorded attempts`)
  }
}
