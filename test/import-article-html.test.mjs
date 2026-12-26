import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

const repoRoot = path.resolve(import.meta.dirname, '..')
const scriptSource = path.join(repoRoot, 'scripts', 'import-article-html.mjs')
const html = '<html><body><article><h1>Fixture title</h1><p>Fixture body text.</p></article></body></html>'

async function fixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'lorasys-import-test-'))
  const repo = path.join(root, 'repo')
  const cwd = path.join(root, 'elsewhere')
  await mkdir(path.join(repo, 'scripts'), { recursive: true })
  await mkdir(path.join(repo, 'content-drafts', 'review'), { recursive: true })
  await mkdir(path.join(repo, 'src', 'content', 'blog'), { recursive: true })
  await mkdir(cwd, { recursive: true })
  await writeFile(path.join(repo, 'scripts', 'import-article-html.mjs'), await readFile(scriptSource, 'utf8'))
  await symlink(path.join(repoRoot, 'node_modules'), path.join(repo, 'node_modules'), 'dir')
  await writeFile(path.join(root, 'article.html'), html)
  return { root, repo, cwd, script: path.join(repo, 'scripts', 'import-article-html.mjs') }
}

function run(fx, args, { cwd = fx.repo, input = path.join(fx.root, 'article.html') } = {}) {
  return spawnSync(process.execPath, [fx.script, '--input', input, '--title', 'Fixture article', ...args], {
    cwd,
    encoding: 'utf8'
  })
}

test('writes the default candidate under the fixture review directory from another cwd', async () => {
  const fx = await fixture()
  try {
    const result = run(fx, [], { cwd: fx.cwd })
    assert.equal(result.status, 0, result.stderr)
    const output = await readFile(
      path.join(fx.repo, 'content-drafts', 'review', 'fixture-article-candidate.md'),
      'utf8'
    )
    assert.match(output, /status: "needs-review"/)
    assert.match(output, /Fixture body text\./)
    assert.deepEqual(await readdir(fx.cwd), [])
    assert.deepEqual(await readdir(path.join(fx.repo, 'src', 'content', 'blog')), [])
  } finally {
    await rm(fx.root, { recursive: true, force: true })
  }
})

test('accepts dot-prefixed, nested, and repo-relative output paths', async () => {
  const fx = await fixture()
  try {
    const cases = [
      { output: 'content-drafts/review/..notes.md', file: '..notes.md' },
      { output: 'content-drafts/review/nested/fixture.md', file: path.join('nested', 'fixture.md') },
      { output: 'content-drafts/review/from-elsewhere.md', file: 'from-elsewhere.md', cwd: fx.cwd }
    ]
    for (const item of cases) {
      const cwd = item.cwd ?? fx.repo
      const result = run(fx, ['--output', item.output], {
        cwd,
        input: path.relative(cwd, path.join(fx.root, 'article.html'))
      })
      assert.equal(result.status, 0, `${item.output}: ${result.stderr}`)
      const output = await readFile(path.join(fx.repo, 'content-drafts', 'review', item.file), 'utf8')
      assert.match(output, /Fixture body text\./)
    }
    assert.deepEqual(await readdir(fx.cwd), [])
    assert.deepEqual(await readdir(path.join(fx.repo, 'src', 'content', 'blog')), [])
  } finally {
    await rm(fx.root, { recursive: true, force: true })
  }
})

test('rejects output paths outside the review directory without writing files', async () => {
  const fx = await fixture()
  try {
    const targets = [
      'src/content/blog/leak.mdx',
      '../escape.md',
      path.join(fx.root, 'outside.md'),
      'content-drafts/review/../../src/content/blog/leak.mdx',
      'content-drafts/review-other/leak.md',
      'content-drafts/review/notes.txt',
      'content-drafts/review/notes.MD'
    ]
    for (const target of targets) {
      const result = run(fx, ['--output', target])
      assert.notEqual(result.status, 0, `expected rejection for ${target}`)
      assert.match(result.stderr, /content-drafts\/review\/|\.md or \.mdx/)
    }
    assert.deepEqual(await readdir(path.join(fx.repo, 'content-drafts', 'review')), [])
    assert.deepEqual(await readdir(path.join(fx.repo, 'src', 'content', 'blog')), [])
    assert.deepEqual((await readdir(fx.repo)).sort(), ['content-drafts', 'node_modules', 'scripts', 'src'])
  } finally {
    await rm(fx.root, { recursive: true, force: true })
  }
})
