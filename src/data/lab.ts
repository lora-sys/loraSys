export interface LabEntry {
  slug: string
  eyebrow: string
  eyebrowEn: string
  title: string
  titleEn: string
  summary: string
  summaryEn: string
  question: string
  questionEn: string
  result: string
  resultEn: string
  technologies: string[]
  project: string
  source: string
  website?: string
}

/**
 * Experiments are documented slices of shipped repositories, not standalone demos
 * unless an independent deployment is linked.
 */
export const labEntries: LabEntry[] = [
  {
    slug: 'emergence-collaboration-protocol',
    eyebrow: '多 Agent 协作协议',
    eyebrowEn: 'Multi-agent collaboration',
    title: '保留证据的 Agent 协作',
    titleEn: 'Agent collaboration with evidence',
    summary: '围绕多 Agent 讨论、证据记录和投票结果的实时协作实验。',
    summaryEn:
      'A real-time collaboration experiment for multi-agent discussion, evidence, and votes.',
    question: '多个 Agent 出现分歧时，怎样保留各自的证据与最终决策记录？',
    questionEn: 'How can agents preserve their evidence and final decision when they disagree?',
    result: 'Emergence 将讨论、证据链和投票记录组织为可查看的流程。具体实现以项目仓库为准。',
    resultEn:
      'Emergence organizes discussion, evidence chains, and voting into an inspectable flow. The repository is the implementation reference.',
    technologies: ['Next.js', 'TypeScript', 'SSE', 'OpenAI'],
    project: 'Emergence',
    source: 'https://github.com/lora-sys/hackthon-agent'
  },
  {
    slug: 'moss-agent-capabilities',
    eyebrow: 'Agent 与 Web3',
    eyebrowEn: 'Agents and Web3',
    title: '签名前检查 Monad 操作',
    titleEn: 'Inspect Monad actions before signing',
    summary: '研究 Monad 操作的发现、模拟与未签名交易检查。',
    summaryEn: 'Research into discovering, simulating, and inspecting unsigned Monad transactions.',
    question: '怎样让 Agent 在请求用户签名前，先检查链上操作？',
    questionEn: 'How can an agent inspect on-chain actions before asking the user to sign?',
    result:
      'MOSS 将操作发现、模拟和检查与签名分开。这里保留已归档仓库作为历史实现，当前能力和使用限制以仓库说明为准。',
    resultEn:
      'MOSS separates discovery, simulation, and inspection from signing. The archived repository remains available as a historical implementation; its README defines current limits.',
    technologies: ['TypeScript', 'Monad', 'MCP', 'Web3'],
    project: 'MOSS',
    source: 'https://github.com/lora-sys/moss'
  },
  {
    slug: 'ai-company-os-feedback-loops',
    eyebrow: 'Agent 基础设施',
    eyebrowEn: 'Agent infrastructure',
    title: '生成与审查的执行循环',
    titleEn: 'A generation and review loop',
    summary: '用显式状态记录探索 Agent 的生成、审查和修改流程。',
    summaryEn:
      'An exploratory agent records generation, review, and revision through explicit states.',
    question: '改进 Agent 产物需要哪些可以重复执行的最小步骤？',
    questionEn: 'What is the smallest repeatable process for improving an agent-produced artifact?',
    result: 'AI Company OS 的设计将执行过程分层，并加入生成与审查反馈。实现细节可在源码中查看。',
    resultEn:
      'AI Company OS separates execution into layers and adds generation and review feedback. Implementation details are available in the source.',
    technologies: ['TypeScript', 'Zod', 'MCP', 'CLI/TUI'],
    project: 'AI Company OS',
    source: 'https://github.com/lora-sys/aicompanyos'
  },
  {
    slug: 'tarot-three-dimensional-cards',
    eyebrow: '交互实验',
    eyebrowEn: 'Interaction experiment',
    title: '三维卡牌交互',
    titleEn: 'Three-dimensional card interaction',
    summary: '结合三维卡牌、预测流程和 Monad 测试网的应用原型。',
    summaryEn:
      'An application prototype combining 3D cards, a prediction flow, and the Monad testnet.',
    question: '卡牌交互怎样在保留趣味的同时，让用户看清交易操作？',
    questionEn: 'How can card interaction stay playful while keeping transaction actions clear?',
    result:
      '原型将空间卡牌交互接入测试网应用。源码与部署入口保留在下方，测试网资产没有真实货币价值。',
    resultEn:
      'The prototype connects spatial card interaction to a testnet application. Source and deployment links are below; testnet assets have no monetary value.',
    technologies: ['Solidity', 'React', 'Three.js', 'Hardhat'],
    project: 'Tarot Prediction DApp',
    source: 'https://github.com/lora-sys/demo_monad_hackthon',
    website: 'https://demo-monad-hackthon.vercel.app'
  }
]
