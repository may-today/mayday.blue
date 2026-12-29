// Server-only: what the stage console's logged-in endpoints share.
import { CloudError } from './cloud.server.ts'
import { stageCorsHeaders } from './stage-cors.server.ts'

/** Never cached: each reply belongs to one visitor's login. */
export const stageReply = (request: Request, status: number, body: unknown): Response =>
  Response.json(body, {
    headers: {
      ...stageCorsHeaders(request),
      'cache-control': 'private, no-store',
      vary: 'Origin, Cookie',
    },
    status,
  })

export const stageLoginRequired = (request: Request): Response =>
  stageReply(request, 401, { error: 'UNAUTHENTICATED', message: '请先登录 mayday.blue' })

export const stageError = (request: Request, error: unknown): Response => {
  const code = error instanceof CloudError ? error.code : ''
  if (code === 'UNAUTHENTICATED') {
    return stageReply(request, 401, { error: code, message: '登录已过期，请重新登录 mayday.blue' })
  }
  if (code === 'NOT_FOUND') {
    return stageReply(request, 404, { error: code, message: '预设不存在或已被删除' })
  }
  return stageReply(request, 502, { error: 'UNAVAILABLE', message: '暂时读不到预设，请稍后再试' })
}
