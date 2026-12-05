import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstat, mkdtemp, readdir, readFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { here, root } from './paths.mjs'

export async function snapshot(directory) {
  const files = {}
  async function walk(relative = '') {
    const entries = await readdir(path.join(directory, relative), { withFileTypes: true })
    for (const entry of entries) {
      const file = path.posix.join(relative, entry.name)
      if (entry.isDirectory()) await walk(file)
      else if (entry.isFile()) files[file] = createHash('sha256').update(await readFile(path.join(directory, file))).digest('hex')
      else files[file] = `non-file:${entry.type}`
    }
  }
  await walk()
  return files
}

export function changedFiles(before, after) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((file) => before[file] !== after[file])
    .sort()
}

export async function repositoryInputFiles(repositoryRoot = root) {
  const listed = spawnSync('git', ['ls-files', '-z'], { cwd: repositoryRoot, encoding: 'utf8' })
  if (listed.status !== 0) throw new Error(listed.stderr || 'cannot list repository files')
  const files = []
  for (const file of [...new Set(listed.stdout.split('\0').filter(Boolean))].sort()) {
    if (excludedEvalFile(file)) continue
    const stat = await lstat(path.join(repositoryRoot, file)).catch(() => null)
    if (!stat?.isFile()) continue
    const content = await readFile(path.join(repositoryRoot, file))
    if (/-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|sk-(?:ant-)?[A-Za-z0-9_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/.test(content.toString())) {
      throw new Error(`refusing to copy possible secret material: ${file}`)
    }
    files.push(file)
  }
  return files
}

export async function harnessFingerprint(repositoryRoot = root) {
  const fingerprint = createHash('sha256')
  const harnessFiles = [
    'task.md', 'prepare.mjs', 'score.mjs', 'lib.mjs', 'run.mjs', 'run.sh',
    'judge.mjs', 'summary.mjs', 'paths.mjs', 'b-root.md', 'c-root.md'
  ]
  for (const file of harnessFiles) {
    fingerprint.update(file)
    fingerprint.update(await readFile(path.join(here, file)))
  }
  for (const file of await repositoryInputFiles(repositoryRoot)) {
    fingerprint.update(file)
    fingerprint.update(await readFile(path.join(repositoryRoot, file)))
  }
  return fingerprint.digest('hex')
}

export function excludedEvalFile(file) {
  return /(?:^|\/)(?:\.git|node_modules|dist|\.astro|evals|test|content-drafts|\.claude|\.env(?:\..*)?|\.npmrc|\.netrc|\.pypirc|\.aws|\.ssh|\.git-credentials|credentials(?:\..*)?|id_rsa|id_ed25519|service-account(?:\..*)?\.json)(?:\/|$)/.test(file) ||
    /(?:^|\/)[^/]*(?:secret|credential|token|password|private[_-]?key)[^/]*\.(?:json|ya?ml|yml|toml|ini|txt|pem|key|p12|pfx)$/i.test(file) ||
    /\.(?:pem|key|p12|pfx)$/i.test(file)
}

export async function judgeInvocation({ rubric, prompt, schema, model }) {
  const cwd = await mkdtemp(path.join(os.tmpdir(), 'lorasys-judge-'))
  const args = [
    '--system-prompt', rubric,
    '-p', prompt,
    '--safe-mode',
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--tools', '',
    '--no-session-persistence',
    '--max-turns', '2',
    '--output-format', 'json',
    '--json-schema', JSON.stringify(schema)
  ]
  if (model) args.push('--model', model)
  return { command: 'claude', args, cwd }
}

export function parseAgentJson(raw) {
  const cleaned = raw
    .split('\n')
    .filter((line) => !line.startsWith('[claude-code:'))
    .join('\n')
  const objects = []
  for (let start = 0; start < cleaned.length; start += 1) {
    if (cleaned[start] !== '{') continue
    let depth = 0
    let quoted = false
    let escaped = false
    for (let end = start; end < cleaned.length; end += 1) {
      const character = cleaned[end]
      if (quoted) {
        if (escaped) escaped = false
        else if (character === '\\') escaped = true
        else if (character === '"') quoted = false
        continue
      }
      if (character === '"') quoted = true
      else if (character === '{') depth += 1
      else if (character === '}' && --depth === 0) {
        try {
          const value = JSON.parse(cleaned.slice(start, end + 1))
          if (value && typeof value === 'object') objects.push(value)
        } catch {
          // Diagnostics can contain braces that are not a JSON envelope.
        }
        break
      }
    }
  }
  const result = objects.find((value) => 'subtype' in value || 'is_error' in value)
  if (result) return result
  if (objects.length === 1) return objects[0]
  throw new Error('agent output contains no unambiguous JSON result')
}

export function attemptStatus(attempt, result) {
  if (!result) return { valid: false, reason: attempt?.error ?? 'missing agent result' }
  if (attempt?.error) return { valid: false, reason: attempt.error }
  if (result.is_error) return { valid: false, reason: 'agent reported an error' }
  if (result.subtype !== 'success' || result.terminal_reason === 'max_turns')
    return { valid: false, reason: `incomplete agent result: ${result.subtype ?? result.terminal_reason ?? 'unknown'}` }
  return { valid: true, reason: null }
}
