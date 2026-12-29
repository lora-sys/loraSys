import { withBasePath } from '@/i18n/site'

const config = {
  title: 'Lora',
  titleDelimiter: '·',
  author: 'Lora',
  description:
    'AI Agent developer and full-stack engineer. A personal site for projects, writing, current work, and the stories, sounds, and ideas I keep close.',
  socialCard: withBasePath('/images/lora-social-card.webp'),
  locale: 'zh-CN',
  blogPageSize: 12
} as const

export const terms = [
  { title: '隐私说明', link: '/terms#privacy' },
  { title: '使用条款', link: '/terms#terms' },
  { title: '版权与许可', link: '/terms#copyright' },
  { title: '免责声明', link: '/terms#disclaimer' }
]

export default config
