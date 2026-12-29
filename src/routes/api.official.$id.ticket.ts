import { createFileRoute } from '@tanstack/react-router'

import { callFunction, CloudError } from '../server/cloud.server.ts'
import { readSessionToken } from '../server/session.server.ts'
import { stageLoginRequired, stageReply } from '../server/stage-api.server.ts'

interface SyncTicket {
  token: string
  referenceMs: number
  revision: string
}

/**
 * A one-minute pass for matching a film's sound against one official preset, signed by the
 * `audioSyncPreview` function. The console opens the matching socket with it.
 */
export const Route = createFileRoute('/api/official/$id/ticket')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const session = readSessionToken()
        if (!session) {
          return stageLoginRequired(request)
        }
        const query = new URL(request.url).searchParams
        try {
          const { referenceMs, revision, token } = await callFunction<SyncTicket>('audioSyncPreview', {
            action: 'ticket',
            id: params.id,
            kind: 'official',
            revision: query.get('revision') ?? '',
            updatedAt: query.get('updatedAt') ?? '',
            v: 2,
            webSession: session,
          })
          return stageReply(request, 200, { referenceMs, revision, token })
        } catch (error) {
          if (error instanceof CloudError && error.code === 'stale') {
            return stageReply(request, 200, { stale: true })
          }
          if (error instanceof CloudError && error.code === 'denied') {
            return stageReply(request, 401, { error: 'UNAUTHENTICATED', message: '登录已过期，请重新登录 mayday.blue' })
          }
          return stageReply(request, 502, { error: 'UNAVAILABLE', message: '自动同步暂不可用，请稍后重试' })
        }
      },
    },
  },
})
