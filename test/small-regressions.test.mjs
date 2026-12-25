import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

const travelMap = await read('src/components/map/TravelMap.astro')

test('compact travel maps are excluded from the search index', () => {
  assert.match(travelMap, /data-pagefind-ignore=\{compact \? 'all' : undefined\}/)
})
