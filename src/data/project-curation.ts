export const homepageFeaturedRepositories = [
  'Glassbox-Agent-Harness',
  'zhihu-threads',
  'skills',
  'AgentArena'
] as const

/**
 * Editorial rank overrides belong to the site, not the GitHub snapshot.
 * The snapshot records repository facts; this file decides what the portfolio should foreground.
 */
const featuredRankOverrides = new Map<string, number>([['skills', 2.5]])

export const featuredRankFor = (repository: string, snapshotRank: number | null) =>
  featuredRankOverrides.get(repository.toLowerCase()) ?? snapshotRank

/**
 * Owner-confirmed offline deployments. The GitHub snapshot keeps the metadata
 * GitHub reports, while the site stops rendering the dead website link.
 */
const offlineHomepages = new Set([
  'https://daily-rss.vercel.app',
  'https://demo-monad-hackthon.vercel.app'
])

export const isOfflineHomepage = (href: string) =>
  offlineHomepages.has(href.replace(/\/$/, ''))

export const homepageFeatured = <T extends { repository: string }>(projects: T[]) => {
  const byRepository = new Map(projects.map((project) => [project.repository, project]))
  return homepageFeaturedRepositories
    .map((repository) => byRepository.get(repository))
    .filter((project): project is T => Boolean(project))
    .slice(0, 3)
}

interface ProjectCuration {
  cover?: string
  posterFit?: 'contain'
  description: Record<'zh-CN' | 'en-US', string>
}

// Only the six projects on both work pages have editorial overrides.
const projectCuration: Record<string, ProjectCuration> = {
  'glassbox-agent-harness': {
    description: {
      'zh-CN': '打开回放，逐条检查任务输入、上下文和行动轨迹，定位 Agent 的决策依据与执行结果。',
      'en-US':
        'Open a replay to inspect task inputs, context and actions, then locate the evidence behind each agent decision and outcome.'
    }
  },
  agentarena: {
    cover: 'curated-AgentArena.webp',
    posterFit: 'contain',
    description: {
      'zh-CN': '让 Agent 在真实任务中竞赛，由裁判审查提交的证据并积累声誉。',
      'en-US':
        'Pits agents against real tasks, with judges reviewing submitted evidence and awarding reputation.'
    }
  },
  mossguard: {
    cover: 'curated-mossguard.webp',
    posterFit: 'contain',
    description: {
      'zh-CN': '为 Monad Hackathon 校验链上 Agent 意图，验证失败时拒绝进入人工签名。',
      'en-US':
        'Checks on-chain agent intent for a Monad hackathon and blocks signing unless deterministic evidence passes.'
    }
  },
  skills: {
    description: {
      'zh-CN': '把写代码、做设计和发布文章的常用流程装进 Agent。',
      'en-US':
        'An installable collection of agent skills for common coding, design, and publishing workflows.'
    }
  },
  trustops: {
    description: {
      'zh-CN': '把 B2B SaaS 的政策、系统控制、历史承诺、风险审查和人工责任连成可审计的证据链。',
      'en-US':
        'Connects B2B SaaS policies, system controls, prior commitments, risk review and human responsibility into an auditable evidence chain.'
    }
  },
  'zhihu-threads': {
    cover: 'curated-zhihu-threads.webp',
    posterFit: 'contain',
    description: {
      'zh-CN': '从知乎回答与专栏摘录中提取来源，生成可追问、自测和导出的学习线。',
      'en-US':
        'Turns sourced Zhihu answers and columns into a learning path with follow-up questions, self-tests and export.'
    }
  }
}

export const projectCurationFor = (repository: string) => projectCuration[repository.toLowerCase()]
