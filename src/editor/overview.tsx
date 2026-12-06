// The whole preset at a glance above the timeline: every colour span, the
// cue marks and the playhead. Click or drag to jump anywhere.
import { useLayoutEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'

import { snapTime } from '../domain/editor.ts'
import { OFF_COLOR } from '../domain/mbp.ts'
import type { ColorPoint, TextCue } from '../domain/mbp.ts'
import { swatchBackground } from '../domain/timeline.ts'
import type { Transport } from '../components/use-transport.ts'

export const Overview = ({
  points,
  cues,
  totalMs,
  transport,
}: {
  points: readonly ColorPoint[]
  cues: readonly TextCue[]
  totalMs: number
  transport: Transport
}) => {
  const barRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)

  useLayoutEffect(() => {
    const place = (time: number) => {
      if (headRef.current) {
        headRef.current.style.left = `${(time / totalMs) * 100}%`
      }
    }
    place(transport.timeRef.current)
    return transport.subscribe(place)
  }, [transport, totalMs])

  const seekAt = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = barRef.current?.getBoundingClientRect()
    if (!rect) {
      return
    }
    const ratio = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1)
    transport.seek(snapTime(ratio * totalMs))
  }

  const pct = (ms: number) => `${(ms / totalMs) * 100}%`

  return (
    <div className="border-border flex h-9 shrink-0 items-center gap-3 border-b px-3">
      <span className="text-faint w-[80px] shrink-0 text-[12px]">全曲</span>
      <div
        ref={barRef}
        role="slider"
        aria-label="全曲进度"
        aria-valuemin={0}
        aria-valuemax={totalMs}
        aria-valuenow={transport.time}
        tabIndex={-1}
        className="relative h-4 flex-1 cursor-pointer rounded-[4px] bg-[#0e0e0e]"
        onPointerDown={(event) => {
          draggingRef.current = true
          event.currentTarget.setPointerCapture(event.pointerId)
          seekAt(event)
        }}
        onPointerMove={(event) => draggingRef.current && seekAt(event)}
        onPointerUp={() => {
          draggingRef.current = false
        }}
      >
        <div className="absolute inset-0 overflow-hidden rounded-[4px]">
          {points.map((point, index) => {
            if (point.color === OFF_COLOR) {
              return null
            }
            const end = points[index + 1]?.time ?? totalMs
            return (
              <div
                key={point.time}
                className="absolute inset-y-0"
                style={{ background: swatchBackground(point.color), left: pct(point.time), width: pct(end - point.time) }}
              />
            )
          })}
        </div>
        {cues.map((cue) => (
          <div key={cue.time} className="absolute -top-1 h-1 w-px bg-white/70" style={{ left: pct(cue.time) }} />
        ))}
        <div ref={headRef} className="bg-accent pointer-events-none absolute -inset-y-1 w-[2px] -translate-x-px" />
      </div>
    </div>
  )
}
