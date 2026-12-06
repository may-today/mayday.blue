// Master–detail for the lyric library: a sticky, independently scrolling song
// list on the left (search + albums), the selected song on the right.
import { Link, Outlet, createFileRoute, useNavigate, useParams } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { SearchIcon } from '../../components/icons.tsx'
import { Kbd, Segmented } from '../../components/ui.tsx'
import { formatSongLength, groupByIndex, groupByYear } from '../../domain/song.ts'
import type { Album, LyricMatch, SongGroup, SongSummary, YearOrder } from '../../domain/song.ts'
import { listAlbums, listSongIndex, searchSongs } from '../../lib/song.functions.ts'

/** The catalogue changes with app releases, not during a visit. */
const CATALOGUE_STALE_MS = 60 * 60 * 1000
const SEARCH_DEBOUNCE_MS = 250
const LYRIC_SEARCH_MIN = 2
const WHITESPACE = /\s+/gu

const normalize = (value: string): string => value.replaceAll(WHITESPACE, '').toLowerCase()

type BrowseMode = 'index' | 'album' | 'year'

/** The same three ways to browse as the mini program's home page. */
const BROWSE_MODES = [
  { label: '按歌名', value: 'index' },
  { label: '按专辑', value: 'album' },
  { label: '按发行时间', value: 'year' },
] as const

const albumGroups = (albums: readonly Album[]): SongGroup[] =>
  albums.map((album) => ({ id: album.id, label: album.title, songs: album.songs }))

/** Next to each title: the year when listed by name, the album when listed by year. */
const songNote = (mode: BrowseMode, song: SongSummary): string | undefined => {
  if (mode === 'index') {
    return song.meta.year === undefined ? undefined : String(song.meta.year)
  }
  if (mode === 'year') {
    return song.meta.album ?? '单曲'
  }
  return undefined
}

const isTypingTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/gu

/** Marks the query inside a lyric line, ignoring whitespace like the search does. */
const Highlight = ({ text, query }: { text: string; query: string }) => {
  const chars = [...normalize(query)].map((char) => char.replaceAll(REGEX_SPECIAL, String.raw`\$&`))
  const found = chars.length > 0 ? new RegExp(chars.join(String.raw`\s*`), 'iu').exec(text) : null
  if (!found) {
    return <>{text}</>
  }
  const end = found.index + found[0].length
  return (
    <>
      {text.slice(0, found.index)}
      <mark className="text-accent bg-transparent">{found[0]}</mark>
      {text.slice(end)}
    </>
  )
}

const SongRow = ({ song, current, children }: { song: { slug: string }; current: boolean; children: ReactNode }) => (
  <Link
    to="/songs/$slug"
    params={{ slug: song.slug }}
    data-song-row={song.slug}
    aria-current={current ? 'page' : undefined}
    className={`flex scroll-mt-12 scroll-mb-4 rounded-[10px] px-3 transition-colors ${current ? 'bg-active text-text' : 'text-[#d6d6d6] hover:bg-[#161616] hover:text-text'}`}
  >
    {children}
  </Link>
)

const TrackRow = ({ song, current, note }: { song: SongSummary; current: boolean; note?: string }) => (
  <SongRow song={song} current={current}>
    <span className="flex h-9 min-w-0 flex-1 items-center gap-3 max-md:h-11">
      <span className="font-display min-w-0 truncate text-[15px]">{song.title}</span>
      {note ? <span className="font-display text-faint min-w-0 truncate text-[12px]">{note}</span> : null}
      <span className="num text-faint ml-auto text-[12px]">{formatSongLength(song.meta.length)}</span>
    </span>
  </SongRow>
)

const GroupHeader = ({ children }: { children: ReactNode }) => (
  <div className="bg-ground sticky top-0 z-10 flex h-11 items-end gap-2 px-3 pb-1.5 text-[14px]">{children}</div>
)

interface LyricState {
  query: string
  matches: LyricMatch[]
}

const SongsLayout = () => {
  const { albums, songs } = Route.useLoaderData()
  const [mode, setMode] = useState<BrowseMode>('index')
  const [yearOrder, setYearOrder] = useState<YearOrder>('newest')
  const groups = useMemo(() => {
    if (mode === 'album') {
      return albumGroups(albums)
    }
    return mode === 'year' ? groupByYear(songs, yearOrder) : groupByIndex(songs)
  }, [albums, mode, songs, yearOrder])
  const navRef = useRef<HTMLElement>(null)
  const { slug } = useParams({ strict: false })
  const navigate = useNavigate()
  const searchRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [lyrics, setLyrics] = useState<LyricState>({ matches: [], query: '' })

  const trimmed = query.trim()
  const needle = normalize(trimmed)

  const titleMatches = useMemo(() => {
    if (!needle) {
      return []
    }
    return songs.filter((song) => normalize(song.title).includes(needle) || song.slug.includes(needle))
  }, [songs, needle])

  useEffect(() => {
    if (trimmed.length < LYRIC_SEARCH_MIN) {
      return
    }
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const result = await searchSongs({ data: trimmed })
        if (!cancelled) {
          setLyrics({ matches: result.lyrics, query: trimmed })
        }
      } catch {
        if (!cancelled) {
          setLyrics({ matches: [], query: trimmed })
        }
      }
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [trimmed])

  const lyricsReady = trimmed.length >= LYRIC_SEARCH_MIN && lyrics.query === trimmed
  const lyricMatches = useMemo(() => {
    if (!lyricsReady) {
      return []
    }
    const shown = new Set(titleMatches.map((song) => song.slug))
    return lyrics.matches.filter((match) => !shown.has(match.slug))
  }, [lyrics.matches, lyricsReady, titleMatches])

  /** The rows ↑/↓ walk through, in on-screen order. */
  const visible = useMemo(
    () =>
      needle
        ? [...titleMatches.map((song) => song.slug), ...lyricMatches.map((match) => match.slug)]
        : groups.flatMap((group) => group.songs.map((song) => song.slug)),
    [groups, lyricMatches, needle, titleMatches]
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
        return
      }
      const inSearch = event.target === searchRef.current
      if (event.key === '/' && !isTypingTarget(event.target)) {
        event.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
        return
      }
      if (inSearch && event.key === 'Escape') {
        if (query) {
          setQuery('')
        } else {
          searchRef.current?.blur()
        }
        return
      }
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
      const enter = inSearch && event.key === 'Enter'
      if ((step === undefined && !enter) || (!inSearch && isTypingTarget(event.target)) || visible.length === 0) {
        return
      }
      event.preventDefault()
      const at = slug ? visible.indexOf(slug) : -1
      let next = 0
      if (step !== undefined && at >= 0) {
        next = Math.min(visible.length - 1, Math.max(0, at + step))
      } else if (step === -1) {
        next = visible.length - 1
      }
      if (enter && at >= 0) {
        return
      }
      const target = visible[next]
      if (target && target !== slug) {
        void navigate({ params: { slug: target }, to: '/songs/$slug' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate, query, slug, visible])

  // Keep the current row in view, also when it was reached by keyboard.
  useEffect(() => {
    if (!slug) {
      return
    }
    document
      .querySelector(`[data-song-row="${CSS.escape(slug)}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [slug, needle])

  const songCount = songs.length
  const showRail = !needle && mode === 'index'

  const changeMode = (next: BrowseMode) => {
    setMode(next)
    navRef.current?.scrollTo({ top: 0 })
  }
  const jumpTo = (id: string) => {
    document.querySelector(`[data-group="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'start' })
  }

  return (
    // On phones the list and the song take turns: the list at /songs, the song alone at /songs/$slug.
    <div className="flex min-h-dvh max-[900px]:min-h-[calc(100dvh-48px)]">
      <aside
        className={`border-border sticky top-0 flex h-dvh w-[340px] shrink-0 flex-col border-r max-[1100px]:w-[280px] max-[900px]:top-12 max-[900px]:h-[calc(100dvh-48px)] max-md:w-full max-md:border-r-0 ${slug ? 'max-md:hidden' : ''}`}
      >
        <div className="border-border flex h-16 shrink-0 items-center border-b px-4">
          <label className="relative block w-full">
            <span className="sr-only">搜索歌名或歌词</span>
            <SearchIcon className="text-faint pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`搜索 ${songCount} 首歌的歌名或歌词`}
              autoComplete="off"
              spellCheck={false}
              className="bg-surface placeholder:text-faint h-9 w-full rounded-full pr-10 pl-9 focus-visible:outline-offset-0 text-[14px] outline-none max-md:text-[16px] [&::-webkit-search-cancel-button]:hidden"
            />
            <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 max-md:hidden">
              <Kbd>/</Kbd>
            </span>
          </label>
        </div>

        {needle ? null : (
          <div className="flex h-12 shrink-0 items-center justify-between gap-2 px-3">
            <Segmented label="歌曲排列方式" value={mode} options={BROWSE_MODES} onChange={changeMode} />
            {mode === 'year' ? (
              <button
                type="button"
                onClick={() => setYearOrder(yearOrder === 'newest' ? 'oldest' : 'newest')}
                aria-label={yearOrder === 'newest' ? '改为从旧到新' : '改为从新到旧'}
                className="text-muted hover:text-text h-8 shrink-0 cursor-pointer px-1 text-[12px] whitespace-nowrap"
              >
                {yearOrder === 'newest' ? '从新到旧' : '从旧到新'}
              </button>
            ) : null}
          </div>
        )}

        <div className="relative flex min-h-0 flex-1">
          <nav
            ref={navRef}
            aria-label="歌曲列表"
            className={`min-h-0 flex-1 overflow-y-auto pb-6 pl-2 ${showRail ? 'pr-7' : 'pr-2'}`}
          >
            {needle ? (
              <>
                <GroupHeader>
                  <span className="text-muted">歌名</span>
                  <span className="num text-faint">{titleMatches.length}</span>
                </GroupHeader>
                {titleMatches.length > 0 ? (
                  titleMatches.map((song) => (
                    <TrackRow key={song.slug} song={song} current={song.slug === slug} note={song.meta.album} />
                  ))
                ) : (
                  <p className="text-faint px-3 py-2 text-[13px]">没有歌名包含“{trimmed}”</p>
                )}

                {trimmed.length >= LYRIC_SEARCH_MIN ? (
                  <>
                    <GroupHeader>
                      <span className="text-muted">歌词</span>
                      {lyricsReady ? <span className="num text-faint">{lyricMatches.length}</span> : null}
                    </GroupHeader>
                    {lyricsReady ? null : <p className="text-faint px-3 py-2 text-[13px]">正在搜索歌词…</p>}
                    {lyricsReady && lyricMatches.length === 0 ? (
                      <p className="text-faint px-3 py-2 text-[13px]">没有歌词包含“{trimmed}”</p>
                    ) : null}
                    {lyricMatches.map((match) => (
                      <SongRow key={match.slug} song={match} current={match.slug === slug}>
                        <span className="flex min-w-0 flex-1 flex-col py-2">
                          <span className="font-display truncate text-[15px]">{match.title}</span>
                          <span className="text-muted truncate text-[13px] leading-relaxed">
                            <Highlight text={match.line} query={trimmed} />
                          </span>
                        </span>
                      </SongRow>
                    ))}
                  </>
                ) : (
                  <p className="text-faint px-3 pt-4 text-[13px]">输入两个字以上，也会搜索歌词</p>
                )}
              </>
            ) : (
              groups.map((group) => (
                <section key={group.id} aria-label={group.label} data-group={group.id}>
                  <GroupHeader>
                    <span className={`text-muted truncate ${mode === 'album' ? 'font-display' : 'num'}`}>{group.label}</span>
                    {mode === 'album' ? <span className="num text-faint">{group.songs.length} 首</span> : null}
                  </GroupHeader>
                  {group.songs.map((song) => (
                    <TrackRow key={song.slug} song={song} current={song.slug === slug} note={songNote(mode, song)} />
                  ))}
                </section>
              ))
            )}
          </nav>
          {showRail ? (
            // A–Z quick jump along the right edge, like the mini program.
            <div aria-label="字母索引" className="absolute top-0 right-1 bottom-0 flex w-5 flex-col items-center justify-center">
              {groups.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => jumpTo(group.id)}
                  aria-label={`跳到 ${group.label}`}
                  className="num text-faint hover:text-text flex h-[18px] w-5 cursor-pointer items-center justify-center text-[11px]"
                >
                  {group.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="border-border text-faint flex h-10 shrink-0 items-center gap-3 border-t px-5 text-[12px] max-[1100px]:hidden">
          <span className="flex items-center gap-1.5">
            <Kbd>/</Kbd> 搜索
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> 切换歌曲
          </span>
        </div>
      </aside>

      <div className={`min-w-0 flex-1 ${slug ? '' : 'max-md:hidden'}`}>
        <Outlet />
      </div>
    </div>
  )
}

export const Route = createFileRoute('/_app/songs')({
  component: SongsLayout,
  head: () => ({ meta: [{ title: '歌词 · Mayday Blue' }] }),
  loader: async () => {
    const [albums, songs] = await Promise.all([listAlbums(), listSongIndex()])
    return { albums, songs }
  },
  preloadStaleTime: CATALOGUE_STALE_MS,
  staleTime: CATALOGUE_STALE_MS,
})
