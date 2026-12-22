import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'

// The focus clock swaps its start/pause/resume label on every state change.
// Updating the button's textContent wipes the sibling <Icon>, so the label must
// live in its own span and only that span may be reassigned.
const focusClock = await readFile(
  new URL('../src/components/now/FocusClock.astro', import.meta.url),
  'utf8'
)

test('focus clock state label is a dedicated span, not the button text', () => {
  assert.match(focusClock, /<span data-focus-start-label>/)
  assert.match(focusClock, /startLabelEl\.textContent\s*=/)
  assert.doesNotMatch(focusClock, /startButton\.textContent\s*=/)
})

// Functional direction controls must resolve to real symbols in the shared
// sprite. Plain arrow-right / link / play were wrong targets for these names.
const icon = await readFile(new URL('../src/components/ui/Icon.astro', import.meta.url), 'utf8')
const sprite = await readFile(new URL('../public/icons/sprite.svg', import.meta.url), 'utf8')
const symbolIds = new Set([...sprite.matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]))

const expectedAliases = {
  'arrow-up': 'arrow-up',
  'arrow-down': 'arrow-down',
  'arrow-left': 'arrow-left',
  minus: 'minus',
  plus: 'plus',
  pause: 'pause'
}

test('control and direction aliases map to real shared-sprite symbols', () => {
  for (const [name, target] of Object.entries(expectedAliases)) {
    const aliasLine = new RegExp(`(?:'${name}'|\\b${name})\\s*:\\s*'${target}'`)
    assert.match(icon, aliasLine, `alias for ${name} should be ${target}`)
    assert.ok(symbolIds.has(target), `sprite is missing ${target}`)
  }
})
