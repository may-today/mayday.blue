// The signed-in user for route guards and the sidebar. The server asks the
// `auth` cloud function on every render; the browser keeps the last answer so
// client navigations do not wait on that round trip. Cloud functions check the
// session on every call, so a stale answer only delays the redirect to /login.
import { getViewer } from './session.functions.ts'
import type { Viewer } from './types.ts'

const inBrowser = typeof document !== 'undefined'

let known: Promise<Viewer | null> | undefined

export const loadViewer = (): Promise<Viewer | null> => {
  if (!inBrowser) {
    return getViewer()
  }
  if (!known) {
    const next = getViewer()
    // A failed lookup is retried on the next navigation instead of being kept.
    next.catch(() => {
      if (known === next) {
        known = undefined
      }
    })
    known = next
  }
  return known
}

/** Seeds the browser's copy with the viewer the server rendered. */
export const rememberViewer = (viewer: Viewer | null): void => {
  known ??= Promise.resolve(viewer)
}

/** Call before `router.invalidate()` after logging in or out or renaming. */
export const forgetViewer = (): void => {
  known = undefined
}
