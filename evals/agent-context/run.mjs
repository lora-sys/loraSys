import { spawnSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { harnessFingerprint } from './lib.mjs'
import { here, runDir } from './paths.mjs'

const runs = Number(process.env.RUNS ?? 3)
const conditions = (process.env.CONDITIONS ?? 'A B C').split(' ')
const force = process.env.FORCE === '1'
const maxTurns = Number(process.env.EVAL_MAX_TURNS ?? 40)
const timeout = Number(process.env.EVAL_TIMEOUT_MS ?? 600_000)
const model = process.env.EVAL_MODEL
const ids = process.env.IDS?.split(' ') ?? conditions.flatMap((condition) =>
  Array.from({ length: runs }, (_, index) => `${condition}-${index + 1}`)
)

const digest = await harnessFingerprint()

for (const id of ids) {
  if (!/^[ABC]-\d+$/.test(id)) throw new Error(`invalid run id: ${id}`)
  const directory = runDir(id)
  let reusable = false
  try {
    const metadata = JSON.parse(await readFile(path.join(directory, 'metadata.json'), 'utf8'))
    const score = JSON.parse(await readFile(path.join(directory, 'score.json'), 'utf8'))
    reusable = !force && metadata.fingerprint === digest && metadata.requestedModel === (model ?? null) && score.attempt_status === 'completed'
  } catch {
    reusable = false
  }
  if (reusable) {
    console.log(`skip ${id} (completed with current harness)`)
    continue
  }

  console.log(`== prepare ${id} ==`)
  const prepared = spawnSync(process.execPath, [path.join(here, 'prepare.mjs'), id, digest, model ?? ''], {
    env: process.env,
    stdio: 'inherit'
  })
  if (prepared.status !== 0) throw new Error(`prepare failed for ${id}`)

  console.log(`== run ${id} ==`)
  const startedAt = new Date().toISOString()
  const started = Date.now()
  const args = [
    '-p', await readFile(path.join(here, 'task.md'), 'utf8'),
    '--permission-mode', 'acceptEdits',
    '--permission-prompts', 'none',
    '--setting-sources', 'project',
    '--strict-mcp-config',
    '--no-session-persistence',
    '--allowedTools', 'Read,Write,Edit,Glob,Grep,Bash(rtk *),Bash(bun *),Bash(node *),Bash(ls *),Bash(cat *),Bash(grep *),Bash(find *),Bash(rg *),Bash(head *),Bash(wc *),Bash(sed *),Bash(awk *),Bash(cd *),Bash(echo *),Bash(printf *)',
    '--max-turns', String(maxTurns),
    '--output-format', 'json'
  ]
  if (model) args.push('--model', model)
  const agent = spawnSync('claude', args, {
    cwd: path.join(directory, 'repo'),
    env: { ...process.env, CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' },
    encoding: 'utf8',
    timeout,
    maxBuffer: 32 * 1024 * 1024
  })
  await writeFile(path.join(directory, 'agent.json'), `${agent.stdout ?? ''}${agent.stderr ?? ''}`)
  const error = agent.error
    ? (agent.error.code === 'ETIMEDOUT' ? `timeout after ${timeout}ms` : agent.error.message)
    : agent.status === 0 ? null : `agent exited ${agent.status}`
  const attempt = {
    startedAt,
    durationMs: Date.now() - started,
    maxTurns,
    timeoutMs: timeout,
    requestedModel: model ?? null,
    error
  }
  await writeFile(path.join(directory, 'attempt.json'), JSON.stringify(attempt, null, 2))

  console.log(`== score ${id} ==`)
  const scored = spawnSync(process.execPath, [path.join(here, 'score.mjs'), id], {
    env: process.env,
    stdio: 'inherit'
  })
  if (scored.status !== 0) throw new Error(`scorer failed for ${id}`)
}
