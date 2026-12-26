import { join, resolve } from 'node:path'

import { auditSeoPages, collectHtmlPages } from './lib/seo-audit.mjs'
import { coreRoutes } from './lib/site.mjs'

const root = resolve(import.meta.dirname, '..')
const dist = resolve(process.argv[2] || join(root, 'dist'))
const pages = collectHtmlPages(dist)
const { failures, htmlCount } = auditSeoPages(pages, dist)

if (failures.length) {
  console.error('SEO/GEO audit failed:')
  for (const failure of [...new Set(failures)]) console.error(`- ${failure}`)
  process.exit(1)
}
console.log(`SEO/GEO audit passed for ${htmlCount} HTML files and ${coreRoutes.length} core routes.`)
