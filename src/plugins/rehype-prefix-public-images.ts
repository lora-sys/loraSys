import type { Root, RootContent } from 'hast'

interface Options {
  base: string
}

function prefixPublicImages(node: RootContent, base: string) {
  if (node.type !== 'element') return

  if (node.tagName === 'img') {
    const src = node.properties.src
    if (
      typeof src === 'string' &&
      src.startsWith('/') &&
      !src.startsWith('//') &&
      !src.startsWith(`${base}/`)
    ) {
      node.properties.src = `${base}${src}`
    }
  }

  node.children.forEach((child) => prefixPublicImages(child, base))
}

export default function rehypePrefixPublicImages(options: Options) {
  const base = options.base.replace(/\/+$/, '')
  return (tree: Root) => tree.children.forEach((child) => prefixPublicImages(child, base))
}
