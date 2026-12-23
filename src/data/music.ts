export interface MusicTrack {
  name: string
  artist: string
  release: string
  embedHref: string
  sourceHref: string
  description: [string, string]
  image?: string
}

export type SerializedMusicTrack = Omit<MusicTrack, 'description'> & { description: string }

export const lateNightTrack: MusicTrack = {
  name: 'Alone Again (Naturally)',
  artist: "Gilbert O'Sullivan",
  release: 'Back to Front · 1972',
  embedHref:
    'https://open.spotify.com/embed/track/6vuEG9sZtC4W2zT64f7zLF?utm_source=generator&theme=1',
  sourceHref: 'https://open.spotify.com/track/6vuEG9sZtC4W2zT64f7zLF',
  description: ['深夜写代码时的一张单曲。', 'A late-night track for writing code.'],
  image: '/images/music/alone-again.webp'
}

export const oasisTrack: MusicTrack = {
  name: "Don't Look Back In Anger",
  artist: 'Oasis',
  release: "(What's the Story) Morning Glory? · 1995",
  embedHref:
    'https://open.spotify.com/embed/track/7ppPZa3TRUSGKaks9wH7VT?utm_source=generator&theme=1',
  sourceHref: 'https://open.spotify.com/track/7ppPZa3TRUSGKaks9wH7VT',
  description: ["九十年代的英伦摇滚，副歌里那句‘梦想会成真’。", 'A Britpop anthem whose chorus says your dreams will come true.'],
  image: '/images/music/dont-look-back-in-anger.webp'
}

export const cityHunterTrack: MusicTrack = {
  name: 'CITY HUNTER ～愛よ消えないで～',
  artist: 'Kahoru Kohiruimaki',
  release: 'City Hunter ～愛よ消えないで～ · 1987',
  embedHref:
    'https://open.spotify.com/embed/track/6Kj4O1orJlS9RGPbDYPET5?utm_source=generator&theme=1',
  sourceHref: 'https://open.spotify.com/track/6Kj4O1orJlS9RGPbDYPET5',
  description: ['《城市猎人》初代片头曲，八十年代 City Pop 的夜行节拍。', 'The original City Hunter opening — a nocturnal City Pop groove from the eighties.'],
  image: '/images/music/city-hunter.webp'
}

export const musicTracks: MusicTrack[] = [lateNightTrack, oasisTrack, cityHunterTrack]
