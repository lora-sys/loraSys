import { withBasePath, type SiteLocale } from '@/i18n/site'

export const musicTracks = [
  {
    id: '6vuEG9sZtC4W2zT64f7zLF',
    name: 'Alone Again (Naturally)',
    artist: "Gilbert O'Sullivan",
    image: '/images/music/alone-again.webp'
  },
  {
    id: '7ppPZa3TRUSGKaks9wH7VT',
    name: "Don't Look Back In Anger",
    artist: 'Oasis',
    image: '/images/music/dont-look-back-in-anger.webp'
  },
  {
    id: '6Kj4O1orJlS9RGPbDYPET5',
    name: 'CITY HUNTER ～愛よ消えないで～',
    artist: 'Kahoru Kohiruimaki',
    image: '/images/music/city-hunter.webp'
  }
].map(({ id, name, artist, image }) => ({
  name,
  artist,
  image: withBasePath(image),
  uri: `spotify:track:${id}`,
  sourceHref: `https://open.spotify.com/track/${id}`
}))

export function musicLabels(locale: SiteLocale) {
  const en = locale === 'en-US'
  return {
    title: en ? 'Music' : '音乐',
    expand: en ? 'Expand player' : '展开播放器',
    collapse: en ? 'Collapse player' : '收起播放器',
    hitPlay: en ? 'Play turntable' : '播放唱机',
    hitPause: en ? 'Pause turntable' : '暂停唱机',
    togglePlay: en ? 'Play music' : '播放音乐',
    togglePause: en ? 'Pause music' : '暂停音乐',
    prev: en ? 'Previous record' : '上一张唱片',
    next: en ? 'Next record' : '下一张唱片',
    playing: en ? 'Now spinning' : '正在播放',
    paused: en ? 'Needle on rest' : '唱针已归位',
    unavailable: en ? 'Turntable preview' : '唱机静态预览',
    loading: en ? 'Loading 3D turntable…' : '正在载入 3D 唱机…',
    failed: en
      ? '3D turntable unavailable — showing the static poster.'
      : '3D 唱机加载失败，已显示静态海报。',
    preparing: en ? 'Preparing player…' : '正在准备播放器…',
    playerError: en ? 'Player unavailable' : '播放器不可用',
    open: en ? 'Open on Spotify' : '在 Spotify 打开'
  }
}
