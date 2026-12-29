import type { SiteLocale } from '@/i18n/site'
export type ExperimentId = 'emergence' | 'glassbox' | 'ai-company-os' | 'tarot' | 'zhihu-threads'

type Localized = Record<SiteLocale, string>

export const experimentIds: ExperimentId[] = [
  'emergence',
  'glassbox',
  'ai-company-os',
  'tarot',
  'zhihu-threads'
]

export interface ExperimentMeta {
  id: ExperimentId
  index: string
  title: Localized
  tag: Localized
  sourceHref: Localized
  sourceLabel: Localized
}

export const experimentMeta: Record<ExperimentId, ExperimentMeta> = {
  emergence: {
    id: 'emergence',
    index: '01',
    title: { 'zh-CN': '分歧举证与投票', 'en-US': 'Disagreement and evidence vote' },
    tag: { 'zh-CN': 'Emergence · 示意讨论', 'en-US': 'Emergence · illustrative discussion' },
    sourceHref: { 'zh-CN': '/lab/emergence-collaboration-protocol', 'en-US': '/en/lab/emergence-collaboration-protocol' },
    sourceLabel: { 'zh-CN': '打开 Emergence 实验记录', 'en-US': 'Open the Emergence lab record' }
  },
  glassbox: {
    id: 'glassbox',
    index: '02',
    title: { 'zh-CN': '逐步回看审查依据', 'en-US': 'Step back through review evidence' },
    tag: { 'zh-CN': 'Glassbox · 示意时间轴', 'en-US': 'Glassbox · illustrative timeline' },
    sourceHref: { 'zh-CN': '/work#Glassbox-Agent-Harness', 'en-US': '/en/work#Glassbox-Agent-Harness' },
    sourceLabel: { 'zh-CN': '回到 Glassbox 作品记录', 'en-US': 'Back to the Glassbox project record' }
  },
  'ai-company-os': {
    id: 'ai-company-os',
    index: '03',
    title: { 'zh-CN': '工位上的生成、审查与修订', 'en-US': 'Generate, review, and revise at the desk' },
    tag: { 'zh-CN': 'AI Company OS · 示意流程', 'en-US': 'AI Company OS · illustrative loop' },
    sourceHref: { 'zh-CN': '/lab/ai-company-os-feedback-loops', 'en-US': '/en/lab/ai-company-os-feedback-loops' },
    sourceLabel: { 'zh-CN': '打开 AI Company OS 实验记录', 'en-US': 'Open the AI Company OS lab record' }
  },
  tarot: {
    id: 'tarot',
    index: '04',
    title: { 'zh-CN': '原创牌组：洗、抽、翻', 'en-US': 'Original deck: shuffle, draw, flip' },
    tag: { 'zh-CN': 'Tarot · 原创示意牌组', 'en-US': 'Tarot · original illustrative deck' },
    sourceHref: { 'zh-CN': '/lab/tarot-three-dimensional-cards', 'en-US': '/en/lab/tarot-three-dimensional-cards' },
    sourceLabel: { 'zh-CN': '打开 Tarot 实验记录', 'en-US': 'Open the Tarot lab record' }
  },
  'zhihu-threads': {
    id: 'zhihu-threads',
    index: '05',
    title: { 'zh-CN': '手稿线索：连线与还原', 'en-US': 'Manuscript clues: connect and restore' },
    tag: { 'zh-CN': 'Zhihu Threads · 示意线索', 'en-US': 'Zhihu Threads · illustrative clues' },
    sourceHref: { 'zh-CN': '/projects/zhihu-threads', 'en-US': '/en/projects/zhihu-threads' },
    sourceLabel: { 'zh-CN': '打开 Zhihu Threads 项目说明', 'en-US': 'Open the Zhihu Threads project notes' }
  }
}

export type EmergenceVote = 'agree' | 'disagree' | 'missing'

export interface EmergenceClaim {
  id: string
  text: Localized
  evidence: Localized
}

export const emergenceClaims: EmergenceClaim[] = [
  {
    id: 'claim-evidence',
    text: {
      'zh-CN': '出现分歧时，每个 Agent 的原始证据应单独保留，而不是合并成一份摘要。',
      'en-US': 'When agents disagree, each agent’s original evidence should stay separate instead of merging into one summary.'
    },
    evidence: {
      'zh-CN': '依据：Emergence 记录讨论、证据链与投票的可查看流程（项目仓库说明）。',
      'en-US': 'Basis: Emergence records discussion, evidence chains, and votes as an inspectable flow (repository notes).'
    }
  },
  {
    id: 'claim-vote',
    text: {
      'zh-CN': '投票结果需要能追溯到具体主张和证据，而不只是最终票数。',
      'en-US': 'A vote should trace back to a specific claim and its evidence, not just a final count.'
    },
    evidence: {
      'zh-CN': '依据：实验问题写明“保留各自的证据与最终决策记录”。',
      'en-US': 'Basis: the lab question asks how to preserve evidence and the final decision.'
    }
  },
  {
    id: 'claim-gap',
    text: {
      'zh-CN': '目前没有公开记录能证明这套流程在真实多人团队里长期稳定运行。',
      'en-US': 'There is no public record yet proving this flow stays stable in long-running real teams.'
    },
    evidence: {
      'zh-CN': '缺口：仓库与实验页只描述已实现流程，未提供长期团队实测数据。',
      'en-US': 'Gap: the repository and lab page describe the implemented flow but publish no long-term team study.'
    }
  }
]

export interface EmergenceState {
  votes: Record<string, EmergenceVote>
}

export const createEmergenceState = (): EmergenceState => ({ votes: {} })

export const voteEmergence = (
  state: EmergenceState,
  claimId: string,
  vote: EmergenceVote
): EmergenceState => {
  if (!emergenceClaims.some((claim) => claim.id === claimId)) return state
  const next = { ...state.votes }
  if (next[claimId] === vote) delete next[claimId]
  else next[claimId] = vote
  return { votes: next }
}

export interface EmergenceSummary {
  total: number
  agree: number
  disagree: number
  missing: number
}

export const summarizeEmergence = (state: EmergenceState): EmergenceSummary => {
  const values = Object.values(state.votes)
  return {
    total: values.length,
    agree: values.filter((v) => v === 'agree').length,
    disagree: values.filter((v) => v === 'disagree').length,
    missing: values.filter((v) => v === 'missing').length
  }
}

export interface GlassboxStep {
  id: string
  title: Localized
  evidence: Localized
  gap: Localized
}

export const glassboxSteps: GlassboxStep[] = [
  {
    id: 'intent',
    title: { 'zh-CN': '意图与范围', 'en-US': 'Intent and scope' },
    evidence: {
      'zh-CN': '保留：任务原文、允许修改的路径与明确的非目标。',
      'en-US': 'Kept: the original task, allowed paths, and explicit non-goals.'
    },
    gap: {
      'zh-CN': '缺口：口头补充如果没写回记录，就只剩在会话摘要里。',
      'en-US': 'Gap: spoken clarifications that never return to the record live only in the session summary.'
    }
  },
  {
    id: 'boundary',
    title: { 'zh-CN': '权限与工具边界', 'en-US': 'Permissions and tool boundary' },
    evidence: {
      'zh-CN': '保留：可调用的工具、写权限范围与需要确认的动作。',
      'en-US': 'Kept: callable tools, write scope, and actions that need confirmation.'
    },
    gap: {
      'zh-CN': '缺口：环境临时变更不一定进入同一条记录。',
      'en-US': 'Gap: temporary environment changes do not always enter the same record.'
    }
  },
  {
    id: 'run',
    title: { 'zh-CN': '执行轨迹', 'en-US': 'Execution trace' },
    evidence: {
      'zh-CN': '保留：命令、文件改动与失败后的恢复步骤。',
      'en-US': 'Kept: commands, file changes, and recovery steps after failures.'
    },
    gap: {
      'zh-CN': '缺口：压缩上下文后，早期原始输出可能只留下摘要。',
      'en-US': 'Gap: after context compaction, early raw output may survive only as a summary.'
    }
  },
  {
    id: 'review',
    title: { 'zh-CN': '独立审查证据', 'en-US': 'Independent review evidence' },
    evidence: {
      'zh-CN': '保留：审查器读取的原始证据与每条判断对应的版本。',
      'en-US': 'Kept: the raw evidence the reviewer reads and the version each finding targets.'
    },
    gap: {
      'zh-CN': '缺口：审查若只看生成摘要，就会漏掉被压缩的证据。',
      'en-US': 'Gap: a reviewer reading only the generation summary misses compacted evidence.'
    }
  },
  {
    id: 'result',
    title: { 'zh-CN': '结果与未证明部分', 'en-US': 'Result and what is unproven' },
    evidence: {
      'zh-CN': '保留：可复核的产物、测试输出与已知限制。',
      'en-US': 'Kept: inspectable artifacts, test output, and known limits.'
    },
    gap: {
      'zh-CN': '缺口：本页时间轴是依据公开作品说明整理的教学重构，不是运行日志。',
      'en-US': 'Gap: this timeline is a teaching reconstruction from public project notes, not a run log.'
    }
  }
]

export interface GlassboxState {
  index: number
}

export const createGlassboxState = (): GlassboxState => ({ index: 0 })

export const stepGlassbox = (state: GlassboxState, delta: number): GlassboxState => ({
  index: Math.min(glassboxSteps.length - 1, Math.max(0, state.index + delta))
})

export const selectGlassboxStep = (index: number): GlassboxState => ({
  index: Math.min(glassboxSteps.length - 1, Math.max(0, Math.trunc(index)))
})

export type CompanyStage = 'empty' | 'draft' | 'reviewed' | 'revised'

export interface CompanyState {
  stage: CompanyStage
  version: number
  log: string[]
}

export const createCompanyState = (): CompanyState => ({ stage: 'empty', version: 0, log: [] })

export const companyDraft: Localized = {
  'zh-CN': '草稿 v1：把“整理本周构建记录”交给探索 Agent，先列出来源与待办，再生成摘要。',
  'en-US': 'Draft v1: give “organize this week’s build notes” to an exploratory agent, list sources and todos first, then write the summary.'
}

export const companyRevision: Localized = {
  'zh-CN': '修订 v2：先固定来源清单与未知项，再生成摘要；每条摘要必须能指回原始条目。',
  'en-US': 'Revision v2: lock the source list and unknowns first, then write the summary; every line must point back to a source item.'
}

export const companyFindings: Localized[] = [
  {
    'zh-CN': '审查发现 1：草稿没有区分“来源已确认”和“仍在推测”。',
    'en-US': 'Review finding 1: the draft does not separate confirmed sources from guesses.'
  },
  {
    'zh-CN': '审查发现 2：摘要步骤排在了来源清单之前，无法逐条回指。',
    'en-US': 'Review finding 2: summarising comes before the source list, so lines cannot trace back.'
  }
]

export type CompanyAction = 'generate' | 'review' | 'revise'

export const companyNextAction = (stage: CompanyStage): CompanyAction | null => {
  if (stage === 'empty') return 'generate'
  if (stage === 'draft') return 'review'
  if (stage === 'reviewed') return 'revise'
  return null
}

export const applyCompanyAction = (state: CompanyState, action: CompanyAction): CompanyState => {
  if (companyNextAction(state.stage) !== action) return state
  if (action === 'generate') {
    return { stage: 'draft', version: 1, log: [...state.log, 'generate → draft v1'] }
  }
  if (action === 'review') {
    return { stage: 'reviewed', version: 1, log: [...state.log, 'review → 2 findings'] }
  }
  return { stage: 'revised', version: 2, log: [...state.log, 'revise → revision v2'] }
}

export interface TarotCard {
  id: string
  name: Localized
  meaning: Localized
  glyph: 'plum' | 'crane' | 'clock' | 'ferry' | 'book' | 'lamp'
}

export const tarotDeck: TarotCard[] = [
  {
    id: 'plum',
    name: { 'zh-CN': '墨梅', 'en-US': 'Ink Plum' },
    meaning: { 'zh-CN': '慢一点生长，仍然会开花。', 'en-US': 'Slow growth still blooms.' },
    glyph: 'plum'
  },
  {
    id: 'crane',
    name: { 'zh-CN': '纸鹤', 'en-US': 'Paper Crane' },
    meaning: { 'zh-CN': '折过的纸，也能飞一段。', 'en-US': 'Folded paper can still fly a while.' },
    glyph: 'crane'
  },
  {
    id: 'clock',
    name: { 'zh-CN': '旧钟', 'en-US': 'Old Clock' },
    meaning: { 'zh-CN': '先把二十五分钟交给一件事。', 'en-US': 'Give twenty-five minutes to one thing first.' },
    glyph: 'clock'
  },
  {
    id: 'ferry',
    name: { 'zh-CN': '渡轮', 'en-US': 'Ferry' },
    meaning: { 'zh-CN': '还没抵达，也可以先画下来。', 'en-US': 'Not arriving yet does not stop the drawing.' },
    glyph: 'ferry'
  },
  {
    id: 'book',
    name: { 'zh-CN': '书页', 'en-US': 'Book Page' },
    meaning: { 'zh-CN': '读到一半的页，留着下次。', 'en-US': 'A half-read page can wait for next time.' },
    glyph: 'book'
  },
  {
    id: 'lamp',
    name: { 'zh-CN': '窗灯', 'en-US': 'Window Lamp' },
    meaning: { 'zh-CN': '夜里留一盏灯给回来的人。', 'en-US': 'Leave one lamp on for whoever returns.' },
    glyph: 'lamp'
  }
]

export interface TarotState {
  order: string[]
  drawn: number
  flipped: boolean[]
  seed: number
  simplified: boolean
}

export const createTarotState = (): TarotState => ({
  order: tarotDeck.map((card) => card.id),
  drawn: 0,
  flipped: tarotDeck.map(() => false),
  seed: 472,
  simplified: false
})

const nextSeed = (seed: number): number => (seed * 16807) % 2147483647

export const shuffleTarot = (state: TarotState, seed: number = state.seed + 17): TarotState => {
  const order = [...state.order]
  let current = Math.abs(Math.trunc(seed)) % 2147483647 || 1
  for (let i = order.length - 1; i > 0; i--) {
    current = nextSeed(current)
    const j = current % (i + 1)
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return {
    ...state,
    order,
    drawn: 0,
    flipped: order.map(() => false),
    seed: current
  }
}

export const drawTarot = (state: TarotState): TarotState => {
  if (state.drawn >= state.order.length) return state
  const flipped = [...state.flipped]
  flipped[state.drawn] = true
  return { ...state, drawn: state.drawn + 1, flipped }
}

export const flipTarot = (state: TarotState, index: number): TarotState => {
  if (index < 0 || index >= state.drawn) return state
  const flipped = [...state.flipped]
  flipped[index] = !flipped[index]
  return { ...state, flipped }
}

export const setTarotSimplified = (state: TarotState, simplified: boolean): TarotState => ({
  ...state,
  simplified
})

export const tarotCardAt = (state: TarotState, index: number): TarotCard | null => {
  const id = state.order[index]
  return tarotDeck.find((card) => card.id === id) ?? null
}

export interface ZhihuClue {
  id: string
  text: Localized
}

export const zhihuClues: ZhihuClue[] = [
  {
    id: 'question',
    text: {
      'zh-CN': '先明确学习意图，再检索候选摘录。',
      'en-US': 'Set the learning intent before retrieving candidate excerpts.'
    }
  },
  {
    id: 'retrieve',
    text: {
      'zh-CN': '每条候选保留来源类型和链接，不当作完整正文。',
      'en-US': 'Keep source type and link for each candidate; never treat it as a full article.'
    }
  },
  {
    id: 'select',
    text: {
      'zh-CN': '用户决定勾选哪些摘录，AI 不替用户改来源。',
      'en-US': 'The user ticks excerpts; AI never changes the evidence boundary.'
    }
  },
  {
    id: 'followup',
    text: {
      'zh-CN': '按选中的摘录生成学习节点、追问与自测题。',
      'en-US': 'Build learning nodes, questions, and self-tests from the selected excerpts.'
    }
  },
  {
    id: 'gap',
    text: {
      'zh-CN': '证据不足时明确写缺口，不补造正文。',
      'en-US': 'State gaps when evidence is thin instead of inventing article text.'
    }
  }
]

export const zhihuCorrectOrder = zhihuClues.map((clue) => clue.id)

export interface ZhihuState {
  placed: string[]
}

export const createZhihuState = (): ZhihuState => ({ placed: [] })

export const placeZhihuClue = (state: ZhihuState, clueId: string): ZhihuState => {
  if (!zhihuClues.some((clue) => clue.id === clueId)) return state
  if (state.placed.includes(clueId)) return state
  return { placed: [...state.placed, clueId] }
}

export const removeZhihuClue = (state: ZhihuState, clueId: string): ZhihuState => ({
  placed: state.placed.filter((id) => id !== clueId)
})

export const isZhihuSolved = (state: ZhihuState): boolean =>
  state.placed.length === zhihuCorrectOrder.length &&
  state.placed.every((id, index) => id === zhihuCorrectOrder[index])
