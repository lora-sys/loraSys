import os from 'node:os'
import path from 'node:path'

// Audit-only tools stay out of the project install so the site build remains lean.
export const qualityPackages = [
  'playwright@1.58.2',
  'axe-core@4.10.3',
  'lighthouse@12.8.2',
  'chrome-launcher@1.2.0'
]

export const browserPackages = ['playwright@1.58.2']

export function qualityToolsDir(directory = process.env.QUALITY_TOOLS_DIR) {
  const cacheRoot = process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache')
  return path.resolve(directory || path.join(cacheRoot, 'lorasys-quality'))
}

export function qualityEnv(directory = qualityToolsDir()) {
  const modules = path.join(directory, 'node_modules')
  return {
    PLAYWRIGHT_MODULE: path.join(modules, 'playwright/index.mjs'),
    QUALITY_TOOLS: modules,
    AXE_PATH: path.join(modules, 'axe-core/axe.min.js')
  }
}
