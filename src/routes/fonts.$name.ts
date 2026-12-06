import { createFileRoute } from '@tanstack/react-router'

import { assetUrl } from '../server/assets.server.ts'

/** Fonts the mini program also loads; the gateway refuses cross-origin reads. */
const FONTS = new Set(['mayday-display.woff', 'space-mono-400.woff'])
const ONE_WEEK_S = 7 * 24 * 60 * 60

export const Route = createFileRoute('/fonts/$name')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!FONTS.has(params.name)) {
          return new Response('Not found', { status: 404 })
        }
        const upstream = await fetch(assetUrl(`fonts/${params.name}`))
        if (!upstream.ok) {
          return new Response('Font unavailable', { status: 502 })
        }
        return new Response(upstream.body, {
          headers: {
            'cache-control': `public, max-age=${ONE_WEEK_S}`,
            'content-type': 'font/woff',
          },
        })
      },
    },
  },
})
