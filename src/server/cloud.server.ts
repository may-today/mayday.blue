// Server-only: calls the CloudBase cloud functions shared with the mini
// program. The environment's API key never reaches the browser.
import tcb from '@cloudbase/node-sdk'

import { callMockFunction } from './mock-cloud.server.ts'

export type FunctionName = 'audioSyncPreview' | 'auth' | 'preset'

type CloudResponse =
  | { ok: true; data: unknown }
  | {
      ok: false
      error: { code: string; message: string; issues?: unknown[] }
    }
  /** `audioSyncPreview` answers with a bare code. */
  | { ok: false; code: string; error?: undefined }

/** A cloud function refused the call; `code` comes from the function. */
export class CloudError extends Error {
  readonly code: string
  /** Timeline errors by line when a save was refused (`INVALID_CONTENT`). */
  readonly issues: unknown[]

  constructor(code: string, message: string, issues: unknown[] = []) {
    super(message)
    this.name = 'CloudError'
    this.code = code
    this.issues = issues
  }
}

export const isMock = (): boolean => process.env.CLOUDBASE_MOCK === '1'

let app: ReturnType<typeof tcb.init> | undefined

const getApp = (): ReturnType<typeof tcb.init> => {
  app ??= tcb.init({
    env: process.env.CLOUDBASE_ENV_ID ?? 'maytoday-tcb-d7gf65eef0aeea220',
    secretId: process.env.TENCENTCLOUD_SECRET_ID,
    secretKey: process.env.TENCENTCLOUD_SECRET_KEY,
  })
  return app
}

const isResponse = (value: unknown): value is CloudResponse =>
  typeof value === 'object' && value !== null && 'ok' in value

export const callFunction = async <T>(
  name: FunctionName,
  data: Record<string, unknown>
): Promise<T> => {
  const result: unknown = isMock()
    ? await callMockFunction(name, data)
    : (await getApp().callFunction({ data, name })).result
  if (!isResponse(result)) {
    throw new CloudError('NETWORK', '服务返回了无效结果')
  }
  if (!result.ok) {
    if (!result.error) {
      throw new CloudError(result.code, result.code)
    }
    throw new CloudError(
      result.error.code,
      result.error.message,
      result.error.issues
    )
  }
  return result.data as T
}
