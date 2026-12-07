import { createFileRoute } from '@tanstack/react-router'

import { callFunction, CloudError } from '../server/cloud.server.ts'
import { readSessionToken } from '../server/session.server.ts'

/** The mini program code that opens a preset's player, made by the `auth` function. */
const PRESET_ID = /^c[0-9a-z]{24}$/u
const DATA_URL = /^data:(image\/[\w+.-]+);base64,(.+)$/u
// Unlimited mini program codes never expire, so the browser can keep them.
const ONE_WEEK_S = 7 * 24 * 60 * 60

export const Route = createFileRoute('/preset-codes/$id')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!PRESET_ID.test(params.id)) {
          return new Response('Not found', { status: 404 })
        }
        const token = readSessionToken()
        if (!token) {
          return new Response('Unauthorized', { status: 401 })
        }
        try {
          const { code } = await callFunction<{ code: string }>('auth', {
            action: 'presetCode',
            envVersion: process.env.WXACODE_ENV_VERSION ?? 'release',
            id: params.id,
            webSession: token,
          })
          const [, type, base64] = DATA_URL.exec(code) ?? []
          if (!type || !base64) {
            return new Response('Code unavailable', { status: 502 })
          }
          return new Response(Buffer.from(base64, 'base64'), {
            headers: {
              'cache-control': `private, max-age=${ONE_WEEK_S}`,
              'content-type': type,
            },
          })
        } catch (error) {
          if (error instanceof CloudError && error.code === 'UNAUTHENTICATED') {
            return new Response('Unauthorized', { status: 401 })
          }
          return new Response('Code unavailable', { status: 502 })
        }
      },
    },
  },
})
