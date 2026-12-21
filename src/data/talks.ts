export interface Appearance {
  title: string
  date: string
  sortDate?: string
  location: string
  role: string
  description: string
  project: string
  source?: string
  sourceLabel?: string
}

/** Real build appearances only; no video, talk or slides are claimed. */
export const appearances: Appearance[] = [
  {
    title: '知乎黑客松 · 校园新锐季',
    date: '2026年9月19日',
    sortDate: '2026-09-19',
    location: '知乎平台 · 线上',
    role: '参赛选手',
    description: '在 48 小时极限开发中探索 AI 与知识社区共创，获知乎官方参赛凭证。',
    project: '校园新锐季',
    source: 'https://www.zhihu.com/hackathon/project/82?activity_code=zhihu_hackathon_2026_p2',
    sourceLabel: '项目页'
  },
  {
    title: 'ETH Beijing 2026',
    date: '2026年6月5日至7日',
    sortDate: '2026-06-05',
    location: '北京 · 昆仑巢',
    role: '项目开发者',
    description: '与五人团队开发 AI Agent 与区块链结合的项目。',
    project: 'AI Agent 与区块链原型',
    source: 'https://github.com/lora-sys/Hackthon'
  },
  {
    title: '线上 AI Agent 黑客松',
    date: '2026年2月',
    sortDate: '2026-02-01',
    location: '线上',
    role: '项目开发者',
    description: '开发 Emergence 多 Agent 协作协议。',
    project: 'Emergence',
    source: 'https://github.com/lora-sys/hackthon-agent'
  },
  {
    title: 'Monad Hackathon',
    date: '2026年1月',
    sortDate: '2026-01-01',
    location: '线上',
    role: '项目开发者',
    description: '在 Monad 测试网上开发卡牌预测应用原型。',
    project: 'Tarot Prediction DApp',
    source: 'https://github.com/lora-sys/demo_monad_hackthon'
  },
  {
    title: 'Monad Blitz Hackathon',
    date: '时间未知',
    location: '线上',
    role: '项目开发者',
    description: '在 48 小时内迭代并交付可运行原型。',
    project: '限时原型开发'
  }
]
