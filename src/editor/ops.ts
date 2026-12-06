// Timeline edits the web editor adds on top of src/domain/editor.ts: moving
// points, and copying, cutting and pasting a time range.
import { snapTime } from '../domain/editor.ts'
import type { EditResult } from '../domain/editor.ts'
import { MIN_POINT_GAP_MS, colorAt, colorPoints, sortEntries } from '../domain/mbp.ts'
import type { Entry, PresetDocument } from '../domain/mbp.ts'

/** Comments sit on the next timed line; ranges only take timed entries. */
type TimedEntry = Exclude<Entry, { kind: 'comment' }>

const isTimed = (entry: Entry): entry is TimedEntry => entry.kind !== 'comment'

const inRange = (entry: Entry, from: number, to: number): boolean =>
  isTimed(entry) && entry.time >= from && entry.time < to

/** Colour points must stay MIN_POINT_GAP_MS apart. */
const collides = (entries: readonly Entry[], time: number): boolean =>
  entries.some(
    (entry) => entry.kind === 'color' && Math.abs(entry.time - time) < MIN_POINT_GAP_MS
  )

/** Moves the colour point at `from` to `to`, keeping its colour. */
export const movePoint = (
  document: PresetDocument,
  from: number,
  to: number
): EditResult => {
  const point = document.entries.find(
    (entry) => entry.kind === 'color' && entry.time === from
  )
  if (!point || point.kind !== 'color') {
    return { message: '这里没有颜色点', ok: false }
  }
  const at = snapTime(to)
  const others = document.entries.filter((entry) => entry !== point)
  if (collides(others, at)) {
    return { message: '和相邻颜色至少间隔 0.1 秒', ok: false }
  }
  return {
    document: { ...document, entries: sortEntries([...others, { ...point, time: at }]) },
    ok: true,
  }
}

/** The latest time the point at `from` can move to the left or right without passing a neighbour. */
export const pointBounds = (
  document: PresetDocument,
  from: number
): { min: number; max: number } => {
  let min = 0
  let max = Number.POSITIVE_INFINITY
  for (const entry of document.entries) {
    if (entry.kind !== 'color' || entry.time === from) {
      continue
    }
    if (entry.time < from) {
      min = Math.max(min, entry.time + MIN_POINT_GAP_MS)
    } else {
      max = Math.min(max, entry.time - MIN_POINT_GAP_MS)
    }
  }
  return { max, min }
}

export interface Clip {
  /** Length of the copied range in ms. */
  length: number
  /** Entries with times relative to the range start. */
  entries: TimedEntry[]
}

export const countInRange = (document: PresetDocument, from: number, to: number): number =>
  document.entries.filter((entry) => inRange(entry, from, to)).length

/**
 * Copies what the range looks like: its entries, plus the colour already lit
 * at its start when no point starts exactly there.
 */
export const copyRange = (document: PresetDocument, from: number, to: number): Clip => {
  const entries = document.entries
    .filter((entry): entry is TimedEntry => inRange(entry, from, to))
    .map((entry) => ({ ...entry, time: entry.time - from }))
  if (!entries.some((entry) => entry.kind === 'color' && entry.time === 0)) {
    entries.unshift({ color: colorAt(colorPoints(document), from), kind: 'color', time: 0 })
  }
  return { entries: sortEntries(entries) as TimedEntry[], length: to - from }
}

export const deleteRange = (
  document: PresetDocument,
  from: number,
  to: number
): PresetDocument => ({
  ...document,
  entries: document.entries.filter((entry) => !inRange(entry, from, to)),
})

/**
 * Pastes `clip` at `at`, replacing everything in the range it covers. The
 * colour that was lit where the range ends comes back there, so the rest of
 * the timeline looks as before. A pasted colour too close to a point just
 * outside the range is dropped.
 */
export const pasteClip = (
  document: PresetDocument,
  at: number,
  clip: Clip
): { document: PresetDocument; dropped: number } => {
  const start = snapTime(at)
  const end = start + clip.length
  const litAtEnd = colorAt(colorPoints(document), end)
  const cleared = deleteRange(document, start, end)
  const entries: Entry[] = [...cleared.entries]
  let dropped = 0
  for (const entry of clip.entries) {
    const time = start + entry.time
    if (entry.kind === 'color' && collides(entries, time)) {
      dropped += 1
      continue
    }
    entries.push({ ...entry, time })
  }
  const hasPointAtEnd = entries.some((entry) => entry.kind === 'color' && entry.time === end)
  const pasted = colorAt(colorPoints({ entries: sortEntries(entries) }), end - 1)
  // Restoring is only needed when the timeline continues past the range.
  const continues = colorPoints(document).some((point) => point.time >= end)
  if (continues && !hasPointAtEnd && pasted !== litAtEnd && !collides(entries, end)) {
    entries.push({ color: litAtEnd, kind: 'color', time: end })
  }
  return { document: { ...document, entries: sortEntries(entries) }, dropped }
}
