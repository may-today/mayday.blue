// Copied from mayday.blue-mp src/presets/mbp-fix.ts. Keep the two copies in sync until they move to a shared package.
import { isColorName, parseTime } from './mbp.ts'

/** Full-width punctuation people type on a Chinese keyboard. */
const WIDE_CHARS: Record<string, string> = {
  '\u3000': ' ',
  '\u3002': '.',
  '\uFF0C': ',',
  '\uFF0E': '.',
  '\uFF1A': ':',
}
const WIDE_PATTERN = /[　，．：。]/gu
/** A time, then an optional comma, then whatever follows it. */
const TIMED_LINE =
  /^(?<time>[\d:.\uFF1A\uFF0E\u3002]+)[\s\u3000]*[,\uFF0C]?[\s\u3000]*(?<rest>.*)$/u
const TIME_ONLY = /^(?<time>[\d:.\uFF1A\uFF0E\u3002]+)[\s\u3000]*[,\uFF0C]?$/u

const normalizeTime = (line: string): string =>
  line.replaceAll(WIDE_PATTERN, (char) => WIDE_CHARS[char] ?? char)

/** A colour name the parser would take, ignoring case; else undefined. */
const colorName = (value: string): string | undefined => {
  const lower = value.trim().toLowerCase()
  return isColorName(lower) ? lower : undefined
}

/** One timed line rewritten the way it was most likely meant, or undefined. */
const fixTimedLine = (line: string): string | undefined => {
  const groups = TIMED_LINE.exec(line)?.groups ?? {}
  const time = normalizeTime(groups.time ?? '')
  const rest = groups.rest ?? ''
  if (parseTime(time) === undefined) {
    return undefined
  }
  if (rest.startsWith('>') || rest.startsWith('#')) {
    return `${time} ${rest[0]} ${rest.slice(1).trim()}`
  }
  const color = colorName(rest)
  return color ? `${time} ${color}` : undefined
}

export interface TextFix {
  text: string
  /** Lines rewritten (a time joined with the colour below it counts once). */
  count: number
}

/**
 * Repairs the slips that are almost certainly typos: full-width `：，．`, a
 * comma after the time, upper-case colour names, and a time whose colour
 * ended up alone on the next line. Anything else is left for the author.
 */
export const fixPresetText = (text: string): TextFix => {
  const lines = text.split('\n')
  const out: string[] = []
  let count = 0
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index] ?? ''
    const line = raw.trim()
    if (!line || line.startsWith('@') || line.startsWith('#')) {
      out.push(raw)
      continue
    }
    const alone = normalizeTime(TIME_ONLY.exec(line)?.groups?.time ?? '')
    const next = lines[index + 1]?.trim() ?? ''
    if (alone && parseTime(alone) !== undefined && colorName(next)) {
      out.push(`${alone} ${colorName(next)}`)
      count += 1
      index += 1
      continue
    }
    const fixed = fixTimedLine(line)
    if (fixed && fixed !== line) {
      out.push(fixed)
      count += 1
    } else {
      out.push(raw)
    }
  }
  return { count, text: out.join('\n') }
}
