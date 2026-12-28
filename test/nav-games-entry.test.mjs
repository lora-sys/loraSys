// test-quality: allow text-artifact - navigation markup and CSS live in Astro components; these checks guard the rendered entry contract
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const header = await read('src/components/layout/SiteHeader.astro')
const home = await read('src/components/home/Home.astro')
const homeStyles = await read('src/assets/styles/home.css')

test('header menu adds localized Games and Model evaluation entries', () => {
  assert.match(header, /href:\s*locale === 'en-US' \? '\/en\/games' : '\/games'/)
  assert.match(header, /title:\s*locale === 'en-US' \? 'Games' : '游戏'/)
  assert.match(header, /icon:\s*'play' as const/)
  assert.match(header, /href:\s*locale === 'en-US' \? '\/en\/model-eval' : '\/model-eval'/)
  assert.match(header, /title:\s*locale === 'en-US' \? 'Model evaluation' : '模型评测'/)
  assert.match(header, /icon:\s*'chip' as const/)
})

test('desktop and mobile navigation render the same menu', () => {
  const desktop = header.match(/class='primary-nav'[\s\S]*?<\/nav>/)
  const mobile = header.match(/class='mobile-nav'[\s\S]*?<\/nav>/)
  assert.ok(desktop, 'desktop navigation missing')
  assert.ok(mobile, 'mobile navigation missing')
  assert.match(desktop[0], /menu\.map/)
  assert.match(mobile[0], /menu\.map/)
  assert.match(header, /\.mobile-nav a\s*\{[^}]*min-height:\s*2\.75rem/)
})

test('games and model evaluation paths set the active navigation item', () => {
  assert.match(header, /sectionPath\.startsWith\('\/games'\)\s*\?\s*'\/games'/)
  assert.match(header, /sectionPath\.startsWith\('\/model-eval'\)\s*\?\s*'\/model-eval'/)
})

test('home hero exposes prominent localized Games and Model evaluation links', () => {
  assert.match(
    home,
    /class='home-action home-action--feature' href=\{url\('\/games', '\/en\/games'\)\}[\s\S]*?home-action__icon[\s\S]*?name='play'/
  )
  assert.match(
    home,
    /class='home-action home-action--feature' href=\{url\('\/model-eval', '\/en\/model-eval'\)\}[\s\S]*?home-action__icon[\s\S]*?name='chip'/
  )
  assert.match(homeStyles, /\.studio \.home-action--feature\s*\{[^}]*min-height:\s*2\.75rem/)
  assert.match(homeStyles, /\.studio \.home-action--feature \.home-action__icon\s*\{/)
})
