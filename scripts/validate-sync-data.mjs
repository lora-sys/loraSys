import { readFile } from 'node:fs/promises'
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

function listProjects(snapshot) {
  if (!snapshot) return []
  return Array.isArray(snapshot.projects) ? snapshot.projects : Object.values(snapshot.projects ?? {})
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

const projects = listProjects(projectsSnapshot)
const projectKeys = new Set()
for (const project of projects) {
  const key = project.fullName ?? project.repository ?? `${project.owner ?? ''}/${project.name ?? ''}`
  if (!key || key === '/') failures.push('project: missing repository key')
  if (projectKeys.has(key)) failures.push(`project: duplicate repository key ${key}`)
  projectKeys.add(key)
  if (!project.name && !project.title) failures.push(`project ${key}: missing name/title`)
  if (!project.owner && !project.source) warnings.push(`project ${key}: missing source/owner label`)
  const url = project.repositoryUrl ?? project.links?.github ?? project.url
  if (!isGithubUrl(url)) failures.push(`project ${key}: invalid GitHub URL`)
  if (project.updatedAt && !isDate(project.updatedAt)) failures.push(`project ${key}: invalid updatedAt`)
}

const contributions = contributionsSnapshot?.contributions ?? []
for (const contribution of contributions) {
  if (!contribution.note) warnings.push(`contribution ${contribution.repository}: missing editorial note`)
}

if (projectsSnapshot?.lastUpdated && !isDate(projectsSnapshot.lastUpdated)) failures.push('github-projects.json: invalid lastUpdated')
if (contributionsSnapshot?.lastUpdated && !isDate(contributionsSnapshot.lastUpdated)) failures.push('external-contributions.json: invalid lastUpdated')
if (contributionCalendar?.lastUpdated && !isDate(contributionCalendar.lastUpdated)) failures.push('contributions.json: invalid lastUpdated')

const existingWarnings = [
  ...(projectsSnapshot?.warnings ?? []),
  ...(contributionsSnapshot?.warnings ?? []),
  ...(contributionCalendar?.warnings ?? [])
]
for (const warning of existingWarnings) warnings.push(String(warning))

const summary = {
  projects: projects.length,
  contributions: contributions.length,
  contributionPullRequests: contributions.reduce((total, item) => total + (item.pullRequests?.length ?? 0), 0),
  failures: failures.length,
  warnings: warnings.length
}
console.log(JSON.stringify({ ok: failures.length === 0, ...summary }, null, 2))

if (failures.length) {
  console.error(failures.map((item) => `ERROR ${item}`).join('\n'))
  process.exit(1)
}
if (warnings.length) console.warn(warnings.map((item) => `WARN ${item}`).join('\n'))
