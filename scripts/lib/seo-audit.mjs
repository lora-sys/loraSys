import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative } from 'node:path'

import { coreRoutes, isSiteBaseUrl, siteBase, siteOrigin } from './site.mjs'

const attributeValue = (tag, name) =>
  tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1]?.trim() ?? ''
const htmlTagText = (value = '') => value.replace(/<[^>]*>/g, '').trim()

export function collectHtmlPages(dist) {
  const files = []
  const walk = (directory) => {
    if (!existsSync(directory)) return
    for (const entry of readdirSync(directory)) {
      const path = join(directory, entry)
      if (statSync(path).isDirectory()) walk(path)
      else if (
        extname(path) === '.html' &&
        !relative(dist, path).split('\\').join('/').startsWith('games/runtime/')
      )
        files.push(path)
    }
  }
  walk(dist)

  return files.map((file) => {
    const source = readFileSync(file, 'utf8')
    const label = relative(dist, file).split('\\').join('/')
    const title = source.match(/<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i)?.[1] ?? ''
    const metaTags = [...source.matchAll(/<meta\b[^>]*>/gi)].map(([tag]) => tag)
    const description = metaTags.find(
      (tag) => attributeValue(tag, 'name').toLowerCase() === 'description'
    )
    const robots = metaTags.find((tag) => attributeValue(tag, 'name').toLowerCase() === 'robots')
    const canonical = source.match(/<link\b[^>]*rel=["']canonical["'][^>]*>/i)?.[0] ?? ''
    const canonicalHref = attributeValue(canonical, 'href')
    const ogTitle = metaTags.find((tag) => attributeValue(tag, 'property') === 'og:title')
    const twitterTitle = metaTags.find(
      (tag) =>
        attributeValue(tag, 'name') === 'twitter:title' ||
        attributeValue(tag, 'property') === 'twitter:title'
    )
    const jsonLdBlocks = [
      ...source.matchAll(
        /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
      )
    ]
    const jsonLd = []
    let jsonLdInvalid = false
    for (const [, block] of jsonLdBlocks) {
      try {
        const parsed = JSON.parse(block)
        if (Array.isArray(parsed)) jsonLd.push(...parsed)
        else jsonLd.push(parsed)
      } catch {
        jsonLdInvalid = true
      }
    }
    return {
      file,
      label,
      source,
      title,
      description,
      robots,
      canonicalHref,
      ogTitle,
      twitterTitle,
      jsonLdBlocks,
      jsonLd: jsonLd.filter((node) => node && typeof node === 'object'),
      jsonLdInvalid
    }
  })
}

export function auditSeoPages(pages, dist) {
  const failures = []
  for (const page of pages) {
    const {
      label,
      title,
      description,
      canonicalHref,
      robots,
      ogTitle,
      twitterTitle,
      jsonLdBlocks,
      jsonLdInvalid
    } = page
    const titleText = htmlTagText(title)
    if (!titleText) failures.push(`${label}: missing document title`)
    else if (titleText.length > 90) failures.push(`${label}: title exceeds 90 characters`)
    if (!description || !attributeValue(description, 'content')) {
      failures.push(`${label}: missing meta description`)
    }
    if (!isSiteBaseUrl(canonicalHref)) {
      failures.push(`${label}: canonical must be absolute on-site inside ${siteBase}`)
    }
    const robotsContent = robots ? attributeValue(robots, 'content') : ''
    const indexable =
      /(?:^|,)\s*index(?:\s|,|$)/i.test(robotsContent) && !/noindex/i.test(robotsContent)
    if (
      !indexable &&
      coreRoutes.some(
        (route) => label === `${route}/index.html` || (route === '' && label === 'index.html')
      )
    ) {
      failures.push(`${label}: core route must be indexable`)
    }
    const noindex = /noindex/i.test(robotsContent)
    if (!noindex) {
      if (!ogTitle || !attributeValue(ogTitle, 'content')) {
        failures.push(`${label}: missing Open Graph title`)
      }
      if (!twitterTitle || !attributeValue(twitterTitle, 'content')) {
        failures.push(`${label}: missing Twitter title`)
      }
      if (jsonLdBlocks.length < 2) failures.push(`${label}: expected structured data`)
    }
    if (jsonLdInvalid) failures.push(`${label}: invalid JSON-LD block`)
  }

  for (const route of coreRoutes) {
    const file = join(dist, route, 'index.html')
    if (!existsSync(file)) failures.push(`missing core route: ${route || '/'}`)
  }

  const llms = existsSync(join(dist, 'llms.txt')) ? readFileSync(join(dist, 'llms.txt'), 'utf8') : ''
  const llmsFull = existsSync(join(dist, 'llms-full.txt'))
    ? readFileSync(join(dist, 'llms-full.txt'), 'utf8')
    : ''
  const robots = existsSync(join(dist, 'robots.txt'))
    ? readFileSync(join(dist, 'robots.txt'), 'utf8')
    : ''
  const sitemap = existsSync(join(dist, 'sitemap-0.xml'))
    ? readFileSync(join(dist, 'sitemap-0.xml'), 'utf8')
    : ''

  if (!llms.includes(`${siteOrigin}${siteBase}/map`)) failures.push('llms.txt: missing map route')
  if (!llms.includes(`${siteOrigin}${siteBase}/llms-full.txt`)) {
    failures.push('llms.txt: missing full brief link')
  }
  for (const route of coreRoutes) {
    const url = `${siteOrigin}${siteBase}${route ? `/${route}` : ''}`
    if (!llms.includes(url)) failures.push(`llms.txt: missing core route ${route || '/'}`)
  }
  if (!llmsFull.includes('## Identity') || !llmsFull.includes('## Featured projects')) {
    failures.push('llms-full.txt: missing identity or project facts')
  }
  if (!robots.includes('Sitemap:')) failures.push('robots.txt: missing sitemap declaration')
  if (
    !sitemap.includes(`${siteOrigin}${siteBase}/map`) ||
    !sitemap.includes(`${siteOrigin}${siteBase}/en/map`)
  ) {
    failures.push('sitemap: missing map routes')
  }
  for (const route of coreRoutes) {
    const url = `${siteOrigin}${siteBase}${route ? `/${route}` : ''}`
    if (!sitemap.includes(url)) failures.push(`sitemap: missing core route ${route || '/'}`)
  }

  return { failures, htmlCount: pages.length }
}
