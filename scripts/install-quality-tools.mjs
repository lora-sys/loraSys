import { spawnSync } from 'node:child_process'
import path from 'node:path'

import { browserPackages, qualityPackages, qualityToolsDir } from './quality-tools.mjs'

const args = process.argv.slice(2)
const withDeps = args.includes('--with-deps')
const playwrightOnly = args.includes('--playwright-only')
const directoryArg = args.indexOf('--dir')
if (directoryArg >= 0 && !args[directoryArg + 1]) {
  console.error('usage: node scripts/install-quality-tools.mjs [--dir <path>] [--playwright-only] [--with-deps]')
  process.exit(1)
}

const directory = qualityToolsDir(directoryArg >= 0 ? args[directoryArg + 1] : undefined)
const packages = playwrightOnly ? browserPackages : qualityPackages

function run(command, commandArgs) {
  const result = spawnSync(command, commandArgs, { stdio: 'inherit' })
  if (result.status !== 0) process.exit(result.status ?? 1)
}

run('npm', [
  'install',
  '--prefix',
  directory,
  '--no-save',
  '--package-lock=false',
  ...packages
])
run(process.execPath, [
  path.join(directory, 'node_modules/playwright/cli.js'),
  'install',
  ...(withDeps ? ['--with-deps'] : []),
  'chromium'
])

console.log(`Quality tools installed in ${directory}`)
