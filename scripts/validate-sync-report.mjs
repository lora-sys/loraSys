/**
 * Keeps `sync-report.json` a derived snapshot. The generator and this check
 * share the same counting rules, so a hand-edited report fails CI.
 */
import { readFile } from 'node:fs/promises'

const dataRoot = new URL('../src/data/', import.meta.url)
const failures = []

async function load(name) {
  try {
    return JSON.parse(await readFile(new URL(name, dataRoot), 'utf8'))
  } catch (error) {
    failures.push(`${name}: unable to read JSON (${error.message})`)
    return null
  }
}

const projectSnapshot = await load('github-projects.json')
const contributions = await load('external-contributions.json')
const calendar = await load('contributions.json')
const report = await load('sync-report.json')
const projectItems = projectSnapshot
  ? Array.isArray(projectSnapshot.projects)
    ? projectSnapshot.projects
    : Object.values(projectSnapshot.projects ?? {})
  : []

if (report) {
  const contributionItems = contributions?.contributions ?? []
  const warnings = [
    ...(projectSnapshot?.warnings ?? []),
    ...(contributions?.warnings ?? []),
    ...(calendar?.warnings ?? [])
  ].filter(Boolean)
  const sourceCounts = {}
  for (const project of projectItems) {
    const source = project.source ?? project.owner ?? 'unknown'
    sourceCounts[source] = (sourceCounts[source] ?? 0) + 1
  }
  const expected = {
    projects: projectItems.length,
    projectBreakdown: sourceCounts,
    contributions: contributionItems.length,
    contributionAllowlist: contributions?.allowlist?.length ?? contributionItems.length,
    pullRequests: contributionItems.reduce(
      (total, item) => total + (item.pullRequests?.length ?? 0),
      0
    )
  }
  for (const [key, value] of Object.entries(expected)) {
    if (JSON.stringify(report.sources?.github?.[key]) !== JSON.stringify(value)) {
      failures.push(`sync-report.json: ${key} does not match the snapshots`)
    }
  }
  if (report.warnings?.length !== warnings.length) {
    failures.push('sync-report.json: warning count does not match the snapshots')
  }
  const expectedStatus = warnings.length ? 'warning' : 'ok'
  if (report.status !== expectedStatus) {
    failures.push(`sync-report.json: status must be "${expectedStatus}"`)
  }
  const expectedTimestamps = {
    projects: projectSnapshot?.lastUpdated ?? null,
    contributions: contributions?.lastUpdated ?? null,
    contributionCalendar: calendar?.lastUpdated ?? null
  }
  for (const [key, value] of Object.entries(expectedTimestamps)) {
    if (report.snapshots?.[key] !== value) {
      failures.push(`sync-report.json: ${key} timestamp does not match the snapshot`)
    }
  }
  const latest = Object.values(expectedTimestamps)
    .filter(Boolean)
    .map((value) => new Date(value).getTime())
    .filter(Number.isFinite)
  const expectedSyncedAt = latest.length ? new Date(Math.max(...latest)).toISOString() : null
  if (report.syncedAt !== expectedSyncedAt) {
    failures.push('sync-report.json: syncedAt does not match the snapshots')
  }
}

if (failures.length) {
  console.error('Sync report validation failed:')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exit(1)
}
console.log('Sync report matches the current snapshots.')
