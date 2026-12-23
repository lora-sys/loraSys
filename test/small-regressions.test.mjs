import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const music = await read('src/components/home/MusicPlayer.astro')
const clock = await read('src/lib/focus-clock-3d.ts')
const travelMap = await read('src/components/map/TravelMap.astro')
const shelf = await read('src/components/lora/ArchiveShelf.astro')

test('music section keeps the Spotify embed as the only visible title source', () => {
  assert.doesNotMatch(music, /data-track-title|data-track-artist/)
  assert.match(music, /data-track-link/)
  assert.match(music, /data-player-host[\s\S]{0,80}data-expanded='false'/)
  assert.match(music, /<div data-player-mount><\/div>/)
  assert.doesNotMatch(music, /loading='lazy'/)
})

test('focus clock face does not paint the time', () => {
  assert.doesNotMatch(clock, /padStart\(2, '0'\)\}:\$\{String\(seconds/)
  assert.match(clock, /DOM caption is the single visible time source/)
})

test('compact travel maps are excluded from the search index', () => {
  assert.match(travelMap, /data-pagefind-ignore=\{compact \? 'all' : undefined\}/)
})

test('dark bookshelf keeps a warm halftone and floor', () => {
  assert.match(shelf, /:global\(\.dark\) \.archive-shelf \{[\s\S]*?--shelf-halftone: 18 45% 62%/)
  assert.match(shelf, /:global\(\.dark\) \.shelf-floor \{[\s\S]*?hsl\(18 45% 62% \/ 0\.2\)/)
})
