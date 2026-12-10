export const linkApplication = [
  { label: '名称', value: 'Lora' },
  { label: '简介', value: 'AI Agent 开发者与全栈工程师' },
  { label: '网址', value: 'https://lora-sys.github.io/loraSys/' },
  {
    label: '头像',
    value: 'https://lora-sys.github.io/loraSys/favicon/lora-v4-mark-512.png'
  }
] as const

export const linkApplicationText = linkApplication
  .map(({ label, value }) => `${label}: ${value}`)
  .join('\n')
