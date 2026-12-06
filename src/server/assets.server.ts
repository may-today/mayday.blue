// Server-only: public files in the CloudBase `assets` bucket shared with the
// mini program (song list, album catalogue, fonts). The gateway refuses
// cross-origin browser requests, so the site reads them through its server.
import { waitUntil } from 'cloudflare:workers'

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

/** The bucket changes a few times a year; memory and edge copies refresh after this. */
const CACHE_MS = 10 * 60 * 1000

interface Catalogue {
  songs: Song[]
  bySlug: Map<string, Song>
  albums: Album[]
  loadedAt: number
}

let cached: Promise<Catalogue> | undefined
let cachedAt = 0

/*
 * The gateway takes seconds to answer from outside mainland China, and each
 * worker instance starts with an empty memory cache, so the files also go in
 * the data center's edge cache. A copy older than CACHE_MS is still served
 * while it is refreshed in the background. Workers on *.workers.dev have no
 * edge cache; there every new instance reads the gateway again.
 */
const EDGE_CACHE = 'assets'
const EDGE_KEEP_S = 7 * 24 * 60 * 60
const FETCHED_AT = 'x-fetched-at'

const fetchFromGateway = async (path: string, cache: Cache): Promise<Response> => {
  const response = await fetch(assetUrl(path))
  if (!response.ok) {
    throw new Error(`读取 ${path} 失败（HTTP ${response.status}）`)
  }
  const copy = new Response(await response.arrayBuffer(), {
    headers: {
      'cache-control': `public, max-age=${EDGE_KEEP_S}`,
      'content-type': 'application/json',
      [FETCHED_AT]: String(Date.now()),
    },
  })
  await cache.put(assetUrl(path), copy.clone())
  return copy
}

const fetchJson = async (path: string): Promise<unknown> => {
  const cache = await caches.open(EDGE_CACHE)
  const hit = await cache.match(assetUrl(path))
  if (!hit) {
    return (await fetchFromGateway(path, cache)).json()
  }
  if (Date.now() - Number(hit.headers.get(FETCHED_AT)) > CACHE_MS) {
    // A failed refresh keeps the cached copy until the next try.
    waitUntil(fetchFromGateway(path, cache).catch(() => null))
  }
  return hit.json()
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
