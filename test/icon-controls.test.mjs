import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'

// Functional direction controls must resolve to real symbols in the shared
// sprite. Plain arrow-right / link / play were wrong targets for these names.
const icon = await readFile(new URL('../src/components/ui/Icon.astro', import.meta.url), 'utf8')
const sprite = await readFile(new URL('../src/assets/icons/sprite.svg', import.meta.url), 'utf8')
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
