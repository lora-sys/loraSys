import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

const validator = path.resolve('scripts/validate-agent-context.mjs')

async function fixture(files) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'lorasys-docs-test-'))
  const base = {
    'package.json': JSON.stringify({ scripts: { check: 'astro check' } }),
    'AGENTS.md': '# Fixture\n',
    'src/pages/index.astro': '<h1>Fixture</h1>\n'
  }
  for (const [file, source] of Object.entries({ ...base, ...files })) {
    if (source === null) continue
    await mkdir(path.dirname(path.join(root, file)), { recursive: true })
    await writeFile(path.join(root, file), source)
  }
  return root
}

async function check(files) {
  const root = await fixture(files)
  try {
    return spawnSync(process.execPath, [validator], { cwd: root, encoding: 'utf8' })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

test('accepts a minimal valid repository', async () => {
  const result = await check({})
  assert.equal(result.status, 0, result.stderr)
})

test('requires the resident AGENTS.md contract', async () => {
  const result = await check({ 'AGENTS.md': null })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /AGENTS.md: required file is missing/)
})

test('allows the generated review directory but not missing files inside it', async () => {
  const directory = await check({ 'README.md': '`content-drafts/review/`' })
  assert.equal(directory.status, 0, directory.stderr)

  const file = await check({ 'README.md': '`content-drafts/review/missing.md`' })
  assert.equal(file.status, 1)
  assert.match(file.stderr, /referenced path "content-drafts\/review\/missing\.md"/)
})

test('rejects broken links, unknown scripts, and missing referenced files', async () => {
  const result = await check({
    'AGENTS.md': '# Fixture\n[missing](docs/missing.md)\n`bun run absent`\n`scripts/missing.mjs`\n'
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /link target/)
  assert.match(result.stderr, /not a package.json script/)
  assert.match(result.stderr, /referenced path/)
})

test('rejects unreviewed workflows and local origins', async () => {
  const result = await check({
    '.github/workflows/verify-tmp.yml': 'name: Temporary\n',
    'src/pages/index.astro': '<a href="http://localhost:4321">local</a>\n'
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /temporary or unreviewed workflow/)
  assert.match(result.stderr, /hardcoded local origin/)
})

test('rejects temporary machine paths and explicit any in tsx utilities', async () => {
  const result = await check({
    'AGENTS.md': '# Fixture\nUse `/tmp/lorasys/example` only as an example.\n',
    'src/utils/example.tsx': 'export const value: any = 1\n'
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /machine-specific absolute path/)
  assert.match(result.stderr, /explicit "any"/)
})

test('rejects external _blank links without rel noopener noreferrer', async () => {
  const bad = await check({
    'src/components/ExternalLink.astro': `<a href="https://example.com" target="_blank">Example</a>\n`
  })
  assert.equal(bad.status, 1)
  assert.match(bad.stderr, /external _blank link needs rel="noopener noreferrer"/)

  const good = await check({
    'src/components/ExternalLink.astro': `<a href='https://example.com' target='_blank' rel='noopener noreferrer'>Example</a>\n`
  })
  assert.equal(good.status, 0, good.stderr)
})

test('enforces the resident context budget', async () => {
  const result = await check({ 'AGENTS.md': `${'line\n'.repeat(131)}` })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /budget 130/)
})
