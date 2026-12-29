// Copied from mayday.blue-mp src/pages/preset/cell-summary.tsx, with Taro
// components as HTML elements. Keep the two copies in sync by hand: views are
// per platform and stay out of @may-today/mbp.
import { colorAt, formatTime } from '@may-today/mbp'
import type { ColorPoint, TextCue, TextNote } from '@may-today/mbp'
import { isPaleName, swatchStyle } from './swatch.ts'
import { NoteMark, ROW_MS } from './timeline-grid.tsx'

interface CellSummaryProps {
  points: readonly ColorPoint[]
  cues: readonly TextCue[]
  notes: readonly TextNote[]
  time: number
}

/* oxlint-disable shadcn/no-inline-styles -- The swatch is a data colour. */
/**
 * Wide editor: the picked moment above the palette — its time, the colour lit
 * there and how long it lasts, and the 时间轴 / 注释 within that second.
 */
export const CellSummary = ({ points, cues, notes, time }: CellSummaryProps) => {
  const color = colorAt(points, time)
  const start = points.findLast((point) => point.time <= time)?.time ?? 0
  const end = points.find((point) => point.time > time)?.time
  const second = Math.floor(time / ROW_MS) * ROW_MS
  const inSecond = <T extends { time: number }>(items: readonly T[]): T[] =>
    items.filter((item) => item.time >= second && item.time < second + ROW_MS)
  const lineNow = cues.findLast((cue) => cue.time <= time)
  return (
    <div className="flex min-h-0 flex-1 flex-col px-5 pt-5">
      <span className="label-mono text-ink-tertiary">这一格</span>
      <div className="mt-2 flex flex-row items-center">
        <div
          className={`h-12 w-12 shrink-0 rounded-xl ${isPaleName(color) ? 'border-outline border-1 border-solid' : ''}`}
          style={swatchStyle(color)}
        />
        <div className="ml-3.5 flex min-w-0 flex-1 flex-col">
          <span className="text-ink-strong font-mono text-3xl leading-none tracking-tight">{formatTime(time)}</span>
          <span className="label-mono text-ink-tertiary mt-1.5">
            {end === undefined
              ? `自 ${formatTime(start)} 起`
              : `${formatTime(start)} – ${formatTime(end)} · ${((end - start) / 1000).toFixed(1)}s`}
          </span>
        </div>
      </div>
      {lineNow && (
        <div className="mt-5 flex flex-row items-start">
          <div className="bg-ink-strong mt-0.5 h-4 w-0.5 shrink-0 rounded-xs" />
          <span className="text-ink-strong text-callout ml-2 leading-snug font-semibold">{lineNow.text}</span>
        </div>
      )}
      {inSecond(notes).map((note) => (
        <div key={note.time} className="mt-2.5 flex flex-row items-center">
          <NoteMark />
          <span className="text-ink-secondary text-caption ml-2 min-w-0 flex-1">{note.text}</span>
          <span className="label-mono text-ink-tertiary ml-2 shrink-0">{formatTime(note.time)}</span>
        </div>
      ))}
    </div>
  )
}
/* oxlint-enable shadcn/no-inline-styles */
