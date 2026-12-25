import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const sprite = await read('public/icons/sprite.svg')
const appSprite = await read('src/assets/icons/sprite.svg')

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
