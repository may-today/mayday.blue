import { createFileRoute } from '@tanstack/react-router'

import type { PresetDetail } from '../lib/types.ts'
import { callFunction, CloudError } from '../server/cloud.server.ts'
import { readSessionToken } from '../server/session.server.ts'

/**
 * One preset for the stage console (stage.mayday.blue), read with the visitor's
 * mayday.blue login. The two sites are the same site, so the browser sends the
 * `mb_session` cookie with the console's request; the same rule as the detail
 * page applies: a logged-in user with the id can read the preset.
 */
const PRESET_ID = /^c[0-9a-z]{24}$/u
const STAGE_ORIGIN = 'https://stage.mayday.blue'
// Local development of the console runs on another localhost port.
const DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/u

const corsHeaders = (request: Request): Record<string, string> => {
  const origin = request.headers.get('origin') ?? ''
  const allowed =
    origin === STAGE_ORIGIN ||
    (process.env.NODE_ENV !== 'production' && DEV_ORIGIN.test(origin))
  return allowed
    ? {
        'access-control-allow-credentials': 'true',
        'access-control-allow-origin': origin,
      }
    : {}
}

const reply = (request: Request, status: number, body: unknown): Response =>
  Response.json(body, {
    headers: {
      ...corsHeaders(request),
      'cache-control': 'private, no-store',
      vary: 'Origin, Cookie',
    },
    status,
  })

export const Route = createFileRoute('/api/presets/$id')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        if (!PRESET_ID.test(params.id)) {
          return reply(request, 404, { error: 'NOT_FOUND', message: '预设 ID 格式不对' })
        }
        const token = readSessionToken()
        if (!token) {
          return reply(request, 401, { error: 'UNAUTHENTICATED', message: '请先登录 mayday.blue' })
        }
        try {
          const preset = await callFunction<PresetDetail>('preset', {
            action: 'get',
            id: params.id,
            webSession: token,
          })
          return reply(request, 200, {
            author: preset.author.name,
            content: preset.content,
            durationMs: preset.durationMs,
            id: preset.id,
            name: preset.name,
            subName: preset.subName,
          })
        } catch (error) {
          if (error instanceof CloudError && error.code === 'UNAUTHENTICATED') {
            return reply(request, 401, { error: 'UNAUTHENTICATED', message: '登录已过期，请重新登录 mayday.blue' })
          }
          if (error instanceof CloudError && error.code === 'NOT_FOUND') {
            return reply(request, 404, { error: 'NOT_FOUND', message: '预设不存在或已被删除' })
          }
          return reply(request, 502, { error: 'UNAVAILABLE', message: '暂时读不到预设，请稍后再试' })
        }
      },
    },
  },
})
