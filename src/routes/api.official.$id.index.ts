import { createFileRoute } from '@tanstack/react-router'

import type { OfficialPresetFrames } from '../lib/types.ts'
import { callFunction } from '../server/cloud.server.ts'
import { readSessionToken } from '../server/session.server.ts'
import { stageError, stageLoginRequired, stageReply } from '../server/stage-api.server.ts'

const OFFICIAL_ID = /^[\w-]{1,64}$/u

/**
 * One official preset for the stage console, for logged-in visitors. The `preset` function keeps the
 * .dat file and its parser, and encrypts the frames for the public key in `key`, so this server only
 * passes them on. Without `key` it returns the preset's details alone.
 */
export const Route = createFileRoute('/api/official/$id/')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        if (!OFFICIAL_ID.test(params.id)) {
          return stageReply(request, 404, { error: 'NOT_FOUND', message: '预设 ID 格式不对' })
        }
        const token = readSessionToken()
        if (!token) {
          return stageLoginRequired(request)
        }
        try {
          const { audioSync, durationMs, frames, id, name, subName, updatedAt } =
            await callFunction<OfficialPresetFrames>('preset', {
              action: 'getOfficialFrames',
              id: params.id,
              key: new URL(request.url).searchParams.get('key') ?? undefined,
              webSession: token,
            })
          return stageReply(request, 200, { audioSync, durationMs, frames, id, name, subName, updatedAt })
        } catch (error) {
          return stageError(request, error)
        }
      },
    },
  },
})
