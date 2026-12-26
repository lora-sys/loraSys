// test-quality: allow text-artifact - Lora Lab entry is an Astro markup/style artifact whose lazy image, theme, and fallback contract is checked from source plus the built layer assets
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import test from 'node:test'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const size = async (path) => (await stat(new URL(`../${path}`, import.meta.url))).size
const entry = await read('src/components/home/LoraLabEntry.astro')

test('Lora Lab entry stays one lazy link to the localized room without 3D runtime', () => {
  assert.match(entry, /withBasePath\(en \? '\/en\/room' : '\/room'\)/)
  assert.match(entry, /data-lora-lab-entry/)
  assert.doesNotMatch(entry, /\.glb/)
  assert.doesNotMatch(entry, /<canvas|<video/)
  assert.doesNotMatch(entry, /preview-(?:mobile-)?(?:day|night)\.webp/)
  assert.doesNotMatch(entry, /addEventListener\(\s*['"](?:wheel|touchstart|touchmove|pointerdown)/)
  assert.match(entry, /addEventListener\('scroll', request, \{ passive: true \}\)/)
  assert.match(entry, /loading='lazy'/)
  assert.match(entry, /width='(?:1920|960|480|240)'/)
})

test('Lora Lab layers declare day and night scenes, mask, reduced motion, and no-JS still', () => {
  for (const layer of ['bg', 'mid', 'screen', 'glow', 'fg']) {
    assert.match(entry, new RegExp(`-\\$\\{theme\\.key\\}-${layer}\\.webp`))
  }
  assert.match(entry, /desktop-mask\.png/)
  assert.match(entry, /mobile-mask\.png/)
  assert.match(entry, /lab-scene--night/)
  assert.match(entry, /:global\(html\.dark\) \.lab-scene--day/)
  assert.match(entry, /prefers-reduced-motion: reduce/)
  assert.match(entry, /reduced\.matches/)
  assert.match(entry, /classList\.remove\('is-scroll-ready'\)/)
  assert.match(entry, /Math\.min\(baseK, 1 \/ zoom\)/)
})

test('Lora Lab layer assets exist at desktop and mobile sizes within budget', async () => {
  const files = [
    ['desktop-mask.png', 3840, 2400],
    ['mobile-mask.png', 1920, 2400]
  ]
  for (const theme of ['day', 'night']) {
    for (const layer of ['bg', 'fg', 'glow', 'screen']) {
      files.push([`desktop-${theme}-${layer}.webp`, layer === 'glow' ? 480 : 1920, layer === 'glow' ? 300 : 1200])
      files.push([`mobile-${theme}-${layer}.webp`, layer === 'glow' ? 240 : 960, layer === 'glow' ? 300 : 1200])
    }
    files.push([`desktop-${theme}-mid.webp`, 3840, 2400])
    files.push([`mobile-${theme}-mid.webp`, 1920, 2400])
  }
  let total = 0
  for (const [name] of files) {
    total += await size(`public/room/lab/${name}`)
  }
  assert.ok(total < 1_500_000, `lab assets total ${total} bytes`)
  for (const old of ['preview-day.webp', 'preview-night.webp', 'preview-mobile-day.webp', 'preview-mobile-night.webp']) {
    await assert.rejects(stat(new URL(`../public/room/${old}`, import.meta.url)))
  }
})
