// Copied from mayday.blue-mp src/presets/mbp.ts. Keep the two copies in sync until they move to a shared package.
// MBP 1 (Mayday Blue Preset): a preset's light points and text cues in one
// line-based text. Shared by the mini program and the `preset` cloud function.
//
//   @mbp 1
//   @song juejiang
//   @lyrics juejiang
//   # 副歌
//   01:38.4 skyT
//   01:38.4 > 副歌！全场举高
//   01:38.6 # 第二拍再闪一次
//
// Times are `mm:ss.d` (or `h:mm:ss.d`) on a 0.1 s grid. A colour is a
// field-control colour name; a cue (时间轴) is the text after `> `, shown while
// playing; a note (注释) is the text after `# `, shown only in the editor.

import {
  flashColors,
  solidColumns,
  specialColors,
} from './field-colors.ts'

export const MBP_VERSION = 1
/** Light points closer than this are rejected: the broadcast cannot keep up. */
export const MIN_POINT_GAP_MS = 100
export const TIME_STEP_MS = 100
export const MAX_CUE_LENGTH = 60
export const STRIP_SEGMENTS = 48
export const OFF_COLOR = 'off4'
/** Off remains visible, but a shorter lit colour can win a thumbnail segment. */
const STRIP_OFF_WEIGHT = 0.5

const colorNames: ReadonlySet<string> = new Set(
  [...solidColumns.flat(), ...flashColors, ...specialColors].map(
    ({ name }) => name
  )
)

const RAW_FIELD_PACKET = /^[0-9a-f]{32}$/iu

export const isColorName = (name: string): boolean =>
  colorNames.has(name) || RAW_FIELD_PACKET.test(name)

export interface ColorPoint {
  kind: 'color'
  time: number
  color: string
}

export interface TextCue {
  kind: 'cue'
  time: number
  text: string
}

/** A timed `# ` line: an author's note, shown only in the editor. */
export interface TextNote {
  kind: 'note'
  time: number
  text: string
}

/** A `#` line; it moves with the next timed line when the text is sorted. */
export interface Comment {
  kind: 'comment'
  time: number
  text: string
}

export type Entry = ColorPoint | TextCue | TextNote | Comment

export interface PresetDocument {
  /** Linked song slug from `@song`. */
  song?: string
  /** Song slug whose current lyrics are merged into the timeline. */
  lyrics?: string
  entries: Entry[]
}

export interface ParseIssue {
  /** 1-based line number in the source text. */
  line: number
  message: string
}

export interface ParseResult {
  document: PresetDocument
  errors: ParseIssue[]
  /** Set when the text was in the legacy `毫秒,颜色名` format and was converted. */
  legacy: boolean
}

const TIME_PATTERN =
  /^(?:(?<hours>\d+):)?(?<minutes>\d{1,3}):(?<seconds>\d{2})(?:\.(?<fraction>\d{1,3}))?$/u
// Accept a period between milliseconds and a colour as a copy/typing typo.
const LEGACY_LINE = /^\d+\s*[,.]\s*\S+$/u
const FENCED_LEGACY = /^```[^\n]*\r?\n(?<content>[\s\S]*?)\r?\n```$/u
const HEADER_PATTERN = /^@(?<key>\S+)(?:\s+(?<value>.*))?$/u
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/u
const SECONDS_PER_MINUTE = 60
const MS_PER_SECOND = 1000
const MS_PER_MINUTE = 60_000
const MS_PER_HOUR = 3_600_000
const FRACTION_DIGITS = 3
/** Sort key for comments below the last timed line. */
const END_OF_TEXT = Number.MAX_SAFE_INTEGER

/** Parses `mm:ss.d` / `h:mm:ss.d` to ms, or undefined when malformed. */
export const parseTime = (value: string): number | undefined => {
  const match = TIME_PATTERN.exec(value)
  if (!match) {
    return undefined
  }
  const {
    hours,
    minutes = '0',
    seconds = '0',
    fraction = '',
  } = match.groups ?? {}
  if (Number(seconds) >= SECONDS_PER_MINUTE) {
    return undefined
  }
  if (hours !== undefined && Number(minutes) >= SECONDS_PER_MINUTE) {
    return undefined
  }
  const ms =
    Number(hours ?? 0) * MS_PER_HOUR +
    Number(minutes) * MS_PER_MINUTE +
    Number(seconds) * MS_PER_SECOND +
    Number(fraction.padEnd(FRACTION_DIGITS, '0'))
  return ms
}

const pad2 = (value: number): string => String(value).padStart(2, '0')

/** Formats ms (on the 0.1 s grid) as `mm:ss.d`, or `h:mm:ss.d` from one hour. */
export const formatTime = (ms: number): string => {
  const tenths = Math.round(ms / TIME_STEP_MS)
  const hours = Math.floor(tenths / 36_000)
  const minutes = Math.floor((tenths % 36_000) / 600)
  const seconds = Math.floor((tenths % 600) / 10)
  const rest = `${pad2(seconds)}.${tenths % 10}`
  return hours > 0
    ? `${hours}:${pad2(minutes)}:${rest}`
    : `${pad2(minutes)}:${rest}`
}

const KIND_ORDER: Record<Entry['kind'], number> = {
  color: 1,
  comment: 0,
  cue: 2,
  note: 3,
}

/** Stable sort by time; at one time: comments, the colour, cues, then notes. */
export const sortEntries = (entries: readonly Entry[]): Entry[] =>
  entries
    .map((entry, index) => ({ entry, index }))
    .toSorted(
      (a, b) =>
        a.entry.time - b.entry.time ||
        KIND_ORDER[a.entry.kind] - KIND_ORDER[b.entry.kind] ||
        a.index - b.index
    )
    .map(({ entry }) => entry)

/** True when the text looks like the legacy `毫秒,颜色名` format. */
const legacyContent = (text: string): string =>
  FENCED_LEGACY.exec(text.trim())?.groups?.content ?? text

export const isLegacyText = (text: string): boolean => {
  const lines = legacyContent(text)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('//'))
  return lines.length > 0 && LEGACY_LINE.test(lines[0] ?? '')
}

/**
 * Converts legacy text. Times snap to the 0.1 s grid; a point closer than the
 * minimum gap to the one before it is dropped, as the old player skipped it.
 */
const parseLegacy = (text: string): ParseResult => {
  const content = legacyContent(text)
  const errors: ParseIssue[] = []
  const timed: { time: number; color: string; line: number }[] = []
  const comments: { text: string; line: number }[] = []
  for (const [index, raw] of content.split('\n').entries()) {
    const line = raw.trim()
    if (!line) {
      continue
    }
    if (line.startsWith('//')) {
      comments.push({ line: index + 1, text: line.slice(2).trim() })
      continue
    }
    if (!LEGACY_LINE.test(line)) {
      errors.push({
        line: index + 1,
        message: '旧版格式应为「毫秒,颜色名」',
      })
      continue
    }
    const [time = '', color = ''] = line
      .split(/[,.]/u)
      .map((part) => part.trim())
    if (!isColorName(color)) {
      errors.push({ line: index + 1, message: `${color} 不在场控颜色表里` })
      continue
    }
    timed.push({
      color,
      line: index + 1,
      time: Math.round(Number(time) / TIME_STEP_MS) * TIME_STEP_MS,
    })
  }
  const entries: Entry[] = []
  let last = Number.NEGATIVE_INFINITY
  for (const point of timed.toSorted((a, b) => a.time - b.time)) {
    if (point.time - last < MIN_POINT_GAP_MS) {
      continue
    }
    last = point.time
    entries.push({ color: point.color, kind: 'color', time: point.time })
  }
  // Each comment sticks to the next point below it in the source.
  for (const comment of comments) {
    const next = timed.find((point) => point.line > comment.line)
    entries.push({
      kind: 'comment',
      text: comment.text,
      time: next?.time ?? END_OF_TEXT,
    })
  }
  return { document: { entries: sortEntries(entries) }, errors, legacy: true }
}

interface LineContext {
  document: PresetDocument
  errors: ParseIssue[]
  pendingComments: Comment[]
}

const parseHeader = (line: string, lineNo: number, ctx: LineContext): void => {
  const { key = '', value = '' } = HEADER_PATTERN.exec(line)?.groups ?? {}
  const trimmed = value.trim()
  if (key === 'mbp') {
    if (trimmed !== String(MBP_VERSION)) {
      ctx.errors.push({ line: lineNo, message: `不支持的协议版本 ${trimmed}` })
    }
    return
  }
  if (key === 'song' || key === 'lyrics') {
    if (!SLUG_PATTERN.test(trimmed)) {
      ctx.errors.push({ line: lineNo, message: `@${key} 后面需要歌曲 ID` })
      return
    }
    ctx.document[key] = trimmed
    return
  }
  ctx.errors.push({ line: lineNo, message: `不认识的设置 @${key}` })
}

/** Why a line's first word is not a time, in the words most likely to help. */
const timeProblem = (word: string): string => {
  const beforeComma = word.split(/[,\uFF0C]/u)[0] ?? ''
  if (beforeComma !== word && parseTime(beforeComma) !== undefined) {
    return '时间后面不用逗号'
  }
  if (!/^\d/u.test(word)) {
    return '这一行缺少时间'
  }
  if (/[\uFF1A\uFF0E\u3002]/u.test(word)) {
    return '时间里用了中文标点'
  }
  return `时间 ${word} 应写成 分:秒.十分之一秒`
}

const parseTimedLine = (
  line: string,
  lineNo: number,
  ctx: LineContext
): void => {
  const space = line.indexOf(' ')
  const timeText = space === -1 ? line : line.slice(0, space)
  const rest = space === -1 ? '' : line.slice(space + 1).trim()
  const time = parseTime(timeText)
  if (time === undefined) {
    ctx.errors.push({ line: lineNo, message: timeProblem(timeText) })
    return
  }
  if (time % TIME_STEP_MS !== 0) {
    ctx.errors.push({ line: lineNo, message: '时间需要精确到 0.1 秒' })
    return
  }
  let entry: Entry
  if (rest.startsWith('>') || rest.startsWith('#')) {
    const text = rest.slice(1).trim()
    if (!text) {
      ctx.errors.push({ line: lineNo, message: '文字不能为空' })
      return
    }
    if ([...text].length > MAX_CUE_LENGTH) {
      ctx.errors.push({
        line: lineNo,
        message: `文字最多 ${MAX_CUE_LENGTH} 个字`,
      })
      return
    }
    entry = { kind: rest.startsWith('>') ? 'cue' : 'note', text, time }
  } else if (isColorName(rest)) {
    entry = { color: rest, kind: 'color', time }
  } else {
    ctx.errors.push({
      line: lineNo,
      message: rest ? `${rest} 不在场控颜色表里` : '缺少颜色或文字',
    })
    return
  }
  for (const comment of ctx.pendingComments) {
    comment.time = time
  }
  ctx.pendingComments.length = 0
  ctx.document.entries.push(entry)
}

const checkGaps = (
  entries: readonly Entry[],
  lineOf: Map<Entry, number>
): ParseIssue[] => {
  const errors: ParseIssue[] = []
  let last: ColorPoint | undefined
  for (const entry of entries) {
    if (entry.kind !== 'color') {
      continue
    }
    if (last && entry.time - last.time < MIN_POINT_GAP_MS) {
      errors.push({
        line: lineOf.get(entry) ?? 0,
        message:
          entry.time === last.time
            ? `${formatTime(entry.time)} 已经有一个颜色`
            : '和上一个颜色至少间隔 0.1 秒',
      })
    }
    last = entry
  }
  return errors
}

/** Parses MBP 1 text; legacy `毫秒,颜色名` text is converted transparently. */
export const parsePreset = (text: string): ParseResult => {
  if (isLegacyText(text)) {
    return parseLegacy(text)
  }
  const ctx: LineContext = {
    document: { entries: [] },
    errors: [],
    pendingComments: [],
  }
  const lineOf = new Map<Entry, number>()
  for (const [index, raw] of text.split('\n').entries()) {
    const line = raw.trim()
    const lineNo = index + 1
    if (!line) {
      continue
    }
    if (line.startsWith('@')) {
      parseHeader(line, lineNo, ctx)
      continue
    }
    if (line.startsWith('#')) {
      const comment: Comment = {
        kind: 'comment',
        text: line.slice(1).trim(),
        time: END_OF_TEXT,
      }
      ctx.pendingComments.push(comment)
      ctx.document.entries.push(comment)
      continue
    }
    const before = ctx.document.entries.length
    parseTimedLine(line, lineNo, ctx)
    const added = ctx.document.entries[before]
    if (added) {
      lineOf.set(added, lineNo)
    }
  }
  // Trailing comments stay at the end.
  for (const comment of ctx.pendingComments) {
    comment.time = END_OF_TEXT
  }
  const entries = sortEntries(ctx.document.entries)
  const errors = [...ctx.errors, ...checkGaps(entries, lineOf)].toSorted(
    (a, b) => a.line - b.line
  )
  return { document: { ...ctx.document, entries }, errors, legacy: false }
}

/** Writes a document as normalized MBP 1 text (sorted, one entry per line). */
export const serializePreset = (document: PresetDocument): string => {
  const lines = [`@mbp ${MBP_VERSION}`]
  if (document.song) {
    lines.push(`@song ${document.song}`)
  }
  if (document.lyrics) {
    lines.push(`@lyrics ${document.lyrics}`)
  }
  lines.push('')
  for (const entry of sortEntries(document.entries)) {
    if (entry.kind === 'comment') {
      lines.push(`# ${entry.text}`)
    } else if (entry.kind === 'color') {
      lines.push(`${formatTime(entry.time)} ${entry.color}`)
    } else if (entry.kind === 'note') {
      lines.push(`${formatTime(entry.time)} # ${entry.text}`)
    } else {
      lines.push(`${formatTime(entry.time)} > ${entry.text}`)
    }
  }
  return `${lines.join('\n')}\n`
}

export const colorPoints = (document: PresetDocument): ColorPoint[] =>
  document.entries.filter(
    (entry): entry is ColorPoint => entry.kind === 'color'
  )

export const textCues = (document: PresetDocument): TextCue[] =>
  document.entries.filter((entry): entry is TextCue => entry.kind === 'cue')

export const textNotes = (document: PresetDocument): TextNote[] =>
  document.entries.filter((entry): entry is TextNote => entry.kind === 'note')

/** The preset ends at its last light point. */
export const presetDuration = (document: PresetDocument): number => {
  let end = 0
  for (const point of colorPoints(document)) {
    end = Math.max(end, point.time)
  }
  return end
}

/** The colour lit at `time`, from chronologically sorted points. */
export const colorAt = (
  points: readonly ColorPoint[],
  time: number
): string => {
  let low = 0
  let high = points.length
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if ((points[middle]?.time ?? Number.POSITIVE_INFINITY) <= time) {
      low = middle + 1
    } else {
      high = middle
    }
  }
  return points[low - 1]?.color ?? OFF_COLOR
}

/**
 * Colour thumbnail for lists: the span from 0 to the end in equal segments,
 * each segment shows the colour with the longest weighted duration. Off counts
 * at half weight so short flashes remain visible without hiding long off spans.
 */
export const presetStrip = (
  document: PresetDocument,
  segments = STRIP_SEGMENTS
): string[] => {
  const points = colorPoints(document)
  const duration = presetDuration(document)
  if (duration === 0) {
    return Array.from({ length: segments }, () => points[0]?.color ?? OFF_COLOR)
  }
  // Spans of constant colour: [start, end).
  const spans: { start: number; end: number; color: string }[] = []
  let start = 0
  let color = OFF_COLOR
  for (const { time, color: next } of points) {
    if (time > start) {
      spans.push({ color, end: time, start })
    }
    start = time
    color = next
  }
  const strip: string[] = []
  const width = duration / segments
  for (let index = 0; index < segments; index += 1) {
    const from = index * width
    const to = from + width
    const totals = new Map<string, number>()
    for (const span of spans) {
      const overlap = Math.min(to, span.end) - Math.max(from, span.start)
      if (overlap > 0) {
        totals.set(span.color, (totals.get(span.color) ?? 0) + overlap)
      }
    }
    let best = OFF_COLOR
    let bestScore = 0
    for (const [name, length] of totals) {
      const score = length * (name === OFF_COLOR ? STRIP_OFF_WEIGHT : 1)
      if (score > bestScore) {
        best = name
        bestScore = score
      }
    }
    strip.push(best)
  }
  return strip
}
