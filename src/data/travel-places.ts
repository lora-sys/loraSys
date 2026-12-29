import type { SiteLocale } from '@/i18n/site'

export interface TravelPlace {
  id: 'xian' | 'kagoshima'
  name: Record<SiteLocale, string>
  label: Record<SiteLocale, string>
  coordinates: [number, number]
  zoom: number
  copy: Record<SiteLocale, string>
}

export const travelPlaces: TravelPlace[] = [
  {
    id: 'xian',
    name: { 'zh-CN': '西安', 'en-US': 'Xi’an' },
    label: { 'zh-CN': '现在生活的地方', 'en-US': 'Home base' },
    coordinates: [34.3416, 108.9398],
    zoom: 11,
    copy: {
      'zh-CN': '城墙、清晨的面食，以及一个可以安静搭建的地方。大多数工作和生活从这里开始。',
      'en-US':
        'City walls, morning noodles, and a quiet place to build. This is where most of the work begins.'
    }
  },
  {
    id: 'kagoshima',
    name: { 'zh-CN': '鹿儿岛', 'en-US': 'Kagoshima' },
    label: { 'zh-CN': '想去看看的地方', 'en-US': 'Next journey' },
    coordinates: [31.5966, 130.5571],
    zoom: 11,
    copy: {
      'zh-CN': '海湾、火山和更慢的生活节奏。未来想去樱岛走一走。',
      'en-US': 'A bay, a volcano, and a slower rhythm. A future trip to Sakurajima is on the map.'
    }
  }
]

export const placesFor = (locale: SiteLocale) =>
  travelPlaces.map((place) => ({
    ...place,
    name: place.name[locale],
    label: place.label[locale],
    copy: place.copy[locale],
    landmark: place.id === 'xian' ? '雁塔' : '鳥居'
  }))

export const formatCoordinates = ([lat, lng]: [number, number]) =>
  `${lat.toFixed(4)}° N · ${lng.toFixed(4)}° E`
