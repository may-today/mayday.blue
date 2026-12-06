// Song data from the CloudBase `assets` bucket and the lyric helpers built on
// it. Adapted from mayday.blue-mp src/songs/song-data.ts, lyrics.ts and
// song-library.ts.

export interface LyricLine {
  /** Seconds from the start of the song. */
  time: number
  text: string
  isHighlight: boolean
  toneText?: string
  toneText2?: string
}

export interface SongMeta {
  year?: number
  album?: string
  lyricist?: string
  composer?: string
  banlam?: boolean
  /** Seconds. */
  length?: number
}

export interface Song {
  title: string
  slug: string
  index: string
  meta: SongMeta
  detail: LyricLine[]
}

/** A song without its lyrics, for lists. */
export type SongSummary = Omit<Song, 'detail'>

export interface AlbumDefinition {
  id: string
  title: string
  releaseDate: string
  tracks: string[]
}

export interface Album {
  id: string
  title: string
  releaseDate?: string
  songs: SongSummary[]
}

export const SINGLES_ALBUM_ID = 'singles'

/** Album order and track order come from the album catalogue; the rest are singles. */
export const listAlbums = (
  songs: readonly SongSummary[],
  definitions: readonly AlbumDefinition[]
): Album[] => {
  const bySlug = new Map(songs.map((song) => [song.slug, song]))
  const assigned = new Set<string>()
  const albums: Album[] = definitions.map(({ id, title, releaseDate, tracks }) => {
    const albumSongs: SongSummary[] = []
    for (const slug of tracks) {
      const song = bySlug.get(slug)
      if (song && !assigned.has(slug)) {
        albumSongs.push(song)
        assigned.add(slug)
      }
    }
    return { id, releaseDate, songs: albumSongs, title }
  })
  albums.push({
    id: SINGLES_ALBUM_ID,
    songs: songs.filter((song) => !assigned.has(song.slug)),
    title: '其他单曲',
  })
  return albums.filter((album) => album.songs.length > 0)
}

export interface SongGroup {
  id: string
  label: string
  songs: SongSummary[]
}

const HASH_INDEX = '#'

/** Songs under their A–Z initial, with "#" (titles starting with a digit) first. */
export const groupByIndex = (songs: readonly SongSummary[]): SongGroup[] => {
  const groups = new Map<string, SongSummary[]>()
  for (const song of songs) {
    const group = groups.get(song.index) ?? []
    group.push(song)
    groups.set(song.index, group)
  }
  return [...groups]
    .toSorted(([left], [right]) => {
      if (left === HASH_INDEX || right === HASH_INDEX) {
        return Number(right === HASH_INDEX) - Number(left === HASH_INDEX)
      }
      return left.localeCompare(right)
    })
    .map(([index, groupSongs]) => ({ id: `index-${index}`, label: index, songs: groupSongs }))
}

export type YearOrder = 'newest' | 'oldest'

/** Songs under their release year; songs without one come last. */
export const groupByYear = (songs: readonly SongSummary[], order: YearOrder): SongGroup[] => {
  const groups = new Map<number | undefined, SongSummary[]>()
  for (const song of songs) {
    const group = groups.get(song.meta.year) ?? []
    group.push(song)
    groups.set(song.meta.year, group)
  }
  const direction = order === 'newest' ? -1 : 1
  return [...groups]
    .toSorted(([left], [right]) => {
      if (left === undefined || right === undefined) {
        return Number(left === undefined) - Number(right === undefined)
      }
      return (left - right) * direction
    })
    .map(([year, groupSongs]) => ({
      id: year === undefined ? 'year-unknown' : `year-${year}`,
      label: year === undefined ? '年份未知' : String(year),
      songs: groupSongs,
    }))
}

/** 0 shows the original text, 1 and 2 the first and second transliteration. */
export type ToneIndex = 0 | 1 | 2

export const getToneOptions = (lines: readonly LyricLine[]): ToneIndex[] => {
  if (!lines.some((line) => line.toneText)) {
    return [0]
  }
  if (!lines.some((line) => line.toneText2)) {
    return [0, 1]
  }
  return [0, 1, 2]
}

export const getLineText = (line: LyricLine, tone: ToneIndex): string => {
  if (tone === 1) {
    return line.toneText ?? line.text
  }
  if (tone === 2) {
    return line.toneText2 ?? line.text
  }
  return line.text
}

/** Plain-text lyrics for the clipboard. */
export const getLyricText = (lines: readonly LyricLine[], tone: ToneIndex): string =>
  lines
    .map((line) => {
      const toned = tone > 0 ? getLineText(line, tone) : line.text
      return toned === line.text ? line.text : `${line.text}\n${toned}`
    })
    .join('\n')
    .trim()

/** A run of consecutive lines that are all chorus or all verse. */
export interface LyricBlock {
  chorus: boolean
  lines: LyricLine[]
}

export const groupLyricBlocks = (lines: readonly LyricLine[]): LyricBlock[] => {
  const blocks: LyricBlock[] = []
  for (const line of lines) {
    const last = blocks.at(-1)
    if (last && last.chorus === line.isHighlight) {
      last.lines.push(line)
    } else {
      blocks.push({ chorus: line.isHighlight, lines: [line] })
    }
  }
  return blocks
}

const SECONDS_PER_MINUTE = 60

/** `m:ss` from seconds; empty when unknown. */
export const formatSongLength = (seconds: number | undefined): string => {
  if (seconds === undefined) {
    return ''
  }
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE)
  return `${minutes}:${String(Math.round(seconds % SECONDS_PER_MINUTE)).padStart(2, '0')}`
}

export interface LyricMatch {
  slug: string
  title: string
  line: string
}

export interface SongSearchResult {
  titles: SongSummary[]
  lyrics: LyricMatch[]
}

const WHITESPACE = /\s+/gu
const normalize = (value: string): string =>
  value.replaceAll(WHITESPACE, '').toLowerCase()

/** Title matches first; a song appears once, in its best group. */
export const searchSongs = (
  query: string,
  songs: readonly Song[],
  lyricLimit = 40
): SongSearchResult => {
  const needle = normalize(query)
  const result: SongSearchResult = { lyrics: [], titles: [] }
  if (!needle) {
    return result
  }
  for (const { detail, ...song } of songs) {
    if (normalize(song.title).includes(needle) || song.slug.includes(needle)) {
      result.titles.push(song)
      continue
    }
    if (result.lyrics.length >= lyricLimit) {
      continue
    }
    const line = detail.find((item) => normalize(item.text).includes(needle))
    if (line) {
      result.lyrics.push({ line: line.text, slug: song.slug, title: song.title })
    }
  }
  return result
}
