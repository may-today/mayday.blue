// The one Workers runtime module the server imports. The full
// @cloudflare/workers-types package would replace the DOM types the client uses.
declare module 'cloudflare:workers' {
  /** Keeps the worker alive after the response until `promise` settles. */
  export function waitUntil(promise: Promise<unknown>): void
}
