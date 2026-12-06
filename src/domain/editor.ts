// Copied from mayday.blue-mp src/presets/editor.ts. Keep the two copies in sync until they move to a shared package.
import {
  colorPoints,
  MAX_CUE_LENGTH,
  MIN_POINT_GAP_MS,
  OFF_COLOR,
  sortEntries,
  TIME_STEP_MS,
} from './mbp.ts'
import type { Entry, PresetDocument } from './mbp.ts'

/** A new preset: no song, no points. */
export const emptyDocument = (song?: string): PresetDocument => ({
  entries: [],
  ...(song ? { song } : {}),
})

export const snapTime = (time: number): number =>
  Math.max(0, Math.round(time / TIME_STEP_MS) * TIME_STEP_MS)

const withEntries = (
  document: PresetDocument,
  entries: readonly Entry[]
): PresetDocument => ({ ...document, entries: sortEntries(entries) })

export type EditResult =
  | { ok: true; document: PresetDocument }
  | { ok: false; message: string }

/**
 * Lights `color` from `time`: recolours a point already there, or adds one.
 * Points must stay MIN_POINT_GAP_MS apart, as the broadcast cannot keep up.
 */
export const setColorAt = (
  document: PresetDocument,
  time: number,
  color: string
): EditResult => {
  const at = snapTime(time)
  const others = document.entries.filter(
    (entry) => !(entry.kind === 'color' && entry.time === at)
  )
  const tooClose = others.some(
    (entry) =>
      entry.kind === 'color' && Math.abs(entry.time - at) < MIN_POINT_GAP_MS
  )
  if (tooClose) {
    return { message: '和相邻颜色至少间隔 0.1 秒', ok: false }
  }
  return {
    document: withEntries(document, [
      ...others,
      { color, kind: 'color', time: at },
    ]),
    ok: true,
  }
}

/** Removes the point that starts at `time`, if any. */
export const removeColorAt = (
  document: PresetDocument,
  time: number
): PresetDocument =>
  withEntries(
    document,
    document.entries.filter(
      (entry) => !(entry.kind === 'color' && entry.time === time)
    )
  )

/**
 * Paints `color` over the cells from `time` on, up to the next point. The
 * timeline ends at its last point, so a colour painted at or past the end
 * fills every cell up to `endMs` (the grid's last cell), where an off point
 * closes it. Lights off with nothing but off after ends the timeline there.
 */
export const paintFrom = (
  document: PresetDocument,
  time: number,
  color: string,
  endMs: number
): EditResult => {
  const at = snapTime(time)
  const later = colorPoints(document).filter((point) => point.time > at)
  if (color === OFF_COLOR) {
    // Lights off with only off points after: the timeline ends here.
    const base = later.every((point) => point.color === OFF_COLOR)
      ? withEntries(
          document,
          document.entries.filter(
            (entry) => !(entry.kind === 'color' && entry.time > at)
          )
        )
      : document
    return setColorAt(base, at, color)
  }
  const painted = setColorAt(document, at, color)
  if (!painted.ok || later.length > 0) {
    return painted
  }
  const end = Math.max(snapTime(endMs), at + MIN_POINT_GAP_MS)
  return setColorAt(painted.document, end, OFF_COLOR)
}

export const colorStartsAt = (
  document: PresetDocument,
  time: number
): boolean =>
  document.entries.some(
    (entry) => entry.kind === 'color' && entry.time === time
  )

const cleanCue = (text: string): string =>
  [...text.replaceAll(/\s+/gu, ' ').trim()].slice(0, MAX_CUE_LENGTH).join('')

/** 时间轴 (`cue`, shown while playing) or 注释 (`note`, editor only). */
export type TextKind = 'cue' | 'note'

/** Sets the text of `kind` at `time`; empty text removes it. */
export const setTextAt = (
  document: PresetDocument,
  time: number,
  text: string,
  kind: TextKind = 'cue'
): PresetDocument => {
  const at = snapTime(time)
  const others = document.entries.filter(
    (entry) => !(entry.kind === kind && entry.time === at)
  )
  const clean = cleanCue(text)
  return withEntries(
    document,
    clean ? [...others, { kind, text: clean, time: at }] : others
  )
}

/** Sets the 时间轴 text at `time`; empty text removes it. */
export const setCueAt = (
  document: PresetDocument,
  time: number,
  text: string
): PresetDocument => setTextAt(document, time, text, 'cue')

/** Moves the text of `kind` from one time to another (replacing any there). */
export const moveTextAt = (
  document: PresetDocument,
  from: number,
  to: number,
  kind: TextKind
): PresetDocument => {
  const entry = document.entries.find(
    (item) => item.kind === kind && item.time === from
  )
  if (!entry || entry.kind === 'color' || entry.kind === 'comment') {
    return document
  }
  return setTextAt(setTextAt(document, from, '', kind), to, entry.text, kind)
}

/** Links current song lyrics without copying their text into the preset. */
export const importLyrics = (
  document: PresetDocument,
  song: string
): PresetDocument => ({ ...document, lyrics: song })

/** Removes only the lyric link, leaving the song and authored entries intact. */
export const unlinkLyrics = (document: PresetDocument): PresetDocument => {
  const { lyrics: _lyrics, ...rest } = document
  return rest
}

export const setSong = (
  document: PresetDocument,
  song: string | undefined
): PresetDocument => {
  const { song: _previous, lyrics: _previousLyrics, ...rest } = document
  const lyrics =
    document.lyrics && document.lyrics === document.song
      ? song
      : document.lyrics
  return {
    ...rest,
    ...(song ? { song } : {}),
    ...(lyrics ? { lyrics } : {}),
  }
}
