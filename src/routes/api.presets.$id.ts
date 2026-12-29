import { createFileRoute } from '@tanstack/react-router'

import type { PresetDetail } from '../lib/types.ts'
import { callFunction } from '../server/cloud.server.ts'
import { readSessionToken } from '../server/session.server.ts'
import { stageError, stageLoginRequired, stageReply } from '../server/stage-api.server.ts'

/**
 * One preset for the stage console (stage.mayday.blue), read with the visitor's
 * mayday.blue login. The two sites are the same site, so the browser sends the
 * `mb_session` cookie with the console's request; the same rule as the detail
 * page applies: a logged-in user with the id can read the preset.
 */
const PRESET_ID = /^c[0-9a-z]{24}$/u

export const Route = createFileRoute('/api/presets/$id')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        if (!PRESET_ID.test(params.id)) {
          return stageReply(request, 404, { error: 'NOT_FOUND', message: '预设 ID 格式不对' })
        }
        const token = readSessionToken()
        if (!token) {
          return stageLoginRequired(request)
        }
        try {
          const preset = await callFunction<PresetDetail>('preset', {
            action: 'get',
            id: params.id,
            webSession: token,
          })
          return stageReply(request, 200, {
            author: preset.author.name,
            content: preset.content,
            durationMs: preset.durationMs,
            id: preset.id,
            name: preset.name,
            subName: preset.subName,
          })
        } catch (error) {
          return stageError(request, error)
        }
      },
    },
  },
})
