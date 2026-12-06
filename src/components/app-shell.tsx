// Ruled T-frame: a 220px sidebar and the canvas share the black ground,
// divided by one 1px rule. The active nav item is its label going white.
import { Link, useRouteContext, useRouter } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { logout } from '../lib/session.functions.ts'
import { forgetViewer } from '../lib/viewer.ts'
import {
  CompassIcon,
  LogoutIcon,
  LyricsIcon,
  PlusIcon,
  PresetIcon,
  StarIcon,
} from './icons.tsx'

/** The Mayday Blue mark: a lightstick lit in Mayday Blue. */
export const BrandMark = ({ size = 22 }: { size?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
    <rect x="9" y="2" width="6" height="13" rx="3" fill="#4cb3f0" />
    <rect x="10" y="15.5" width="4" height="6.5" rx="1.2" fill="#b4b4b4" />
  </svg>
)

const navLink =
  'text-[#bbbbbb] hover:text-text flex h-[34px] items-center gap-2.5 rounded-[10px] px-2.5 text-[14px] transition-colors'
const navActive = { className: 'text-text bg-active' }

const NavGroup = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="mt-6 first:mt-0">
    <p className="text-faint mb-1 px-2.5 text-[12px]">{label}</p>
    <div className="flex flex-col gap-0.5">{children}</div>
  </div>
)

const Sidebar = () => {
  const { viewer } = useRouteContext({ from: '__root__' })
  const router = useRouter()

  const signOut = async () => {
    await logout()
    forgetViewer()
    await router.invalidate()
    await router.navigate({ to: '/songs' })
  }

  return (
    <aside className="border-border sticky top-0 flex h-dvh w-[220px] shrink-0 flex-col border-r px-3 pt-4 pb-3 max-[900px]:hidden">
      <Link to="/songs" className="mb-7 flex items-center gap-2 px-2.5 py-1">
        <BrandMark />
        <span className="text-[16px] font-semibold tracking-tight">Mayday Blue</span>
      </Link>

      <nav className="flex-1">
        <NavGroup label="歌词">
          <Link to="/songs" className={navLink} activeProps={navActive}>
            <LyricsIcon /> 全部歌曲
          </Link>
        </NavGroup>
        <NavGroup label="预设">
          <Link to="/presets" search={{ tab: 'mine' }} className={navLink} activeOptions={{ includeSearch: true }} activeProps={navActive}>
            <PresetIcon /> 我的预设
          </Link>
          <Link to="/presets" search={{ tab: 'favorites' }} className={navLink} activeOptions={{ includeSearch: true }} activeProps={navActive}>
            <StarIcon /> 收藏
          </Link>
          <Link to="/presets" search={{ tab: 'discover' }} className={navLink} activeOptions={{ includeSearch: true }} activeProps={navActive}>
            <CompassIcon /> 发现
          </Link>
        </NavGroup>
        <Link
          to="/edit/new"
          className="bg-text text-ground mt-6 flex h-9 items-center justify-center gap-1.5 rounded-full text-[14px] font-medium hover:bg-[#e6e6e6]"
        >
          <PlusIcon /> 新建预设
        </Link>
      </nav>

      {viewer ? (
        <div className="border-border flex items-center gap-2.5 border-t px-1 pt-3">
          <span className="bg-accent-deep text-accent flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold">
            {(viewer.name ?? '?').slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px]">{viewer.name ?? '未署名'}</p>
            <p className="text-faint text-[12px]">已用微信登录</p>
          </div>
          <button
            type="button"
            onClick={signOut}
            aria-label="退出登录"
            title="退出登录"
            className="text-faint hover:text-text cursor-pointer rounded-full p-2"
          >
            <LogoutIcon />
          </button>
        </div>
      ) : (
        <div className="border-border border-t px-1 pt-3">
          <p className="text-muted mb-3 px-1.5 text-[13px] leading-relaxed">
            用微信扫码登录，管理你在小程序里做的预设。
          </p>
          <Link
            to="/login"
            className="bg-active hover:bg-raised flex h-9 items-center justify-center rounded-full text-[14px] font-medium"
          >
            扫码登录
          </Link>
        </div>
      )}
    </aside>
  )
}

const compactLink = 'text-[#bbbbbb] flex h-full items-center'
const compactActive = { className: 'text-text' }

/** On narrow windows the sidebar folds into a top bar of the same links. */
const CompactNav = () => {
  const { viewer } = useRouteContext({ from: '__root__' })
  return (
    <nav className="border-border bg-ground sticky top-0 z-20 hidden h-12 items-center gap-4 border-b px-4 text-[14px] max-[900px]:flex">
      <Link to="/songs" aria-label="Mayday Blue" className="flex h-full items-center">
        <BrandMark size={20} />
      </Link>
      <Link to="/songs" className={compactLink} activeProps={compactActive}>
        歌曲
      </Link>
      <Link to="/presets" search={{ tab: 'mine' }} className={compactLink} activeOptions={{ includeSearch: true }} activeProps={compactActive}>
        我的
      </Link>
      <Link to="/presets" search={{ tab: 'favorites' }} className={compactLink} activeOptions={{ includeSearch: true }} activeProps={compactActive}>
        收藏
      </Link>
      <Link to="/presets" search={{ tab: 'discover' }} className={compactLink} activeOptions={{ includeSearch: true }} activeProps={compactActive}>
        发现
      </Link>
      <div className="ml-auto flex h-full items-center gap-4">
        {/* The editor needs a bigger screen than a phone; see EditorScreenNotice. */}
        <Link to="/edit/new" className={`${compactLink} max-md:hidden`}>
          新建
        </Link>
        {viewer ? null : (
          <Link to="/login" className="bg-active flex h-8 items-center rounded-full px-3 text-[13px] font-medium">
            登录
          </Link>
        )}
      </div>
    </nav>
  )
}

export const AppShell = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-dvh">
    <Sidebar />
    <div className="min-w-0 flex-1">
      <CompactNav />
      {children}
    </div>
  </div>
)

/**
 * A 64px title row: the screen's name, an optional count, and its actions.
 * On phones the actions take a full-width row under the title.
 */
export const PageHeader = ({
  title,
  meta,
  children,
}: {
  title: ReactNode
  meta?: ReactNode
  children?: ReactNode
}) => (
  <header className="border-border flex min-h-16 shrink-0 flex-wrap items-center gap-x-4 gap-y-3 border-b px-7 py-3 max-md:px-4">
    <h1 className="min-w-0 text-[20px] font-semibold tracking-tight whitespace-nowrap">{title}</h1>
    {meta ? <span className="text-faint num min-w-0 truncate text-[13px]">{meta}</span> : null}
    {children ? <div className="ml-auto flex items-center gap-2 max-md:ml-0 max-md:w-full max-md:flex-wrap">{children}</div> : null}
  </header>
)
