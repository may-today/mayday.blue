import { Link, createFileRoute, redirect, useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import type { FormEvent, KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'

import { PageHeader } from '../../components/app-shell.tsx'
import {
  CopyIcon,
  EditIcon,
  GlobeIcon,
  LockIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
} from '../../components/icons.tsx'
import { Strip } from '../../components/strip.tsx'
import { Button, Dialog, IconButton, Kbd, Pill, Segmented, TextInput, Toggle } from '../../components/ui.tsx'
import type { SongSummary } from '../../domain/song.ts'
import { formatDate, formatDuration } from '../../lib/format.ts'
import {
  listFavoritePresets,
  listMyPresets,
  removePreset,
  searchPresets,
  setAuthorName,
  updatePreset,
} from '../../lib/preset.functions.ts'
import { listSongIndex } from '../../lib/song.functions.ts'
import { MAX_NICKNAME_LENGTH } from '../../lib/types.ts'
import type { PresetSummary } from '../../lib/types.ts'
import { forgetViewer } from '../../lib/viewer.ts'

type Tab = 'mine' | 'favorites' | 'discover'
type Sort = 'created' | 'updated' | 'name' | 'duration'

interface PresetsSearch {
  tab: Tab
  q?: string
  long?: boolean
}

const TABS: readonly Tab[] = ['mine', 'favorites', 'discover']
const TITLES: Record<Tab, string> = { discover: '发现', favorites: '收藏', mine: '我的预设' }
const SORT_OPTIONS = [
  { label: '最近创建', value: 'created' },
  { label: '最近更新', value: 'updated' },
  { label: '名称', value: 'name' },
  { label: '时长', value: 'duration' },
] as const
/** Matching song slugs sent with a discover search; the server caps the list. */
const MAX_SEARCH_SONGS = 20
const SEARCH_DEBOUNCE_MS = 300
const FILTER_ID = 'preset-filter'

let browserSongIndex: Promise<SongSummary[]> | null = null

/** The song index rarely changes; the browser fetches it once per visit. */
const loadSongIndex = (): Promise<SongSummary[]> => {
  if (typeof window === 'undefined') {
    return listSongIndex()
  }
  browserSongIndex ??= listSongIndex().catch((error: unknown) => {
    browserSongIndex = null
    throw error
  })
  return browserSongIndex
}

const isTab = (value: unknown): value is Tab => TABS.includes(value as Tab)

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName))

const matches = (text: string | null | undefined, query: string): boolean =>
  Boolean(text?.toLowerCase().includes(query))

export const Route = createFileRoute('/_app/presets/')({
  // Search → deps → loader order lets TypeScript infer each from the last.
  validateSearch: (search: Record<string, unknown>): PresetsSearch => ({
    tab: isTab(search.tab) ? search.tab : 'mine',
    ...(typeof search.q === 'string' && search.q ? { q: search.q } : {}),
    ...(search.long === true ? { long: true } : {}),
  }),
  loaderDeps: ({ search }) => ({
    long: search.tab === 'discover' && search.long === true,
    q: search.tab === 'discover' ? (search.q ?? '') : '',
    tab: search.tab,
  }),
  beforeLoad: ({ context }) => {
    if (!context.viewer) {
      throw redirect({ to: '/login' })
    }
  },
  loader: async ({ deps }) => {
    const songIndex = loadSongIndex()
    const load = async (): Promise<PresetSummary[]> => {
      if (deps.tab === 'mine') {
        return listMyPresets()
      }
      if (deps.tab === 'favorites') {
        return listFavoritePresets()
      }
      const query = deps.q.toLowerCase()
      const songs = query
        ? (await songIndex)
            .filter((song) => song.title.toLowerCase().includes(query))
            .slice(0, MAX_SEARCH_SONGS)
            .map((song) => song.slug)
        : []
      return searchPresets({ data: { longOnly: deps.long, q: deps.q, songs } })
    }
    const [songs, presets] = await Promise.all([songIndex, load()])
    const songTitles: Record<string, string> = {}
    for (const song of songs) {
      songTitles[song.slug] = song.title
    }
    return { presets, songTitles }
  },
  head: ({ match }) => ({ meta: [{ title: `${TITLES[match.search.tab]} · Mayday Blue` }] }),
  component: PresetsPage,
})

/** Newest created first is the order `listMine` returns. */
const sortPresets = (presets: readonly PresetSummary[], sort: Sort): PresetSummary[] => {
  if (sort === 'created') {
    return [...presets]
  }
  if (sort === 'updated') {
    return [...presets].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }
  if (sort === 'name') {
    return [...presets].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  }
  return [...presets].sort((a, b) => b.durationMs - a.durationMs)
}

function PresetsPage() {
  const search = Route.useSearch()
  const { tab } = search
  const { presets, songTitles } = Route.useLoaderData()
  const { viewer } = Route.useRouteContext()
  const navigate = useNavigate()
  const router = useRouter()
  const loading = useRouterState({ select: (state) => state.isLoading })

  const [query, setQuery] = useState(search.q ?? '')
  const [sort, setSort] = useState<Sort>('created')
  const [removing, setRemoving] = useState<PresetSummary | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  // A tab switch starts from that tab's own query.
  useEffect(() => {
    setQuery(search.q ?? '')
    setNotice(null)
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only on tab change.
  }, [tab])

  // Discover searches on the server; keep the query in the URL so the loader sees it.
  useEffect(() => {
    if (tab !== 'discover' || query.trim() === (search.q ?? '')) {
      return
    }
    const timer = setTimeout(() => {
      void navigate({
        replace: true,
        search: {
          tab: 'discover',
          ...(query.trim() ? { q: query.trim() } : {}),
          ...(search.long ? { long: true } : {}),
        },
        to: '/presets',
      })
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [navigate, query, search.long, search.q, tab])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) {
        return
      }
      if (document.querySelector('dialog[open]')) {
        return
      }
      if (event.key === '/') {
        event.preventDefault()
        document.getElementById(FILTER_ID)?.focus()
      } else if (event.key === 'n') {
        event.preventDefault()
        void navigate({ search: {}, to: '/edit/new' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])

  const rows = useMemo(() => {
    if (tab === 'discover') {
      return presets
    }
    const needle = query.trim().toLowerCase()
    const filtered = needle
      ? presets.filter(
          (preset) =>
            matches(preset.name, needle) ||
            matches(preset.subName, needle) ||
            matches(preset.song ? songTitles[preset.song] : null, needle)
        )
      : presets
    return tab === 'mine' ? sortPresets(filtered, sort) : filtered
  }, [presets, query, songTitles, sort, tab])

  const togglePublic = async (preset: PresetSummary) => {
    setNotice(null)
    const result = await updatePreset({ data: { id: preset.id, public: !preset.public } })
    if (!result.ok) {
      setNotice(result.message)
      return
    }
    await router.invalidate()
  }

  const confirmRemove = async () => {
    if (!removing) {
      return
    }
    setDeleting(true)
    try {
      await removePreset({ data: removing.id })
      await router.invalidate()
      setRemoving(null)
    } catch (error) {
      setRemoving(null)
      setNotice(error instanceof Error ? error.message : '删除失败')
    } finally {
      setDeleting(false)
    }
  }

  const filtering = query.trim() !== ''
  const showAuthor = tab !== 'mine'
  const showVisibility = tab === 'mine'

  return (
    <div className="flex min-h-dvh flex-col">
      <PageHeader title={TITLES[tab]} meta={rows.length === presets.length ? presets.length : `${rows.length} / ${presets.length}`}>
        <div className="relative w-[280px] max-[1100px]:w-[200px] max-md:w-full">
          <SearchIcon className="text-faint pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
          <TextInput
            id={FILTER_ID}
            type="text"
            role="searchbox"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event: ReactKeyboardEvent<HTMLInputElement>) => {
              if (event.key === 'Escape') {
                setQuery('')
                event.currentTarget.blur()
              }
            }}
            placeholder={tab === 'discover' ? '搜索名称、歌曲或作者' : '筛选名称或歌曲'}
            aria-label="筛选预设"
            className="rounded-full pr-9 pl-9"
          />
          {query ? null : (
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 max-md:hidden">
              <Kbd>/</Kbd>
            </span>
          )}
        </div>
        {tab === 'mine' ? (
          <Segmented label="排序" value={sort} options={SORT_OPTIONS} onChange={setSort} />
        ) : null}
        {tab === 'discover' ? (
          <span className="text-muted flex items-center gap-2 text-[13px] whitespace-nowrap">
            <Toggle
              label="只看长预设"
              checked={search.long === true}
              onChange={(long) =>
                navigate({
                  replace: true,
                  search: {
                    tab: 'discover',
                    ...(search.q ? { q: search.q } : {}),
                    ...(long ? { long: true } : {}),
                  },
                  to: '/presets',
                })
              }
            />
            只看长预设（≥10 分钟）
          </span>
        ) : null}
        <Link
          to="/edit/new"
          search={{}}
          className="bg-text text-ground inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[14px] font-medium whitespace-nowrap hover:bg-[#e6e6e6] max-md:hidden"
          title="新建预设（N）"
        >
          <PlusIcon /> 新建预设
        </Link>
      </PageHeader>

      <div className="flex-1 px-7 py-6 max-md:px-4 max-md:py-4">
        {tab === 'mine' && viewer && viewer.name === null ? <AuthorNameNotice /> : null}
        {notice ? (
          <p className="bg-warning-bg text-warning mb-4 rounded-[14px] px-5 py-3 text-[14px]">{notice}</p>
        ) : null}

        <div className={`bg-surface rounded-[20px] px-2 pb-2 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {/* Narrow screens get one card per preset instead of the table. */}
          <ul className="hidden pt-2 text-[14px] max-[900px]:block">
            {rows.map((preset) => (
              <PresetCard
                key={preset.id}
                preset={preset}
                songTitle={preset.song ? (songTitles[preset.song] ?? preset.song) : null}
                showAuthor={showAuthor}
                showVisibility={showVisibility}
                onTogglePublic={() => togglePublic(preset)}
                onRemove={() => setRemoving(preset)}
              />
            ))}
          </ul>
          <table className="w-full table-fixed border-collapse text-[14px] max-[900px]:hidden">
            <colgroup>
              <col className="w-[244px] max-[1280px]:w-[164px]" />
              <col />
              <col className="w-[18%]" />
              {showAuthor ? <col className="w-[12%]" /> : null}
              <col className="w-[76px]" />
              <col className="w-[76px]" />
              {showVisibility ? <col className="w-[96px]" /> : null}
              <col className="w-[128px]" />
              <col className="w-[132px]" />
            </colgroup>
            <thead>
              <tr className="text-faint h-11 text-left text-[13px]">
                <th className="pl-4 font-normal">颜色</th>
                <th className="pl-4 font-normal">名称</th>
                <th className="pl-4 font-normal">歌曲</th>
                {showAuthor ? <th className="pl-4 font-normal">作者</th> : null}
                <th className="pr-4 text-right font-normal">时长</th>
                <th className="pr-4 text-right font-normal">颜色点</th>
                {showVisibility ? <th className="pl-4 font-normal">可见</th> : null}
                <th className="pr-4 text-right font-normal">更新于</th>
                <th>
                  <span className="sr-only">操作</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((preset) => (
                <PresetRow
                  key={preset.id}
                  preset={preset}
                  songTitle={preset.song ? (songTitles[preset.song] ?? preset.song) : null}
                  showAuthor={showAuthor}
                  showVisibility={showVisibility}
                  onTogglePublic={() => togglePublic(preset)}
                  onRemove={() => setRemoving(preset)}
                />
              ))}
            </tbody>
          </table>
          {rows.length === 0 ? (
            <EmptyState tab={tab} filtering={filtering || search.long === true} onClear={() => setQuery('')} />
          ) : null}
        </div>

        <p className="text-faint mt-4 flex items-center gap-4 text-[12px] max-md:hidden">
          <span className="flex items-center gap-1.5">
            <Kbd>/</Kbd> 筛选
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>N</Kbd> 新建预设
          </span>
        </p>
      </div>

      <Dialog open={removing !== null} onClose={() => setRemoving(null)} title="删除预设">
        <p className="text-muted mb-6 text-[14px] leading-relaxed">
          确定删除“<span className="text-text">{removing?.name}</span>”吗？删除后小程序里也无法再使用，不能恢复。
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setRemoving(null)}>
            取消
          </Button>
          <Button variant="danger" onClick={confirmRemove} disabled={deleting}>
            {deleting ? '正在删除…' : '删除'}
          </Button>
        </div>
      </Dialog>
    </div>
  )
}

const Cell = ({ children, className = '' }: { children?: ReactNode; className?: string }) => (
  <td className={`border-border border-t py-3 align-middle ${className}`}>{children}</td>
)

function PresetRow({
  preset,
  songTitle,
  showAuthor,
  showVisibility,
  onTogglePublic,
  onRemove,
}: {
  preset: PresetSummary
  songTitle: string | null
  showAuthor: boolean
  showVisibility: boolean
  onTogglePublic: () => void
  onRemove: () => void
}) {
  const navigate = useNavigate()
  const open = () => navigate({ params: { id: preset.id }, to: '/presets/$id' })
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation()

  return (
    <tr onClick={open} className="group hover:bg-active focus-within:bg-active cursor-pointer transition-colors [&>td:first-child]:rounded-l-[12px] [&>td:last-child]:rounded-r-[12px] [&:hover>td]:border-transparent [&:hover+tr>td]:border-transparent">
      <Cell className="pl-4">
        <Strip strip={preset.strip} className="h-2.5 w-full" />
      </Cell>
      <Cell className="pl-4">
        <Link
          to="/presets/$id"
          params={{ id: preset.id }}
          onClick={stop}
          className="block truncate font-medium outline-offset-4"
        >
          {preset.name}
        </Link>
        {preset.subName ? <p className="text-muted mt-0.5 truncate text-[13px]">{preset.subName}</p> : null}
      </Cell>
      <Cell className="pl-4">
        {preset.song && songTitle ? (
          <Link
            to="/songs/$slug"
            params={{ slug: preset.song }}
            onClick={stop}
            className="font-display block truncate text-[15px] text-[#dddddd] hover:text-text hover:underline"
          >
            {songTitle}
          </Link>
        ) : (
          <span className="text-faint">自制</span>
        )}
      </Cell>
      {showAuthor ? (
        <Cell className="text-muted truncate pl-4">{preset.mine ? '我' : (preset.author.name ?? '未署名')}</Cell>
      ) : null}
      <Cell className="num pr-4 text-right">{formatDuration(preset.durationMs)}</Cell>
      <Cell className="num text-muted pr-4 text-right">{preset.colorCount}</Cell>
      {showVisibility ? (
        <Cell className="pl-4">
          <Visibility isPublic={preset.public} />
        </Cell>
      ) : null}
      <Cell className="num text-muted pr-4 text-right">{formatDate(preset.updatedAt)}</Cell>
      <Cell className="pr-2">
        <PresetActions
          preset={preset}
          onTogglePublic={onTogglePublic}
          onRemove={onRemove}
          className="opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
        />
      </Cell>
    </tr>
  )
}

function PresetCard({
  preset,
  songTitle,
  showAuthor,
  showVisibility,
  onTogglePublic,
  onRemove,
}: {
  preset: PresetSummary
  songTitle: string | null
  showAuthor: boolean
  showVisibility: boolean
  onTogglePublic: () => void
  onRemove: () => void
}) {
  const facts = [
    songTitle ?? '自制',
    showAuthor ? (preset.mine ? '我' : (preset.author.name ?? '未署名')) : null,
    `${preset.colorCount} 个颜色点`,
    formatDate(preset.updatedAt),
  ]
  // Copy is the only action on other people's presets, and phones do not get it.
  const actionRow = showVisibility || preset.mine
  return (
    <li className="border-border border-t first:border-t-0">
      <Link to="/presets/$id" params={{ id: preset.id }} className={`active:bg-active block rounded-[12px] px-3 pt-3 ${actionRow ? '' : 'max-md:pb-3'}`}>
        <Strip strip={preset.strip} className="h-2.5 w-full" />
        <span className="mt-2.5 flex items-baseline gap-3">
          <span className="min-w-0 flex-1 truncate font-medium">{preset.name}</span>
          <span className="num shrink-0">{formatDuration(preset.durationMs)}</span>
        </span>
        {preset.subName ? <span className="text-muted mt-0.5 block truncate text-[13px]">{preset.subName}</span> : null}
        <span className="text-faint num mt-1 block truncate text-[13px]">{facts.filter(Boolean).join(' · ')}</span>
      </Link>
      <div className={`flex min-h-11 items-center gap-2 px-3 ${actionRow ? '' : 'max-md:hidden'}`}>
        {showVisibility ? <Visibility isPublic={preset.public} /> : null}
        <PresetActions preset={preset} onTogglePublic={onTogglePublic} onRemove={onRemove} className="ml-auto" />
      </div>
    </li>
  )
}

const Visibility = ({ isPublic }: { isPublic: boolean }) =>
  isPublic ? (
    <Pill tone="accent">
      <GlobeIcon size={12} /> 公开
    </Pill>
  ) : (
    <Pill>
      <LockIcon size={12} /> 仅自己
    </Pill>
  )

/** Edit and copy open the editor, which phones do not get; see EditorScreenNotice. */
function PresetActions({
  preset,
  onTogglePublic,
  onRemove,
  className,
}: {
  preset: PresetSummary
  onTogglePublic: () => void
  onRemove: () => void
  className: string
}) {
  const navigate = useNavigate()
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- only stops the row click.
    <div onClick={(event) => event.stopPropagation()} className={`flex justify-end gap-0.5 ${className}`}>
      {preset.mine ? (
        <IconButton label="编辑" onClick={() => navigate({ params: { id: preset.id }, to: '/edit/$id' })} className="max-md:hidden">
          <EditIcon />
        </IconButton>
      ) : null}
      <IconButton label="复制为新预设" onClick={() => navigate({ search: { from: preset.id }, to: '/edit/new' })} className="max-md:hidden">
        <CopyIcon />
      </IconButton>
      {preset.mine ? (
        <>
          <IconButton label={preset.public ? '取消公开' : '公开'} onClick={onTogglePublic}>
            {preset.public ? <LockIcon /> : <GlobeIcon />}
          </IconButton>
          <IconButton label="删除" onClick={onRemove} className="hover:text-negative">
            <TrashIcon />
          </IconButton>
        </>
      ) : null}
    </div>
  )
}

function EmptyState({ tab, filtering, onClear }: { tab: Tab; filtering: boolean; onClear: () => void }) {
  let body: ReactNode
  if (filtering) {
    body = (
      <>
        <p>没有找到匹配的预设</p>
        <Button size="sm" onClick={onClear}>
          清除筛选
        </Button>
      </>
    )
  } else if (tab === 'mine') {
    body = (
      <>
        <p>还没有预设</p>
        <Link
          to="/edit/new"
          search={{}}
          className="bg-text text-ground inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium hover:bg-[#e6e6e6]"
        >
          <PlusIcon /> 新建
        </Link>
      </>
    )
  } else if (tab === 'favorites') {
    body = (
      <>
        <p>还没有收藏，去发现看看</p>
        <Link
          to="/presets"
          search={{ tab: 'discover' }}
          className="bg-active hover:bg-raised inline-flex h-8 items-center rounded-full px-3 text-[13px] font-medium"
        >
          去发现
        </Link>
      </>
    )
  } else {
    body = <p>还没有公开的预设</p>
  }
  return (
    <div className="border-border text-muted flex min-h-[240px] flex-col items-center justify-center gap-3 border-t text-[14px]">
      {body}
    </div>
  )
}

function AuthorNameNotice() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) {
      return
    }
    setSaving(true)
    setError(null)
    try {
      await setAuthorName({ data: name })
      forgetViewer()
      await router.invalidate()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '署名保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="bg-surface mb-4 flex items-center gap-4 rounded-[20px] px-5 py-4 max-[1100px]:flex-wrap max-md:gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium">填写署名</p>
        <p className="text-muted mt-0.5 text-[13px]">保存预设前需要署名，会显示在公开预设上。</p>
      </div>
      {error ? <p className="text-negative text-[13px]">{error}</p> : null}
      <TextInput
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={MAX_NICKNAME_LENGTH}
        placeholder="你的署名"
        aria-label="署名"
        className="w-[220px] max-md:min-w-0 max-md:flex-1"
      />
      <Button variant="primary" type="submit" disabled={saving || !name.trim()}>
        保存署名
      </Button>
    </form>
  )
}
