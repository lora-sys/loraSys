import { cp, mkdir, readdir, rm } from 'node:fs/promises'
import path from 'node:path'

import { root, runDir } from './paths.mjs'

const id = process.argv[2]

if (!/^[ABC]-\d+$/.test(id ?? '')) {
  console.error('usage: node prepare.mjs <A|B|C>-<n>')
  process.exit(1)
}

const condition = id[0]
const destination = path.join(runDir(id), 'repo')

await rm(runDir(id), { recursive: true, force: true })
await mkdir(path.dirname(destination), { recursive: true })

const skipped = [
  /^\/(?:\.git|node_modules|dist|\.astro|evals|content-drafts)(?:\/|$)/,
  /^\/test(?:\/|$)/
]

await cp(root, destination, {
  recursive: true,
  filter: (source) => {
    const relative = `/${path.relative(root, source).split(path.sep).join('/')}`
    return !skipped.some((pattern) => pattern.test(relative))
  }
})

const remove = (relative) => rm(path.join(destination, relative), { recursive: true, force: true })

if (condition !== 'A') {
  await remove('.agents')
  await remove('README.md')
  await remove('README-zh-CN.md')
  await remove('UPSTREAM.md')
  await remove('docs/README.md')
  for (const file of await readdir(path.join(destination, 'docs'))) {
    if (file !== 'mdx-content-contract.md') await remove(path.join('docs', file))
  }
}

if (condition === 'C') await remove('docs')

console.log(destination)
