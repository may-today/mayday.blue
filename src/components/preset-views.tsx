// Read-only 方格 and 光轨 views of a preset, after mayday.blue-mp
// src/pages/preset/timeline-grid.tsx and light-lane.tsx, without a playhead.
import { OFF_COLOR, formatTime } from '../domain/mbp.ts'
import { colorLabel, isFlashColor, swatchBackground } from '../domain/timeline.ts'
import type { TimedLine } from '../domain/timeline.ts'

/** A stretch of one colour, [start, end). */
export interface Span {
  start: number
  end: number
  color: string
}

const FLASH_STRIPES = 'repeating-linear-gradient(90deg, transparent 0 5px, rgba(0,0,0,0.45) 5px 8px)'
const FLASH_STRIPES_DOWN = 'repeating-linear-gradient(180deg, transparent 0 4px, rgba(255,255,255,0.55) 4px 6px)'

const MS_PER_SECOND = 1000
/** 方格: one row per second, ten 0.1 s cells. */
const ROW_MS = 1000
/** Time labels every fifth second. */
const LABEL_EVERY_S = 5

const spanTitle = (span: Span): string => `${formatTime(span.start)} – ${formatTime(span.end)} ${colorLabel(span.color)}`

const spanStyle = (span: Span, background: string) => ({
  background: swatchBackground(span.color),
  ...(isFlashColor(span.color) ? { backgroundImage: background } : {}),
})

/** One row per second with the colours it holds and the 时间轴 lines above it. */
export function PresetGrid({
  spans,
  lines,
  duration,
}: {
  spans: readonly Span[]
  lines: readonly TimedLine[]
  duration: number
}) {
  const texts = lines.filter((line) => line.text)
  const rows = Math.floor((duration - 1) / ROW_MS) + 1
  return (
    <div className="flex flex-col py-1">
      {Array.from({ length: rows }, (_, sec) => {
        const start = sec * ROW_MS
        const end = start + ROW_MS
        const share = (ms: number) => `${(ms / ROW_MS) * 100}%`
        const rowSpans = spans.filter((span) => span.end > start && span.start < end)
        const rowLines = texts.filter((line) => line.time >= start && line.time < end)
        return (
          <div key={sec} className="flex flex-col">
            {rowLines.map((line) => (
              <div key={line.time} className="ml-14 flex h-6 items-center gap-2 pl-1">
                <span aria-hidden="true" className="bg-edge h-3 w-0.5 shrink-0" />
                <span className="text-muted min-w-0 truncate text-[13px]">{line.text}</span>
              </div>
            ))}
            <div className="mb-0.5 flex h-4 items-center">
              <span
                className={`text-faint w-14 shrink-0 font-mono text-[11px] ${sec % LABEL_EVERY_S === 0 ? '' : 'opacity-0'}`}
              >
                {formatTime(start).slice(0, -2)}
              </span>
              <div className="relative h-full min-w-0 flex-1 overflow-hidden rounded-[3px]">
                {end > duration ? (
                  <span
                    aria-hidden="true"
                    className="bg-edge absolute inset-x-0 top-1/2 h-px"
                    style={{ left: share(duration - start) }}
                  />
                ) : null}
                {rowSpans.map((span) => {
                  const from = Math.max(span.start, start)
                  return (
                    <span
                      key={span.start}
                      title={spanTitle(span)}
                      className="absolute inset-y-0"
                      style={{
                        ...spanStyle(span, FLASH_STRIPES),
                        left: share(from - start),
                        width: share(Math.min(span.end, end) - from),
                      }}
                    >
                      {/* A white tick where a colour point starts, as in the mini program. */}
                      {span.start >= start && span.start > 0 ? (
                        <span
                          aria-hidden="true"
                          className={`absolute inset-y-0 left-0 w-0.5 ${span.color === OFF_COLOR ? 'bg-faint' : 'bg-white'}`}
                        />
                      ) : null}
                    </span>
                  )
                })}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** Pixels per second down the lane. */
const LANE_PX = 18
const LANE_TOP = 12
const LANE_X = 72
const LANE_W = 48
const TEXT_X = LANE_X + LANE_W + 16
const SEGMENT_GAP_PX = 2
const MIN_BRACKET_PX = 14

/** The colours as one vertical track drawn to real length, with 时间轴 lines bracketing what they span. */
export function PresetLane({
  spans,
  lines,
  duration,
}: {
  spans: readonly Span[]
  lines: readonly TimedLine[]
  duration: number
}) {
  const y = (ms: number) => LANE_TOP + (ms / MS_PER_SECOND) * LANE_PX
  const texts = lines.filter((line) => line.text)
  const labels = Math.floor(duration / MS_PER_SECOND / LABEL_EVERY_S) + 1
  return (
    <div className="relative" style={{ height: `${y(duration) + LANE_TOP * 2}px` }}>
      {Array.from({ length: labels }, (_, index) => {
        const ms = index * LABEL_EVERY_S * MS_PER_SECOND
        return (
          <span
            key={ms}
            className="text-faint absolute left-3 font-mono text-[11px] leading-3"
            style={{ top: `${y(ms) - 6}px` }}
          >
            {formatTime(ms).slice(0, -2)}
          </span>
        )
      })}
      {spans.map((span) => (
        <span
          key={span.start}
          title={spanTitle(span)}
          className="absolute rounded-[3px]"
          style={{
            ...spanStyle(span, FLASH_STRIPES_DOWN),
            height: `${Math.max(y(span.end) - y(span.start) - SEGMENT_GAP_PX, SEGMENT_GAP_PX)}px`,
            left: `${LANE_X}px`,
            top: `${y(span.start)}px`,
            width: `${LANE_W}px`,
          }}
        />
      ))}
      {texts.length === 0
        ? spans
            .filter((span) => span.color !== OFF_COLOR)
            .map((span) => (
              <span
                key={span.start}
                className="absolute flex items-center gap-2 text-[11px] leading-3"
                style={{ left: `${TEXT_X - 8}px`, top: `${y(span.start) - 1}px` }}
              >
                <span aria-hidden="true" className="bg-edge h-px w-2" />
                <span className="text-muted font-mono">{formatTime(span.start)}</span>
                <span className="text-faint font-mono">{((span.end - span.start) / MS_PER_SECOND).toFixed(1)}s</span>
              </span>
            ))
        : texts.map((line, index) => {
            const end = texts[index + 1]?.time ?? Math.max(duration, line.time)
            return (
              <div
                key={line.time}
                className="absolute right-4 flex"
                style={{ left: `${TEXT_X}px`, top: `${y(line.time)}px` }}
              >
                <span aria-hidden="true" className="bg-edge absolute top-0 -left-2 h-px w-2.5" />
                <span
                  aria-hidden="true"
                  className="bg-edge w-0.5 shrink-0 rounded-[1px]"
                  style={{ height: `${Math.max(y(end) - y(line.time) - 6, MIN_BRACKET_PX)}px` }}
                />
                <span className="-mt-0.5 ml-2.5 min-w-0 flex-1 truncate text-[14px] leading-[18px]">{line.text}</span>
              </div>
            )
          })}
    </div>
  )
}
