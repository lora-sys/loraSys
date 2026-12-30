import { rehypeHeadingIds } from '@astrojs/markdown-remark'
import mdx from '@astrojs/mdx'
import sitemap from '@astrojs/sitemap'
import {
  transformerNotationDiff,
  transformerNotationHighlight,
  transformerRemoveNotationEscape
} from '@shikijs/transformers'
import { defineConfig } from 'astro/config'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import UnoCSS from 'unocss/astro'

import { siteBase as base, siteOrigin as site } from './scripts/lib/site.mjs'
import rehypeArticle from './src/plugins/rehype-article.ts'
import remarkArticle from './src/plugins/remark-article.ts'
import codeBlock from './src/plugins/shiki-code-block.ts'

const sitemapPathname = (link: string) => new URL(link).pathname.replace(/\/$/, '')
const legacyBlogList = new RegExp(
  `^${base}/blog/(?:\\d+|(?:type|topic|series)/[^/]+(?:/\\d+)?|language/[^/]+(?:/\\d+)?)$`
)
const excludedFromSitemap = (link: string) => {
  const pathname = sitemapPathname(link)
  return (
    pathname === `${base}/projects` ||
    pathname === `${base}/en/404` ||
    pathname === `${base}/blog` ||
    legacyBlogList.test(pathname) ||
    new RegExp(`^${base}/en/writing/[^/]+$`).test(pathname) ||
    new RegExp(`^${base}/en/writing/(?:type|topic|series)/[^/]+$`).test(pathname)
  )
}

export default defineConfig({
  site,
  base,
  trailingSlash: 'never',
  server: { host: true, allowedHosts: ['.manus.computer'] },

  output: 'static',
  scopedStyleStrategy: 'where',
  // Small static pages avoid blocking on several separate stylesheet requests.
  build: { inlineStylesheets: 'always' },
  vite: {
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.endsWith('/three/build/three.core.js')) return 'three-core'
          }
        }
      }
    }
  },
  // Prefetch internal links on hover/focus so MPA navigation starts from a warm cache.
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },

  image: {
    responsiveStyles: true,
    service: { entrypoint: 'astro/assets/services/sharp' }
  },

  markdown: {
    remarkPlugins: [remarkMath, remarkArticle],
    rehypePlugins: [rehypeKatex, rehypeHeadingIds, [rehypeArticle, { base }]],
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark'
      },
      transformers: [
        transformerNotationDiff(),
        transformerNotationHighlight(),
        transformerRemoveNotationEscape(),
        codeBlock(base)
      ]
    }
  },

  integrations: [
    mdx(),
    // Legacy listing addresses are redirect-only and must not enter the sitemap.
    sitemap({ filter: (page) => !excludedFromSitemap(page) }),
    UnoCSS({ injectReset: true })
  ],

  experimental: {
    contentIntellisense: true,
    svgo: true
  }
})
