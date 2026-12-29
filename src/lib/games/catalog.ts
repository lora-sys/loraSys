import { evalCases, gameWorks, type EvalCase } from '../../data/games'
import { withBasePath, type SiteLocale } from '@/i18n/site'

export interface PlayerTarget {
  id: string
  src: string
  title: string
  subtitle: string
}

export interface PlayerCatalog {
  [targetId: string]: PlayerTarget
}

interface EvalModelSlide {
  desktop: string
  mobile: string
  stage: string
  alt: string
  targetId: string
}

export type ModelViewMap = Record<string, Record<string, EvalModelSlide>>
export type EvalCaseView = ReturnType<typeof buildEvalPage>['cases'][number]

const evalScreenshotAlt = (
  title: string,
  modelName: string,
  kind: EvalCase['kind'],
  locale: SiteLocale
): string =>
  kind === 'site'
    ? locale === 'en-US'
      ? `${title} · ${modelName} page screenshot`
      : `${title} · ${modelName} 页面截图`
    : locale === 'en-US'
      ? `${title} · ${modelName} gameplay screenshot`
      : `${title} · ${modelName} 实机画面`

export function buildWorkPage(locale: SiteLocale) {
  const catalog: PlayerCatalog = {}
  const works = gameWorks.map((work) => {
    const targetId = `work:${work.id}`
    const title = locale === 'en-US' ? work.titleEn : work.title
    catalog[targetId] = {
      id: targetId,
      src: withBasePath(work.runtimePath),
      title,
      subtitle: locale === 'en-US' ? 'Author work' : '作者作品'
    }
    return {
      id: work.id,
      title,
      summary: work.summary[locale],
      desktop: withBasePath(work.screenshots.desktop),
      mobile: withBasePath(work.screenshots.mobile),
      screenshotAlt: work.screenshotAlt[locale],
      howToPlay: work.howToPlay[locale],
      keyboardControls: work.keyboardControls[locale],
      touchControls: work.touchControls[locale],
      startHint: work.startHint[locale],
      exitHint: work.exitHint[locale],
      targetId
    }
  })
  return { works, catalog }
}

export function buildEvalPage(locale: SiteLocale) {
  const catalog: PlayerCatalog = {}
  const modelViews: ModelViewMap = {}
  const en = locale === 'en-US'
  const cases = evalCases.map((item) => {
    const title = en ? item.titleEn : item.title
    const subtitle = item.kind === 'site'
      ? (en ? 'Website evaluation build' : '网站评测版本')
      : (en ? 'Model evaluation build' : '模型评测版本')
    modelViews[item.id] = {}
    const models = item.models.map((model) => {
      const targetId = `eval:${item.id}:${model.id}`
      catalog[targetId] = {
        id: targetId,
        src: withBasePath(model.runtimePath),
        title: `${title} · ${model.name}`,
        subtitle
      }
      const slide = {
        desktop: withBasePath(model.screenshots.desktop),
        mobile: withBasePath(model.screenshots.mobile),
        stage: model.shotStage[locale],
        alt: evalScreenshotAlt(title, model.name, item.kind, locale),
        targetId
      }
      modelViews[item.id][model.id] = slide
      return { id: model.id, name: model.name, ...slide }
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
  return { cases, catalog, modelViews }
}
