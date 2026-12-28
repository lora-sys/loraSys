import { evalCases, gameWorks } from '../../data/games'
import type { EvalCase, EvalModelVersion, GameLocale, GameWork } from '../../data/games'

export interface PlayerTarget {
  id: string
  src: string
  title: string
  subtitle: string
}

export interface PlayerCatalog {
  [targetId: string]: PlayerTarget
}

export const workTargetId = (workId: string): string => `work:${workId}`
export const evalTargetId = (caseId: string, modelId: string): string =>
  `eval:${caseId}:${modelId}`

export const runtimeSrc = (runtimePath: string, base = ''): string => {
  const cleanBase = base.replace(/\/+$/, '')
  const cleanPath = runtimePath.startsWith('/') ? runtimePath : `/${runtimePath}`
  return `${cleanBase}${cleanPath}`
}

export const publicAsset = (assetPath: string, base = ''): string =>
  runtimeSrc(assetPath, base)

export const getGameWork = (workId: string): GameWork | undefined =>
  gameWorks.find((work) => work.id === workId)

export const getEvalCase = (caseId: string): EvalCase | undefined =>
  evalCases.find((item) => item.id === caseId)

export const findEvalModel = (
  caseId: string,
  modelId: string
): { item: EvalCase; model: EvalModelVersion } | undefined => {
  const item = getEvalCase(caseId)
  const model = item?.models.find((entry) => entry.id === modelId)
  return item && model ? { item, model } : undefined
}

export const hasModelChoice = (item: EvalCase): boolean => item.models.length > 1

export const modelTabs = (item: EvalCase): EvalModelVersion[] =>
  hasModelChoice(item) ? item.models : []

export const defaultModel = (item: EvalCase): EvalModelVersion => item.models[0]

export const promptForCase = (caseId: string): string[] | undefined =>
  getEvalCase(caseId)?.promptParagraphs

export const formatPrompt = (paragraphs: string[]): string => paragraphs.join('\n\n')

export const workPlayerTarget = (
  work: GameWork,
  base: string,
  locale: GameLocale
): PlayerTarget => ({
  id: workTargetId(work.id),
  src: runtimeSrc(work.runtimePath, base),
  title: work.title,
  subtitle: locale === 'en-US' ? 'Author work' : '作者作品'
})

export const evalCaseTitle = (item: EvalCase, locale: GameLocale): string =>
  locale === 'en-US' ? item.titleEn : item.title

export const evalPlayerTarget = (
  item: EvalCase,
  model: EvalModelVersion,
  base: string,
  locale: GameLocale
): PlayerTarget => ({
  id: evalTargetId(item.id, model.id),
  src: runtimeSrc(model.runtimePath, base),
  title: `${evalCaseTitle(item, locale)} · ${model.name}`,
  subtitle:
    item.kind === 'site'
      ? locale === 'en-US'
        ? 'Website evaluation build'
        : '网站评测版本'
      : locale === 'en-US'
        ? 'Model evaluation build'
        : '模型评测版本'
})

export const buildPlayerCatalog = (
  base: string,
  locale: GameLocale,
  options: { includeWorks?: boolean; includeEvals?: boolean } = {}
): PlayerCatalog => {
  const catalog: PlayerCatalog = {}
  if (options.includeWorks !== false) {
    for (const work of gameWorks) {
      const target = workPlayerTarget(work, base, locale)
      catalog[target.id] = target
    }
  }
  if (options.includeEvals !== false) {
    for (const item of evalCases) {
      for (const model of item.models) {
        const target = evalPlayerTarget(item, model, base, locale)
        catalog[target.id] = target
      }
    }
  }
  return catalog
}
