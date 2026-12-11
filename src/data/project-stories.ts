export type ProjectStoryKind = 'Writing' | 'Channel' | 'Project'

export interface ProjectStoryLink {
  kind: ProjectStoryKind
  label: string
  href: string
  external?: boolean
}

/**
 * Curated links between public projects and the real writing/channel entries
 * already published on this site. Keep this explicit until platform APIs or
 * per-post URLs are available; never infer or fabricate social posts.
 */
export const projectStories: Record<string, ProjectStoryLink[]> = {
  'zhihu-threads': [{ kind: 'Project', label: '来源选择与学习线', href: '/projects/zhihu-threads' }],
  'skills': [
    {
      kind: 'Project',
      label: '13 个可安装 Agent Skills',
      href: 'https://github.com/lora-sys/skills/blob/main/README.md',
      external: true
    }
  ],
  'Glassbox-Agent-Harness': [
    {
      kind: 'Project',
      label: '当前能力与规划',
      href: 'https://github.com/lora-sys/Glassbox-Agent-Harness/blob/main/README.md',
      external: true
    },
    {
      kind: 'Project',
      label: 'Pi 运行环境',
      href: 'https://github.com/lora-sys/lora-pi-kit/blob/main/README.md',
      external: true
    },
    {
      kind: 'Writing',
      label: 'Agent 的生产密钥该放哪里？Host Boundary、Vault 与 Broker',
      href: '/blog/agent-credential-boundary-vault-broker'
    },
    {
      kind: 'Writing',
      label: 'Agent 跑到一半进程挂了，为什么不能直接重跑？',
      href: '/blog/agent-durable-execution-step-idempotency'
    },
    {
      kind: 'Writing',
      label: 'Agent 工具越接越多，为什么反而更容易选错？读懂 Tool Search、MCP 与运行时发现',
      href: '/blog/agent-tool-search-mcp-ard'
    },
    {
      kind: 'Writing',
      label: 'Agent Demo 不难，难的是 Harness',
      href: '/blog/ai-engineering-harness'
    },
    {
      kind: 'Channel',
      label: 'Bilibili channel',
      href: 'https://space.bilibili.com/431821023',
      external: true
    }
  ],
  'lora-pi-kit': [
    {
      kind: 'Project',
      label: 'Pi 运行环境',
      href: 'https://github.com/lora-sys/lora-pi-kit/blob/main/README.md',
      external: true
    }
  ],
  trustops: [
    {
      kind: 'Project',
      label: '可信证据链',
      href: 'https://github.com/lora-sys/trustops/blob/main/README.md',
      external: true
    }
  ],
  mossguard: [
    {
      kind: 'Project',
      label: '链上验证证据',
      href: 'https://github.com/lora-sys/mossguard/blob/main/README.md',
      external: true
    }
  ],
  ecomatrix: [
    {
      kind: 'Project',
      label: '多智能体经济模拟',
      href: 'https://github.com/lora-sys/ecomatrix/blob/main/README.md',
      external: true
    }
  ],
  'packify-skill': [
    {
      kind: 'Project',
      label: 'Packify 展示',
      href: 'https://github.com/lora-sys/packify-skill/blob/main/README.md',
      external: true
    }
  ],
  'shape-up-project-shaping': [
    {
      kind: 'Project',
      label: 'Shape Up Skill',
      href: 'https://github.com/lora-sys/shape-up-project-shaping/blob/main/README.md',
      external: true
    }
  ],
  sysclean: [
    {
      kind: 'Project',
      label: 'Linux 工具说明',
      href: 'https://github.com/lora-sys/sysclean/blob/main/README.md',
      external: true
    }
  ],
  'ai-engineering-harness': [{ kind: 'Writing', label: 'AI Engineering Harness: 从 Vibe Coding 到工程化', href: '/blog/ai-engineering-harness' }],
  'free-vision-skill': [
    {
      kind: 'Writing',
      label: 'Free Vision Skill: 给文本模型装上一双按需调用的眼睛',
      href: '/blog/free-vision-skill'
    },
    {
      kind: 'Channel',
      label: '小红书 channel',
      href: 'https://www.xiaohongshu.com/user/profile/63887411156',
      external: true
    }
  ],
  'hermes-minimax-media': [
    {
      kind: 'Writing',
      label: '用 MiniMax 为 Hermes Agent 接入图片与视频生成',
      href: '/blog/hermes-minimax-media'
    },
    {
      kind: 'Channel',
      label: 'Bilibili channel',
      href: 'https://space.bilibili.com/431821023',
      external: true
    }
  ],
  'hermes-stepfun-imagegen': [
    {
      kind: 'Writing',
      label: '用 StepFun 为 Hermes Agent 接入图片生成能力',
      href: '/blog/hermes-stepfun-imagegen'
    },
    {
      kind: 'Channel',
      label: '知乎 channel',
      href: 'https://www.zhihu.com/people/lorry-23-28-30',
      external: true
    }
  ]
}

const storyLabels: Record<string, [string, string]> = {
  '13 个可安装 Agent Skills': ['13 个可安装 Agent Skills', '13 installable Agent Skills'],
  '当前能力与规划': ['当前能力与规划', 'Available capabilities and roadmap'],
  'Pi 运行环境': ['Pi 运行环境', 'Pi runtime distribution'],
  '可信证据链': ['可信证据链', 'Trust evidence chain'],
  '链上验证证据': ['链上验证证据', 'On-chain verification evidence'],
  '多智能体经济模拟': ['多智能体经济模拟', 'Multi-agent economy simulation'],
  'Packify 展示': ['Packify 展示', 'Packify showcase'],
  'Shape Up Skill': ['Shape Up Skill', 'Shape Up skill'],
  'Linux 工具说明': ['Linux 工具说明', 'Linux tool overview'],
  '来源选择与学习线': ['来源选择与学习线', 'Source selection and learning threads'],
  'Bilibili channel': ['哔哩哔哩主页', 'Bilibili profile'],
  '小红书 channel': ['小红书主页', 'Xiaohongshu profile'],
  '知乎 channel': ['知乎主页', 'Zhihu profile']
}
export const getProjectStories = (repository: string, locale: 'zh-CN' | 'en-US' = 'zh-CN') =>
  (projectStories[repository] ?? []).map((story) => ({
    ...story,
    href: story.kind === 'Project' && !story.external && locale === 'en-US' ? `/en${story.href}` : story.href,
    label: storyLabels[story.label]?.[locale === 'en-US' ? 1 : 0] ??
      (locale === 'en-US' && story.kind === 'Writing' ? 'Read the original Chinese article' : story.label)
  }))

export const getProjectsForStory = (href: string) =>
  Object.entries(projectStories)
    .filter(([, stories]) => stories.some((story) => story.href === href))
    .map(([repository]) => repository)
