import { Link, createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import type { ErrorComponentProps } from '@tanstack/react-router'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react'

import { PageHeader } from '../../components/app-shell.tsx'
import {
  BackIcon,
  CheckIcon,
  CopyIcon,
  EditIcon,
  GlobeIcon,
  HeartFilledIcon,
  HeartIcon,
  LockIcon,
  PauseIcon,
  PlayIcon,
  SkipBackIcon,
  TrashIcon,
} from '../../components/icons.tsx'
import { Button, Dialog, Kbd, Pill } from '../../components/ui.tsx'
import { useTransport } from '../../components/use-transport.ts'
import type { Transport } from '../../components/use-transport.ts'
import { OFF_COLOR, colorAt, colorPoints, formatTime, parsePreset, presetDuration } from '../../domain/mbp.ts'
import type { ColorPoint } from '../../domain/mbp.ts'
import type { Song } from '../../domain/song.ts'
import {
  OFF_CSS,
  RAINBOW_CSS,
  colorLabel,
  isFlashColor,
  lineIndexAt,
  presetLines,
  songLyricLines,
  swatchBackground,
} from '../../domain/timeline.ts'
import type { TimedLine } from '../../domain/timeline.ts'
import { formatDate, formatDuration } from '../../lib/format.ts'
import { getPreset, removePreset, setPresetFavorite } from '../../lib/preset.functions.ts'
import { getSong } from '../../lib/song.functions.ts'

const NUDGE_MS = 500
const BIG_NUDGE_MS = 5000
/** Flash colours blink at about 4 Hz: 125 ms lit, 125 ms dark. */
const FLASH_HALF_PERIOD_MS = 125
/** One full hue turn of the rainbow every two seconds. */
const RAINBOW_DEGREES_PER_MS = 0.18
const COPIED_MS = 1500
const FULL_TURN = 360

const loadSong = async (slug: string | undefined | null): Promise<Song | null> => {
  if (!slug) {
    return null
  }
  try {
    return await getSong({ data: slug })
  } catch {
    return null
  }
}

export const Route = createFileRoute('/_app/presets/$id')({
  beforeLoad: ({ context }) => {
    if (!context.viewer) {
      throw redirect({ to: '/login' })
    }
  },
  loader: async ({ params }) => {
    const preset = await getPreset({ data: params.id })
    const { lyrics } = parsePreset(preset.content).document
    const [song, lyricsSong] = await Promise.all([
      loadSong(preset.song),
      lyrics && lyrics !== preset.song ? loadSong(lyrics) : Promise.resolve(null),
    ])
    return { lyricsSong: lyricsSong ?? song, preset, song }
  },
  head: ({ loaderData }) => ({
    meta: [{ title: loaderData ? `${loaderData.preset.name} · Mayday Blue` : 'Mayday Blue' }],
  }),
  component: PresetPlayer,
  errorComponent: PresetError,
})

function PresetError({ error }: ErrorComponentProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <PageHeader title="预设" />
      <div className="text-muted flex flex-1 flex-col items-center justify-center gap-4 text-[14px]">
        <p>打不开这个预设：{error instanceof Error && error.message ? error.message : '可能已被删除或不再公开'}</p>
        <Link to="/presets" search={{ tab: 'mine' }} className="bg-active hover:bg-raised inline-flex h-9 items-center rounded-full px-4 font-medium">
          回到我的预设
        </Link>
      </div>
    </div>
  )
}

interface Span {
  start: number
  end: number
  color: string
}

type Row =
  | { kind: 'color'; time: number; color: string }
  | { kind: 'line'; time: number; text: string }

const colorSpans = (points: readonly ColorPoint[], duration: number): Span[] => {
  const spans: Span[] = []
  let start = 0
  let color = OFF_COLOR
  for (const point of points) {
    if (point.time > start) {
      spans.push({ color, end: point.time, start })
    }
    start = point.time
    color = point.color
  }
  if (duration > start) {
    spans.push({ color, end: duration, start })
  }
  return spans
}

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName))

/** The colour actually on screen at `time`: flashes blink while playing, rainbow cycles. */
const stageFill = (color: string, time: number, playing: boolean): string => {
  if (playing && isFlashColor(color) && Math.floor(time / FLASH_HALF_PERIOD_MS) % 2 === 1) {
    return OFF_CSS
  }
  const css = swatchBackground(color)
  if (css === RAINBOW_CSS) {
    return `hsl(${Math.round(time * RAINBOW_DEGREES_PER_MS) % FULL_TURN} 85% 55%)`
  }
  return css
}

function PresetPlayer() {
  const { preset, song, lyricsSong } = Route.useLoaderData()
  const navigate = useNavigate()

  const document_ = useMemo(() => parsePreset(preset.content).document, [preset.content])
  const points = useMemo(() => colorPoints(document_), [document_])
  const lines = useMemo(
    () => presetLines(document_, songLyricLines(lyricsSong?.detail)),
    [document_, lyricsSong]
  )
  const duration = Math.max(presetDuration(document_), preset.durationMs, lines.at(-1)?.time ?? 0, 1)
  const spans = useMemo(() => colorSpans(points, duration), [points, duration])
  const rows = useMemo<Row[]>(
    () =>
      [
        ...points.map((point): Row => ({ color: point.color, kind: 'color', time: point.time })),
        ...lines.map((line): Row => ({ kind: 'line', text: line.text, time: line.time })),
      ].sort((a, b) => a.time - b.time || (a.kind === 'color' ? -1 : 1)),
    [points, lines]
  )

  const transport = useTransport(duration)
  const { time, playing, toggle, nudge, seek } = transport

  const [favorite, setFavorite] = useState(preset.favorite)
  const [copied, setCopied] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => setFavorite(preset.favorite), [preset.favorite])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) {
        return
      }
      if (window.document.querySelector('dialog[open]')) {
        return
      }
      if (event.key === ' ') {
        event.preventDefault()
        toggle()
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        const step = event.shiftKey ? BIG_NUDGE_MS : NUDGE_MS
        nudge(event.key === 'ArrowLeft' ? -step : step)
      } else if (event.key === 'Home') {
        event.preventDefault()
        seek(0)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle, nudge, seek])

  const toggleFavorite = async () => {
    const next = !favorite
    setFavorite(next)
    try {
      await setPresetFavorite({ data: { favorite: next, id: preset.id } })
    } catch {
      setFavorite(!next)
    }
  }

  const copyId = async () => {
    await navigator.clipboard.writeText(preset.id)
    setCopied(true)
    setTimeout(() => setCopied(false), COPIED_MS)
  }

  const confirmRemove = async () => {
    setDeleting(true)
    try {
      await removePreset({ data: preset.id })
      await navigate({ search: { tab: 'mine' }, to: '/presets' })
    } finally {
      setDeleting(false)
    }
  }

  const lineIndex = lineIndexAt(lines, time)
  const current = lines[lineIndex]
  const next = lines[lineIndex + 1]
  const currentColor = colorAt(points, time)
  const backTab = preset.mine ? 'mine' : favorite ? 'favorites' : 'discover'

  return (
    <div className="flex min-h-dvh flex-col">
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <Link
              to="/presets"
              search={{ tab: backTab }}
              aria-label="返回预设列表"
              title="返回预设列表"
              className="text-muted hover:text-text hover:bg-active -ml-2 inline-flex size-8 items-center justify-center rounded-full"
            >
              <BackIcon />
            </Link>
            <span className="truncate">{preset.name}</span>
          </span>
        }
        meta={preset.subName ?? undefined}
      />

      <div className="grid flex-1 grid-cols-[minmax(0,1fr)_360px] gap-6 px-7 py-6 max-[1180px]:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-label="预览" className="bg-surface rounded-[20px] p-5">
            <Stage points={points} transport={transport} />

            <div className="flex min-h-[112px] flex-col justify-center px-1 pt-6 pb-4">
              <p className="truncate text-[clamp(24px,2.2vw,40px)] leading-tight font-semibold">
                {current?.text ?? <span className="text-faint font-normal">{lines.length > 0 ? '等待第一句…' : '这个预设没有歌词或文字提示'}</span>}
              </p>
              <p className="text-faint mt-2 truncate text-[clamp(16px,1.2vw,20px)]">{next?.text ?? ' '}</p>
            </div>

            <div className="flex items-center gap-3 pb-4">
              <button
                type="button"
                onClick={toggle}
                aria-label={playing ? '暂停' : '播放'}
                title={playing ? '暂停（空格）' : '播放（空格）'}
                className="bg-text text-ground inline-flex size-11 cursor-pointer items-center justify-center rounded-full hover:bg-[#e6e6e6]"
              >
                {playing ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
              </button>
              <button
                type="button"
                onClick={() => seek(0)}
                aria-label="回到开头"
                title="回到开头（Home）"
                className="text-muted hover:text-text hover:bg-active inline-flex size-9 cursor-pointer items-center justify-center rounded-full"
              >
                <SkipBackIcon />
              </button>
              <p className="ml-1 font-mono text-[15px]">
                <span className="text-text">{formatTime(time)}</span>
                <span className="text-faint"> / {formatTime(duration)}</span>
              </p>
              <p className="text-muted ml-auto flex items-center gap-2 text-[13px]">
                <span
                  aria-hidden="true"
                  className="inline-block size-3 rounded-full"
                  style={{ background: swatchBackground(currentColor) }}
                />
                {colorLabel(currentColor)}
              </p>
              <p className="text-faint flex items-center gap-1.5 text-[12px] max-[1400px]:hidden">
                <Kbd>空格</Kbd> 播放
                <Kbd>←</Kbd>
                <Kbd>→</Kbd> 0.5 秒
                <Kbd>Shift</Kbd> 5 秒
                <Kbd>Home</Kbd> 开头
              </p>
            </div>

            <Scrubber spans={spans} lines={lines} duration={duration} transport={transport} />
          </section>

          <TimelineList rows={rows} time={time} playing={playing} onSeek={seek} />
        </div>

        <aside className="flex flex-col gap-4">
          <section className="bg-surface rounded-[20px] p-6">
            <h2 className="text-[18px] leading-snug font-semibold break-words">{preset.name}</h2>
            {preset.subName ? <p className="text-muted mt-1 text-[14px]">{preset.subName}</p> : null}

            <dl className="mt-5 grid grid-cols-[72px_1fr] gap-x-3 gap-y-2.5 text-[14px]">
              <Meta label="歌曲">
                {preset.song ? (
                  <Link to="/songs/$slug" params={{ slug: preset.song }} className="font-display text-[15px] hover:underline">
                    {song?.title ?? preset.song}
                  </Link>
                ) : (
                  <span className="text-muted">自制</span>
                )}
              </Meta>
              <Meta label="作者">{preset.mine ? `${preset.author.name ?? '未署名'}（我）` : (preset.author.name ?? '未署名')}</Meta>
              <Meta label="时长">
                <span className="num">{formatDuration(preset.durationMs)}</span>
              </Meta>
              <Meta label="颜色点">
                <span className="num">{preset.colorCount}</span>
              </Meta>
              <Meta label="可见">
                {preset.public ? (
                  <Pill tone="accent">
                    <GlobeIcon size={12} /> 公开
                  </Pill>
                ) : (
                  <Pill>
                    <LockIcon size={12} /> 仅自己
                  </Pill>
                )}
              </Meta>
              <Meta label="创建于">
                <span className="num">{formatDate(preset.createdAt)}</span>
              </Meta>
              <Meta label="更新于">
                <span className="num">{formatDate(preset.updatedAt)}</span>
              </Meta>
            </dl>

            {preset.description ? (
              <p className="text-muted border-border mt-5 border-t pt-4 text-[14px] leading-relaxed whitespace-pre-wrap">
                {preset.description}
              </p>
            ) : null}

            <div className="mt-6 flex flex-wrap gap-2">
              <Button variant={favorite ? 'secondary' : 'primary'} onClick={toggleFavorite} aria-pressed={favorite}>
                {favorite ? <HeartFilledIcon /> : <HeartIcon />}
                {favorite ? '已收藏' : '收藏'}
              </Button>
              {preset.mine ? (
                <Button onClick={() => navigate({ params: { id: preset.id }, to: '/edit/$id' })}>
                  <EditIcon /> 编辑
                </Button>
              ) : null}
              <Button onClick={() => navigate({ search: { from: preset.id }, to: '/edit/new' })}>
                <CopyIcon /> 复制为新预设
              </Button>
            </div>

            <div className="border-border mt-5 flex items-center gap-2 border-t pt-4">
              <code className="text-faint min-w-0 flex-1 truncate font-mono text-[12px]">{preset.id}</code>
              <Button size="sm" variant="ghost" onClick={copyId} title="在小程序里搜索时可直接粘贴 ID">
                {copied ? <CheckIcon /> : <CopyIcon />}
                {copied ? '已复制' : '复制 ID'}
              </Button>
              {preset.mine ? (
                <Button size="sm" variant="ghost" onClick={() => setRemoving(true)} className="hover:text-negative">
                  <TrashIcon /> 删除
                </Button>
              ) : null}
            </div>
          </section>

          <p className="text-faint px-2 text-[13px] leading-relaxed">
            这里只是预览，不会点亮现场的荧光棒。浏览器无法向荧光棒广播，用小程序连接荧光棒播放。
          </p>
        </aside>
      </div>

      <Dialog open={removing} onClose={() => setRemoving(false)} title="删除预设">
        <p className="text-muted mb-6 text-[14px] leading-relaxed">
          确定删除“<span className="text-text">{preset.name}</span>”吗？删除后小程序里也无法再使用，不能恢复。
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setRemoving(false)}>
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

const Meta = ({ label, children }: { label: string; children: ReactNode }) => (
  <>
    <dt className="text-faint">{label}</dt>
    <dd className="min-w-0 truncate">{children}</dd>
  </>
)

/** The lightstick preview, painted every frame outside React so flashes blink smoothly. */
function Stage({ points, transport }: { points: readonly ColorPoint[]; transport: Transport }) {
  const panelRef = useRef<HTMLDivElement>(null)
  const offRef = useRef<HTMLSpanElement>(null)
  const { subscribe, timeRef, playing } = transport

  useEffect(() => {
    const paint = (time: number) => {
      const color = colorAt(points, time)
      if (panelRef.current) {
        panelRef.current.style.background = stageFill(color, time, playing)
      }
      if (offRef.current) {
        offRef.current.style.opacity = color === OFF_COLOR ? '1' : '0'
      }
    }
    paint(timeRef.current)
    return subscribe(paint)
  }, [points, playing, subscribe, timeRef])

  return (
    <div
      ref={panelRef}
      className="relative flex h-[clamp(220px,36vh,560px)] items-center justify-center rounded-[14px]"
      style={{ background: OFF_CSS }}
    >
      <span ref={offRef} className="text-faint text-[15px] transition-opacity">
        熄灯
      </span>
    </div>
  )
}

/** The colour timeline doubles as the seek bar; cue ticks sit above it. */
function Scrubber({
  spans,
  lines,
  duration,
  transport,
}: {
  spans: readonly Span[]
  lines: readonly TimedLine[]
  duration: number
  transport: Transport
}) {
  const barRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const { subscribe, timeRef, seek } = transport

  useEffect(() => {
    const move = (time: number) => {
      if (headRef.current) {
        headRef.current.style.left = `${(time / duration) * 100}%`
      }
    }
    move(timeRef.current)
    return subscribe(move)
  }, [duration, subscribe, timeRef])

  const seekTo = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = barRef.current?.getBoundingClientRect()
    if (!rect) {
      return
    }
    const fraction = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1)
    seek(Math.round((fraction * duration) / 100) * 100)
  }

  const percent = (ms: number) => `${(ms / duration) * 100}%`

  return (
    <div
      ref={barRef}
      role="slider"
      tabIndex={0}
      aria-label="播放位置"
      aria-valuemin={0}
      aria-valuemax={duration}
      aria-valuenow={Math.round(transport.time)}
      aria-valuetext={formatTime(transport.time)}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        seekTo(event)
      }}
      // Seeking with the mouse should not leave a focus ring on the bar.
      onMouseDown={(event) => event.preventDefault()}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          seekTo(event)
        }
      }}
      className="relative cursor-pointer touch-none pt-3 select-none"
    >
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-2">
        {lines.map((line) => (
          <span
            key={line.time}
            className="bg-faint absolute top-0 h-2 w-px opacity-60"
            style={{ left: percent(line.time) }}
          />
        ))}
      </div>
      <div className="relative h-7 overflow-hidden rounded-[6px]">
        {spans.map((span) => (
          <span
            key={span.start}
            className="absolute inset-y-0"
            style={{
              background: swatchBackground(span.color),
              left: percent(span.start),
              width: percent(span.end - span.start),
            }}
          />
        ))}
      </div>
      <div ref={headRef} aria-hidden="true" className="pointer-events-none absolute top-0 bottom-0 -ml-px w-0.5 bg-accent" style={{ left: 0 }} />
      <div className="text-faint mt-2 flex justify-between font-mono text-[12px]">
        <span>{formatTime(0)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  )
}

const TimelineRow = memo(function TimelineRow({
  row,
  current,
  onSeek,
}: {
  row: Row
  current: boolean
  onSeek: (time: number) => void
}) {
  return (
    <li data-current={current || undefined}>
      <button
        type="button"
        onClick={() => onSeek(row.time)}
        className={`flex h-9 w-full cursor-pointer items-center gap-4 rounded-[10px] px-3 text-left text-[14px] transition-colors ${current ? 'bg-active' : 'hover:bg-active'}`}
      >
        <span className={`w-[64px] shrink-0 font-mono text-[13px] ${current ? 'text-accent' : 'text-faint'}`}>
          {formatTime(row.time)}
        </span>
        {row.kind === 'color' ? (
          <>
            <span aria-hidden="true" className="size-3.5 shrink-0 rounded-full" style={{ background: swatchBackground(row.color) }} />
            <span className={current ? 'text-text' : 'text-muted'}>{colorLabel(row.color)}</span>
          </>
        ) : (
          <>
            <span aria-hidden="true" className="size-3.5 shrink-0" />
            <span className={`truncate ${current ? 'text-accent' : 'text-text'}`}>{row.text}</span>
          </>
        )}
      </button>
    </li>
  )
})

function TimelineList({
  rows,
  time,
  playing,
  onSeek,
}: {
  rows: readonly Row[]
  time: number
  playing: boolean
  onSeek: (time: number) => void
}) {
  const listRef = useRef<HTMLOListElement>(null)
  let currentIndex = -1
  for (const [index, row] of rows.entries()) {
    if (row.time > time) {
      break
    }
    currentIndex = index
  }

  // Keep the current row in view inside the list only, never scrolling the page.
  useEffect(() => {
    const list = listRef.current
    if (!playing || !list || currentIndex < 0) {
      return
    }
    const item = list.children[currentIndex]
    if (!(item instanceof HTMLElement)) {
      return
    }
    const top = item.offsetTop
    if (top < list.scrollTop || top + item.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTo({ behavior: 'smooth', top: top - item.offsetHeight })
    }
  }, [currentIndex, playing])

  return (
    <section aria-label="时间轴" className="bg-surface rounded-[20px] p-5">
      <header className="mb-3 flex items-baseline gap-3 px-1">
        <h2 className="text-[16px] font-semibold">时间轴</h2>
        <span className="text-faint num text-[13px]">{rows.length}</span>
        <span className="text-faint ml-auto text-[12px]">点击一行跳到那里</span>
      </header>
      {rows.length === 0 ? (
        <p className="text-muted py-8 text-center text-[14px]">这个预设还没有颜色点</p>
      ) : (
        <ol ref={listRef} className="relative max-h-[420px] overflow-y-auto">
          {rows.map((row, index) => (
            <TimelineRow
              key={`${row.kind}-${row.time}`}
              row={row}
              current={index === currentIndex}
              onSeek={onSeek}
            />
          ))}
        </ol>
      )}
    </section>
  )
}
