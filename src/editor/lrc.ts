// LRC lyric files imported as timed text lines in the preset.
//
//   [ti:倔强]
//   [offset:+200]
//   [00:12.34]我和我最后的倔强
//   [01:02.10][02:15.80]握紧双手绝对不放
//
// Several stamps on one line repeat it; word stamps `<mm:ss.xx>` are dropped;
// `[offset:ms]` moves every line earlier by that much, as players do.
import { setTextAt, snapTime } from '@may-today/mbp/editor'
import type { TextKind } from '@may-today/mbp/editor'
import type { PresetDocument } from '@may-today/mbp'
import type { TimedLine } from '@may-today/mbp/playback'

const STAMP = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/u
const WORD_STAMP = /<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/gu
const OFFSET = /^\[offset:\s*([+-]?\d+)\s*\]$/iu

/** Timed lines with text, sorted by time; empty lines (breaks) are skipped. */
export const parseLrc = (source: string): TimedLine[] => {
  let offset = 0
  const lines: TimedLine[] = []
  for (const raw of source.replace(/^\uFEFF/u, '').split(/\r?\n/u)) {
    let rest = raw.trim()
    const offsetMatch = OFFSET.exec(rest)
    if (offsetMatch) {
      offset = Number(offsetMatch[1])
      continue
    }
    const times: number[] = []
    for (let match = STAMP.exec(rest); match; match = STAMP.exec(rest)) {
      const [whole, minutes = '0', seconds = '0', fraction = ''] = match
      times.push(Number(minutes) * 60_000 + Number(seconds) * 1000 + Number(fraction.padEnd(3, '0')))
      rest = rest.slice(whole.length)
    }
    const text = rest.replaceAll(WORD_STAMP, '').replaceAll(/\s+/gu, ' ').trim()
    if (text) {
      for (const time of times) {
        lines.push({ text, time })
      }
    }
  }
  return lines
    .map((line) => ({ ...line, time: Math.max(0, line.time - offset) }))
    .toSorted((a, b) => a.time - b.time)
}

export interface LrcImportOptions {
  kind: TextKind
  /** Remove the existing lines of `kind` first. */
  replace: boolean
  /** Added to every line, to line the lyrics up with the audio. */
  offsetMs: number
}

/** Writes the lines into the preset; at one 0.1 s tick the later line wins. */
export const importLrc = (
  document: PresetDocument,
  lines: readonly TimedLine[],
  { kind, replace, offsetMs }: LrcImportOptions
): { document: PresetDocument; count: number } => {
  let next: PresetDocument = replace
    ? { ...document, entries: document.entries.filter((entry) => entry.kind !== kind) }
    : document
  const ticks = new Set<number>()
  for (const line of lines) {
    const time = snapTime(line.time + offsetMs)
    next = setTextAt(next, time, line.text, kind)
    ticks.add(time)
  }
  return { count: ticks.size, document: next }
}
