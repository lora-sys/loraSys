import type { PlayerCatalog } from './catalog'

const WORK_TARGET_PREFIX = 'work:'
const PLAY_SLUG_PATTERN = /^[a-z0-9-]+$/

export const workSlugForTarget = (targetId: string): string | null =>
  targetId.startsWith(WORK_TARGET_PREFIX) ? targetId.slice(WORK_TARGET_PREFIX.length) : null

export const targetForPlaySlug = (
  catalog: PlayerCatalog,
  slug: string | null
): string | null => {
  if (!slug || !PLAY_SLUG_PATTERN.test(slug)) return null
  const targetId = `${WORK_TARGET_PREFIX}${slug}`
  return catalog[targetId] ? targetId : null
}

export const readPlaySlug = (href: string): string | null => {
  try {
    return new URL(href).searchParams.get('play')
  } catch {
    return null
  }
}

const relativeUrl = (url: URL): string => `${url.pathname}${url.search}${url.hash}`

export const withPlaySlug = (href: string, slug: string): string => {
  const url = new URL(href)
  url.searchParams.set('play', slug)
  return relativeUrl(url)
}

const HREF_ORIGIN = 'https://local.invalid'

export const playHref = (path: string, slug: string): string =>
  withPlaySlug(new URL(path, HREF_ORIGIN).href, slug)

export const withoutPlaySlug = (href: string): string => {
  const url = new URL(href)
  url.searchParams.delete('play')
  return relativeUrl(url)
}
