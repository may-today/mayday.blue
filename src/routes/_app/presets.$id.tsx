import { Link, createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import type { ErrorComponentProps } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import { PageHeader, STAGE_HINT, STAGE_URL } from '../../components/app-shell.tsx'
import {
  BackIcon,
  BroadcastIcon,
  CheckIcon,
  CopyIcon,
  EditIcon,
  GlobeIcon,
  HeartFilledIcon,
  HeartIcon,
  LockIcon,
  QrCodeIcon,
  TrashIcon,
} from '../../components/icons.tsx'
import { PresetGrid, PresetLane } from '../../components/preset-views.tsx'
import type { Span } from '../../components/preset-views.tsx'
import { Strip } from '../../components/strip.tsx'
import { Button, Dialog, Pill, Segmented } from '../../components/ui.tsx'
import { OFF_COLOR, colorPoints, formatTime, parsePreset, presetDuration } from '@may-today/mbp'
import type { ColorPoint } from '@may-today/mbp'
import type { Song } from '../../domain/song.ts'
import { colorLabel, swatchBackground } from '../../domain/timeline.ts'
import { presetLines, songLyricLines } from '@may-today/mbp/playback'
import type { TimedLine } from '@may-today/mbp/playback'
import { formatDate, formatDuration } from '../../lib/format.ts'
import { getPreset, removePreset, setPresetFavorite } from '../../lib/preset.functions.ts'
import { getSong } from '../../lib/song.functions.ts'

const COPIED_MS = 1500

type Layout = 'grid' | 'timeline' | 'lane'
const LAYOUTS = [
  { label: '方格', value: 'grid' },
  { label: '时间轴', value: 'timeline' },
  { label: '光轨', value: 'lane' },
] as const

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
  const [showCode, setShowCode] = useState(false)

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
      >
        <Button onClick={() => setShowCode(true)}>
          <QrCodeIcon /> 扫码播放
        </Button>
        {/* The console reads the preset with this browser's login and adds it to the show list. */}
        <Button
          onClick={() => window.open(`${STAGE_URL}/?preset=${preset.id}`, '_blank', 'noopener')}
          title={STAGE_HINT}
        >
          <BroadcastIcon /> 加入场控台
        </Button>
      </PageHeader>

      <div className="grid flex-1 grid-cols-[minmax(0,1fr)_360px] gap-6 px-7 py-6 max-[1180px]:grid-cols-1 max-md:gap-4 max-md:px-4 max-md:py-4">
        <div className="flex min-w-0 flex-col gap-6 max-md:gap-4">
          <ColorOverview strip={preset.strip} lines={lines} duration={duration} pointCount={points.length} />
          <PresetBody rows={rows} spans={spans} lines={lines} duration={duration} />
        </div>

        <aside className="flex flex-col gap-4">
          <section className="bg-surface rounded-[20px] p-6 max-md:p-5">
            <h2 className="text-[18px] leading-snug font-semibold break-words">{preset.name}</h2>
            {preset.subName ? <p className="text-muted mt-1 text-[14px]">{preset.subName}</p> : null}

            <dl className="mt-5 grid grid-cols-[72px_1fr] gap-x-3 gap-y-2.5 text-[14px]">
              <Meta label="歌曲">
                {preset.song ? (
                  <Link to="/songs/$slug" params={{ slug: preset.song }} className="text-[15px] hover:underline">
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
        </aside>
      </div>

      {/* The code is generated on demand: Dialog mounts its content only while open. */}
      <Dialog open={showCode} onClose={() => setShowCode(false)} title="在小程序里播放" width={360}>
        <PlayCode id={preset.id} isPublic={preset.public} />
      </Dialog>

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

/** The mini program code that opens this preset's player in WeChat. */
function PlayCode({ id, isPublic }: { id: string; isPublic: boolean }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className="flex flex-col items-center gap-4 pb-2 text-center">
      <div className="flex size-[220px] items-center justify-center rounded-full bg-white">
        {failed ? (
          <span className="px-6 text-[13px] text-[#6b6b6b]">小程序码加载失败，请稍后再试</span>
        ) : (
          <img
            src={`/preset-codes/${id}`}
            alt="打开这个预设播放页的小程序码"
            onError={() => setFailed(true)}
            className="size-full rounded-full"
          />
        )}
      </div>
      <div>
        <p className="text-muted text-[14px]">用微信扫码，打开这个预设的播放页</p>
        {isPublic ? null : <p className="text-faint mt-1.5 text-[12px]">仅自己可见，别人扫码打不开</p>}
      </div>
    </div>
  )
}

/** The list page's colour strip under a count line. */
function ColorOverview({
  strip,
  lines,
  duration,
  pointCount,
}: {
  strip: string[]
  lines: readonly TimedLine[]
  duration: number
  pointCount: number
}) {
  return (
    <section aria-label="颜色总览" className="bg-surface rounded-[20px] p-5 max-md:p-4">
      <header className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 px-1">
        <h2 className="text-[16px] font-semibold">颜色总览</h2>
        <span className="text-faint num text-[13px]">
          {pointCount} 个颜色点 · {lines.length} 句文字 · {formatTime(duration)}
        </span>
      </header>
      <Strip strip={strip} className="h-2.5 w-full" />
    </section>
  )
}

/** 方格 / 时间轴 / 光轨, as in the mini program player; opens on 方格. */
function PresetBody({
  rows,
  spans,
  lines,
  duration,
}: {
  rows: readonly Row[]
  spans: readonly Span[]
  lines: readonly TimedLine[]
  duration: number
}) {
  const [layout, setLayout] = useState<Layout>('grid')
  const empty = rows.length === 0
  return (
    <section aria-label="预设内容" className="bg-surface rounded-[20px] p-5 max-md:p-4">
      <header className="mb-3 flex items-center justify-between gap-3 px-1">
        <h2 className="text-[16px] font-semibold">{LAYOUTS.find((option) => option.value === layout)?.label}</h2>
        <div className="[&>div]:bg-active">
          <Segmented label="预设视图" value={layout} options={LAYOUTS} onChange={setLayout} />
        </div>
      </header>
      {empty ? (
        <p className="text-muted py-8 text-center text-[14px]">这个预设还没有颜色点</p>
      ) : (
        <div className="max-h-[640px] overflow-y-auto">
          {layout === 'grid' ? <PresetGrid spans={spans} lines={lines} duration={duration} /> : null}
          {layout === 'timeline' ? <TimelineList rows={rows} /> : null}
          {layout === 'lane' ? <PresetLane spans={spans} lines={lines} duration={duration} /> : null}
        </div>
      )}
    </section>
  )
}

function TimelineList({ rows }: { rows: readonly Row[] }) {
  return (
    <ol>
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
  )
}
