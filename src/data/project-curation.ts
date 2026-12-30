const selectedRepositories = [
  'Glassbox-Agent-Harness',
  'zhihu-threads',
  'skills',
  'AgentArena',
  'trustops',
  'mossguard'
] as const

const archiveOrder = [
  'glassbox-agent-harness',
  'agentarena',
  'skills',
  'ai-engineering-harness',
  'free-vision-skill',
  'ecomatrix',
  'second-brain',
  'mulitimodal',
  'stageposter',
  'nano-vllm-interactive-guide',
  'trandingos',
  'packify-skill',
  'mossguard',
  'zhihu-threads'
]

export const featuredRankFor = (repository: string) => {
  const index = archiveOrder.indexOf(repository.toLowerCase())
  return index < 0 ? undefined : index + 1
}

/**
 * Owner-confirmed offline deployments. The GitHub snapshot keeps the metadata
 * GitHub reports, while the site stops rendering the dead website link.
 */
const offlineHomepages = new Set([
  'https://daily-rss.vercel.app',
  'https://demo-monad-hackthon.vercel.app'
])

export const isOfflineHomepage = (href: string) => offlineHomepages.has(href.replace(/\/$/, ''))

const selectProjects = <T extends { repository: string }>(
  projects: T[],
  repositories: readonly string[]
) => {
  const byRepository = new Map(projects.map((project) => [project.repository, project]))
  return repositories
    .map((repository) => byRepository.get(repository))
    .filter((project): project is T => Boolean(project))
}

export const workFeatured = <T extends { repository: string }>(projects: T[]) =>
  selectProjects(projects, selectedRepositories)

export const homepageFeatured = <T extends { repository: string }>(projects: T[]) =>
  selectProjects(projects, selectedRepositories.slice(0, 4)).slice(0, 3)

interface ProjectCuration {
  cover?: string
  posterFit?: 'contain'
  description: Record<'zh-CN' | 'en-US', string>
}

// Only the six projects on both work pages have editorial overrides.
const projectCuration: Record<string, ProjectCuration> = {
  'glassbox-agent-harness': {
    description: {
      'zh-CN':
        '任务显示「完成」，我还想知道 Agent 凭什么这么判断。用 Glassbox 回放那一步，把它读到的内容、调用的工具和返回结果放在一起看。',
      'en-US':
        'The task says “done.” What convinced the agent? I built Glassbox to replay that step and compare what the agent saw with the tool it called and the result it got.'
    }
  },
  agentarena: {
    cover: 'curated-AgentArena.webp',
    posterFit: 'contain',
    description: {
      'zh-CN':
        '两个 Agent 都说自己做完了，怎么判胜负？让它们做同一道题，再让裁判看各自提交的证据。',
      'en-US':
        'Both agents say they finished. Who did better? They take on the same task, and a judge compares the evidence they submit.'
    }
  },
  mossguard: {
    cover: 'curated-mossguard.webp',
    posterFit: 'contain',
    description: {
      'zh-CN':
        '钱包弹出签名请求前，先核对 Agent 提交的交易和你的原意。模拟结果对不上，就停在签名前。',
      'en-US':
        'Before your wallet asks for a signature, MossGuard checks the simulated transaction against what you requested. A mismatch stops the request.'
    }
  },
  skills: {
    description: {
      'zh-CN':
        '每次改完页面，我都要提醒 Agent 在浏览器里走一遍。我把这类反复交代的步骤写成了可以安装的技能。',
      'en-US':
        'I kept asking agents to open the browser and try the page after each change. I turned instructions like these into reusable skills.'
    }
  },
  trustops: {
    description: {
      'zh-CN':
        '客户问「你们能保证吗？」时，先查政策、系统记录和过去的承诺。发出去的每一版答复，都能查到依据和审批人。',
      'en-US':
        'When a customer asks for a guarantee, check it against policy, system records and past commitments. See who approved each version of the reply and why.'
    }
  },
  'zhihu-threads': {
    cover: 'curated-zhihu-threads.webp',
    posterFit: 'contain',
    description: {
      'zh-CN':
        '两篇知乎回答说法不同，先挑出你想比较的段落。后面的追问和自测只用这些摘录，随时可以回到原文核对。',
      'en-US':
        'When two Zhihu answers disagree, choose the excerpts to compare. Follow-up questions and quizzes use only those passages, with links back to the originals.'
    }
  }
}

export const projectCurationFor = (repository: string) => projectCuration[repository.toLowerCase()]
