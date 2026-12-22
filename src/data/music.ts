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
    'https://open.spotify.com/embed/track/6vuEG9sZtC4W2zT64f7zLF?utm_source=generator&theme=1',
  sourceHref: 'https://open.spotify.com/track/6vuEG9sZtC4W2zT64f7zLF',
  description: ['深夜写代码时的一张单曲。', 'A late-night track for writing code.'],
  explicit: true
}
