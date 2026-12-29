import { createFileRoute } from '@tanstack/react-router'

import type { OfficialPresetSummary } from '../lib/types.ts'
import { callFunction } from '../server/cloud.server.ts'
import { readSessionToken } from '../server/session.server.ts'
import { stageError, stageLoginRequired, stageReply } from '../server/stage-api.server.ts'

/** The published official presets, for the stage console's visitors logged in to mayday.blue. */
export const Route = createFileRoute('/api/official/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const token = readSessionToken()
        if (!token) {
          return stageLoginRequired(request)
        }
        try {
          return stageReply(
            request,
            200,
            await callFunction<OfficialPresetSummary[]>('preset', { action: 'listOfficial', webSession: token })
          )
        } catch (error) {
          return stageError(request, error)
        }
      },
    },
  },
})
