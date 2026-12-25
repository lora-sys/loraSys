import { access, readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

import { allowedComponents } from './lib/mdx-components.mjs'

const root = process.cwd()
const errors = []

const readJson = async (file) => JSON.parse(await readFile(path.join(root, file), 'utf8'))
const exists = async (target) => {
  try {
    await access(path.join(root, target))
    return true
  } catch {
    return false
  }
}

async function walk(directory, extensions) {
  const files = []
  let entries
  try {
    entries = await readdir(path.join(root, directory), { withFileTypes: true })
  } catch (error) {
    if (error.code === 'ENOENT') return files
    errors.push(`${directory}: cannot inspect documentation directory: ${error.message}`)
    return files
  }
  for (const entry of entries) {
    const relative = path.join(directory, entry.name)
    if (entry.isDirectory()) files.push(...(await walk(relative, extensions)))
    else if (extensions.some((extension) => entry.name.endsWith(extension))) files.push(relative)
  }
  return files
}

const rootDocs = ['AGENTS.md', 'README.md', 'README-zh-CN.md', 'UPSTREAM.md']
if (!(await exists('AGENTS.md'))) errors.push('AGENTS.md: required file is missing')
const docFiles = [
  ...(
    await Promise.all(
      rootDocs.map(async (file) => ((await exists(file)) ? file : null))
    )
  ).filter(Boolean),
  ...(await walk('docs', ['.md'])),
  ...(await walk('.agents', ['.md'])),
  ...(await walk('packages/pure', ['.md'])),
  ...(await exists('content-drafts/review/README.md')
    ? ['content-drafts/review/README.md']
    : [])
]

const packageScripts = Object.keys((await readJson('package.json')).scripts ?? {})

const machinePath =
  /(?:file:\/\/\/|\/Users\/[^/\s]+\/|\/home\/[A-Za-z0-9._-]+\/|(?:^|[\s"'`(])\/(?:tmp|var\/tmp|private\/tmp)\/|[A-Za-z]:\\\\Users\\\\)/
const markdownLink = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g
const inlineCode = /`([^`\n]+)`/g
const bunRun = /\bbun run ([A-Za-z][\w:-]*)/g
const bunScript = /\bbun (scripts\/[\w./-]+?)(?=['"\s]|$)/g

const normalizeInlinePath = (raw) =>
  raw
    .replace(/:\d+(?:-\d+)?$/, '')
    .replace(/[.,;:]+$/, '')
    .replace(/^<|>$/g, '')
    .trim()

const isPathReference = (value) =>
  /^(?:src|scripts|docs|\.agents|\.github|content-|packages|preset|public|test)\b/.test(value) &&
  !/[*<>{}?|\\\s]/.test(value) &&
  (value.includes('/') || /\.(?:mjs|ts|json|md|yml|yaml|astro)$/.test(value))

async function checkDoc(file) {
  const source = await readFile(path.join(root, file), 'utf8')
  const lines = source.split('\n')

  lines.forEach((line, index) => {
    if (machinePath.test(line)) {
      errors.push(`${file}:${index + 1}: machine-specific absolute path`)
    }
  })

  for (const match of source.matchAll(markdownLink)) {
    const raw = match[1].replace(/^<|>$/g, '')
    if (/^(?:https?:|mailto:|tel:|#)/.test(raw)) continue
    if (raw.startsWith('/')) continue
    const target = raw.split('#')[0]
    if (!target) continue
    const resolved = path.normalize(path.join(path.dirname(file), target))
    if (!(await exists(resolved))) {
      errors.push(`${file}: link target "${raw}" does not exist`)
    }
  }

  for (const match of source.matchAll(inlineCode)) {
    const value = normalizeInlinePath(match[1])
    if (!isPathReference(value)) continue
    const candidates = [value, `${value}.mjs`, `${value}.ts`]
    if (!(await Promise.all(candidates.map(exists))).some(Boolean)) {
      errors.push(`${file}: referenced path "${value}" does not exist`)
    }
  }

  for (const match of source.matchAll(bunRun)) {
    if (!packageScripts.includes(match[1])) {
      errors.push(`${file}: "bun run ${match[1]}" is not a package.json script`)
    }
  }

  for (const match of source.matchAll(bunScript)) {
    const value = normalizeInlinePath(match[1])
    const candidates = [value, `${value}.mjs`, `${value}.ts`]
    if (!(await Promise.all(candidates.map(exists))).some(Boolean)) {
      errors.push(`${file}: referenced script "${value}" does not exist`)
    }
  }

  return lines.filter((line) => line.trim()).length
}

const budgets = new Map()
for (const file of docFiles) budgets.set(file, await checkDoc(file))

const lineCount = (files) => files.reduce((total, file) => total + (budgets.get(file) ?? 0), 0)

const agentsLines = budgets.get('AGENTS.md') ?? 0
if (agentsLines > 130) {
  errors.push(`AGENTS.md has ${agentsLines} non-empty lines (budget 130); remove duplication instead of raising it`)
}

const docsLines = lineCount(docFiles.filter((file) => file.startsWith('docs/')))
if (docsLines > 320) {
  errors.push(`docs/ has ${docsLines} non-empty lines (budget 320); consolidate instead of adding a new doc`)
}

const skillFiles = docFiles.filter((file) => file.startsWith('.agents/'))
const skillLines = lineCount(skillFiles)
if (skillLines > 150) {
  errors.push(`.agents/ has ${skillLines} non-empty lines (budget 150); point to canonical docs instead of repeating them`)
}

const skillDirs = await readdir(path.join(root, '.agents/skills'), { withFileTypes: true }).catch(
  () => []
)
for (const entry of skillDirs) {
  if (!entry.isDirectory()) continue
  const skillPath = `.agents/skills/${entry.name}/SKILL.md`
  if (!(await exists(skillPath))) {
    errors.push(`${skillPath}: missing skill entrypoint`)
    continue
  }
  const source = await readFile(path.join(root, skillPath), 'utf8')
  const frontmatter = /^---\n([\s\S]*?)\n---/.exec(source)?.[1]
  if (!frontmatter) {
    errors.push(`${skillPath}: missing frontmatter`)
    continue
  }
  const name = /^name:\s*(.+)$/m.exec(frontmatter)?.[1]?.trim()
  const description = /^description:\s*(.+)$/m.exec(frontmatter)?.[1]?.trim()
  if (name !== entry.name) errors.push(`${skillPath}: frontmatter name must be "${entry.name}"`)
  if (!description) errors.push(`${skillPath}: frontmatter description is required`)
}

const contractPath = 'docs/mdx-content-contract.md'
if (await exists(contractPath)) {
  const contract = await readFile(path.join(root, contractPath), 'utf8')
  const documented = new Set(
    contract
      .split('\n')
      .filter((line) => line.startsWith('| `'))
      .flatMap((line) =>
        [...line.matchAll(/`([A-Z][A-Za-z0-9]+)`/g)].map((match) => match[1])
      )
  )
  for (const component of allowedComponents) {
    if (!documented.has(component)) {
      errors.push(`${contractPath}: approved component ${component} is undocumented`)
    }
  }
  for (const component of documented) {
    if (!allowedComponents.has(component)) {
      errors.push(`${contractPath}: documents ${component}, which is not in the MDX allowlist`)
    }
  }
}

const docsIndex = 'docs/README.md'
if (await exists(docsIndex)) {
  const index = await readFile(path.join(root, docsIndex), 'utf8')
  const listed = new Set(
    [...index.matchAll(/\]\(\.\/([^)#]+\.md)\)/g)].map((match) => `docs/${match[1]}`)
  )
  const actual = new Set(
    docFiles.filter((file) => file.startsWith('docs/') && file !== docsIndex)
  )
  for (const file of actual) {
    if (!listed.has(file)) errors.push(`${docsIndex}: does not list ${file}`)
  }
  for (const file of listed) {
    if (!actual.has(file)) errors.push(`${docsIndex}: lists missing file ${file}`)
  }
}

const workflows = await walk('.github/workflows', ['.yml', '.yaml'])
const allowedWorkflows = ['deploy.yml', 'verify.yml']
for (const workflow of workflows) {
  if (!allowedWorkflows.includes(path.basename(workflow))) {
    errors.push(`${workflow}: temporary or unreviewed workflow; only ${allowedWorkflows.join(', ')} may exist`)
  }
}

const pageCode = [
  ...(await walk('src/pages', ['.ts', '.tsx', '.astro'])),
  ...(await walk('src/components', ['.ts', '.tsx', '.astro'])),
  ...(await walk('src/layouts', ['.ts', '.tsx', '.astro'])),
  ...(await walk('src/utils', ['.ts', '.tsx'])),
  ...(await walk('src/data', ['.ts']))
]

const forbiddenExternalOrigins = /(?:https?:\/\/)?(?:localhost|127\.0\.0\.1|0\.0\.0\.0|:4321)\b/
for (const file of pageCode) {
  const source = await readFile(path.join(root, file), 'utf8')
  const localOrigin = forbiddenExternalOrigins.exec(source)
  if (localOrigin) {
    errors.push(`${file}: hardcoded local origin "${localOrigin[0]}"`)
  }
  if (/(?::\s*any\b|\bas any\b|<any>)/.test(source)) {
    errors.push(`${file}: explicit "any" is not allowed; validate the value instead`)
  }
  for (const match of source.matchAll(/<a\b([^>]*)>/g)) {
    const attrs = match[1]
    const href = /\bhref=(?:"([^"]*)"|'([^']*)'|\{`([^`]*)`\})/.exec(attrs)
    const rawHref = href?.[1] ?? href?.[2] ?? href?.[3] ?? ''
    if (!/^https?:\/\//.test(rawHref)) continue
    if (rawHref.includes('${') && !/^https?:\/\/(?:[^/]+)?\$\{/.test(rawHref)) continue
    const rel = /\brel=(?:"([^"]*)"|'([^']*)')/.exec(attrs)
    const target = /\btarget=(?:"([^"]*)"|'([^']*)')/.exec(attrs)
    if (target?.[1] === '_blank' || target?.[2] === '_blank') {
      const value = rel?.[1] ?? rel?.[2] ?? ''
      if (!/\bnoopener\b/.test(value) || !/\bnoreferrer\b/.test(value)) {
        errors.push(`${file}: external _blank link needs rel="noopener noreferrer"`)
      }
    }
  }
}

const sortedErrors = [...new Set(errors)].sort()
if (sortedErrors.length) {
  console.error('Agent context validation failed:')
  sortedErrors.forEach((error) => console.error(`- ${error}`))
  process.exit(1)
}

console.log(
  `Validated ${docFiles.length} docs (AGENTS ${agentsLines}, docs ${docsLines}, skill ${skillLines} lines), ${workflows.length} workflows, ${pageCode.length} page files.`
)
