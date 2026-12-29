// Adapted from Astro Theme Pure (Apache-2.0) for the site's bilingual reading estimates.
import type { Root } from 'mdast'
import { toString } from 'mdast-util-to-string'
import type { Plugin } from 'unified'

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

const remarkArticle: Plugin<[], Root> = () => (tree, { data }) => {
  const frontmatter = data.astro?.frontmatter
  if (frontmatter) frontmatter.minutesRead = Math.ceil(countWords(toString(tree)) / 200)
}

export default remarkArticle
