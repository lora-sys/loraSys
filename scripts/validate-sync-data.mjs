import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import sharp from 'sharp'

import { assertContributionSnapshot } from './lib/external-contributions.mjs'

const root = new URL('../src/data/', import.meta.url)
const failures = []
const warnings = []

async function load(name) {
  try {
    return JSON.parse(await readFile(new URL(name, root), 'utf8'))
  } catch (error) {
    failures.push(`${name}: unable to read JSON (${error.message})`)
    return null
  }
}

function isDate(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

function isGithubUrl(value) {
  return typeof value === 'string' && /^https:\/\/github\.com\/[^/]+\/[^/]+(?:\/.*)?$/.test(value)
}

const projectsSnapshot = await load('github-projects.json')
let contributionsSnapshot = await load('external-contributions.json')
const contributionCalendar = await load('contributions.json')

try {
  assertContributionSnapshot(contributionsSnapshot)
} catch (error) {
  failures.push(`external-contributions.json: ${error.message}`)
  contributionsSnapshot = null
}

if (!projectsSnapshot?.projects || typeof projectsSnapshot.projects !== 'object') {
  failures.push('github-projects.json: missing projects')
}
if (!Array.isArray(contributionCalendar?.weeks)) failures.push('contributions.json: missing weeks')
const projects = Object.values(projectsSnapshot?.projects ?? {})
const projectKeys = new Set()
const projectBreakdown = Object.create(null)
for (const project of projects) {
  const key =
    project.fullName ?? project.repository ?? `${project.owner ?? ''}/${project.name ?? ''}`
  if (!key || key === '/') failures.push('project: missing repository key')
  if (projectKeys.has(key)) failures.push(`project: duplicate repository key ${key}`)
  projectKeys.add(key)
  if (!project.name && !project.title) failures.push(`project ${key}: missing name/title`)
  if (!project.owner && !project.source) warnings.push(`project ${key}: missing source/owner label`)
  const source = project.source ?? project.owner ?? 'unknown'
  projectBreakdown[source] = (projectBreakdown[source] ?? 0) + 1
  const url = project.repositoryUrl ?? project.links?.github ?? project.url
  if (!isGithubUrl(url)) failures.push(`project ${key}: invalid GitHub URL`)
  if (project.updatedAt && !isDate(project.updatedAt))
    failures.push(`project ${key}: invalid updatedAt`)
  const file = project.poster?.localFile
  if (typeof file !== 'string' || !/^[\w.-]+\.webp$/.test(file)) {
    failures.push(`project ${key}: invalid local WebP filename`)
    continue
  }
  try {
    const poster = new URL(`../assets/projects/${file}`, root)
    const posterPath = fileURLToPath(poster)
    const { format } = await sharp(posterPath).metadata()
    if (format !== 'webp') failures.push(`project ${key}: ${file} is not WebP`)
    await sharp(posterPath).raw().toBuffer()
  } catch {
    failures.push(`project ${key}: missing or unreadable poster ${file}`)
  }
}

const contributions = contributionsSnapshot?.contributions ?? []
for (const contribution of contributions) {
  if (!contribution.note)
    warnings.push(`contribution ${contribution.repository}: missing editorial note`)
}

if (projectsSnapshot?.lastUpdated && !isDate(projectsSnapshot.lastUpdated))
  failures.push('github-projects.json: invalid lastUpdated')
if (contributionCalendar?.lastUpdated && !isDate(contributionCalendar.lastUpdated))
  failures.push('contributions.json: invalid lastUpdated')

warnings.push(
  ...[
    ...(projectsSnapshot?.warnings ?? []),
    ...(contributionsSnapshot?.warnings ?? []),
    ...(contributionCalendar?.warnings ?? [])
  ].filter(Boolean)
)

const snapshots = {
  projects: projectsSnapshot?.lastUpdated ?? null,
  contributions: contributionsSnapshot?.lastUpdated ?? null,
  contributionCalendar: contributionCalendar?.lastUpdated ?? null
}
const timestamps = Object.values(snapshots).filter(isDate).map(Date.parse)
const github = {
  projects: projects.length,
  projectBreakdown: { ...projectBreakdown },
  contributions: contributions.length,
  contributionAllowlist: contributionsSnapshot?.allowlist?.length ?? 0,
  pullRequests: contributions.reduce((total, item) => total + (item?.pullRequests?.length ?? 0), 0)
}
const report = {
  syncVersion: 2,
  status: warnings.length ? 'warning' : 'ok',
  syncedAt: timestamps.length ? new Date(Math.max(...timestamps)).toISOString() : null,
  sources: { github },
  warnings,
  snapshots
}

if (!failures.length) {
  if (process.argv.includes('--write-report')) {
    await writeFile(new URL('sync-report.json', root), `${JSON.stringify(report, null, 2)}\n`)
  } else if (!isDeepStrictEqual(await load('sync-report.json'), report)) {
    failures.push(
      'sync-report.json does not match the snapshots. Run bun run report:sync to update it.'
    )
  }
}

const summary = {
  projects: github.projects,
  contributions: github.contributions,
  contributionPullRequests: github.pullRequests,
  failures: failures.length,
  warnings: warnings.length
}
console.log(JSON.stringify({ ok: failures.length === 0, ...summary }, null, 2))

if (failures.length) {
  console.error(failures.map((item) => `ERROR ${item}`).join('\n'))
  process.exit(1)
}
if (warnings.length) console.warn(warnings.map((item) => `WARN ${item}`).join('\n'))
