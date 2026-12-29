import { h } from 'hastscript'
import type { ShikiTransformer } from 'shiki'

export default function codeBlock(base: string): ShikiTransformer {
  const icon = (name: string) =>
    h('svg', { class: 'size-5' }, [h('use', { href: `${base}/icons/code.svg#mingcute-${name}-line` })])

  return {
    name: 'lorasys-code-block',
    pre(node) {
      const title = this.options.meta?.__raw?.match(/(?:^|\s)title=(["'])(.*?)\1/)?.[2]
      const body = h('pre', node.children)
      node.tagName = 'div'
      node.children = [body]
      if (title) {
        node.children.unshift(
          h('div', { class: 'title text-sm text-muted-foreground px-3 py-1 rounded-lg border' }, title)
        )
      }
      node.children.push(
        h('span', { class: 'language ps-1 pe-3 text-sm bg-muted text-muted-foreground' }, this.options.lang),
        h(
          'button',
          {
            class: 'copy text-muted-foreground p-1 box-content border rounded-lg bg-card',
            'aria-label': '复制代码',
            'data-code-copy': '',
            'data-code': this.source
          },
          [h('div.ready', [icon('clipboard')]), h('div.success.hidden', [icon('file-check')])]
        )
      )

      if (this.lines.length <= 15) return
      this.addClassToHast(node, 'collapsed')
      node.children.push(
        h(
          'button',
          {
            class: 'collapse-toggle bg-card text-muted-foreground rounded-lg m-2',
            'aria-label': '展开代码',
            'aria-expanded': 'false',
            'data-code-collapse': ''
          },
          [icon('arrow-down'), h('span.desc', '展开代码')]
        ),
        h('div.collapse-fade')
      )
    }
  }
}
