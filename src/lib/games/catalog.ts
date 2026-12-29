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

export interface WorkView {
  id: string
  title: string
  summary: string
  desktop: string
  mobile: string
  screenshotAlt: string
  howToPlay: string[]
  keyboardControls: string[]
  touchControls: string[]
  startHint: string
  exitHint: string
  targetId: string
}

export interface EvalModelView {
  id: string
  name: string
  desktop: string
  mobile: string
  stage: string
  alt: string
  targetId: string
}

export interface EvalCaseView {
  id: string
  kind: EvalCase['kind']
  title: string
  summary: string
  promptParagraphs: string[]
  multiple: boolean
  defaultModel: EvalModelView
  models: EvalModelView[]
}

export interface EvalModelSlide {
  desktop: string
  mobile: string
  stage: string
  alt: string
  targetId: string
}

export interface WorkPage {
  works: WorkView[]
  catalog: PlayerCatalog
}

export interface EvalPage {
  cases: EvalCaseView[]
  catalog: PlayerCatalog
}

const workTargetId = (workId: string): string => `work:${workId}`
const evalTargetId = (caseId: string, modelId: string): string => `eval:${caseId}:${modelId}`

const runtimeSrc = (runtimePath: string, base: string): string => {
  const cleanBase = base.replace(/\/+$/, '')
  const cleanPath = runtimePath.startsWith('/') ? runtimePath : `/${runtimePath}`
  return `${cleanBase}${cleanPath}`
}

const evalCaseTitle = (item: EvalCase, locale: GameLocale): string =>
  locale === 'en-US' ? item.titleEn : item.title

const evalScreenshotAlt = (
  title: string,
  modelName: string,
  kind: EvalCase['kind'],
  locale: GameLocale
): string =>
  kind === 'site'
    ? locale === 'en-US'
      ? `${title} · ${modelName} page screenshot`
      : `${title} · ${modelName} 页面截图`
    : locale === 'en-US'
      ? `${title} · ${modelName} gameplay screenshot`
      : `${title} · ${modelName} 实机画面`

const workTarget = (work: GameWork, base: string, locale: GameLocale): PlayerTarget => ({
  id: workTargetId(work.id),
  src: runtimeSrc(work.runtimePath, base),
  title: locale === 'en-US' ? work.titleEn : work.title,
  subtitle: locale === 'en-US' ? 'Author work' : '作者作品'
})

const evalTarget = (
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

export const buildWorkPage = (
  base: string,
  locale: GameLocale,
  works: GameWork[] = gameWorks
): WorkPage => {
  const catalog: PlayerCatalog = {}
  const views = works.map((work) => {
    const target = workTarget(work, base, locale)
    catalog[target.id] = target
    return {
      id: work.id,
      title: target.title,
      summary: work.summary[locale],
      desktop: runtimeSrc(work.screenshots.desktop, base),
      mobile: runtimeSrc(work.screenshots.mobile, base),
      screenshotAlt: work.screenshotAlt[locale],
      howToPlay: work.howToPlay[locale],
      keyboardControls: work.keyboardControls[locale],
      touchControls: work.touchControls[locale],
      startHint: work.startHint[locale],
      exitHint: work.exitHint[locale],
      targetId: target.id
    }
  })
  return { works: views, catalog }
}

export const buildEvalPage = (
  base: string,
  locale: GameLocale,
  cases: EvalCase[] = evalCases
): EvalPage => {
  const catalog: PlayerCatalog = {}
  const views = cases.map((item) => {
    const title = evalCaseTitle(item, locale)
    const models = item.models.map((model) => {
      const target = evalTarget(item, model, base, locale)
      catalog[target.id] = target
      return {
        id: model.id,
        name: model.name,
        desktop: runtimeSrc(model.screenshots.desktop, base),
        mobile: runtimeSrc(model.screenshots.mobile, base),
        stage: model.shotStage[locale],
        alt: evalScreenshotAlt(title, model.name, item.kind, locale),
        targetId: target.id
      }
    })
    return {
      id: item.id,
      kind: item.kind,
      title,
      summary: item.summary[locale],
      promptParagraphs: item.promptParagraphs,
      multiple: models.length > 1,
      defaultModel: models[0],
      models
    }
  })
  return { cases: views, catalog }
}

export const indexEvalModelViews = (
  cases: EvalCaseView[]
): Record<string, Record<string, EvalModelSlide>> =>
  Object.fromEntries(
    cases.map((item) => [
      item.id,
      Object.fromEntries(
        item.models.map((model) => [
          model.id,
          {
            desktop: model.desktop,
            mobile: model.mobile,
            stage: model.stage,
            alt: model.alt,
            targetId: model.targetId
          }
        ])
      )
    ])
  )
