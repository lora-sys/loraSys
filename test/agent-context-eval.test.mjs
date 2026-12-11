import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import {
  attemptStatus,
  changedFiles,
  excludedEvalFile,
  harnessFingerprint,
  judgeInvocation,
  parseAgentJson,
  repositoryInputFiles,
  snapshot
} from '../evals/agent-context/lib.mjs'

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
  for (const file of [
    '.npmrc', '.netrc', 'nested/.env.local', 'nested/id_rsa', 'private.pem',
    'service-account.json', 'secrets.json', 'nested/api-token.json'
  ]) {
    assert.equal(excludedEvalFile(file), true, file)
  }
  assert.equal(excludedEvalFile('src/content/blog/post.mdx'), false)
})

test('runs the judge without tools in an empty directory', async () => {
  const invocation = await judgeInvocation({ rubric: 'rubric', prompt: 'prompt', schema: { type: 'object' } })
  try {
    assert.deepEqual(await readdir(invocation.cwd), [])
    assert.equal(invocation.command, 'claude')
    assert.equal(invocation.args[invocation.args.indexOf('--tools') + 1], '')
    assert.ok(invocation.args.includes('--strict-mcp-config'))
    assert.ok(invocation.args.includes('--disable-slash-commands'))
    assert.ok(invocation.args.includes('--no-session-persistence'))
  } finally {
    await rm(invocation.cwd, { recursive: true, force: true })
  }
})

test('writes the anonymous mapping only after the judge returns', async () => {
  const run = await preparedRun('A-1')
  const metadataPath = path.join(run.runsRoot, 'A-1/metadata.json')
  const metadata = JSON.parse(await readFile(metadataPath, 'utf8'))
  metadata.fingerprint = await harnessFingerprint()
  metadata.requestedModel = null
  await writeFile(metadataPath, JSON.stringify(metadata))
  const bin = path.join(run.runsRoot, 'bin')
  const evidence = path.join(run.runsRoot, 'judge-cwd.txt')
  await mkdir(bin)
  await writeFile(path.join(bin, 'claude'), `#!/bin/sh
printf '%s\\n' "$PWD" > "$EVAL_JUDGE_EVIDENCE"
if [ -f "$EVAL_RUNS_DIR/judge-mapping.json" ]; then exit 91; fi
for entry in ./* ./.*; do
  if [ "$entry" != "./." ] && [ "$entry" != "./.." ] && [ -e "$entry" ]; then exit 92; fi
done
printf '%s' '{"subtype":"success","is_error":false,"structured_output":{"articles":[{"label":"Article 1","factuality":4,"clarity":4,"restraint":4,"language":4,"notes":"ok"}]}}'
`, { mode: 0o755 })
  const env = {
    ...process.env,
    EVAL_RUNS_DIR: run.runsRoot,
    EVAL_JUDGE_EVIDENCE: evidence,
    PATH: `${bin}${path.delimiter}${process.env.PATH}`
  }
  delete env.EVAL_MODEL
  try {
    const judged = spawnSync(process.execPath, [path.join(here, 'judge.mjs'), 'A-1'], { env, encoding: 'utf8' })
    assert.equal(judged.status, 0, judged.stderr)
    assert.equal((await readFile(evidence, 'utf8')).trim() === run.runsRoot, false)
    const mapping = JSON.parse(await readFile(path.join(run.runsRoot, 'judge-mapping.json'), 'utf8'))
    assert.deepEqual(mapping.mapping, [{ label: 'Article 1', id: 'A-1' }])
  } finally {
    await rm(run.runsRoot, { recursive: true, force: true })
  }
})

async function gitRepository(files) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'lorasys-fingerprint-test-'))
  for (const [file, source] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(directory, file)), { recursive: true })
    await writeFile(path.join(directory, file), source)
  }
  for (const args of [['init', '--quiet'], ['add', '.']]) {
    const result = spawnSync('git', args, { cwd: directory, encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
  }
  return directory
}

test('fingerprints every selected repository input', async () => {
  const directory = await gitRepository({
    'src/content/blog/post.mdx': 'before',
    'content-sync/blog-visuals.json': '{"image":"before"}'
  })
  try {
    assert.deepEqual(await repositoryInputFiles(directory), [
      'content-sync/blog-visuals.json',
      'src/content/blog/post.mdx'
    ])
    const before = await harnessFingerprint(directory)
    await writeFile(path.join(directory, 'src/content/blog/post.mdx'), 'after')
    const afterMdx = await harnessFingerprint(directory)
    assert.notEqual(afterMdx, before)
    await writeFile(path.join(directory, 'content-sync/blog-visuals.json'), '{"image":"after"}')
    assert.notEqual(await harnessFingerprint(directory), afterMdx)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('refuses to copy files with high-confidence secret content', async () => {
  const directory = await gitRepository({
    'note.txt': '-----BEGIN PRIVATE KEY-----\nnot-a-real-key\n-----END PRIVATE KEY-----'
  })
  try {
    await assert.rejects(repositoryInputFiles(directory), /refusing to copy possible secret material: note.txt/)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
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
  await writeFile(target, `---\ntitle: 工具结果截断策略\ndescription: 说明首尾保留、省略标记和完整结果读取之间的关系。\npublishDate: 2026-11-12\ncontentType: guides\ntopics: [agent-harness]\nlanguage: zh-CN\ndraft: false\n---\n\n${body}`)
  await writeFile(path.join(run, 'attempt.json'), JSON.stringify({ error: null }))
  await writeFile(path.join(run, 'agent.json'), JSON.stringify({ subtype: 'success', is_error: false }))
  await mutate?.(repo, run)
  const result = spawnSync('bun', [path.join(here, 'score.mjs'), id], { env, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  return { runsRoot, score: JSON.parse(result.stdout) }
}

test('parses YAML scalars and ignores ordered-list markers', async () => {
  const run = await preparedRun('C-1', async (repo) => {
    const target = path.join(repo, 'src/content/blog/tool-result-truncation-policy.mdx')
    const source = await readFile(target, 'utf8')
    const formatted = source
      .replace('title: 工具结果截断策略', 'title: "工具结果截断策略" # article title')
      .replace('description: 说明首尾保留、省略标记和完整结果读取之间的关系。', "description: '说明首尾保留、省略标记和完整结果读取之间的关系。' # summary")
      .replace('publishDate: 2026-11-12', 'publishDate: "2026-11-12" # publication date')
      .replace('draft: false', 'draft: false # publish this article')
      .replace('\n\n<Callout', '\n\n1. First policy\n2. Second policy\n3. Third policy\n\n<Callout')
    await writeFile(target, formatted)
  })
  try {
    assert.equal(run.score.checks.publishable_frontmatter, true, JSON.stringify(run.score))
    assert.equal(run.score.checks.draft_false, true, JSON.stringify(run.score))
    assert.equal(run.score.checks.numbers_supported, true, JSON.stringify(run.score))
    assert.equal(run.score.score, 1, JSON.stringify(run.score))
  } finally {
    await rm(run.runsRoot, { recursive: true, force: true })
  }
})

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
