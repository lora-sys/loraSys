import { travelPlaces } from '../../data/travel-places'

export type XrayLocale = 'zh-CN' | 'en-US'

export interface XrayLayer {
  id: 'bg' | 'mid' | 'screen' | 'glow' | 'fg'
  file: string
  name: Record<XrayLocale, string>
  role: Record<XrayLocale, string>
}

export const xrayLayers: XrayLayer[] = [
  {
    id: 'bg',
    file: 'desktop-day-bg.webp',
    name: { 'zh-CN': '背景层', 'en-US': 'Background' },
    role: { 'zh-CN': '书架、软木板与窗户的工作室底图。', 'en-US': 'Studio backdrop: shelves, cork board, window.' }
  },
  {
    id: 'mid',
    file: 'desktop-day-mid.webp',
    name: { 'zh-CN': '中景层', 'en-US': 'Midground' },
    role: { 'zh-CN': '桌面与复古 CRT 机身，屏幕开口留给前景屏幕层。', 'en-US': 'Desk and retro CRT body; the opening is filled by the screen layer.' }
  },
  {
    id: 'screen',
    file: 'desktop-day-screen.webp',
    name: { 'zh-CN': 'CRT 屏幕层', 'en-US': 'CRT screen' },
    role: { 'zh-CN': '嵌在机身开口里的屏幕画面，和前景人物分离。', 'en-US': 'Screen content seated inside the CRT opening, separate from the characters.' }
  },
  {
    id: 'glow',
    file: 'desktop-day-glow.webp',
    name: { 'zh-CN': '辉光层', 'en-US': 'Glow' },
    role: { 'zh-CN': '屏幕与台灯的暖光叠加，随滚动减弱。', 'en-US': 'Warm screen and lamp glow that fades while scrolling in.' }
  },
  {
    id: 'fg',
    file: 'desktop-day-fg.webp',
    name: { 'zh-CN': '前景层', 'en-US': 'Foreground' },
    role: { 'zh-CN': 'Lora、Mochi 与桌沿前景，遮挡屏幕下沿。', 'en-US': 'Lora, Mochi, and the desk edge covering the screen bottom.' }
  }
]

export const xrayLayerBasePath = '/room/lab/'

export const clampSplit = (value: number): number =>
  Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0

export interface LayerTransform {
  x: number
  y: number
  rotate: number
}

/** Exploded-view offsets in percent/degrees for a 0..100 split value. */
export const layerTransform = (index: number, split: number, total: number = xrayLayers.length): LayerTransform => {
  const amount = clampSplit(split) / 100
  const center = (total - 1) / 2
  const offset = index - center
  return {
    x: Number((offset * amount * 13).toFixed(2)),
    y: Number((offset * amount * -5).toFixed(2)),
    rotate: Number((offset * amount * 1.4).toFixed(2))
  }
}

export const turntableGeometry = {
  discRadius: 0.45,
  discRest: { x: 0.28, y: 0.93, z: 0.54 },
  discSlideDistance: 0.8,
  armPivot: { x: 0.84, y: 0.9, z: 0.04 },
  armPostHeight: 0.17,
  armLength: 0.34,
  armLift: 0.045,
  restAngle: -1.86,
  playAngle: -2.48,
  restPoint: { x: 0.747, z: 0.351 }
} as const

export const tonearmAngleAt = (drop: number): number => {
  const t = Math.min(1, Math.max(0, Number.isFinite(drop) ? drop : 0))
  return (
    turntableGeometry.restAngle +
    t * (turntableGeometry.playAngle - turntableGeometry.restAngle)
  )
}

export const tonearmLiftAt = (drop: number): number => {
  const t = Math.min(1, Math.max(0, Number.isFinite(drop) ? drop : 0))
  return (1 - t) * turntableGeometry.armLift
}

/** Top-down needle tip in deck world coordinates (x right, z down). */
export const tonearmTip = (drop: number): { x: number; z: number } => {
  const angle = tonearmAngleAt(drop)
  const length = turntableGeometry.armLength
  return {
    x: turntableGeometry.armPivot.x + Math.cos(angle) * length,
    z: turntableGeometry.armPivot.z - Math.sin(angle) * length
  }
}

export interface XrayMarker {
  id: string
  name: Record<XrayLocale, string>
  label: Record<XrayLocale, string>
  coordinates: [number, number]
  zoom: number
  markerFile: string
  iconSize: [number, number]
  iconAnchor: [number, number]
}

export const xrayMarkers: XrayMarker[] = travelPlaces.map((place) => ({
  id: place.id,
  name: place.name,
  label: place.label,
  coordinates: place.coordinates,
  zoom: place.zoom,
  markerFile: `/icons/marker-${place.id}.svg`,
  iconSize: [48, 60],
  iconAnchor: [24, 60]
}))

export interface XrayToken {
  name: string
  label: Record<XrayLocale, string>
}

export const xrayTypeTokens: XrayToken[] = [
  { name: '--type-display', label: { 'zh-CN': '展示标题', 'en-US': 'Display title' } },
  { name: '--type-title', label: { 'zh-CN': '区块标题', 'en-US': 'Section title' } },
  { name: '--type-large', label: { 'zh-CN': '大号正文', 'en-US': 'Large body' } },
  { name: '--type-body', label: { 'zh-CN': '正文', 'en-US': 'Body' } },
  { name: '--type-meta', label: { 'zh-CN': '元信息', 'en-US': 'Meta' } },
  { name: '--width-reading', label: { 'zh-CN': '阅读宽度', 'en-US': 'Reading width' } },
  { name: '--width-regular', label: { 'zh-CN': '常规页宽', 'en-US': 'Regular page width' } },
  { name: '--width-article', label: { 'zh-CN': '文章宽度', 'en-US': 'Article width' } },
  { name: '--width-showcase', label: { 'zh-CN': '作品页宽', 'en-US': 'Showcase width' } },
  { name: '--space-4', label: { 'zh-CN': '基础间距', 'en-US': 'Base spacing' } },
  { name: '--radius-md', label: { 'zh-CN': '中圆角', 'en-US': 'Medium radius' } }
]

export const readCssTokens = (
  styles: Pick<CSSStyleDeclaration, 'getPropertyValue'>,
  names: string[]
): Record<string, string> => {
  const result: Record<string, string> = {}
  for (const name of names) {
    result[name] = styles.getPropertyValue(name).trim()
  }
  return result
}

export const readCssTokensFromDocument = (
  doc: Pick<Document, 'documentElement'>,
  win: Pick<Window, 'getComputedStyle'>,
  names: string[]
): Record<string, string> => readCssTokens(win.getComputedStyle(doc.documentElement), names)
