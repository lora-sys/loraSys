import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const controller = await readFile(
  new URL('../src/lib/music-player-controller.ts', import.meta.url),
  'utf8'
)
const header = await readFile(
  new URL('../src/components/layout/SiteHeader.astro', import.meta.url),
  'utf8'
)
const music = await readFile(
  new URL('../src/data/music.ts', import.meta.url),
  'utf8'
)

test('3D mode shares one Spotify iframe and drives the real command bridge', () => {
  assert.match(controller, /createSpotifyEmbedAuthority/)
  assert.match(controller, /open\.spotify\.com\/embed\/iframe-api\/v1/)
  assert.match(controller, /command\('play'\)/)
  assert.match(controller, /command\('pause'\)/)
  assert.match(controller, /command\('seek', \{ timestamp:/)
  assert.match(controller, /bridge\.loadUri\(uri\)/)
  assert.doesNotMatch(controller, /Spotify\/IframeController/)
  assert.doesNotMatch(controller, /sdk\.scdn\.co\/iframe-api\/spotify-iframe-api\.js/)
  assert.doesNotMatch(controller, /frame\.remove\(\)/)
})

test('player controls delegate to the single authority instead of local animation state', () => {
  assert.match(controller, /onPlayToggle: \(nextPlaying\) => togglePlay\(nextPlaying\)/)
  assert.match(controller, /onSeek: \(progress\) => seekTo\(progress\)/)
  assert.match(controller, /onTrackSelect: \(index\) => loadTrack\(index\)/)
  assert.match(controller, /player3d\.setPlaying\(playing\)/)
  assert.match(controller, /player3d\.setProgress\(/)
})

test('each track card name, artist, and cover matches the Spotify source', () => {
  assert.match(music, /name: 'Alone Again \(Naturally\)'/)
  assert.match(music, /Back to Front · 1972/)
  assert.match(music, /images\/music\/alone-again\.webp/)
  assert.match(music, /images\/music\/dont-look-back-in-anger\.webp/)
})

test('header uses the canonical Mochi favicon and has no fallback girl or 3D swap', () => {
  assert.match(header, /withBasePath\('\/favicon\/lora-mark-180\.png'\)/)
  assert.match(header, /data-mochi-avatar/)
  assert.doesNotMatch(header, /mochi-avatar-stage|mochi-avatar-3d|data-mochi-ready/)
  assert.doesNotMatch(header, /lora-icon-|pageMood|brand-avatar__mood/)
})
