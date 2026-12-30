import type { APIRoute } from 'astro'
import { loadRenderers } from 'astro:container'
import { render } from 'astro:content'
import { getContainerRenderer } from '@astrojs/mdx'
import rss from '@astrojs/rss'
import { withBasePath } from '@/i18n/site'
import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import type { Element } from 'hast'
import rehypeParse from 'rehype-parse'
import rehypeStringify from 'rehype-stringify'
import { unified } from 'unified'
import { SKIP, visit } from 'unist-util-visit'

import { mdxComponents } from '@/components/blog/mdx/components'
import { articleLanguage } from '@/utils/article-translations'
import { getRecentPosts } from '@/utils/blog'
import config from '@/site-config'

const html = unified().use(rehypeParse, { fragment: true }).use(rehypeStringify)
const feedAttributes = new Set([
  'href',
  'src',
  'alt',
  'title',
  'width',
  'height',
  'lang',
  'rel',
  'target',
  'colSpan',
  'rowSpan',
  'start'
])

function feedContent(markup: string, article: URL) {
  const tree = html.parse(markup)
  const tabLabels = new Map<string, Element['children']>()
  visit(tree, 'element', (node, index, parent) => {
    if (!parent || index === undefined) return
    const props = node.properties
    const classes = Array.isArray(props.className) ? props.className : []
    if (props.role === 'tablist') {
      for (const tab of node.children) {
        if (tab.type === 'element' && 'dataOptionTab' in tab.properties)
          tabLabels.set(String(tab.properties.ariaControls), tab.children)
      }
    }
    if (
      ['script', 'style', 'link', 'output'].includes(node.tagName) ||
      props.ariaHidden === 'true' ||
      props.role === 'tablist' ||
      classes.includes('anchor') ||
      classes.includes('language') ||
      classes.includes('collapse-fade') ||
      'dataCodeCopy' in props ||
      'dataCodeCollapse' in props
    ) {
      parent.children.splice(index, 1)
      return [SKIP, index]
    }

    if (node.tagName === 'span') {
      parent.children.splice(index, 1, ...node.children)
      return [SKIP, index]
    }
    if ('dataTracePanel' in props || classes.includes('mdx-stat-item'))
      node.children.splice(1, 0, { type: 'text', value: ' ' })
    if (node.tagName === 'input' && props.type === 'checkbox') {
      parent.children[index] = { type: 'text', value: props.checked ? '☑' : '☐' }
      return SKIP
    }
    const label = props.id && tabLabels.get(String(props.id))
    if (label)
      node.children.unshift({ type: 'element', tagName: 'h4', properties: {}, children: label })
    if (node.tagName === 'button') {
      node.tagName = 'p'
      if ('dataChartPoint' in props)
        node.children = [{ type: 'text', value: String(props.ariaLabel) }]
    }
    if (node.tagName === 'details') node.tagName = 'section'
    if (node.tagName === 'summary') node.tagName = 'h4'
    if (typeof props.href === 'string') props.href = new URL(props.href, article).href
    if (typeof props.src === 'string') props.src = new URL(props.src, article).href
    node.properties = Object.fromEntries(
      Object.entries(props).filter(([key]) => feedAttributes.has(key))
    )
  })
  return html.stringify(tree)
}

export const GET: APIRoute = async ({ site }) => {
  const posts = await getRecentPosts()
  const siteUrl = new URL(withBasePath('/'), site ?? import.meta.env.SITE)
  const renderers = await loadRenderers([getContainerRenderer()])
  const container = await AstroContainer.create({ renderers })

  return rss({
    trailingSlash: false,
    xmlns: { h: 'http://www.w3.org/TR/html4/' },
    stylesheet: withBasePath('/scripts/pretty-feed-v3.xsl'),
    title: config.title,
    description: config.description,
    site: siteUrl,
    items: await Promise.all(
      posts.map(async (post) => {
        const article = new URL(withBasePath(`/blog/${post.id}`), siteUrl)
        const { Content } = await render(post)
        const markup = await container.renderToString(Content, {
          request: new Request(article),
          locals: { articleLanguage: articleLanguage(post), isFeed: true },
          props: { components: mdxComponents }
        })
        const hero = post.data.heroImage?.src
        const cover =
          hero &&
          new URL(
            typeof hero === 'string' ? withBasePath(hero) : hero.src,
            siteUrl
          ).href.replaceAll('&', '&amp;')
        return {
          title: post.data.title,
          description: post.data.description,
          pubDate: post.data.publishDate,
          link: article.href,
          customData: cover ? `<h:img src="${cover}" /><enclosure url="${cover}" />` : undefined,
          content: feedContent(markup, article)
        }
      })
    )
  })
}
