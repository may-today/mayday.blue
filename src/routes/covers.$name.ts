import { createFileRoute } from '@tanstack/react-router'

import { assetUrl } from '../server/assets.server.ts'

/** Album art thumbnails the mini program also shows, 1.webp to 9.webp. */
const COVER = /^[1-9]\.webp$/u
const ONE_WEEK_S = 7 * 24 * 60 * 60

export const Route = createFileRoute('/covers/$name')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!COVER.test(params.name)) {
          return new Response('Not found', { status: 404 })
        }
        const upstream = await fetch(assetUrl(`album/thumb/${params.name}`))
        if (!upstream.ok) {
          return new Response('Cover unavailable', { status: 502 })
        }
        return new Response(upstream.body, {
          headers: {
            'cache-control': `public, max-age=${ONE_WEEK_S}`,
            'content-type': 'image/webp',
          },
        })
      },
    },
  },
})
