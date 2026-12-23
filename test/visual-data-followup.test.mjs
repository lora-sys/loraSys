import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const travelData = await read('src/data/travel-places.ts')
const travelMap = await read('src/components/map/TravelMap.astro')
const header = await read('src/components/layout/SiteHeader.astro')
const music = await read('src/components/home/MusicPlayer.astro')
const controller = await read('src/lib/music-player-controller.ts')
const sprite = await read('public/icons/sprite.svg')
const appSprite = await read('src/assets/icons/sprite.svg')
const favoriteBook = await read('src/components/home/FavoriteBook.astro')
const showcase = await read('src/components/lora/PersonalShowcase.astro')
const shelf = await read('src/components/lora/ArchiveShelf.astro')

test('travel map uses one canonical coordinate source', () => {
  assert.match(travelData, /coordinates: \[31\.5966, 130\.5571\]/)
  assert.match(travelData, /coordinates: \[34\.3416, 108\.9398\]/)
  assert.match(travelMap, /travelPlaces/)
  assert.match(travelMap, /formatCoordinates/)
  assert.doesNotMatch(travelMap, /\[31\.5966, 130\.5571\]/)
  assert.doesNotMatch(travelMap, /\[34\.3416, 108\.9398\]/)
})

test('shortcut badge renders two separate keys', () => {
  assert.match(header, /<span>⌘<\/span><span>K<\/span>/)
  assert.match(header, /shortcut\.split\(' '\)/)
})

test('music section has one visible metadata source', () => {
  // The turntable shows track info once; the Spotify iframe stays collapsed by default.
  assert.match(music, /<strong data-track-title>\{first\.name\}<\/strong>/)
  assert.match(music, /<span data-track-artist>\{first\.artist\}<\/span>/)
  assert.match(music, /data-player-host hidden/)
  assert.match(music, /<iframe[\s\S]*?title=\{`Spotify · \$\{first\.name\}`\}/)
  assert.doesNotMatch(music, /class='sr-only' aria-live='polite'/)
  assert.doesNotMatch(controller, /songNote/)
})

const CANONICAL_BRAND_GITHUB_SHA256 =
  'd141608e6b67885b8f1b179acccea19a5674616d642b30bea4637f7ead0469c2'

const extractBrandGithubPath = (sprite) => {
  const symbol = sprite.match(/<symbol id="brand-github"[\s\S]*?<\/symbol>/)
  assert.ok(symbol, 'brand-github symbol is missing')
  const path = symbol[0].match(/<path d="([^"]+)"/)
  assert.ok(path, 'brand-github path is missing')
  return path[1]
}

// The 354-byte regression was produced by deleting a masked token from the
// canonical 362-byte path. Compare the exact path bytes, not just the symbol id.
const checkBrandGithub = (sprite, label) => {
  const path = extractBrandGithubPath(sprite)
  assert.equal(path.length, 362, `${label}: brand-github path must be canonical 362 bytes`)
  assert.equal(
    createHash('sha256').update(path).digest('hex'),
    CANONICAL_BRAND_GITHUB_SHA256,
    `${label}: brand-github path bytes must match the lora-icons canonical glyph`
  )
}

test('brand github glyph is intact', () => {
  checkBrandGithub(sprite, 'public/icons/sprite.svg')
  checkBrandGithub(appSprite, 'src/assets/icons/sprite.svg')
})

test('book folio clears the next-page control', () => {
  assert.match(favoriteBook, /\.fb-folio \{[\s\S]*?bottom: 88px/)
  assert.match(favoriteBook, /\.fb-folio--odd \{[\s\S]*?right: 74px/)
  assert.match(favoriteBook, /bottom: 78px/)
})

test('shelf totals are unpadded and item indices stay padded', () => {
  assert.match(shelf, /\/ \{count\}/)
  assert.match(shelf, /padStart\(2, '0'\)/)
  assert.match(showcase, /\/ \$\{activeItems\.length\}/)
  assert.match(showcase, /padStart\(2, '0'\)/)
})

const home = await read('src/components/home/Home.astro')
const homeCss = await read('src/assets/styles/home.css')

test('library section has a native collection alias with a valid scroll target', () => {
  assert.match(home, /<section id='library'/)
  assert.match(home, /<span id='collection'[^>]*><\/span>/)
  const collectionIndex = home.indexOf("id='collection'")
  const libraryIndex = home.indexOf("id='library'")
  assert.ok(collectionIndex > libraryIndex, 'collection alias must be inside the library section')
  assert.match(homeCss, /#collection \{[\s\S]*?scroll-margin-top: 5\.5rem/)
  assert.match(homeCss, /#library \{[\s\S]*?scroll-margin-top: 5\.5rem/)
})
