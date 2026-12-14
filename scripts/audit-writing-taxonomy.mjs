import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

import taxonomy from '../src/data/writing-taxonomy.json' with { type: 'json' }

const dist = path.resolve(process.argv[2] || 'dist')
const read = (route) => readFile(path.join(dist, route, 'index.html'), 'utf8')
const canonicalIds = (html) =>
  new Set(
    [...html.matchAll(/href=["'][^"']*\/blog\/([^/"'?#]+)\/?["']/g)]
      .map((match) => match[1])
      .filter((id) => !/^\d+$/.test(id) && id !== 'language')
  )
const numericPages = async (directory) =>
  (await readdir(directory, { withFileTypes: true }))
    .filter((item) => item.isDirectory() && /^\d+$/.test(item.name))
    .map((item) => item.name)
    .sort((left, right) => Number(left) - Number(right))
const assertLegacyRedirect = async (legacyRoute, canonicalRoute) => {
  const html = await read(legacyRoute)
  assert.match(html, /noindex/i, `${legacyRoute}: legacy list must stay noindex`)
  assert.match(
    html,
    /data-pagefind-ignore=["']all["']/,
    `${legacyRoute}: legacy list must stay out of search`
  )
  assert.equal(canonicalIds(html).size, 0, `${legacyRoute}: legacy list must not render articles`)
  const canonical = [...html.matchAll(/<link\b[^>]*>/g)]
    .map((match) => match[0])
    .find((tag) => /\bid=["']legacy-canonical["']/.test(tag) && /rel=["']canonical["']/.test(tag))
  const href = canonical?.match(/href=["']([^"']+)/)?.[1]
  assert.ok(href, `${legacyRoute}: legacy list needs a canonical link`)
  assert.ok(
    new URL(href, 'https://example.test').pathname.replace(/\/$/, '').endsWith(canonicalRoute),
    `${legacyRoute}: canonical link must point to ${canonicalRoute}`
  )
  assert.match(
    html,
    /location\.replace\s*\([\s\S]*?location\.search\s*\+\s*location\.hash/,
    `${legacyRoute}: redirect must preserve query and hash`
  )
}

const allEnglish = await read('en/writing')
const allIds = canonicalIds(allEnglish)
assert.ok(allIds.size > 0, 'Writing archive must contain canonical articles')
const rss = await readFile(path.join(dist, 'rss.xml'), 'utf8')
const rssLinks = new Set(
  [...rss.matchAll(/<link>[^<]*\/blog\/([^/<]+)\/?<\/link>/g)].map((match) => match[1])
)
assert.deepEqual(
  [...rssLinks].sort(),
  [...allIds].sort(),
  'RSS keeps exactly one entry per canonical article'
)

await assertLegacyRedirect('blog', '/writing')
for (const page of await numericPages(path.join(dist, 'writing'))) {
  await assertLegacyRedirect(`blog/${page}`, `/writing/${page}`)
}

const seenTypes = new Set()
for (const [kind, values] of Object.entries({
  type: taxonomy.contentTypes,
  topic: taxonomy.topics,
  series: taxonomy.series
})) {
  for (const value of Object.keys(values)) {
    const english = await read(`en/writing/${kind}/${value}`)
    assert.match(
      english,
      /data-pagefind-ignore="all"/,
      'Filtered archives must not duplicate article search results'
    )
    const englishIds = canonicalIds(english)
    const directory = path.join(dist, 'writing', kind, value)
    const pages = ['', ...(await numericPages(directory))]
    const chineseIds = new Set()
    for (const page of pages) {
      const route = `${kind}/${value}${page ? `/${page}` : ''}`
      const html = await read(`writing/${route}`)
      for (const id of canonicalIds(html)) chineseIds.add(id)
      if (kind === 'type') {
        const markers = [...html.matchAll(/data-content-type="([^"]+)"/g)].map((match) => match[1])
        assert.ok(
          markers.every((type) => type === value),
          `${value}: Chinese archive contains another type`
        )
      }
      await assertLegacyRedirect(`blog/${route}`, `/writing/${route}`)
    }
    assert.deepEqual(
      [...chineseIds].sort(),
      [...englishIds].sort(),
      `${kind}/${value}: Chinese pagination and English archive must contain the same articles`
    )
    for (const id of englishIds) {
      assert.ok(allIds.has(id), `${kind}/${value}: unknown canonical article ${id}`)
      if (kind === 'type') {
        assert.ok(!seenTypes.has(id), `Article appears in multiple content types: ${id}`)
        seenTypes.add(id)
      }
    }
  }
}
for (const language of ['zh-CN', 'en-US']) {
  const html = await read(`writing/language/${language}`)
  assert.ok(
    canonicalIds(html).size > 0,
    `${language}: canonical language archive must render articles`
  )
  await assertLegacyRedirect(`blog/language/${language}`, `/writing/language/${language}`)
  for (const page of await numericPages(path.join(dist, 'writing/language', language))) {
    await assertLegacyRedirect(
      `blog/language/${language}/${page}`,
      `/writing/language/${language}/${page}`
    )
  }
}
assert.deepEqual(
  [...seenTypes].sort(),
  [...allIds].sort(),
  'Every article belongs to exactly one type'
)
console.log(
  `Writing archive audit passed: ${allIds.size} canonical articles, matching RSS, bilingual categories, canonical language routes, and noindex legacy redirects with query/hash protection.`
)
