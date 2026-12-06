import { notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'

import type { Album, Song, SongSearchResult, SongSummary } from '../domain/song.ts'
import {
  readAlbums,
  readSong,
  readSongIndex,
  readSongSearch,
} from '../server/assets.server.ts'

const SLUG = /^[a-z0-9][a-z0-9-]{0,59}$/u
const MAX_QUERY = 40

export const listAlbums = createServerFn({ method: 'GET' }).handler(
  (): Promise<Album[]> => readAlbums()
)

export const listSongIndex = createServerFn({ method: 'GET' }).handler(
  (): Promise<SongSummary[]> => readSongIndex()
)

export const getSong = createServerFn({ method: 'GET' })
  .validator((slug: unknown) => {
    if (typeof slug !== 'string' || !SLUG.test(slug)) {
      throw new Error('无效的歌曲 ID')
    }
    return slug
  })
  .handler(async ({ data: slug }): Promise<Song> => {
    const song = await readSong(slug)
    if (!song) {
      throw notFound()
    }
    return song
  })

export const searchSongs = createServerFn({ method: 'GET' })
  .validator((query: unknown) => {
    if (typeof query !== 'string') {
      throw new Error('搜索词格式不对')
    }
    return query.trim().slice(0, MAX_QUERY)
  })
  .handler(({ data: query }): Promise<SongSearchResult> => readSongSearch(query))
