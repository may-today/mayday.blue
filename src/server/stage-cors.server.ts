const STAGE_ORIGIN = 'https://stage.mayday.blue'
const DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/u

/** The stage console is the only cross-origin consumer of these APIs. */
export const stageCorsHeaders = (request: Request): Record<string, string> => {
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
