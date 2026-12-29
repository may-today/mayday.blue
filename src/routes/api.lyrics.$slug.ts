import { createFileRoute } from '@tanstack/react-router'

import { songLyricLines } from '@may-today/mbp/playback'
import { readSong } from '../server/assets.server.ts'
import { stageCorsHeaders } from '../server/stage-cors.server.ts'

const SLUG = /^[a-z0-9][a-z0-9-]{0,59}$/u

const reply = (request: Request, status: number, body: unknown): Response =>
  Response.json(body, {
    headers: {
      ...stageCorsHeaders(request),
      'cache-control': status === 200 ? 'public, max-age=600' : 'no-store',
      vary: 'Origin',
    },
    status,
  })

/** Public timed lyrics, read from the same cached cloud catalogue as the song pages. Times are ms. */
export const Route = createFileRoute('/api/lyrics/$slug')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        if (!SLUG.test(params.slug)) {
          return reply(request, 404, { error: 'NOT_FOUND', message: '歌曲 ID 格式不对' })
        }
        try {
          const song = await readSong(params.slug)
          if (!song) {
            return reply(request, 404, { error: 'NOT_FOUND', message: '歌曲不存在' })
          }
          return reply(request, 200, { slug: song.slug, lines: songLyricLines(song.detail) })
        } catch {
          return reply(request, 502, { error: 'UNAVAILABLE', message: '暂时读不到歌词，请稍后再试' })
        }
      },
    },
  },
})
