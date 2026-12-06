import { Link, createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import type { ErrorComponentProps } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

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
  TrashIcon,
} from '../../components/icons.tsx'
import { Button, Dialog, Pill } from '../../components/ui.tsx'
import { OFF_COLOR, colorPoints, formatTime, parsePreset, presetDuration } from '../../domain/mbp.ts'
import type { ColorPoint } from '../../domain/mbp.ts'
import type { Song } from '../../domain/song.ts'
import { colorLabel, isFlashColor, presetLines, songLyricLines, swatchBackground } from '../../domain/timeline.ts'
import type { TimedLine } from '../../domain/timeline.ts'
import { formatDate, formatDuration } from '../../lib/format.ts'
import { getPreset, removePreset, setPresetFavorite } from '../../lib/preset.functions.ts'
import { getSong } from '../../lib/song.functions.ts'

const COPIED_MS = 1500
/** Colours in the share list; the rest are summed as 其他. */
const TOP_COLORS = 6
/** Ruler marks are a whole number of these, at least ~8 across the bar. */
const RULER_STEPS_MS = [10_000, 15_000, 30_000, 60_000, 120_000, 300_000]
const FLASH_STRIPES = 'repeating-linear-gradient(90deg, transparent 0 5px, rgba(0,0,0,0.45) 5px 8px)'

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
  component: PresetDetail,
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

/** Lit time per colour, longest first; off is not a colour here. */
const colorShares = (spans: readonly Span[]): { color: string; ms: number }[] => {
  const totals = new Map<string, number>()
  for (const span of spans) {
    if (span.color !== OFF_COLOR) {
      totals.set(span.color, (totals.get(span.color) ?? 0) + span.end - span.start)
    }
  }
  return [...totals].map(([color, ms]) => ({ color, ms })).toSorted((a, b) => b.ms - a.ms)
}

function PresetDetail() {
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

  const [favorite, setFavorite] = useState(preset.favorite)
  const [copied, setCopied] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => setFavorite(preset.favorite), [preset.favorite])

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

  const backTab = preset.mine ? 'mine' : favorite ? 'favorites' : 'discover'

  return (
    <div className="flex min-h-dvh flex-col">
      <PageHeader
        title={
          <span className="flex min-w-0 items-center gap-3">
            <Link
              to="/presets"
              search={{ tab: backTab }}
              aria-label="返回预设列表"
              title="返回预设列表"
              className="text-muted hover:text-text hover:bg-active -ml-2 inline-flex size-8 shrink-0 items-center justify-center rounded-full"
            >
              <BackIcon />
            </Link>
            <span className="truncate">{preset.name}</span>
          </span>
        }
        meta={preset.subName ?? undefined}
      />

      <div className="grid flex-1 grid-cols-[minmax(0,1fr)_360px] gap-6 px-7 py-6 max-[1180px]:grid-cols-1 max-md:gap-4 max-md:px-4 max-md:py-4">
        <div className="flex min-w-0 flex-col gap-6 max-md:gap-4">
          <ColorOverview spans={spans} lines={lines} duration={duration} pointCount={points.length} />
          <TimelineList rows={rows} />
        </div>

        <aside className="flex flex-col gap-4">
          <section className="bg-surface rounded-[20px] p-6 max-md:p-5">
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
                <Button onClick={() => navigate({ params: { id: preset.id }, to: '/edit/$id' })} className="max-md:hidden">
                  <EditIcon /> 编辑
                </Button>
              ) : null}
              <Button onClick={() => navigate({ search: { from: preset.id }, to: '/edit/new' })} className="max-md:hidden">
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
            网页只展示预设内容。浏览器无法连接荧光棒，要跟着现场播放，请在小程序里搜索这个预设的 ID。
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

/** The whole preset as one colour bar, with text marks above, a ruler below and each colour's share. */
function ColorOverview({
  spans,
  lines,
  duration,
  pointCount,
}: {
  spans: readonly Span[]
  lines: readonly TimedLine[]
  duration: number
  pointCount: number
}) {
  const percent = (ms: number) => `${(ms / duration) * 100}%`
  const step = RULER_STEPS_MS.find((ms) => duration / ms <= 10) ?? RULER_STEPS_MS.at(-1) ?? 60_000
  const marks = Array.from({ length: Math.floor(duration / step) + 1 }, (_, index) => index * step)
  const shares = colorShares(spans)
  const lit = shares.reduce((sum, share) => sum + share.ms, 0)
  const shown = shares.slice(0, TOP_COLORS)
  const restMs = lit - shown.reduce((sum, share) => sum + share.ms, 0)

  return (
    <section aria-label="颜色总览" className="bg-surface rounded-[20px] p-5 max-md:p-4">
      <header className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 px-1">
        <h2 className="text-[16px] font-semibold">颜色总览</h2>
        <span className="text-faint num text-[13px]">
          {pointCount} 个颜色点 · {lines.length} 句文字 · {formatTime(duration)}
        </span>
      </header>

      <div className="relative pt-3">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-2">
          {lines.map((line) => (
            <span key={line.time} className="bg-faint absolute top-0 h-2 w-px opacity-60" style={{ left: percent(line.time) }} />
          ))}
        </div>
        <div className="relative h-16 overflow-hidden rounded-[8px] bg-[#0e0e0e]">
          {spans.map((span) => (
            <span
              key={span.start}
              title={`${formatTime(span.start)} – ${formatTime(span.end)} ${colorLabel(span.color)}`}
              className="absolute inset-y-0"
              style={{
                background: span.color === OFF_COLOR ? undefined : swatchBackground(span.color),
                ...(isFlashColor(span.color) ? { backgroundImage: FLASH_STRIPES } : {}),
                left: percent(span.start),
                width: percent(span.end - span.start),
              }}
            />
          ))}
        </div>
        <div aria-hidden="true" className="relative mt-1 h-5">
          {marks.map((ms) => (
            <span
              key={ms}
              className={`text-faint num absolute top-0 border-[#333] font-mono text-[11px] leading-4 ${
                // A mark at the very end reads leftwards so it stays inside the card.
                ms / duration > 0.95 ? '-translate-x-full border-r pr-1' : 'border-l pl-1'
              }`}
              style={{ left: percent(ms) }}
            >
              {formatDuration(ms)}
            </span>
          ))}
        </div>
      </div>

      {lit > 0 ? (
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 px-1 text-[13px]">
          {shown.map((share) => (
            <li key={share.color} className="flex items-center gap-2">
              <span aria-hidden="true" className="size-3 rounded-full" style={{ background: swatchBackground(share.color) }} />
              <span>{colorLabel(share.color)}</span>
              <span className="text-faint num">{Math.round((share.ms / duration) * 100)}%</span>
            </li>
          ))}
          {restMs > 0 ? (
            <li className="text-faint flex items-center gap-2">
              其他 <span className="num">{Math.round((restMs / duration) * 100)}%</span>
            </li>
          ) : null}
          {duration > lit ? (
            <li className="text-faint flex items-center gap-2">
              <span aria-hidden="true" className="size-3 rounded-full border border-[#333] bg-[#0e0e0e]" />
              熄灯 <span className="num">{Math.round(((duration - lit) / duration) * 100)}%</span>
            </li>
          ) : null}
        </ul>
      ) : null}
    </section>
  )
}

function TimelineList({ rows }: { rows: readonly Row[] }) {
  return (
    <section aria-label="时间轴" className="bg-surface rounded-[20px] p-5 max-md:p-4">
      <header className="mb-3 flex items-baseline gap-3 px-1">
        <h2 className="text-[16px] font-semibold">时间轴</h2>
        <span className="text-faint num text-[13px]">{rows.length}</span>
      </header>
      {rows.length === 0 ? (
        <p className="text-muted py-8 text-center text-[14px]">这个预设还没有颜色点</p>
      ) : (
        <ol className="max-h-[560px] overflow-y-auto">
          {rows.map((row) => (
            <li key={`${row.kind}-${row.time}`} className="flex h-9 items-center gap-4 px-3 text-[14px] max-md:gap-3 max-md:px-1">
              <span className="text-faint w-[64px] shrink-0 font-mono text-[13px]">{formatTime(row.time)}</span>
              {row.kind === 'color' ? (
                <>
                  <span aria-hidden="true" className="size-3.5 shrink-0 rounded-full" style={{ background: swatchBackground(row.color) }} />
                  <span className="text-muted">{colorLabel(row.color)}</span>
                  <span className="text-faint font-mono text-[12px]">{row.color}</span>
                </>
              ) : (
                <>
                  <span aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="truncate">{row.text}</span>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
