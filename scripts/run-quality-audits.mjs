import { spawnSync } from 'node:child_process'
import { access, mkdir } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { qualityEnv, qualityToolsDir } from './quality-tools.mjs'

const directory = qualityToolsDir()
const environment = { ...process.env, ...qualityEnv(directory) }
const evidence = path.resolve(
  process.env.SITE_TEST_OUTPUT || path.join(os.tmpdir(), 'lorasys-quality-evidence')
)

for (const file of [environment.PLAYWRIGHT_MODULE, environment.AXE_PATH]) {
  await access(file).catch(() => {
    console.error(`Missing ${file}. Run: bun run quality:install`)
    process.exit(1)
  })
}
await access('dist/index.html').catch(() => {
  console.error('Missing dist/index.html. Run: bun run build')
  process.exit(1)
})

const audits = [
  ['site regressions', 'scripts/test-site-regressions.mjs', ['dist'], 'site-regressions'],
  ['microinteractions', 'scripts/audit-microinteractions.mjs', [], 'microinteractions'],
  ['lighthouse', 'scripts/audit-lighthouse.mjs', ['dist'], 'lighthouse']
]

for (const [label, script, args, output] of audits) {
  const siteOutput = path.join(evidence, output)
  await mkdir(siteOutput, { recursive: true })
  console.log(`== ${label} ==`)
  const result = spawnSync(process.execPath, [script, ...args], {
    stdio: 'inherit',
    env: { ...environment, SITE_TEST_OUTPUT: siteOutput }
  })
  if (result.status !== 0) process.exit(result.status ?? 1)
}

console.log(`Quality evidence written to ${evidence}`)
