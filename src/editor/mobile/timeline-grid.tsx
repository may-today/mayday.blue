// Copied from mayday.blue-mp src/pages/preset/timeline-grid.tsx, with Taro
// components as HTML elements and ROW_MS / CELLS_PER_ROW / timelinePage from
// @may-today/mbp/playback. Keep the two copies in sync by hand: views are per
// platform and stay out of @may-today/mbp.
import { memo, useMemo } from 'react'
import type { CSSProperties } from 'react'

import type { TextKind } from '@may-today/mbp/editor'
import { colorAt, formatTime, TIME_STEP_MS } from '@may-today/mbp'
import type { ColorPoint, TextCue, TextNote } from '@may-today/mbp'
import { isFlashName, isOffName, isPaleName, swatchStyle } from './swatch.ts'

export const CELLS_PER_ROW = 10
export const ROW_MS = CELLS_PER_ROW * TIME_STEP_MS
/** Keep a timeline page small enough for the mini program view layer. */
const TIMELINE_PAGE_ROWS = 30

const timelinePage = (total: number, current: number): { start: number; end: number } => {
  const start = Math.floor(Math.max(0, current) / TIMELINE_PAGE_ROWS) * TIMELINE_PAGE_ROWS
  return { end: Math.min(start + TIMELINE_PAGE_ROWS, total), start }
}

/** Time labels in the player: every fifth second and the current one. */
const LABEL_EVERY = 5
const AFTER = '__after'
const NO_CUES: readonly TextCue[] = []
const NO_NOTES: readonly TextNote[] = []
const pageButtonClassName =
  'border-outline text-ink-secondary mx-auto my-2 h-8 cursor-pointer rounded-full border-1 border-solid bg-transparent px-4 text-xs leading-8'

/** The `mm:ss` label for a grid row. */
const rowLabel = (sec: number): string => formatTime(sec * ROW_MS).slice(0, -2)

export const gridRowId = (time: number): string => `grid-row-${Math.floor(time / ROW_MS)}`

/** A 时间轴 or 注释 line, as the grid and the lane show it. */
export interface TextMark {
  kind: TextKind
  time: number
  text: string
}

/** Where the text panel is open, so its line is highlighted. */
export interface TextSelection {
  kind: TextKind
  time: number
}

/** A diamond: the mark for 注释 in rows, cells and the lane. */
export const NoteMark = ({ className = '' }: { className?: string }) => (
  <div
    className={`border-ink-tertiary bg-page h-1.75 w-1.75 shrink-0 rotate-45 rounded-xs border-1 border-solid ${className}`}
  />
)

interface TextLineProps {
  mark: TextMark
  editor: boolean
  live: boolean
  past: boolean
  selected: boolean
  onSelect: ((kind: TextKind, time: number) => void) | undefined
}

/** A 时间轴 or 注释 line above the second it falls in. */
const TextLine = ({ mark, editor, live, past, selected, onSelect }: TextLineProps) => {
  const select = onSelect ? () => onSelect(mark.kind, mark.time) : undefined
  if (mark.kind === 'note') {
    return (
      // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- as in the mini program; the keyboard edits through the desktop editor.
      <div
        className={`ml-11 flex h-5.5 cursor-pointer flex-row items-center rounded-md pl-1 ${selected ? 'bg-card' : ''}`}
        onClick={select}
      >
        <NoteMark className="mr-2" />
        <span className="text-ink-secondary min-w-0 truncate text-xs">{mark.text}</span>
        <span className="label-mono text-ink-tertiary text-nano ml-2 shrink-0">{formatTime(mark.time)}</span>
      </div>
    )
  }
  let tone = 'text-ink-secondary'
  if (live || editor) {
    tone = 'text-ink-strong'
  } else if (past) {
    tone = 'text-ink-tertiary'
  }
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- as above.
    <div
      className={`ml-11 flex cursor-pointer flex-row items-center rounded-md pl-1 ${editor ? 'h-6' : 'h-5.5'} ${selected ? 'bg-card' : ''}`}
      onClick={select}
    >
      <div className={`mr-2 h-3 w-0.5 shrink-0 ${live || editor ? 'bg-ink-strong' : 'bg-outline'}`} />
      <span
        className={`min-w-0 truncate ${tone} ${live ? 'text-sm' : 'text-xs'} ${live || editor ? 'font-semibold' : ''}`}
      >
        {mark.text}
      </span>
      {editor && <span className="label-mono text-ink-tertiary text-nano ml-2 shrink-0">{formatTime(mark.time)}</span>}
    </div>
  )
}

/* oxlint-disable shadcn/no-inline-styles -- Cells are data colours and positions. */
interface CellProps {
  name: string
  runStart: boolean
  runEnd: boolean
  pointStart: boolean
  first: boolean
  last: boolean
  dim: boolean
  editor: boolean
  ring: boolean
  cue: boolean
  note: boolean
  onClick: () => void
}

const CORNER = '3px'

const cellStyle = ({ name, runStart, runEnd, first, last, editor, ring }: CellProps): CSSProperties => {
  const style: CSSProperties = {
    ...swatchStyle(name),
    // One continuous bar per second: only its two ends are rounded.
    borderBottomLeftRadius: first ? CORNER : 0,
    borderBottomRightRadius: last ? CORNER : 0,
    borderTopLeftRadius: first ? CORNER : 0,
    borderTopRightRadius: last ? CORNER : 0,
  }
  if (ring) {
    // Above its neighbours, so the ring is not covered on the right.
    style.zIndex = 1
  }
  if (isPaleName(name)) {
    // A pale run is outlined as one shape: no inner verticals.
    style.borderLeftWidth = runStart ? '1px' : 0
    style.borderRightWidth = runEnd ? '1px' : 0
  }
  if (editor && !runStart && !isPaleName(name)) {
    // 0.1 s ticks inside a run, only where cells are picked.
    style.borderLeft = '1px solid rgba(0, 0, 0, 0.08)'
  }
  return style
}

/** One 0.1 s cell; neighbours of one colour read as one bar. */
const Cell = (props: CellProps) => {
  const { name, pointStart, dim, ring, cue, note, onClick } = props
  const off = isOffName(name)
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- as above.
    <div
      className={`relative h-full min-w-0 flex-1 cursor-pointer ${dim ? 'opacity-30' : ''}`}
      onClick={onClick}
      style={cellStyle(props)}
    >
      {isFlashName(name) && (
        <>
          <div className="absolute top-0 bottom-0 left-1/3 w-0.5 bg-white/50" />
          <div className="absolute top-0 bottom-0 left-2/3 w-0.5 bg-white/50" />
        </>
      )}
      {pointStart && (
        <div className={`absolute top-0 bottom-0 left-0 w-0.5 ${off ? 'bg-ink-tertiary' : 'bg-white'}`} />
      )}
      {cue && <div className="absolute right-1 bottom-0.75 left-1 h-0.5 rounded-full bg-white" />}
      {note && <NoteMark className="absolute top-0.5 left-0.5" />}
      {ring && (
        <div className="border-ink-strong absolute -top-0.75 -right-0.75 -bottom-0.75 -left-0.75 rounded-sm border-2 border-solid" />
      )}
    </div>
  )
}

interface GridRowProps {
  sec: number
  points: readonly ColorPoint[]
  pointTimes: ReadonlySet<number>
  marks: readonly TextMark[]
  durationMs: number
  editor: boolean
  /** Set on the row holding it only: the playhead (player) or the picked cell (editor). */
  headMs: number | undefined
  /** Player: cells before this time are dimmed; all of them for -1, none when undefined. */
  dimBefore: number | undefined
  /** Player: the 时间轴 line being shown now, when it is in this row. */
  liveCue: number | undefined
  /** Player: lines before this time read as past. */
  pastBefore: number | undefined
  selected: TextSelection | undefined
  onSelect: (time: number) => void
  onSelectText: ((kind: TextKind, time: number) => void) | undefined
}

const DIM_ALL = -1
const ALL_PAST = Number.MAX_SAFE_INTEGER

const GridRowView = ({
  sec,
  points,
  pointTimes,
  marks,
  durationMs,
  editor,
  headMs,
  dimBefore,
  liveCue,
  pastBefore,
  selected,
  onSelect,
  onSelectText,
}: GridRowProps) => {
  const start = sec * ROW_MS
  const names = Array.from({ length: CELLS_PER_ROW }, (_, cell) => {
    const ms = start + cell * TIME_STEP_MS
    return ms > durationMs || points.length === 0 ? AFTER : colorAt(points, ms)
  })
  const startsAt = (ms: number) => pointTimes.has(ms)
  const rowMarks = marks.filter((mark) => mark.time >= start && mark.time < start + ROW_MS)
  const current = headMs !== undefined
  const label = editor || current || sec % LABEL_EVERY === 0
  return (
    <div id={`grid-row-${sec}`} className="flex flex-col">
      {rowMarks.map((mark) => (
        <TextLine
          key={`${mark.kind}-${mark.time}`}
          editor={editor}
          live={mark.kind === 'cue' && mark.time === liveCue}
          mark={mark}
          onSelect={onSelectText}
          past={pastBefore !== undefined && mark.time < pastBefore}
          selected={selected?.kind === mark.kind && selected.time === mark.time}
        />
      ))}
      <div className={`flex flex-row items-center ${editor ? 'mb-0.75 h-5.5' : 'mb-0.5 h-3.75'}`}>
        <span
          className={`text-nano w-12 shrink-0 font-mono ${current ? 'text-ink-strong' : 'text-ink-tertiary'} ${label ? '' : 'opacity-0'}`}
        >
          {rowLabel(sec)}
        </span>
        <div className="relative flex h-full min-w-0 flex-1 flex-row">
          {names.map((name, cell) => {
            const ms = start + cell * TIME_STEP_MS
            if (name === AFTER) {
              return (
                // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- as above.
                <div
                  key={ms}
                  className="flex h-full min-w-0 flex-1 cursor-pointer items-center"
                  onClick={() => onSelect(ms)}
                >
                  <div className="bg-separator h-px w-full" />
                </div>
              )
            }
            const pointStart = startsAt(ms)
            const nextMs = ms + TIME_STEP_MS
            const runStart = cell === 0 || pointStart || names[cell - 1] !== name
            const runEnd = cell === CELLS_PER_ROW - 1 || startsAt(nextMs) || names[cell + 1] !== name
            return (
              <Cell
                key={ms}
                cue={editor && rowMarks.some((mark) => mark.kind === 'cue' && mark.time === ms)}
                dim={dimBefore !== undefined && (dimBefore === DIM_ALL || nextMs <= dimBefore)}
                editor={editor}
                first={cell === 0}
                last={cell === CELLS_PER_ROW - 1}
                name={name}
                note={editor && rowMarks.some((mark) => mark.kind === 'note' && mark.time === ms)}
                onClick={() => onSelect(ms)}
                pointStart={pointStart}
                ring={editor && headMs === ms}
                runEnd={runEnd}
                runStart={runStart}
              />
            )
          })}
          {!editor && headMs !== undefined && (
            <div
              className="bg-ink-strong absolute -top-0.75 -bottom-0.75 -ml-px w-0.5 rounded-full"
              style={{ left: `${((headMs % ROW_MS) / ROW_MS) * 100}%` }}
            />
          )}
        </div>
      </div>
    </div>
  )
}
/* oxlint-enable shadcn/no-inline-styles */

/** Rows away from the playhead keep their props, so a tick redraws two rows. */
const GridRow = memo(GridRowView)

interface TimelineGridProps {
  points: readonly ColorPoint[]
  cues?: readonly TextCue[]
  /** Editor only: 注释 are never shown while playing. */
  notes?: readonly TextNote[]
  durationMs: number
  rows: number
  /** The playhead (player) or the picked cell (editor). */
  time: number
  editor?: boolean
  selected?: TextSelection
  onSelect: (time: number) => void
  onSelectText?: (kind: TextKind, time: number) => void
}

/**
 * One row per second, ten 0.1 s cells, with 时间轴 (and in the editor 注释)
 * lines above the second they fall in. The player dims what has played and
 * draws the playhead as a thin line; the editor rings the picked cell.
 */
export const TimelineGrid = ({
  points,
  cues = NO_CUES,
  notes = NO_NOTES,
  durationMs,
  rows,
  time,
  editor = false,
  selected,
  onSelect,
  onSelectText,
}: TimelineGridProps) => {
  const headRow = Math.floor(time / ROW_MS)
  // Stable between ticks, so memoised rows keep their props.
  const marks = useMemo<TextMark[]>(
    () =>
      [
        ...cues.map(({ text, time: at }) => ({
          kind: 'cue' as const,
          text,
          time: at,
        })),
        ...(editor
          ? notes.map(({ text, time: at }) => ({
              kind: 'note' as const,
              text,
              time: at,
            }))
          : []),
      ].toSorted((a, b) => a.time - b.time),
    [cues, notes, editor]
  )
  const live = editor ? undefined : cues.findLast((cue) => cue.time <= time)
  const liveRow = live ? Math.floor(live.time / ROW_MS) : -1
  const selectedRow = selected ? Math.floor(selected.time / ROW_MS) : -1
  const page = timelinePage(rows, headRow)
  const pointTimes = useMemo(() => new Set(points.map((point) => point.time)), [points])
  return (
    <div className="flex flex-col px-5 pt-3 pb-6">
      {page.start > 0 && (
        <button type="button" className={pageButtonClassName} onClick={() => onSelect((page.start - 1) * ROW_MS)}>
          上一段
        </button>
      )}
      {Array.from({ length: page.end - page.start }, (_, offset) => {
        const sec = page.start + offset
        let dimBefore: number | undefined
        if (!editor && sec < headRow) {
          dimBefore = DIM_ALL
        } else if (!editor && sec === headRow) {
          dimBefore = time
        }
        // Rows wholly played get a fixed value, so only the playhead row
        // (and the live line's) changes from tick to tick.
        let pastBefore: number | undefined
        if (!editor && (sec === headRow || sec === liveRow)) {
          pastBefore = time
        } else if (!editor && sec < headRow) {
          pastBefore = ALL_PAST
        }
        return (
          <GridRow
            key={sec}
            dimBefore={dimBefore}
            durationMs={durationMs}
            editor={editor}
            headMs={sec === headRow ? time : undefined}
            liveCue={sec === liveRow ? live?.time : undefined}
            marks={marks}
            onSelect={onSelect}
            onSelectText={onSelectText}
            pastBefore={pastBefore}
            points={points}
            pointTimes={pointTimes}
            sec={sec}
            selected={sec === selectedRow ? selected : undefined}
          />
        )
      })}
      {page.end < rows && (
        <button type="button" className={pageButtonClassName} onClick={() => onSelect(page.end * ROW_MS)}>
          下一段
        </button>
      )}
    </div>
  )
}
