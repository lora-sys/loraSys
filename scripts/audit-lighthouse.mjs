import { gzipSync } from 'node:zlib'
import { createServer } from 'node:http'
import { readFile, mkdir, writeFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { siteBase, siteOrigin } from './lib/site.mjs'

const dist = path.resolve(process.argv[2] || 'dist')
const output = path.resolve(process.env.SITE_TEST_OUTPUT || '/tmp/lorasys-locale-audit')
await mkdir(output, { recursive: true })
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright')
const report = { startedAt: new Date().toISOString(), thresholds: { performance: 0.98, 'total-blocking-time': 100, 'cumulative-layout-shift': 0.03 }, checks: [], routes: [], screenshots: [], accessibility: [], network: [], languageCandidates: [], failures: [], warnings: [] }
let server
const canonical = process.env.SITE_TEST_URL || `${siteOrigin}${siteBase}/`
const deployment = new URL(canonical)
const base = `${deployment.pathname.replace(/\/$/, '')}/`
let site = deployment.href
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.avif': 'image/avif', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.pdf': 'application/pdf', '.xml': 'application/xml' }
if (!process.env.SITE_TEST_URL) {
  server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost')
      if (url.pathname === base.slice(0,-1)) { res.writeHead(302, { Location: `${base}${url.search}` }); res.end(); return }
      if (!url.pathname.startsWith(base)) { res.writeHead(404); res.end(); return }
      let file = path.resolve(dist, decodeURIComponent(url.pathname.slice(base.length)))
      if (file !== dist && !file.startsWith(`${dist}${path.sep}`)) { res.writeHead(403); res.end(); return }
      const info = await stat(file)
      if (info.isDirectory()) file = path.join(file, 'index.html')
      const body = await readFile(file)
      const textual = /\.(html|css|js|json|svg|xml)$/.test(file)
      const compressed = textual && /gzip/.test(req.headers['accept-encoding'] || '')
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', ...(compressed ? { 'Content-Encoding':'gzip', Vary:'Accept-Encoding' } : {}) }); res.end(compressed ? gzipSync(body) : body)
    } catch { res.writeHead(404); res.end('Not found') }
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  site = `http://127.0.0.1:${server.address().port}${base}`
}
report.site = site
report.transport = 'Gzip for text resources, matching static production delivery. Simulated mobile throttling remains enabled.'
const modules = process.env.QUALITY_TOOLS
const { default: lighthouse } = await import(pathToFileURL(path.join(modules,'lighthouse/core/index.js')).href)
const chromeLauncher = await import(pathToFileURL(path.join(modules,'chrome-launcher/dist/index.js')).href)
const chrome = await chromeLauncher.launch({ chromePath:chromium.executablePath(), chromeFlags:['--headless','--no-sandbox','--disable-dev-shm-usage'] })
try {
 for(const route of ['', 'work/', 'en/work/', 'projects/zhihu-threads/']) for(let sample=1;sample<=3;sample++) {
  const result=await lighthouse(new URL(route,site).href, { port:chrome.port, output:'json', logLevel:'error', onlyCategories:['performance','accessibility','best-practices','seo'] })
  const name=route.replaceAll('/','-')||'home'
  await writeFile(path.join(output,`${name}-${sample}.json`),result.report)
  report.checks.push({route,sample,scores:Object.fromEntries(Object.entries(result.lhr.categories).map(([k,v])=>[k,v.score])),metrics:Object.fromEntries(['first-contentful-paint','largest-contentful-paint','total-blocking-time','cumulative-layout-shift'].map(k=>[k,result.lhr.audits[k]?.numericValue])),layoutShifts:result.lhr.audits['layout-shifts']?.details?.items??[],clsCulprits:result.lhr.audits['cls-culprits-insight']?.details?.items??[]})
 }
 const median = (values) => {
  const sorted = values.filter(Number.isFinite).sort((left, right) => left - right)
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : Number.NaN
 }
 for (const route of [...new Set(report.checks.map((check) => check.route))]) {
  const samples = report.checks.filter((check) => check.route === route)
  const performance = median(samples.map((sample) => sample.scores.performance))
  const blocking = median(samples.map((sample) => sample.metrics['total-blocking-time']))
  const layoutShift = median(samples.map((sample) => sample.metrics['cumulative-layout-shift']))
  if (![performance, blocking, layoutShift].every(Number.isFinite)) {
   report.warnings.push(`${route || '/'}: Lighthouse returned no metrics`)
   continue
  }
  if (!(performance >= report.thresholds.performance)) {
   report.failures.push(`${route || '/'}: performance ${performance} < ${report.thresholds.performance}`)
  }
  if (!(blocking <= report.thresholds['total-blocking-time'])) {
   report.failures.push(`${route || '/'}: total-blocking-time ${blocking}ms > ${report.thresholds['total-blocking-time']}ms`)
  }
  if (!(layoutShift <= report.thresholds['cumulative-layout-shift'])) {
   const details = samples.flatMap((sample) => [...sample.layoutShifts, ...sample.clsCulprits])
   report.failures.push(`${route || '/'}: cumulative-layout-shift ${layoutShift} > ${report.thresholds['cumulative-layout-shift']}${details.length ? ` ${JSON.stringify(details)}` : ''}`)
  }
 }
 await writeFile(path.join(output,'summary.json'),JSON.stringify(report,null,2))
}finally{
 await chrome.kill()
 if(server)await new Promise(resolve=>server.close(resolve))
}

if (report.failures.length) {
 const message = `Lighthouse thresholds failed (${report.failures.length})`
 if (process.env.LIGHTHOUSE_STRICT === '1') {
  console.error(`${message}:`)
  for (const failure of report.failures) console.error(`- ${failure}`)
  process.exit(1)
 }
 console.warn(`${message} (not strict):`)
 for (const failure of report.failures) console.warn(`- ${failure}`)
}
for (const warning of report.warnings) console.warn(`warning: ${warning}`)
console.log(`Lighthouse measured ${report.checks.length} samples across ${new Set(report.checks.map((check) => check.route)).size} routes.`)
