import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const here = path.dirname(fileURLToPath(import.meta.url))
export const root = path.resolve(here, '../..')
export const runsRoot =
  process.env.EVAL_RUNS_DIR ?? path.join(os.tmpdir(), 'lorasys-agent-context-eval')
export const runDir = (id) => path.join(runsRoot, id)
