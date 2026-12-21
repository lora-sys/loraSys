import { rehypeHeadingIds } from '@astrojs/markdown-remark'
import AstroPureIntegration from 'astro-pure'
import { defineConfig } from 'astro/config'
import rehypeKatex from 'rehype-katex'
import mdx from '@astrojs/mdx'
import sitemap from '@astrojs/sitemap'
import remarkMath from 'remark-math'
import remarkGfm from 'remark-gfm'

// Local integrations
import rehypeAutolinkHeadings from './src/plugins/rehype-auto-link-headings.ts'
import rehypePrefixPublicImages from './src/plugins/rehype-prefix-public-images.ts'
// Shiki
import {
  addCollapse,
  addCopyButton,
  addLanguage,
  addTitle,
  updateStyle
} from './src/plugins/shiki-custom-transformers.ts'
import {
  transformerNotationDiff,
  transformerNotationHighlight,
  transformerRemoveNotationEscape
} from './src/plugins/shiki-official/transformers.ts'
import config from './src/site.config.ts'

const site = 'https://lora-sys.github.io'
const base = '/loraSys'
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

// https://astro.build/config
export default defineConfig({
  // [Basic]
  site,
  // Deploy to a sub path
  // https://astro-pure.js.org/docs/setup/deployment#platform-with-base-path
  base,
  trailingSlash: 'never',
  // root: './my-project-directory',
  server: { host: true, allowedHosts: ['.manus.computer'] },

  // [Adapter]
  // https://docs.astro.build/en/guides/deploy/
  output: 'static',
  // Small static pages avoid blocking on several separate stylesheet requests.
  build: { inlineStylesheets: 'always' },
  // Prefetch internal links on hover/focus so MPA navigation starts from a warm cache.
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  // Local (standalone)
  // adapter: node({ mode: 'standalone' }),
  // output: 'server',

  // [Assets]
  image: {
    responsiveStyles: true,
    service: { entrypoint: 'astro/assets/services/sharp' },
    remotePatterns: [
      // Allow improve Github activity chart
      {
        protocol: 'https',
        hostname: '**.rshah.org'
      }
    ]
  },

  // [Markdown]
  markdown: {
    remarkPlugins: [remarkGfm, remarkMath],
    rehypePlugins: [
      [rehypePrefixPublicImages, { base }],
      [rehypeKatex, {}],
      rehypeHeadingIds,
      [
        rehypeAutolinkHeadings,
        {
          behavior: 'append',
          properties: { className: ['anchor'] },
          content: { type: 'text', value: '#' }
        }
      ]
    ],
    // https://docs.astro.build/en/guides/syntax-highlighting/
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark'
      },
      transformers: [
        // Two copies of @shikijs/types (one under node_modules
        // and another nested under @astrojs/markdown-remark → shiki).
        // Official transformers
        // @ts-ignore this happens due to multiple versions of shiki types
        transformerNotationDiff(),
        // @ts-ignore this happens due to multiple versions of shiki types
        transformerNotationHighlight(),
        // @ts-ignore this happens due to multiple versions of shiki types
        transformerRemoveNotationEscape(),
        // Custom transformers
        // @ts-ignore this happens due to multiple versions of shiki types
        updateStyle(),
        // @ts-ignore this happens due to multiple versions of shiki types
        addTitle(),
        // @ts-ignore this happens due to multiple versions of shiki types
        addLanguage(),
        // @ts-ignore this happens due to multiple versions of shiki types
        addCopyButton(base, 2000), // timeout in ms
        // @ts-ignore this happens due to multiple versions of shiki types
        addCollapse(base, 15) // max lines that needs to collapse
      ]
    }
  },

  // [Vite]
  // `astro-pure` is a local `file:` dependency that imports its own virtual module
  // (`virtual:config`). Vite pre-bundles anything it finds under `node_modules`, and
  // esbuild cannot resolve virtual modules, so the client scripts that import
  // `astro-pure/utils` fail to load. Excluding it keeps those modules in Vite's own
  // pipeline, where the theme's resolveId hook can answer. Windows without Developer
  // Mode is where this shows up: bun copies `file:` deps instead of linking them.
  vite: {
    optimizeDeps: { exclude: ['astro-pure'] }
  },

  // [Integrations]
  integrations: [mdx(),
    // Legacy listing addresses are redirect-only and must not enter the sitemap.
    sitemap({ filter: (page) => !excludedFromSitemap(page) }),
    AstroPureIntegration(config)
  ],

  // [Experimental]
  experimental: {
    // Allow compatible editors to support intellisense features for content collection entries
    // https://docs.astro.build/en/reference/experimental-flags/content-intellisense/
    contentIntellisense: true,
    // Enable SVGO optimization for SVG assets
    // https://docs.astro.build/en/reference/experimental-flags/svg-optimization/
    svgo: true
  }
})
