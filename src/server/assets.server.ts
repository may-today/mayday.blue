// Server-only: public files in the CloudBase `assets` bucket shared with the
// mini program (song list, album catalogue, fonts). The gateway refuses
// cross-origin browser requests, so the site reads them through its server.
import { listAlbums, searchSongs } from '../domain/song.ts'
import type {
  Album,
  AlbumDefinition,
  Song,
  SongSearchResult,
  SongSummary,
} from '../domain/song.ts'

const ENV_ID = process.env.CLOUDBASE_ENV_ID ?? 'maytoday-tcb-d7gf65eef0aeea220'
export const assetUrl = (path: string): string =>
  `https://${ENV_ID}.api.tcloudbasegateway.com/v1/storages/object/public/assets/${path}`

/** The bucket changes a few times a year; a worker instance refetches after this. */
const CACHE_MS = 10 * 60 * 1000

interface Catalogue {
  songs: Song[]
  bySlug: Map<string, Song>
  albums: Album[]
  loadedAt: number
}

let cached: Promise<Catalogue> | undefined
let cachedAt = 0

const fetchJson = async (path: string): Promise<unknown> => {
  const response = await fetch(assetUrl(path))
  if (!response.ok) {
    throw new Error(`读取 ${path} 失败（HTTP ${response.status}）`)
  }
  return response.json()
}

const loadCatalogue = async (): Promise<Catalogue> => {
  const [songs, albumFile] = await Promise.all([
    fetchJson('dataset/mayday.json') as Promise<Song[]>,
    fetchJson('dataset/mayday-albums.json') as Promise<{ albums: AlbumDefinition[] }>,
  ])
  if (!Array.isArray(songs) || !Array.isArray(albumFile.albums)) {
    throw new Error('歌单格式不正确')
  }
  const summaries = songs.map(({ detail: _detail, ...song }) => song)
  return {
    albums: listAlbums(summaries, albumFile.albums),
    bySlug: new Map(songs.map((song) => [song.slug, song])),
    loadedAt: Date.now(),
    songs,
  }
}

const getCatalogue = (): Promise<Catalogue> => {
  if (!cached || Date.now() - cachedAt > CACHE_MS) {
    cachedAt = Date.now()
    const next = loadCatalogue()
    // A failed refresh is retried on the next request instead of being cached.
    next.catch(() => {
      if (cached === next) {
        cached = undefined
      }
    })
    cached = next
  }
  return cached
}

export const readAlbums = async (): Promise<Album[]> => (await getCatalogue()).albums

export const readSongIndex = async (): Promise<SongSummary[]> =>
  (await getCatalogue()).songs.map(({ detail: _detail, ...song }) => song)

export const readSong = async (slug: string): Promise<Song | undefined> =>
  (await getCatalogue()).bySlug.get(slug)

export const readSongSearch = async (query: string): Promise<SongSearchResult> =>
  searchSongs(query, (await getCatalogue()).songs)
