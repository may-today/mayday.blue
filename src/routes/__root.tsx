import { HeadContent, Outlet, Scripts, createRootRouteWithContext, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'
import type { ReactNode } from 'react'

import type { Viewer } from '../lib/types.ts'
import { forgetViewer, loadViewer, rememberViewer } from '../lib/viewer.ts'
import appCss from '../styles.css?url'

export interface RouterContext {
  viewer: Viewer | null
}

const RootDocument = ({ children }: { children: ReactNode }) => (
  <html lang="zh-CN">
    <head>
      <HeadContent />
    </head>
    <body className="font-sans">
      {children}
      <Scripts />
    </body>
  </html>
)

/**
 * The old page stays up while the next one loads; this bar says a click
 * landed. It shows up late so quick navigations do not flash it.
 */
const NavigationProgress = () => {
  const pending = useRouterState({ select: (state) => state.status === 'pending' })
  if (!pending) {
    return null
  }
  return (
    <div role="progressbar" aria-label="正在加载页面" className="nav-progress fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden">
      <div className="bg-accent h-full w-1/3" />
    </div>
  )
}

const RootLayout = () => {
  const { viewer } = Route.useRouteContext()
  // Hydration reuses the server's beforeLoad result; keep it for navigations.
  useEffect(() => rememberViewer(viewer), [viewer])
  return (
    <>
      <NavigationProgress />
      <Outlet />
    </>
  )
}

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ location }) => {
    // A cloud function that finds the session expired sends the browser here,
    // so the login page always asks afresh instead of trusting the cache.
    if (location.pathname === '/login') {
      forgetViewer()
    }
    return { viewer: await loadViewer() }
  },
  component: RootLayout,
  head: () => ({
    links: [
      { href: appCss, rel: 'stylesheet' },
      { href: '/favicon.ico', rel: 'icon' },
    ],
    meta: [
      { charSet: 'utf-8' },
      { content: 'width=device-width, initial-scale=1', name: 'viewport' },
      // Keep in sync with --color-ground in styles.css.
      { content: '#000000', media: '(prefers-color-scheme: dark)', name: 'theme-color' },
      { content: '#f5f5f5', media: '(prefers-color-scheme: light)', name: 'theme-color' },
      { title: 'Mayday Blue' },
    ],
  }),
  shellComponent: RootDocument,
})
