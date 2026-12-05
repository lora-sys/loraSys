import { spawnSync } from 'node:child_process'
import { cp, lstat, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { excludedEvalFile, snapshot } from './lib.mjs'
import { here, root, runDir, runsRoot } from './paths.mjs'

const id = process.argv[2]
if (!/^[ABC]-\d+$/.test(id ?? '')) {
  console.error('usage: node prepare.mjs <A|B|C>-<n> [fingerprint]')
  process.exit(1)
}

const condition = id[0]
const destination = path.join(runDir(id), 'repo')
const rootState = await lstat(runsRoot).catch((error) => error.code === 'ENOENT' ? null : Promise.reject(error))
if (rootState && (!rootState.isDirectory() || rootState.isSymbolicLink())) {
  throw new Error('EVAL_RUNS_DIR must be a real directory, not a symlink or file')
}
await mkdir(runsRoot, { recursive: true, mode: 0o700 })
await rm(runDir(id), { recursive: true, force: true })
await mkdir(destination, { recursive: true, mode: 0o700 })

const listed = spawnSync('git', ['ls-files', '-z'], {
  cwd: root,
  encoding: 'utf8'
})
if (listed.status !== 0) throw new Error(listed.stderr || 'cannot list repository files')
const files = [...new Set(listed.stdout.split('\0').filter(Boolean))]
  .filter((file) => !excludedEvalFile(file))
  .sort()

for (const file of files) {
  const source = path.join(root, file)
  const target = path.join(destination, file)
  const stat = await lstat(source).catch(() => null)
  if (!stat?.isFile()) continue
  await mkdir(path.dirname(target), { recursive: true })
  await cp(source, target)
}

const remove = (relative) => rm(path.join(destination, relative), { recursive: true, force: true })
if (condition !== 'A') {
  await remove('README.md')
  await remove('README-zh-CN.md')
  await remove('UPSTREAM.md')
}
if (condition === 'B') {
  await remove('docs')
  await mkdir(path.join(destination, 'docs'), { recursive: true })
  await cp(path.join(root, 'docs/mdx-content-contract.md'), path.join(destination, 'docs/mdx-content-contract.md'))
  await remove('.agents')
  const skill = '.agents/skills/lorasys-blog-writing'
  const retained = ['SKILL.md', 'references/writing.md', 'references/presentation.md']
  for (const file of retained) {
    await mkdir(path.dirname(path.join(destination, skill, file)), { recursive: true })
    await cp(path.join(root, skill, file), path.join(destination, skill, file))
  }
  await writeFile(path.join(destination, 'AGENTS.md'), await readFile(path.join(here, 'b-root.md')))
}
if (condition === 'C') {
  await remove('docs')
  await remove('.agents')
  await writeFile(path.join(destination, 'AGENTS.md'), await readFile(path.join(here, 'c-root.md')))
}
if (condition !== 'A') {
  const allowed = new Set([
    'AGENTS.md',
    'src/content/blog',
    ...(condition === 'B'
      ? [
          'docs/mdx-content-contract.md',
          '.agents/skills/lorasys-blog-writing/SKILL.md',
          '.agents/skills/lorasys-blog-writing/references/writing.md',
          '.agents/skills/lorasys-blog-writing/references/presentation.md'
        ]
      : [])
  ])
  const pruneMarkdown = async (relative = '') => {
    for (const entry of await readdir(path.join(destination, relative), { withFileTypes: true })) {
      const file = path.posix.join(relative, entry.name)
      if (entry.isDirectory()) await pruneMarkdown(file)
      else if (/\.mdx?$/.test(file) && !allowed.has(file) && !file.startsWith('src/content/blog/')) await remove(file)
    }
  }
  await pruneMarkdown()
}

await writeFile(
  path.join(runDir(id), 'metadata.json'),
  JSON.stringify({ id, fingerprint: process.argv[3] ?? null, requestedModel: process.argv[4] || null, files: await snapshot(destination) }, null, 2)
)
console.log(destination)
