export const siteOrigin = 'https://lora-sys.github.io'
export const siteBase = '/loraSys'

export const coreRoutes = [
  '',
  'about',
  'work',
  'writing',
  'now',
  'map',
  'lab',
  'games',
  'model-eval',
  'contact',
  'resume',
  'en',
  'en/about',
  'en/work',
  'en/writing',
  'en/now',
  'en/map',
  'en/lab',
  'en/games',
  'en/model-eval',
  'en/contact',
  'en/resume'
]

export const normalizePathname = (pathname) => pathname.replace(/\/$/, '') || '/'

export const isWithinBase = (pathname) =>
  pathname === siteBase || pathname.startsWith(`${siteBase}/`)

export const isSiteBaseUrl = (href) => {
  try {
    const url = new URL(href)
    return url.origin === siteOrigin && isWithinBase(normalizePathname(url.pathname))
  } catch {
    return false
  }
}
