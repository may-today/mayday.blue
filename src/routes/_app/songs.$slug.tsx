// One song's lyrics: a toolbar, the lyric text set for reading, and on wide
// screens a rail with the presets made for this song.
import { Link, createFileRoute, useRouteContext } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'

import { BackIcon, CheckIcon, CopyIcon, ExpandIcon, PlusIcon } from '../../components/icons.tsx'
import { StageMode } from '../../components/stage-mode.tsx'
import { Strip } from '../../components/strip.tsx'
import { Button, EmptyBlock, Segmented } from '../../components/ui.tsx'
import {
  formatSongLength,
  getLineText,
  getLyricText,
  getToneOptions,
  groupLyricBlocks,
} from '../../domain/song.ts'
import type { LyricLine, Song, ToneIndex } from '../../domain/song.ts'
import { formatDuration } from '../../lib/format.ts'
import { listSongPresets } from '../../lib/preset.functions.ts'
import { getSong } from '../../lib/song.functions.ts'
import type { PresetSummary } from '../../lib/types.ts'

const ClockIcon = () => (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </svg>
)

const SONG_STALE_MS = 60 * 60 * 1000
const COPIED_MS = 1600
/** 闽南语 songs carry Tâi-lô romanization first and a pinyin-style reading second. */
const BANLAM_TONE_LABELS: Record<ToneIndex, string> = { 0: '原文', 1: '台罗', 2: '拼音' }
const TONE_LABELS: Record<ToneIndex, string> = { 0: '原文', 1: '拼音', 2: '拼音 2' }

const toneFor = (line: LyricLine, tone: ToneIndex): string | null => {
  if (tone === 0) {
    return null
  }
  const text = getLineText(line, tone)
  return text === line.text ? null : text
}

const LyricRow = ({ line, tone, times }: { line: LyricLine; tone: ToneIndex; times: boolean }) => {
  if (!line.text.trim()) {
    // An empty line is a pause in the song: keep it as a gap.
    return <div aria-hidden="true" className="h-8" />
  }
  const toned = toneFor(line, tone)
  return (
    <div className="flex gap-5 max-md:gap-3">
      {times ? (
        <span className="num text-faint w-12 shrink-0 pt-[0.55em] text-right font-mono text-[12px]">
          {formatSongLength(line.time)}
        </span>
      ) : null}
      <p className="min-w-0 py-0.5">
        <span className="block text-[21px] leading-[1.7] max-md:text-[18px]">{line.text}</span>
        {toned ? <span className="text-muted block pb-1.5 text-[15px] leading-normal">{toned}</span> : null}
      </p>
    </div>
  )
}

const Lyrics = ({ song, tone, times }: { song: Song; tone: ToneIndex; times: boolean }) => {
  const hasText = song.detail.some((line) => line.text.trim())
  if (!hasText) {
    return <EmptyBlock>这首歌还没有歌词</EmptyBlock>
  }
  // Leading and trailing gaps carry no meaning on the page.
  const first = song.detail.findIndex((line) => line.text.trim())
  const last = song.detail.length - [...song.detail].reverse().findIndex((line) => line.text.trim())
  const blocks = groupLyricBlocks(song.detail.slice(first, last))
  return (
    <div className="flex flex-col">
      {blocks.map((block) => (
        <div
          key={`${block.lines[0]?.time}-${block.chorus}`}
          className={`border-l-2 pl-6 max-md:pl-4 ${block.chorus ? 'border-accent text-text' : 'border-transparent text-[#e8e8e8]'}`}
        >
          {block.lines.map((line, index) => (
            <LyricRow
              // Lines can repeat word for word; time plus position is unique.
              // oxlint-disable-next-line no-array-index-key
              key={`${line.time}-${index}`}
              line={line}
              tone={tone}
              times={times}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

const PresetRow = ({ preset }: { preset: PresetSummary }) => (
  <Link
    to="/presets/$id"
    params={{ id: preset.id }}
    className="hover:bg-active block rounded-[14px] p-3 transition-colors"
  >
    <Strip strip={preset.strip} className="h-2.5" />
    <span className="mt-2.5 flex items-baseline gap-2">
      <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{preset.name}</span>
      <span className="num text-faint text-[12px]">{formatDuration(preset.durationMs)}</span>
    </span>
    <span className="text-faint mt-0.5 block truncate text-[12px]">
      {preset.mine ? '我' : (preset.author.name ?? '未署名')}
      {preset.subName ? ` · ${preset.subName}` : ''}
    </span>
  </Link>
)

type PresetState =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; mine: PresetSummary[]; public: PresetSummary[]; anyPublic: boolean }

const PresetRail = ({ slug }: { slug: string }) => {
  const { viewer } = useRouteContext({ from: '__root__' })
  const [state, setState] = useState<PresetState>({ kind: 'loading' })

  useEffect(() => {
    if (!viewer) {
      return
    }
    let cancelled = false
    setState({ kind: 'loading' })
    listSongPresets({ data: slug })
      .then((result) => {
        if (!cancelled) {
          setState({
            anyPublic: result.public.length > 0,
            kind: 'ready',
            mine: result.mine,
            // Your own public presets are already listed under 我的.
            public: result.public.filter((preset) => !preset.mine),
          })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState({ kind: 'failed' })
        }
      })
    return () => {
      cancelled = true
    }
  }, [slug, viewer])

  const create = (
    <Link
      to="/edit/new"
      search={{ song: slug }}
      className="bg-active hover:bg-raised inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium"
    >
      <PlusIcon size={14} /> 用这首歌做预设
    </Link>
  )

  let body = null
  if (!viewer) {
    body = (
      <div className="bg-surface rounded-[14px] p-4 text-[14px] leading-relaxed">
        <p className="text-muted">登录后可以看到你和大家用这首歌做的应援灯预设。</p>
        <Link to="/login" className="bg-active hover:bg-raised mt-3 inline-flex h-8 items-center rounded-full px-3 text-[13px] font-medium">
          扫码登录
        </Link>
      </div>
    )
  } else if (state.kind === 'loading') {
    body = <p className="text-faint px-3 text-[13px]">正在加载预设…</p>
  } else if (state.kind === 'failed') {
    body = <EmptyBlock>预设加载失败，稍后再试</EmptyBlock>
  } else {
    body = (
      <>
        {state.mine.length > 0 ? (
          <section className="mb-5">
            <h3 className="text-muted mb-1 px-3 text-[13px]">
              我的 <span className="num text-faint">{state.mine.length}</span>
            </h3>
            {state.mine.map((preset) => (
              <PresetRow key={preset.id} preset={preset} />
            ))}
          </section>
        ) : null}
        <section>
          <h3 className="text-muted mb-1 px-3 text-[13px]">
            公开 <span className="num text-faint">{state.public.length}</span>
          </h3>
          {state.public.length > 0 ? (
            state.public.map((preset) => <PresetRow key={preset.id} preset={preset} />)
          ) : (
            <EmptyBlock action={create}>
              {state.anyPublic ? '还没有其他人公开这首歌的预设' : '这首歌还没有公开的预设'}
            </EmptyBlock>
          )}
        </section>
      </>
    )
  }

  return (
    <aside className="border-border w-[320px] shrink-0 border-l px-4 pt-6 pb-10 max-[1399px]:hidden">
      <div className="sticky top-6">
        <h2 className="mb-4 px-3 text-[15px] font-semibold">这首歌的预设</h2>
        {body}
      </div>
    </aside>
  )
}

const SongPage = () => {
  const song = Route.useLoaderData()
  const toneOptions = getToneOptions(song.detail)
  const [tone, setTone] = useState<ToneIndex>(0)
  const [times, setTimes] = useState(false)
  const [copied, setCopied] = useState(false)
  const [stage, setStage] = useState(false)
  const activeTone = toneOptions.includes(tone) ? tone : 0
  const closeStage = useCallback(() => setStage(false), [])

  useEffect(() => {
    if (!copied) {
      return
    }
    const timer = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${song.title}\n\n${getLyricText(song.detail, activeTone)}`)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const { meta } = song
  const facts: [string, string][] = [
    ['专辑', meta.album ?? ''],
    ['年份', meta.year ? String(meta.year) : ''],
    ['作词', meta.lyricist ?? ''],
    ['作曲', meta.composer ?? ''],
    ['时长', formatSongLength(meta.length)],
  ]
  const hasLyrics = song.detail.some((line) => line.text.trim())

  return (
    <div className="flex min-h-full">
      <div className="min-w-0 flex-1">
        <div className="border-border bg-ground sticky top-0 z-10 flex h-16 items-center gap-2 border-b px-7 max-[900px]:top-12 max-md:h-14 max-md:px-4">
          {/* On phones the song list is a separate screen; this goes back to it. */}
          <Link
            to="/songs"
            aria-label="返回歌曲列表"
            className="text-muted hover:text-text hover:bg-active -ml-2 hidden size-8 shrink-0 items-center justify-center rounded-full max-md:inline-flex"
          >
            <BackIcon />
          </Link>
          {toneOptions.length > 1 ? (
            <Segmented
              label="歌词注音"
              value={String(activeTone) as `${ToneIndex}`}
              options={toneOptions.map((option) => ({ label: (song.meta.banlam ? BANLAM_TONE_LABELS : TONE_LABELS)[option], value: String(option) as `${ToneIndex}` }))}
              onChange={(value) => setTone(Number(value) as ToneIndex)}
            />
          ) : null}
          {hasLyrics ? (
            <button
              type="button"
              aria-pressed={times}
              onClick={() => setTimes((value) => !value)}
              aria-label="时间"
              className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors max-md:px-2.5 ${times ? 'bg-raised text-text' : 'text-muted hover:bg-active hover:text-text'}`}
            >
              <ClockIcon /> <span className="max-md:hidden">时间</span>
            </button>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" onClick={copy} disabled={!hasLyrics} aria-label={copied ? '已复制' : '复制歌词'} className="max-md:px-2.5">
              {copied ? <CheckIcon /> : <CopyIcon />}
              <span className="max-md:hidden">{copied ? '已复制' : '复制歌词'}</span>
            </Button>
            <Button variant="secondary" onClick={() => setStage(true)} aria-label="舞台模式" className="max-md:px-2.5">
              <ExpandIcon /> <span className="max-md:hidden">舞台模式</span>
            </Button>
            {/* The editor needs a bigger screen; see EditorScreenNotice. */}
            <Link
              to="/edit/new"
              search={{ song: song.slug }}
              className="bg-text text-ground inline-flex h-9 items-center max-md:hidden gap-1.5 rounded-full px-4 text-[14px] font-medium whitespace-nowrap hover:bg-[#e6e6e6]"
            >
              <PlusIcon /> 用这首歌做预设
            </Link>
          </div>
        </div>

        <article className="max-w-[880px] px-7 pt-10 pb-24 max-md:px-4 max-md:pt-6 max-md:pb-16 min-[1600px]:px-14">
          <header className="mb-10 max-md:mb-8">
            <h1 className="font-display text-[44px] leading-[1.15] break-words max-md:text-[32px]">{song.title}</h1>
            <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5 text-[13px]">
              {facts
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div key={label} className="flex gap-1.5">
                    <dt className="text-faint">{label}</dt>
                    <dd className={`text-muted ${label === '专辑' ? 'font-display' : ''} ${label === '年份' || label === '时长' ? 'num' : ''}`}>
                      {value}
                    </dd>
                  </div>
                ))}
            </dl>
          </header>
          <Lyrics song={song} tone={activeTone} times={times} />
        </article>
      </div>

      <PresetRail slug={song.slug} />

      {stage ? <StageMode song={song} tone={activeTone} onClose={closeStage} /> : null}
    </div>
  )
}

export const Route = createFileRoute('/_app/songs/$slug')({
  component: SongPage,
  loader: ({ params }): Promise<Song> => getSong({ data: params.slug }),
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData ? `${loaderData.title} · Mayday Blue` : 'Mayday Blue' }],
  }),
  notFoundComponent: () => (
    <div className="px-7 pt-10 max-md:px-4">
      <EmptyBlock>没有找到这首歌</EmptyBlock>
    </div>
  ),
  staleTime: SONG_STALE_MS,
})
