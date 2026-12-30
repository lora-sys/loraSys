// Adapted from Astro Theme Pure (Apache-2.0) for the site's bilingual reading estimates.
import type { Root } from 'mdast'
import type { MdxJsxFlowElement } from 'mdast-util-mdx-jsx'
import { toString } from 'mdast-util-to-string'
import type { Plugin } from 'unified'
import { visit } from 'unist-util-visit'

function countWords(text: string) {
  let words = 0
  let inWord = false
  for (let i = 0; i < text.length; i++) {
    if (/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/.test(text[i])) {
      words++
      while (i + 1 < text.length && /[\u3000-\u303f\uff00-\uffef]/.test(text[i + 1])) i++
      inWord = false
    } else if (/\s/.test(text[i])) {
      inWord = false
    } else if (!inWord) {
      words++
      inWord = true
    }
  }
  return words
}

const remarkArticle: Plugin<[], Root> =
  () =>
  (tree, { data }) => {
    const frontmatter = data.astro?.frontmatter
    if (frontmatter) frontmatter.minutesRead = Math.ceil(countWords(toString(tree)) / 200)

    // Pass the original fence to MDX before Shiki adds labels and code controls.
    let diagram = 0
    visit(tree, 'code', (node, index, parent) => {
      if (node.lang !== 'mermaid' || !parent || index === undefined) return
      parent.children[index] = {
        type: 'mdxJsxFlowElement',
        name: 'MermaidDiagram',
        attributes: [
          { type: 'mdxJsxAttribute', name: 'id', value: `mermaid-${diagram++}` },
          { type: 'mdxJsxAttribute', name: 'source', value: node.value }
        ],
        children: []
      } satisfies MdxJsxFlowElement
    })
  }

export default remarkArticle
