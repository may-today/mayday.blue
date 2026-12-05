import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    // Deployed as a Cloudflare Worker. The build writes .output/server/wrangler.json,
    // which `wrangler deploy` picks up through .wrangler/deploy/config.json.
    nitro({
      preset: 'cloudflare_module',
      cloudflare: {
        wrangler: {
          name: 'mayday-blue',
          compatibility_date: '2026-12-05',
          // Keep plain variables set in the Cloudflare dashboard across deploys.
          keep_vars: true,
        },
      },
    }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
  resolve: { tsconfigPaths: true },
})
