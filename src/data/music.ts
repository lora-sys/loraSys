export interface MusicTrack {
  name: string
  artist: string
  release: string
  embedHref: string
  sourceHref: string
  description: [string, string]
  image?: string
  explicit?: boolean
}

export type SerializedMusicTrack = Omit<MusicTrack, 'description'> & { description: string }

export const lateNightTrack: MusicTrack = {
  name: 'Alone Again',
  artist: 'The Weeknd',
  release: 'After Hours · 2020',
  embedHref:
    'https://open.spotify.com/embed/track/6b5P51m8xx2XA6U7sdNZ5E?utm_source=generator&theme=0',
  sourceHref: 'https://open.spotify.com/track/6b5P51m8xx2XA6U7sdNZ5E',
  description: ['深夜写代码时的一张单曲。', 'A late-night track for writing code.'],
  explicit: true
}
