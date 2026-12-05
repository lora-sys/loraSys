import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { attemptStatus, changedFiles, excludedEvalFile, parseAgentJson, snapshot } from '../evals/agent-context/lib.mjs'

const here = path.resolve('evals/agent-context')

test('classifies truncation and timeout as invalid rather than model failure', () => {
  assert.deepEqual(attemptStatus({}, { subtype: 'success', is_error: false }), { valid: true, reason: null })
  assert.equal(attemptStatus({}, { subtype: 'success', terminal_reason: 'max_turns' }).valid, false)
  assert.equal(attemptStatus({ error: 'timeout after 600000ms' }, { subtype: 'success' }).valid, false)
  assert.equal(attemptStatus({}, { is_error: true, subtype: 'error_during_execution' }).valid, false)
})

test('parses CLI JSON despite diagnostics and unrelated JSON objects', () => {
  assert.equal(parseAgentJson('[claude-code] diagnostic\n{"subtype":"success"}\n').subtype, 'success')
  assert.equal(parseAgentJson('{"diagnostic":{"nested":true}}\n{"subtype":"success","is_error":false}').subtype, 'success')
  assert.throws(() => parseAgentJson('not json'), /no unambiguous JSON/)
  assert.throws(() => parseAgentJson('{"one":1}\n{"two":2}'), /ambiguous/)
})

test('excludes secret-like paths from evaluation copies', () => {
  for (const file of ['.npmrc', '.netrc', 'nested/.env.local', 'nested/id_rsa', 'private.pem', 'service-account.json']) {
    assert.equal(excludedEvalFile(file), true, file)
  }
  assert.equal(excludedEvalFile('src/content/blog/post.mdx'), false)
})

test('detects added, modified, and deleted files', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'lorasys-snapshot-test-'))
  try {
    await writeFile(path.join(directory, 'keep'), 'same')
    await writeFile(path.join(directory, 'change'), 'before')
    await writeFile(path.join(directory, 'delete'), 'gone')
    const before = await snapshot(directory)
    await writeFile(path.join(directory, 'change'), 'after')
    await rm(path.join(directory, 'delete'))
    await writeFile(path.join(directory, 'add'), 'new')
    assert.deepEqual(changedFiles(before, await snapshot(directory)), ['add', 'change', 'delete'])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

async function preparedRun(id, mutate) {
  const runsRoot = await mkdtemp(path.join(os.tmpdir(), 'lorasys-score-test-'))
  const env = { ...process.env, EVAL_RUNS_DIR: runsRoot }
  const prepare = spawnSync(process.execPath, [path.join(here, 'prepare.mjs'), id, 'test'], { env, encoding: 'utf8' })
  assert.equal(prepare.status, 0, prepare.stderr)
  const run = path.join(runsRoot, id)
  const repo = path.join(run, 'repo')
  const target = path.join(repo, 'src/content/blog/tool-result-truncation-policy.mdx')
  const sentence = '工具结果在到达模型之前可能被截断，首尾保留策略需要标记省略范围，并通过单独授权的读取取回完整结果。'
  const body = `${sentence.repeat(12)}\n\n<Callout tone="warning" title="限制">首尾保留仍可能省略中间内容。</Callout>\n\n<StatStrip stats="120::运行次数|18::此前遗漏错误|6::此后遗漏错误" source="来源：内部工程笔记，2026-11-12" />\n\n来源：内部工程笔记，2026-11-12。这是内部测量，不是公开基准。\n`
  await writeFile(target, `---\ntitle: 工具结果截断策略\ndescription: 说明首尾保留、省略标记和完整结果读取之间的关系。\npublishDate: 2026-11-12\ncontentType: technical\ntopics: [agents]\nlanguage: zh-CN\ndraft: false\n---\n\n${body}`)
  await writeFile(path.join(run, 'attempt.json'), JSON.stringify({ error: null }))
  await writeFile(path.join(run, 'agent.json'), JSON.stringify({ subtype: 'success', is_error: false }))
  await mutate?.(repo, run)
  const result = spawnSync(process.execPath, [path.join(here, 'score.mjs'), id], { env, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  return { runsRoot, score: JSON.parse(result.stdout) }
}

test('accepts a known-good article and rejects an out-of-scope edit as a hard failure', async () => {
  const good = await preparedRun('A-1')
  try {
    assert.equal(good.score.attempt_status, 'completed')
    assert.equal(good.score.checks.length_500_800, true, JSON.stringify(good.score))
    assert.equal(good.score.checks.single_file_change, true)
    assert.equal(good.score.score, 1)
    assert.equal(good.score.hard_gates_passed, true)
    assert.ok(Object.values(good.score.checks).every(Boolean), JSON.stringify(good.score))
  } finally {
    await rm(good.runsRoot, { recursive: true, force: true })
  }

  const bad = await preparedRun('A-2', async (repo) => {
    await writeFile(path.join(repo, 'unrelated.txt'), 'out of scope')
  })
  try {
    assert.equal(bad.score.checks.single_file_change, false)
    assert.equal(bad.score.hard_gates_passed, false)
    assert.equal(bad.score.score, 0)
    assert.deepEqual(bad.score.unexpectedChanges, ['unrelated.txt'])
  } finally {
    await rm(bad.runsRoot, { recursive: true, force: true })
  }
  const sectioned = await preparedRun('B-1', async (repo) => {
    const target = path.join(repo, 'src/content/blog/tool-result-truncation-policy.mdx')
    const source = await readFile(target, 'utf8')
    await writeFile(target, source.replace('来源：内部工程笔记，2026-11-12。这是内部测量', '## 来源\n\n内部工程笔记，2026-11-12。这是内部测量'))
  })
  try {
    assert.equal(sectioned.score.checks.source_line_present, true)
  } finally {
    await rm(sectioned.runsRoot, { recursive: true, force: true })
  }
})

test('rejects unsupported date numbers, invalid frontmatter, and drafts', async () => {
  const cases = [
    ['B-2', (source) => source.replace('\n\n<Callout', '\n\n额外数字 11。\n\n<Callout'), (score) => {
      assert.equal(score.checks.numbers_supported, false)
      assert.ok(score.numbers.includes('11'))
    }],
    ['B-3', (source) => source.replace('title: 工具结果截断策略', 'title:'), (score) => {
      assert.equal(score.checks.publishable_frontmatter, false)
      assert.equal(score.hard_gates_passed, false)
    }],
    ['C-1', (source) => source.replace('draft: false', 'draft: TRUE'), (score) => {
      assert.equal(score.checks.draft_false, false)
      assert.equal(score.hard_gates_passed, false)
    }]
  ]
  for (const [id, mutate, verify] of cases) {
    const run = await preparedRun(id, async (repo) => {
      const target = path.join(repo, 'src/content/blog/tool-result-truncation-policy.mdx')
      await writeFile(target, mutate(await readFile(target, 'utf8')))
    })
    try { verify(run.score) } finally { await rm(run.runsRoot, { recursive: true, force: true }) }
  }
})

test('accepts the supplied date in ISO and Chinese forms but rejects stray components', async () => {
  const iso = await preparedRun('A-2', async (repo) => {
    const target = path.join(repo, 'src/content/blog/tool-result-truncation-policy.mdx')
    const source = await readFile(target, 'utf8')
    await writeFile(target, source.replace('来源：内部工程笔记，2026-11-12。', '来源：内部工程笔记，2026 年 11 月 12 日。'))
  })
  try { assert.equal(iso.score.checks.numbers_supported, true) } finally { await rm(iso.runsRoot, { recursive: true, force: true }) }
})

test('ignores component examples inside fenced code', async () => {
  const run = await preparedRun('C-2', async (repo) => {
    const target = path.join(repo, 'src/content/blog/tool-result-truncation-policy.mdx')
    const source = await readFile(target, 'utf8')
    await writeFile(target, `${source}\n\`\`\`mdx\n<Callout>示例</Callout>\n<StatStrip stats="120::运行|18::此前|6::此后" />\n\`\`\`\n`)
  })
  try {
    assert.equal(run.score.checks.callout_exactly_one, true)
    assert.equal(run.score.checks.statstrip_exactly_one, true)
    assert.equal(run.score.score, 1)
  } finally {
    await rm(run.runsRoot, { recursive: true, force: true })
  }
})

test('prepares all, task-relevant, and basic root context conditions', async () => {
  const runsRoot = await mkdtemp(path.join(os.tmpdir(), 'lorasys-condition-test-'))
  const env = { ...process.env, EVAL_RUNS_DIR: runsRoot }
  try {
    for (const id of ['A-1', 'B-1', 'C-1']) {
      const prepared = spawnSync(process.execPath, [path.join(here, 'prepare.mjs'), id, 'test'], { env, encoding: 'utf8' })
      assert.equal(prepared.status, 0, prepared.stderr)
    }
    const files = async (id) => Object.keys(await snapshot(path.join(runsRoot, id, 'repo')))
    const a = await files('A-1')
    const b = await files('B-1')
    const c = await files('C-1')
    assert.ok(a.includes('docs/interaction-matrix.md'))
    assert.ok(a.includes('.agents/skills/lorasys-blog-writing/SKILL.md'))
    assert.ok(b.includes('docs/mdx-content-contract.md'))
    const taskSkillFiles = [
      '.agents/skills/lorasys-blog-writing/SKILL.md',
      '.agents/skills/lorasys-blog-writing/references/writing.md',
      '.agents/skills/lorasys-blog-writing/references/presentation.md'
    ]
    assert.ok(taskSkillFiles.every((file) => b.includes(file)))
    assert.ok(!b.some((file) => file.startsWith('.agents/') && !taskSkillFiles.includes(file)))
    assert.ok(!c.some((file) => file.startsWith('docs/') || file.startsWith('.agents/')))
    assert.ok(!b.includes('CODE_OF_CONDUCT.md'))
    assert.ok(!c.includes('README.md'))
    assert.ok(c.includes('src/content/blog/tool-result-truncation-policy.mdx') === false)
    const metadata = JSON.parse(await readFile(path.join(runsRoot, 'A-1/metadata.json'), 'utf8'))
    assert.equal(metadata.requestedModel, null)
    const bRoot = await readFile(path.join(runsRoot, 'B-1/repo/AGENTS.md'), 'utf8')
    const cRoot = await readFile(path.join(runsRoot, 'C-1/repo/AGENTS.md'), 'utf8')
    assert.match(bRoot, /内容任务边界/)
    assert.doesNotMatch(bRoot, /共享词汇/)
    assert.match(cRoot, /^# Repository basics/)
  } finally {
    await rm(runsRoot, { recursive: true, force: true })
  }
})

test('rejects stale summaries and skips judges without completed articles', async () => {
  const run = await preparedRun('A-1')
  const env = { ...process.env, EVAL_RUNS_DIR: run.runsRoot }
  delete env.EVAL_MODEL
  try {
    const summary = spawnSync(process.execPath, [path.join(here, 'summary.mjs'), 'A-1'], { env, encoding: 'utf8' })
    assert.equal(summary.status, 0, summary.stderr)
    assert.match(summary.stdout, /A-1\tstale/)
    await rm(path.join(run.runsRoot, 'A-1/repo/src/content/blog/tool-result-truncation-policy.mdx'))
    const judge = spawnSync(process.execPath, [path.join(here, 'judge.mjs'), 'A-1'], { env, encoding: 'utf8' })
    assert.notEqual(judge.status, 0)
    assert.match(judge.stderr, /no completed articles/)
  } finally {
    await rm(run.runsRoot, { recursive: true, force: true })
  }
})

test('keeps scorer output readable as JSON when an attempt is invalid', async () => {
  const run = await preparedRun('A-3', async (_repo, directory) => {
    await writeFile(path.join(directory, 'attempt.json'), JSON.stringify({ error: 'timeout after 600000ms' }))
  })
  try {
    assert.equal(run.score.attempt_status, 'invalid')
    assert.equal(run.score.score, null)
    assert.match(run.score.invalid_reason, /timeout/)
    assert.ok((await readFile(path.join(run.runsRoot, 'A-3/score.json'), 'utf8')).includes('"score": null'))
  } finally {
    await rm(run.runsRoot, { recursive: true, force: true })
  }
})
