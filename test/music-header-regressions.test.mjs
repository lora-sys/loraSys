import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { test } from 'node:test'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const controller = await read('src/lib/music-player-controller.ts')
const header = await read('src/components/layout/SiteHeader.astro')
const music = await read('src/components/home/MusicPlayer.astro')
const { musicTracks, lateNightTrack, oasisTrack, cityHunterTrack } = await import(
  '../src/data/music.ts'
)
const scene = await read('src/lib/vinyl-turntable-3d.ts')
const stateMachine = await read('src/lib/phase2/state-machine.ts')
const visibility = await read('src/lib/phase2/visibility.ts')
const map3d = await read('src/lib/map-diorama-3d.ts')
const homeCss = await read('src/assets/styles/home.css')
const musicCss = await read('src/components/home/MusicPlayer.astro')
const stateModule = await import('../src/lib/phase2/state-machine.ts')
const palette = await read('src/components/search/CommandPalette.astro')
const playback = await import('../src/lib/music-playback-state.ts')

test('turntable drives one persistent Spotify iframe authority via the live API', () => {
  assert.match(controller, /createSpotifyEmbedAuthority/)
  assert.match(controller, /open\.spotify\.com\/embed\/iframe-api\/v1/)
  assert.match(controller, /command\('play'\)/)
  assert.doesNotMatch(controller, /#li-\$\{name\}/)
  assert.match(controller, /TOGGLE_ICON_PATHS/)
  assert.match(music, /data-music-toggle-icon/)
  assert.match(music, /fill='currentColor'/)
  assert.match(homeCss, /button\[data-embed-toggle\]\[aria-expanded='true'\]/)
  assert.match(controller, /command\('pause'\)/)
  assert.match(controller, /bridge\.loadUri\(uri\)/)
  assert.doesNotMatch(controller, /Spotify\/IframeController/)
  assert.doesNotMatch(controller, /sdk\.scdn\.co\/iframe-api\/spotify-iframe-api\.js/)
  assert.doesNotMatch(controller, /frame\.remove\(\)/)
  assert.doesNotMatch(controller, /command\('seek'/)
  assert.match(music, /<div data-player-mount><\/div>/)
  assert.doesNotMatch(music, /<iframe/)
  assert.doesNotMatch(music, /loading='lazy'/)
  assert.match(controller, /controller\.addListener\('ready'/)
  assert.match(controller, /uri: initialUri/)
  assert.match(controller, /loadedUri !== uri/)
})

test('no custom seek slider or tonearm drag interaction', () => {
  assert.doesNotMatch(controller, /seekTo|setProgress|onSeek|pointerdown|pointerup/)
  assert.doesNotMatch(scene, /onSeek|setProgress|seek|pointerdown/)
  assert.doesNotMatch(music, /type='range'|vinyl-3d-controls__seek/)
  assert.doesNotMatch(homeCss, /vinyl-3d-controls__seek/)
})

test('independent base, disc, tonearm and crate nodes with clean record geometry', () => {
  assert.equal(
    ['turntable-base', 'turntable-disc', 'turntable-tonearm', 'turntable-crate'].every((name) =>
      scene.includes(`name = '${name}'`)
    ),
    true
  )
  assert.match(scene, /modelRoot\.add\(baseNode, discNode, tonearmNode, crateNode\)/)
  assert.match(scene, /PHASE2_MODEL\.vinylBase/)
  assert.match(scene, /PHASE2_MODEL\.vinylDisc/)
  assert.match(scene, /PHASE2_MODEL\.vinylCrate/)
  // The Tripo "tonearm" asset is a second full turntable; never mount it as an arm.
  assert.doesNotMatch(scene, /PHASE2_MODEL\.vinylTonearm/)
  assert.match(scene, /new THREE\.CylinderGeometry\(DISC_RADIUS, DISC_RADIUS, DISC_THICKNESS/)
  assert.match(scene, /tonearmPivot\.rotation\.y =/)
  assert.match(scene, /discSpinNode\.rotation\.y = state\.spin/)
})

test('needle lift, inertia coast and track slide follow the pure state machine', () => {
  const { createTurntableState, stepTurntable } = stateModule
  let s = createTurntableState()
  assert.equal(s.phase, 'resting')
  s = stepTurntable(s, { type: 'PLAY' })
  assert.equal(s.phase, 'dropping')
  for (let i = 0; i < 70; i++)
    s = stepTurntable(s, { type: 'TICK', dt: 0.02, reducedMotion: false })
  assert.equal(s.phase, 'playing')
  assert.ok(s.speed >= 3.1 && s.speed <= Math.PI, 'spin reaches one turn per 2s')
  s = stepTurntable(s, { type: 'PAUSE' })
  assert.equal(s.phase, 'lifting')
  assert.ok(s.speed > 0, 'disc coasts rather than stopping abruptly')
  for (let i = 0; i < 80; i++)
    s = stepTurntable(s, { type: 'TICK', dt: 0.02, reducedMotion: false })
  assert.equal(s.phase, 'resting')
  assert.equal(s.speed, 0)
  s = stepTurntable(s, { type: 'SELECT_TRACK', index: 1 })
  assert.equal(s.phase, 'sliding-out')
  for (let i = 0; i < 80; i++)
    s = stepTurntable(s, { type: 'TICK', dt: 0.02, reducedMotion: false })
  assert.equal(s.trackIndex, 1)
  assert.equal(s.phase, 'playing')
})

test('reduced motion still spins the disc and drops the needle, but skips the track slide', () => {
  const { createTurntableState, stepTurntable } = stateModule
  let s = createTurntableState()
  s = stepTurntable(s, { type: 'PLAY' })
  for (let i = 0; i < 30; i++) s = stepTurntable(s, { type: 'TICK', dt: 0.02, reducedMotion: true })
  assert.equal(s.phase, 'playing')
  assert.equal(s.armDrop, 1)
  assert.ok(s.speed > 0, 'reduced motion keeps the disc turning')
  assert.ok(s.speed < Math.PI, 'reduced motion turns the disc slower')
  assert.ok(s.spin > 0, 'reduced motion advances the record angle')
  s = stepTurntable(s, { type: 'SELECT_TRACK', index: 2 })
  for (let i = 0; i < 70; i++) s = stepTurntable(s, { type: 'TICK', dt: 0.02, reducedMotion: true })
  assert.equal(s.trackIndex, 2)
  assert.equal(s.slide, 0)
  assert.equal(s.phase, 'playing')
  assert.match(music, /prefers-reduced-motion: reduce/)
  assert.match(controller, /reducedMotionQuery/)
})

test('music turntable activates on expansion instead of an IntersectionObserver gate', () => {
  assert.match(visibility, /export function createVisibilityGate/)
  assert.match(visibility, /new IntersectionObserver/)
  assert.match(visibility, /document\.hidden/)
  assert.match(visibility, /export function createFrameLoop/)
  assert.match(map3d, /createVisibilityGate/)
  assert.match(scene, /createFrameLoop/)
  assert.doesNotMatch(scene, /createVisibilityGate/)
  assert.doesNotMatch(scene, /new IntersectionObserver/)
  assert.match(scene, /setActive: \(active: boolean\) => void/)
  assert.match(scene, /const setActive = \(next: boolean\) =>/)
  assert.match(controller, /turntable\?\.setActive\(expanded\)/)
  assert.doesNotMatch(map3d, /new IntersectionObserver/)
})

test('mobile falls back to a static poster with 44px icon buttons', () => {
  assert.match(music, /data-turntable-poster/)
  assert.match(music, /data-poster-disc/)
  assert.match(music, /turntable-spin-badge/)
  assert.match(
    music,
    /\.music\[data-playing='true'\] \.turntable-spin-badge__disc \{\s*animation: vinyl-mobile-spin/
  )
  assert.match(controller, /withBasePath\(track\.image\)/)
  assert.match(music, /width=\{720\}/)
  assert.match(music, /height=\{480\}/)
  assert.match(
    homeCss,
    /\.studio \.music \.music-controls button\.music-icon-btn,\s*\.studio \.music \.track-switcher button \{[\s\S]*?width: 44px;\s*height: 44px/
  )
  assert.match(controller, /max-width: 768px/)
  assert.match(musicCss, /@keyframes vinyl-mobile-spin/)
})

test('three tracks each have distinct cover art and the third is CITY HUNTER', () => {
  assert.equal(musicTracks.length, 3)
  assert.deepEqual(musicTracks, [lateNightTrack, oasisTrack, cityHunterTrack])
  assert.equal(cityHunterTrack.name, 'CITY HUNTER ～愛よ消えないで～')
  assert.equal(cityHunterTrack.artist, 'Kahoru Kohiruimaki')
  assert.equal(cityHunterTrack.image, '/images/music/city-hunter.webp')
  const covers = musicTracks.map((track) => track.image)
  assert.ok(covers.every(Boolean))
  assert.equal(new Set(covers).size, musicTracks.length)
  assert.match(scene, /const ACCENTS = \[/)
})

test('Spotify playback_update is the only playback authority', () => {
  assert.equal(
    playback.isPlaybackActive({
      isPaused: false,
      isBuffering: false,
      duration: 29713,
      position: 0
    }),
    true
  )
  assert.equal(
    playback.isPlaybackActive({ isPaused: true, duration: 29713, position: 3648 }),
    false
  )
  assert.equal(
    playback.isPlaybackActive({ isPaused: false, duration: 29713, position: 29713 }),
    false,
    'track end rests the needle'
  )
  assert.equal(
    playback.isPlaybackActive({ isPaused: false, duration: 0, position: 0 }),
    true,
    'loadUri buffering counts as playing'
  )
  assert.equal(playback.isPlaybackActive({}), false)
  assert.doesNotMatch(controller, /playing = true/)
  assert.doesNotMatch(controller, /playing = target/)
  assert.match(controller, /isPlaybackActive\(/)
  assert.doesNotMatch(controller, /event\.data\.playing/)
})

test('embed shows only while expanded and Spotify is playing', () => {
  assert.equal(playback.shouldShowEmbed(false, true), false)
  assert.equal(playback.shouldShowEmbed(true, false), false)
  assert.equal(playback.shouldShowEmbed(true, true), true)
  assert.match(controller, /shouldShowEmbed\(/)
  assert.match(music, /\.music\[data-expanded='true'\]/)
  assert.match(music, /\.player-host\[data-expanded='false'\]/)
})

test('expand initializes the 3D turntable and failure is visible', () => {
  assert.match(controller, /ensureTurntable\(\)/)
  assert.match(controller, /embedToggle\.addEventListener\('click'[\s\S]{0,400}ensureTurntable/)
  assert.match(scene, /onReady/)
  assert.match(scene, /onLoadError/)
  assert.match(controller, /labelFailed|label-failed/)
  assert.match(music, /data-turntable-feedback/)
  assert.match(controller, /webglcontextlost/)
  assert.doesNotMatch(controller, /vinylplayercontextlost/)
})

test('3D parts sit on the desk with a framed camera', () => {
  assert.match(scene, /baseNode\.position\.set\([^)]*DESK_TOP/)
  assert.doesNotMatch(scene, /DESK_TOP - baseBounds\.y/)
  assert.match(scene, /camera\.position\.set\(1\.35, 2\.25, 3\.25\)/)
  assert.match(scene, /discNode\.position\.x = DISC_REST\.x \+ state\.slide/)
})

test('default poster stays visible until expansion shows the 3D scene', async () => {
  assert.match(music, /\.turntable-scene\s*\{[^}]*display:\s*none/)
  assert.match(music, /\.music\[data-expanded='true'\] \.turntable-scene\s*\{[^}]*display:\s*block/)
  assert.match(music, /\.music\[data-expanded='true'\] \.turntable-scene\[data-webgl='true'\]/)
  assert.match(music, /\.turntable-stage\s*\{[^}]*aspect-ratio:\s*16 \/ 9/)
  assert.match(music, /\.turntable-poster\s*\{[^}]*object-fit:\s*contain/)
  const poster = await stat(
    new URL('../public/images/music/turntable-poster.webp', import.meta.url)
  )
  assert.ok(poster.size > 20000)
})

test('site copy does not duplicate the Spotify track title', () => {
  assert.doesNotMatch(music, /data-track-title/)
  assert.doesNotMatch(music, /data-track-artist/)
  assert.doesNotMatch(music, /labels\.listening|正在听/)
  assert.match(music, /data-track-link/)
  assert.match(controller, /embedFrame\.title = `Spotify · \$\{tracks\[active\]\.name\}`/)
})

test('track switching always requests autoplay', () => {
  assert.match(controller, /requestPlay\(target\)/)
  assert.doesNotMatch(controller, /loadTrack\(target, playing\)/)
  assert.match(controller, /loadUri\(uri\)[\s\S]{0,120}command\('play'\)/)
})

test('search clears loading when static results arrive', () => {
  const block = palette.match(/if \(staticResults\.length\) \{[\s\S]*?\n\s*\}/)
  assert.ok(block, 'static results branch missing')
  assert.match(block[0], /busy = false/)
  assert.match(block[0], /render\(\)/)
})

test('pause during a track slide returns the needle to rest', () => {
  const { createTurntableState: create, stepTurntable: step } = stateModule
  assert.match(stateMachine, /phase === 'sliding-out'/)
  let s = create(0)
  s = step(s, { type: 'SELECT_TRACK', index: 2 })
  for (let i = 0; i < 5; i++) s = step(s, { type: 'TICK', dt: 0.02, reducedMotion: false })
  s = step(s, { type: 'PAUSE' })
  for (let i = 0; i < 100; i++) s = step(s, { type: 'TICK', dt: 0.02, reducedMotion: false })
  assert.equal(s.phase, 'resting')
  assert.equal(s.slide, 0)
  assert.equal(s.armDrop, 0)
  assert.equal(s.trackIndex, 2)
})

test('header Mochi avatar stays static', () => {
  assert.match(header, /withBasePath\('\/favicon\/lora-mark-180\.png'\)/)
  assert.match(header, /data-mochi-avatar/)
  assert.doesNotMatch(header, /mochi-avatar-stage|mochi-avatar-3d|data-mochi-ready/)
  assert.doesNotMatch(header, /lora-icon-|pageMood|brand-avatar__mood/)
})
