// Adapted from Astro Theme Pure (Apache-2.0) for this website.
import type { Root } from 'hast'
import { h } from 'hastscript'
import { toString } from 'mdast-util-to-string'
import type { Plugin } from 'unified'
import { visit } from 'unist-util-visit'

const rehypeArticle: Plugin<[{ base: string }], Root> =
  ({ base }) =>
  (tree, { data }) => {
    const english = data.astro?.frontmatter?.language === 'en-US'
    visit(tree, 'element', (node, index, parent) => {
      if (node.tagName === 'button') {
        if ('dataCodeCopy' in node.properties)
          node.properties.ariaLabel = english ? 'Copy code' : '复制代码'
        if ('dataCodeCollapse' in node.properties) {
          const label = english ? 'Expand code' : '展开代码'
          node.properties.ariaLabel = label
          node.children.push(h('span.desc', label))
        }
        return
      }
      if (node.tagName === 'img' || node.tagName === 'a') {
        const key = node.tagName === 'img' ? 'src' : 'href'
        const path = node.properties[key]
        if (
          typeof path === 'string' &&
          /^\/(?!\/)/.test(path) &&
          path !== base &&
          !path.startsWith(`${base}/`)
        ) {
          node.properties[key] = `${base}${path}`
        }
      }

      if (/^h[1-6]$/.test(node.tagName) && node.properties.id) {
        node.children.push({
          type: 'element',
          tagName: 'a',
          properties: {
            className: ['anchor'],
            href: `#${node.properties.id}`,
            'aria-label': `${english ? 'Link to' : '链接到'} ${toString(node)}`,
            'data-pagefind-ignore': 'all'
          },
          children: [{ type: 'text', value: '#' }]
        })
        return
      }

      if (node.tagName === 'table' && parent && index !== undefined) {
        parent.children[index] = {
          type: 'element',
          tagName: 'div',
          properties: { className: ['overflow-x-auto', 'w-full', 'flex', 'justify-center'] },
          children: [node]
        }
      }

      if (node.tagName !== 'a') return
      const { href } = node.properties
      if (typeof href !== 'string' || !/^(?:https?:|\/\/)/.test(href)) return
      node.properties.rel = ['nofollow', 'noopener', 'noreferrer']
      node.properties.target = '_blank'
      node.children.push({
        type: 'element',
        tagName: 'span',
        properties: { style: 'user-select:none' },
        children: [{ type: 'text', value: ' ↗' }]
      })
    })
  }

export default rehypeArticle
