// Copied from mayday.blue-mp src/pages/preset/light-lane.tsx, with Taro
// components as HTML elements and pointer events for the drag, which leave a
// strip at the left edge to iOS's swipe back. Keep the two copies in sync by
// hand: views are per platform and stay out of @may-today/mbp.
import { memo, useCallback, useEffect, useMemo, useRef } from 'react'
import type { PointerEvent } from 'react'

import type { TextKind } from '@may-today/mbp/editor'
import { formatTime, TIME_STEP_MS } from '@may-today/mbp'
import type { ColorPoint, TextNote } from '@may-today/mbp'
import type { TimedLine } from '@may-today/mbp/playback'
import type { ColorRun } from '@may-today/mbp/playback'
import { isFlashName, isOffName, swatchStyle } from './swatch.ts'
import { runsBetween } from '@may-today/mbp/playback'
import { NoteMark } from './timeline-grid.tsx'
import type { TextSelection } from './timeline-grid.tsx'

const MS_PER_SECOND = 1000
/** Pixels per second: the editor is drawn larger for picking. */
const PLAYER_PX = 14
const EDITOR_PX = 22
/** Where the playhead sits, from the top of the lane. */
const PLAYER_HEAD_PX = 140
const EDITOR_HEAD_PX = 160
/** Room below the end, so the last colour can reach the playhead. */
const TAIL_PX = 480
/** Lane column: the editor leaves room on the left for 注释. */
const PLAYER_LANE_X = 68
const EDITOR_LANE_X = 112
const PLAYER_LANE_W = 36
const EDITOR_LANE_W = 48
/** Two-column layouts have room for a broader, longer lane. */
const WIDE_SCALE = 1.3
const WIDE_LANE_GROW = 16
/** Only draw the nearby portion; a long track otherwise creates thousands of views. */
const WINDOW_BEFORE_MS = 20_000
const WINDOW_AFTER_MS = 40_000

/** Pixels per second and lane width for this view. */
const laneSize = (
  editor: boolean,
  wide: boolean
): { px: number; laneW: number } => {
  const px = editor ? EDITOR_PX : PLAYER_PX
  const laneW = editor ? EDITOR_LANE_W : PLAYER_LANE_W
  return wide
    ? { laneW: laneW + WIDE_LANE_GROW, px: Math.round(px * WIDE_SCALE) }
    : { laneW, px }
}
const LABEL_EVERY_S = 5
/** A label this close to a 注释 is hidden, so the two never overlap. */
const NOTE_CLEARANCE_MS = 2500
/** Movement (px) before a touch counts as a drag rather than a tap. */
const DRAG_SLOP_PX = 6
/** Drags starting this close to the left edge are left to swipe back. */
const EDGE_PX = 16
const MIN_BRACKET_PX = 14
const FLASH_STRIPE_PX = 6
const SEGMENT_GAP_PX = 2

const NO_NOTES: readonly TextNote[] = []

/* oxlint-disable shadcn/no-inline-styles -- Everything on the lane sits at a time position. */
interface LaneContentProps {
  runs: readonly ColorRun[]
  lines: readonly TimedLine[]
  notes: readonly TextNote[]
  durationMs: number
  extentMs: number
  startMs: number
  editor: boolean
  wide: boolean
  /** Start of the run lit now: the player dims what came before, the editor rings it. */
  runStart: number
  /** Player: the 时间轴 line shown now. */
  liveTime: number | undefined
  selected: TextSelection | undefined
  onSeek: (time: number) => void
  onSelectText: ((kind: TextKind, time: number) => void) | undefined
}

const LaneContent = ({
  runs,
  lines,
  notes,
  durationMs,
  extentMs,
  startMs,
  editor,
  wide,
  runStart,
  liveTime,
  selected,
  onSeek,
  onSelectText,
}: LaneContentProps) => {
  const { px, laneW } = laneSize(editor, wide)
  const head = editor ? EDITOR_HEAD_PX : PLAYER_HEAD_PX
  const laneX = editor ? EDITOR_LANE_X : PLAYER_LANE_X
  const textX = laneX + laneW + 8
  const y = (ms: number): number => head + ((ms - startMs) / MS_PER_SECOND) * px
  const texts = lines.filter(
    (line) => line.text && line.time >= startMs && line.time <= extentMs
  )
  const firstSecond = Math.ceil(startMs / MS_PER_SECOND)
  const seconds = Math.floor(extentMs / MS_PER_SECOND)
  const nearNote = (ms: number): boolean =>
    notes.some((note) => Math.abs(note.time - ms) < NOTE_CLEARANCE_MS)

  return (
    <div className="relative" style={{ height: `${y(extentMs) + TAIL_PX}px` }}>
      {Array.from({ length: seconds - firstSecond + 1 }, (_, offset) => {
        const sec = firstSecond + offset
        const ms = sec * MS_PER_SECOND
        const major = sec % LABEL_EVERY_S === 0 && !nearNote(ms)
        if (!major && !editor) {
          return null
        }
        return (
          <div
            key={sec}
            className="absolute"
            style={{ left: '20px', top: `${y(ms) - 6}px` }}
          >
            {major ? (
              <span className="text-ink-tertiary text-nano font-mono leading-3">
                {formatTime(ms).slice(0, -2)}
              </span>
            ) : (
              <div
                className="bg-outline h-px w-1.5"
                style={{ marginLeft: `${laneX - 30}px`, marginTop: '6px' }}
              />
            )}
          </div>
        )
      })}
      {runs.map((run) => {
        const height = Math.max(
          y(run.end) - y(run.start) - SEGMENT_GAP_PX,
          SEGMENT_GAP_PX
        )
        const current = run.start === runStart
        return (
          <div
            key={run.start}
            className={`absolute overflow-hidden rounded-sm ${!editor && run.end <= runStart ? 'opacity-30' : ''} ${editor && current ? 'ring-ink-strong ring-offset-page ring-2 ring-offset-2' : ''}`}
            onClick={() => onSeek(run.start)}
            style={{
              ...swatchStyle(run.color, true),
              height: `${height}px`,
              left: `${laneX}px`,
              top: `${y(run.start)}px`,
              width: `${laneW}px`,
            }}
          >
            {isFlashName(run.color) &&
              Array.from(
                { length: Math.ceil(height / FLASH_STRIPE_PX) },
                (_, stripe) => (
                  <div
                    key={stripe}
                    className="absolute right-0 left-0 h-0.5 bg-white/55"
                    style={{ top: `${stripe * FLASH_STRIPE_PX + 2}px` }}
                  />
                )
              )}
          </div>
        )
      })}
      {texts.length === 0 &&
        runs
          .filter((run) => !isOffName(run.color))
          .map((run) => {
            const current = run.start === runStart
            const past = !editor && run.end <= runStart
            let tone = 'text-ink-secondary'
            if (current) {
              tone = 'text-ink-strong'
            } else if (past) {
              tone = 'text-ink-tertiary'
            }
            return (
              <div
                key={`label-${run.start}`}
                className="absolute flex flex-row items-center"
                onClick={() => onSeek(run.start)}
                style={{ left: `${textX}px`, top: `${y(run.start) - 1}px` }}
              >
                <div
                  className={`mr-1.5 h-px w-2 ${current ? 'bg-ink-strong' : 'bg-outline'}`}
                />
                <span
                  className={`font-mono leading-3 ${tone} ${current ? 'text-xs' : 'text-nano'}`}
                >
                  {formatTime(run.start)}
                </span>
                <span className="label-mono text-ink-tertiary text-nano ml-2 leading-3">
                  {`${((run.end - run.start) / MS_PER_SECOND).toFixed(1)}s`}
                </span>
              </div>
            )
          })}
      {texts.map((line, index) => {
        const next = texts[index + 1]?.time ?? Math.max(durationMs, line.time)
        // The bracket runs on to the next line.
        const end = next
        const live = !editor && line.time === liveTime
        const past =
          !editor && !live && liveTime !== undefined && line.time < liveTime
        const chosen =
          editor && selected?.kind === 'cue' && selected.time === line.time
        let tone = 'text-ink-secondary'
        if (live || chosen) {
          tone = 'text-ink-strong'
        } else if (past) {
          tone = 'text-ink-tertiary'
        }
        return (
          <div
            key={`line-${line.time}`}
            className="absolute flex flex-row"
            onClick={() =>
              editor && onSelectText
                ? onSelectText('cue', line.time)
                : onSeek(line.time)
            }
            style={{
              left: `${textX}px`,
              right: '20px',
              top: `${y(line.time)}px`,
            }}
          >
            <div
              className={`absolute top-0 -left-2 h-px w-2.5 ${live || chosen ? 'bg-ink-strong' : 'bg-outline'}`}
            />
            <div
              className={`w-0.5 shrink-0 rounded-xs ${live || chosen ? 'bg-ink-strong' : 'bg-outline'} ${past ? 'opacity-50' : ''}`}
              style={{
                height: `${Math.max(y(end) - y(line.time) - 6, MIN_BRACKET_PX)}px`,
              }}
            />
            <span
              className={`-mt-0.5 ml-2.5 min-w-0 flex-1 leading-4.5 ${tone} ${live ? 'text-base font-semibold' : 'text-sm'} ${chosen ? 'font-semibold' : ''}`}
            >
              {line.text}
            </span>
          </div>
        )
      })}
      {notes
        .filter((note) => note.time >= startMs && note.time <= extentMs)
        .map((note) => {
          const chosen =
            selected?.kind === 'note' && selected.time === note.time
          return (
            <div
              key={`note-${note.time}`}
              className="absolute flex flex-row items-start justify-end"
              onClick={() => onSelectText?.('note', note.time)}
              style={{
                left: '12px',
                top: `${y(note.time) - 6}px`,
                width: `${laneX - 14}px`,
              }}
            >
              <span
                className={`text-micro max-w-18 text-right leading-3.25 ${chosen ? 'text-ink-strong font-semibold' : 'text-ink-secondary'}`}
              >
                {note.text}
              </span>
              <NoteMark className="mt-0.75 ml-1.25" />
              <div className="bg-outline mt-1.5 h-px w-1.5" />
            </div>
          )
        })}
    </div>
  )
}

/** Redraws only when the lit run, the live line or the data changes. */
const LaneBody = memo(LaneContent)

interface LightLaneProps {
  points: readonly ColorPoint[]
  /** 时间轴 lines from the preset in the player. */
  lines: readonly TimedLine[]
  /** Editor only. */
  notes?: readonly TextNote[]
  durationMs: number
  /** How far the lane runs: the preset end, or the editor's blank tail. */
  extentMs?: number
  time: number
  editor?: boolean
  /** Two-column layout: a broader, longer lane. */
  wide?: boolean
  selected?: TextSelection
  onSeek: (time: number) => void
  onSelectText?: (kind: TextKind, time: number) => void
}

/**
 * The 光轨 view: the colours as one vertical track drawn to real length, with
 * 时间轴 lines bracketing the colours they span. The playhead stays fixed and
 * the track moves under it; dragging the track seeks.
 */
export const LightLane = ({
  points,
  lines,
  notes = NO_NOTES,
  durationMs,
  extentMs,
  time,
  editor = false,
  wide = false,
  selected,
  onSeek,
  onSelectText,
}: LightLaneProps) => {
  const { px } = laneSize(editor, wide)
  const head = editor ? EDITOR_HEAD_PX : PLAYER_HEAD_PX
  const shownNotes = useMemo(() => (editor ? notes : NO_NOTES), [editor, notes])
  const extent = Math.max(extentMs ?? durationMs, durationMs)
  const windowStart =
    Math.floor(Math.max(0, time - WINDOW_BEFORE_MS) / 10_000) * 10_000
  const windowEnd = Math.min(
    extent,
    windowStart + WINDOW_BEFORE_MS + WINDOW_AFTER_MS + 10_000
  )
  const runs = useMemo(
    () =>
      durationMs > windowStart
        ? runsBetween(points, windowStart, Math.min(windowEnd, durationMs))
        : [],
    [points, durationMs, windowStart, windowEnd]
  )
  const runStart = runs.findLast((run) => run.start <= time)?.start ?? -1
  const liveTime = editor
    ? undefined
    : lines.findLast((line) => line.text && line.time <= time)?.time

  // Dragging the lane moves the time under the playhead; a tap still picks.
  const drag = useRef<{ y: number; time: number; moved: boolean }>(undefined)
  const latest = useRef({ extent, onSeek, time })
  useEffect(() => {
    latest.current = { extent, onSeek, time }
  })
  const handlePointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    // The left edge belongs to the browser's swipe back.
    const left = event.currentTarget.getBoundingClientRect().left
    drag.current =
      event.clientX - left < EDGE_PX ? undefined : { moved: false, time, y: event.clientY }
  }
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const from = drag.current
    if (!from || (event.pointerType === 'mouse' && event.buttons === 0)) {
      return
    }
    const dy = event.clientY - from.y
    if (!from.moved && Math.abs(dy) < DRAG_SLOP_PX) {
      return
    }
    from.moved = true
    const target = from.time - (dy / px) * MS_PER_SECOND
    const snapped = Math.round(target / TIME_STEP_MS) * TIME_STEP_MS
    const clamped = Math.min(Math.max(snapped, 0), latest.current.extent)
    if (clamped !== latest.current.time) {
      latest.current.onSeek(clamped)
    }
  }
  const handlePointerEnd = (): void => {
    // Kept until the tap that may follow has been ignored.
    setTimeout(() => {
      drag.current = undefined
    }, 0)
  }
  // Stable for the memoised body; ignores the tap that ends a drag.
  const seekTap = useCallback((at: number) => {
    if (!drag.current?.moved) {
      latest.current.onSeek(at)
    }
  }, [])
  const selectTap = useCallback(
    (kind: TextKind, at: number) => {
      if (!drag.current?.moved) {
        onSelectText?.(kind, at)
      }
    },
    [onSelectText]
  )

  return (
    <div
      className="relative h-full touch-none overflow-hidden select-none"
      onPointerCancel={handlePointerEnd}
      onPointerDown={handlePointerDown}
      onPointerLeave={handlePointerEnd}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
    >
      <div
        style={{
          transform: `translateY(${(-(time - windowStart) / MS_PER_SECOND) * px}px)`,
        }}
      >
        <LaneBody
          durationMs={durationMs}
          editor={editor}
          wide={wide}
          extentMs={windowEnd}
          startMs={windowStart}
          lines={lines}
          notes={shownNotes}
          onSeek={seekTap}
          onSelectText={onSelectText ? selectTap : undefined}
          liveTime={liveTime}
          runStart={runStart}
          runs={runs}
          selected={selected}
        />
      </div>
      <div className="fade-from-page pointer-events-none absolute top-0 right-0 left-0" />
      <div
        className="pointer-events-none absolute right-0 left-0 flex flex-row items-center"
        style={{ top: `${head - 5}px` }}
      >
        <div
          className="ml-3"
          style={{
            borderBottom: '5px solid transparent',
            borderLeft: '8px solid var(--color-ink-strong)',
            borderTop: '5px solid transparent',
          }}
        />
        <div className="bg-ink-strong mr-5 h-0.5 flex-1" />
      </div>
    </div>
  )
}
/* oxlint-enable shadcn/no-inline-styles */
