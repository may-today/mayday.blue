import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    cloudflare({
      viteEnvironment: { name: 'ssr' },
      // The server runs in workerd, which does not see the shell's environment,
      // so `bun run dev:mock` passes the flag through as a Worker variable.
      config:
        process.env.CLOUDBASE_MOCK === '1'
          ? { vars: { CLOUDBASE_MOCK: '1' } }
          : undefined,
    }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
  resolve: { tsconfigPaths: true },
})
