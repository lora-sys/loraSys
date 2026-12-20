import type { APIRoute } from 'astro'

import { siteUrl } from '@/utils/seo'

const robotsTxt = `User-agent: *
Allow: /

# Explicit AI crawler policy: allow search, answer, and training crawlers for now.
# Flip Google-Extended and GPTBot to Disallow: / to opt out of model training.
User-agent: Google-Extended
Allow: /

User-agent: GPTBot
Allow: /

Sitemap: ${new URL('sitemap-index.xml', siteUrl).href}
# LLMs: ${new URL('llms.txt', siteUrl).href}
`.trim()

export const GET: APIRoute = () =>
  new Response(robotsTxt, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8'
    }
  })
