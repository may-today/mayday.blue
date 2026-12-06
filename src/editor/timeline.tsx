// The editor's multi-lane timeline: a ruler, the optional audio waveform, the
// song's lyrics, the colour lane, 时间轴 cues and 注释 notes, with one
// playhead across all of them. Time runs left to right at `pxPerSec`.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react'

import { snapTime } from '../domain/editor.ts'
import { OFF_COLOR, colorPoints, formatTime, textCues, textNotes } from '../domain/mbp.ts'
import type { PresetDocument } from '../domain/mbp.ts'
import { colorLabel, isFlashColor, swatchBackground } from '../domain/timeline.ts'
import type { TimedLine } from '../domain/timeline.ts'
import type { Transport } from '../components/use-transport.ts'
import { PEAKS_PER_SECOND } from './audio.ts'
import type { LoadedAudio } from './audio.ts'
import { pointBounds } from './ops.ts'
import type { Selection } from './selection.ts'

export const LABEL_WIDTH = 104
const RULER_HEIGHT = 30
const DRAG_THRESHOLD_PX = 4
/** Drawn width of a point's drag handle at the start of its block. */
const HANDLE_PX = 6
const FOLLOW_EDGE = 0.85
const FOLLOW_LEAD = 0.2

export interface TimelineProps {
  doc: PresetDocument
  /** Song lyrics snapped to the grid; drawn bright when the preset links them. */
  lyrics: readonly TimedLine[]
  totalMs: number
  pxPerSec: number
  onZoom: (pxPerSec: number) => void
  transport: Transport
  follow: boolean
  selection: Selection
  onSelect: (selection: Selection) => void
  onPaintAt: (time: number) => void
  onMovePoint: (from: number, to: number) => boolean
  onMoveText: (kind: 'cue' | 'note', from: number, to: number) => void
  onAddText: (kind: 'cue' | 'note', time: number) => void
  audio: LoadedAudio | undefined
}

/** Dark text on light swatches, white on dark ones. */
const inkOn = (name: string): string => {
  const css = swatchBackground(name)
  if (!css.startsWith('#') || css.length !== 7) {
    return '#000'
  }
  const [r, g, b] = [1, 3, 5].map((index) => Number.parseInt(css.slice(index, index + 2), 16) / 255)
  const luminance = 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0)
  return luminance > 0.55 ? '#000' : '#fff'
}

/** Tick spacing so labels sit at least ~90px apart. */
const STEPS_S = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120]
const tickStep = (pxPerSec: number): { major: number; minor: number } => {
  const major = STEPS_S.find((step) => step * pxPerSec >= 90) ?? 120
  const minor = STEPS_S.toReversed().find((step) => step < major && step * pxPerSec >= 10) ?? major
  return { major, minor }
}

const rulerLabel = (seconds: number, major: number): string => {
  const minutes = Math.floor(seconds / 60)
  const rest = seconds - minutes * 60
  const text = major < 1 ? rest.toFixed(1) : String(Math.round(rest))
  return `${minutes}:${text.padStart(major < 1 ? 4 : 2, '0')}`
}

const Lane = ({
  label,
  hint,
  height,
  children,
  laneId,
}: {
  label: string
  hint?: string
  height: number
  children: ReactNode
  laneId: string
}) => (
  <div className="flex" style={{ height }}>
    <div
      className="bg-ground border-border sticky left-0 z-20 flex shrink-0 flex-col justify-center border-r border-b px-3"
      style={{ width: LABEL_WIDTH }}
    >
      <span className="text-[13px]">{label}</span>
      {hint ? <span className="text-faint truncate text-[11px]">{hint}</span> : null}
    </div>
    <div data-lane={laneId} className="border-rule relative flex-1 border-b">
      {children}
    </div>
  </div>
)

interface Viewport {
  left: number
  width: number
}

const Ruler = memo(
  ({ pxPerSec, totalMs, viewport }: { pxPerSec: number; totalMs: number; viewport: Viewport }) => {
    const { major, minor } = tickStep(pxPerSec)
    const startS = Math.max(0, Math.floor((viewport.left - LABEL_WIDTH) / pxPerSec / major) * major)
    const endS = Math.min(totalMs / 1000, (viewport.left + viewport.width) / pxPerSec + major)
    const ticks: ReactNode[] = []
    const count = Math.round((endS - startS) / minor)
    for (let index = 0; index <= count; index += 1) {
      const seconds = startS + index * minor
      const isMajor = Math.abs(seconds / major - Math.round(seconds / major)) < 1e-6
      ticks.push(
        <div
          key={seconds.toFixed(2)}
          className="absolute bottom-0"
          style={{ left: seconds * pxPerSec }}
        >
          <div className={isMajor ? 'h-3 w-px bg-[#5a5a5a]' : 'h-1.5 w-px bg-[#333]'} />
          {isMajor ? (
            <span className="text-faint num absolute bottom-3.5 left-1 font-mono text-[11px] whitespace-nowrap">
              {rulerLabel(seconds, major)}
            </span>
          ) : null}
        </div>
      )
    }
    return <>{ticks}</>
  }
)

const Waveform = ({
  audio,
  pxPerSec,
  viewport,
  height,
}: {
  audio: LoadedAudio
  pxPerSec: number
  viewport: Viewport
  height: number
}) => {
  const ref = useRef<HTMLCanvasElement>(null)
  const left = Math.max(0, viewport.left - LABEL_WIDTH)
  const width = Math.max(1, viewport.width)
  useEffect(() => {
    const canvas = ref.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) {
      return
    }
    const ratio = window.devicePixelRatio || 1
    canvas.width = width * ratio
    canvas.height = height * ratio
    context.scale(ratio, ratio)
    context.clearRect(0, 0, width, height)
    context.fillStyle = '#5f5f5f'
    const middle = height / 2
    for (let x = 0; x < width; x += 1) {
      const fromS = (left + x) / pxPerSec
      const toS = (left + x + 1) / pxPerSec
      let peak = 0
      const end = Math.min(audio.peaks.length, Math.ceil(toS * PEAKS_PER_SECOND))
      for (let index = Math.floor(fromS * PEAKS_PER_SECOND); index < end; index += 1) {
        peak = Math.max(peak, audio.peaks[index] ?? 0)
      }
      const bar = Math.max(0.5, peak * (middle - 3))
      context.fillRect(x, middle - bar, 1, bar * 2)
    }
  }, [audio, pxPerSec, left, width, height])
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute top-0"
      style={{ height, left, width }}
    />
  )
}

interface DragState {
  kind: 'point' | 'text' | 'range' | 'scrub' | 'pending'
  pointerId: number
  startX: number
  startTime: number
  /** The dragged entry's time when the drag began, and where it is now. */
  origin: number
  from: number
  textKind?: 'cue' | 'note'
  bounds?: { min: number; max: number }
  lane?: string
  shift: boolean
}

export const Timeline = ({
  doc,
  lyrics,
  totalMs,
  pxPerSec,
  onZoom,
  transport,
  follow,
  selection,
  onSelect,
  onPaintAt,
  onMovePoint,
  onMoveText,
  onAddText,
  audio,
}: TimelineProps) => {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const playheadRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<DragState | null>(null)
  const [viewport, setViewport] = useState<Viewport>({ left: 0, width: 1600 })
  const [range, setRange] = useState<{ from: number; to: number } | null>(null)
  const pxPerMs = pxPerSec / 1000
  const totalPx = (totalMs / 1000) * pxPerSec

  const points = useMemo(() => colorPoints(doc), [doc])
  const cues = useMemo(() => textCues(doc), [doc])
  const notes = useMemo(() => textNotes(doc), [doc])
  const linked = doc.lyrics !== undefined

  // Playhead: moved every frame without re-rendering the lanes.
  const placePlayhead = useCallback(
    (time: number) => {
      const head = playheadRef.current
      if (head) {
        head.style.transform = `translateX(${LABEL_WIDTH + time * pxPerMs}px)`
      }
      const scroller = scrollerRef.current
      if (scroller && !transport.playing && !dragRef.current) {
        const x = LABEL_WIDTH + time * pxPerMs
        const visible = scroller.clientWidth - LABEL_WIDTH
        if (x < scroller.scrollLeft + LABEL_WIDTH || x > scroller.scrollLeft + scroller.clientWidth) {
          scroller.scrollLeft = x - LABEL_WIDTH - visible / 2
        }
      }
      if (follow && transport.playing && scroller) {
        const x = LABEL_WIDTH + time * pxPerMs
        const visible = scroller.clientWidth - LABEL_WIDTH
        if (x > scroller.scrollLeft + LABEL_WIDTH + visible * FOLLOW_EDGE || x < scroller.scrollLeft + LABEL_WIDTH) {
          scroller.scrollLeft = x - LABEL_WIDTH - visible * FOLLOW_LEAD
        }
      }
    },
    [pxPerMs, follow, transport.playing]
  )
  useLayoutEffect(() => {
    placePlayhead(transport.timeRef.current)
    return transport.subscribe(placePlayhead)
  }, [placePlayhead, transport])

  // Keep the point under the playhead in view when zooming.
  const previousPxRef = useRef(pxPerSec)
  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    const previous = previousPxRef.current
    previousPxRef.current = pxPerSec
    if (!scroller || previous === pxPerSec) {
      return
    }
    const anchor = transport.timeRef.current / 1000
    const offset = anchor * previous - scroller.scrollLeft
    scroller.scrollLeft = anchor * pxPerSec - offset
  }, [pxPerSec, transport])

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) {
      return
    }
    let frame = 0
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() =>
        setViewport({ left: scroller.scrollLeft, width: scroller.clientWidth })
      )
    }
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(scroller)
    // Wheel scrolls time; Ctrl/⌘ + wheel zooms.
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault()
        onZoomRef.current(event.deltaY)
        return
      }
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        event.preventDefault()
        scroller.scrollLeft += event.deltaY
      }
    }
    scroller.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      cancelAnimationFrame(frame)
      scroller.removeEventListener('scroll', update)
      scroller.removeEventListener('wheel', onWheel)
      observer.disconnect()
    }
  }, [])

  const onZoomRef = useRef((_delta: number) => {})
  onZoomRef.current = (delta: number) => onZoom(pxPerSec * (delta > 0 ? 0.85 : 1 / 0.85))

  const timeAt = (clientX: number): number => {
    const scroller = scrollerRef.current
    if (!scroller) {
      return 0
    }
    const rect = scroller.getBoundingClientRect()
    const x = clientX - rect.left + scroller.scrollLeft - LABEL_WIDTH
    return Math.min(Math.max(snapTime(x / pxPerMs), 0), totalMs)
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return
    }
    const target = event.target as HTMLElement
    if (target.closest('[data-label]')) {
      return
    }
    const time = timeAt(event.clientX)
    const base = {
      from: time,
      origin: time,
      pointerId: event.pointerId,
      shift: event.shiftKey,
      startTime: time,
      startX: event.clientX,
    }
    const handle = target.closest<HTMLElement>('[data-point]')
    const chip = target.closest<HTMLElement>('[data-text]')
    const lane = target.closest<HTMLElement>('[data-lane]')?.dataset.lane
    if (target.closest('[data-ruler]') && !event.shiftKey) {
      dragRef.current = { ...base, kind: 'scrub' }
      transport.seek(time)
    } else if (handle) {
      const from = Number(handle.dataset.point)
      dragRef.current = { ...base, bounds: pointBounds(doc, from), from, kind: 'point', origin: from }
      onSelect({ kind: 'color', time: from })
    } else if (chip) {
      const from = Number(chip.dataset.time)
      const textKind = chip.dataset.text === 'note' ? 'note' : 'cue'
      dragRef.current = { ...base, from, kind: 'text', origin: from, textKind }
      onSelect({ kind: textKind, time: from })
    } else {
      dragRef.current = { ...base, kind: 'pending', lane }
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) {
      return
    }
    const time = timeAt(event.clientX)
    if (drag.kind === 'scrub') {
      transport.seek(time)
      return
    }
    if (drag.kind === 'pending') {
      if (Math.abs(event.clientX - drag.startX) < DRAG_THRESHOLD_PX) {
        return
      }
      drag.kind = 'range'
    }
    if (drag.kind === 'range') {
      setRange({ from: Math.min(drag.startTime, time), to: Math.max(drag.startTime, time) })
      return
    }
    if (Math.abs(event.clientX - drag.startX) < DRAG_THRESHOLD_PX) {
      return
    }
    const target = Math.max(0, drag.origin + time - drag.startTime)
    if (drag.kind === 'point' && drag.bounds) {
      const next = Math.min(Math.max(target, drag.bounds.min), drag.bounds.max)
      if (next !== drag.from && onMovePoint(drag.from, next)) {
        drag.from = next
        onSelect({ kind: 'color', time: next })
      }
      return
    }
    if (drag.kind === 'text' && drag.textKind && target !== drag.from) {
      onMoveText(drag.textKind, drag.from, target)
      drag.from = target
      onSelect({ kind: drag.textKind, time: target })
    }
  }

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) {
      return
    }
    dragRef.current = null
    if (drag.kind === 'range') {
      if (range && range.to - range.from >= 100) {
        onSelect({ from: range.from, kind: 'range', to: range.to })
      }
      setRange(null)
      return
    }
    if (drag.kind !== 'pending') {
      return
    }
    // A click: move the playhead there and select what was clicked.
    transport.seek(drag.startTime)
    if (drag.lane === 'color') {
      const at = points.findLast((point) => point.time <= drag.startTime)
      onSelect(at ? { kind: 'color', time: at.time } : null)
    } else {
      onSelect(null)
    }
  }

  const onDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    if (target.closest('[data-text]') || target.closest('[data-label]')) {
      return
    }
    const lane = target.closest<HTMLElement>('[data-lane]')?.dataset.lane
    const time = timeAt(event.clientX)
    if (lane === 'color') {
      onPaintAt(time)
    } else if (lane === 'cue' || lane === 'note') {
      onAddText(lane, time)
    }
  }

  const shownRange =
    range ?? (selection?.kind === 'range' ? { from: selection.from, to: selection.to } : null)

  return (
    <div
      ref={scrollerRef}
      className="relative shrink-0 overflow-x-auto overflow-y-hidden select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        dragRef.current = null
        setRange(null)
      }}
      onDoubleClick={onDoubleClick}
    >
      <div className="relative" style={{ width: LABEL_WIDTH + totalPx + 120 }}>
        {/* Ruler */}
        <div className="bg-ground sticky top-0 z-30 flex" style={{ height: RULER_HEIGHT }}>
          <div
            className="bg-ground border-border sticky left-0 z-20 flex shrink-0 items-end border-r border-b px-3 pb-1.5"
            style={{ width: LABEL_WIDTH }}
          >
            <span className="text-faint num font-mono text-[11px]">{formatTime(totalMs)}</span>
          </div>
          <div data-ruler className="border-border relative flex-1 cursor-ew-resize border-b">
            <Ruler pxPerSec={pxPerSec} totalMs={totalMs} viewport={viewport} />
          </div>
        </div>

        {audio ? (
          <Lane label="音频" hint={audio.name} height={56} laneId="audio">
            <Waveform audio={audio} pxPerSec={pxPerSec} viewport={viewport} height={56} />
          </Lane>
        ) : null}

        <Lane label="歌词" hint={linked ? '已关联' : lyrics.length > 0 ? '未关联' : '无'} height={44} laneId="lyrics">
          {lyrics.map((line, index) => {
            const end = lyrics[index + 1]?.time ?? line.time + 4000
            return (
              <div
                key={line.time}
                className={`absolute inset-y-1.5 truncate rounded-[6px] px-1.5 text-[12px] leading-[32px] ${linked ? 'bg-[#1a1a1a] text-muted' : 'text-faint/60 bg-[#0d0d0d]'}`}
                style={{ left: line.time * pxPerMs, width: Math.max(2, (end - line.time) * pxPerMs - 2) }}
                title={`${formatTime(line.time)} ${line.text}`}
              >
                {line.text}
              </div>
            )
          })}
        </Lane>

        <Lane label="颜色" hint={`${points.length} 个点`} height={112} laneId="color">
          {points.map((point, index) => {
            const next = points[index + 1]
            const isLast = !next
            const end = next?.time ?? (point.color === OFF_COLOR ? point.time : totalMs)
            const width = Math.max(0, (end - point.time) * pxPerMs)
            const selected = selection?.kind === 'color' && selection.time === point.time
            const off = point.color === OFF_COLOR
            return (
              <div
                key={point.time}
                className="absolute inset-y-2"
                style={{ left: point.time * pxPerMs, width: Math.max(width, HANDLE_PX) }}
              >
                <div
                  className={`absolute inset-0 overflow-hidden rounded-[4px] ${off ? 'bg-[#141414]' : ''} ${isLast && !off ? 'opacity-40' : ''}`}
                  style={
                    off
                      ? undefined
                      : {
                          background: swatchBackground(point.color),
                          ...(isFlashColor(point.color)
                            ? {
                                backgroundImage:
                                  'repeating-linear-gradient(90deg, transparent 0 7px, rgba(0,0,0,0.45) 7px 11px)',
                              }
                            : {}),
                        }
                  }
                >
                  {width > 44 ? (
                    <span
                      className="absolute top-1 left-2.5 text-[11px] font-medium whitespace-nowrap"
                      style={{ color: off ? '#949494' : inkOn(point.color) }}
                    >
                      {colorLabel(point.color)}
                    </span>
                  ) : null}
                </div>
                {selected ? (
                  <div className="ring-accent pointer-events-none absolute -inset-[3px] rounded-[6px] ring-2" />
                ) : null}
                <div
                  data-point={point.time}
                  title={`${formatTime(point.time)} ${colorLabel(point.color)}，拖动改时间`}
                  className={`absolute inset-y-0 -left-[3px] z-10 w-[9px] cursor-ew-resize`}
                >
                  <div className={`mx-auto h-full w-[3px] rounded-full ${selected ? 'bg-accent' : 'bg-white/80'}`} />
                </div>
              </div>
            )
          })}
        </Lane>

        <Lane label="时间轴" hint="播放时显示" height={40} laneId="cue">
          {cues.map((cue, index) => {
            const end = cues[index + 1]?.time ?? cue.time + 3000
            const selected = selection?.kind === 'cue' && selection.time === cue.time
            return (
              <div
                key={cue.time}
                data-text="cue"
                data-time={cue.time}
                title={`${formatTime(cue.time)} ${cue.text}`}
                className={`absolute inset-y-1.5 cursor-grab truncate rounded-[6px] border-l-2 px-1.5 text-[12px] leading-[24px] ${selected ? 'border-accent bg-accent-deep text-text' : 'bg-active text-text border-white/70'}`}
                style={{ left: cue.time * pxPerMs, maxWidth: Math.max(14, (end - cue.time) * pxPerMs - 2) }}
              >
                {cue.text}
              </div>
            )
          })}
        </Lane>

        <Lane label="注释" hint="只在编辑器里" height={36} laneId="note">
          {notes.map((note, index) => {
            const end = notes[index + 1]?.time ?? note.time + 3000
            const selected = selection?.kind === 'note' && selection.time === note.time
            return (
              <div
                key={note.time}
                data-text="note"
                data-time={note.time}
                title={`${formatTime(note.time)} ${note.text}`}
                className={`absolute inset-y-1.5 cursor-grab truncate rounded-[6px] border-l-2 border-dashed px-1.5 text-[12px] leading-[20px] ${selected ? 'border-accent bg-accent-deep text-text' : 'text-muted border-[#666] bg-[#161616]'}`}
                style={{ left: note.time * pxPerMs, maxWidth: Math.max(14, (end - note.time) * pxPerMs - 2) }}
              >
                {note.text}
              </div>
            )
          })}
        </Lane>

        {shownRange ? (
          <div
            className="border-accent bg-accent/10 pointer-events-none absolute top-0 bottom-0 z-[25] border-x"
            style={{
              left: LABEL_WIDTH + shownRange.from * pxPerMs,
              width: Math.max(1, (shownRange.to - shownRange.from) * pxPerMs),
            }}
          />
        ) : null}

        <div
          ref={playheadRef}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 bottom-0 left-0 z-[35] w-0"
        >
          <div className="bg-accent absolute top-0 -left-[5px] h-2.5 w-[11px] rounded-b-[3px]" />
          <div className="bg-accent absolute top-0 bottom-0 -left-px w-[2px]" />
        </div>
      </div>
    </div>
  )
}
