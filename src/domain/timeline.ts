// Playback helpers shared by the preset player and the editor. Adapted from
// mayday.blue-mp src/presets/playback.ts and display.ts.
import { flashColors, solidColumns, specialColors } from './field-colors.ts'
import type { FieldColor } from './field-colors.ts'
import { MAX_CUE_LENGTH, OFF_COLOR, TIME_STEP_MS, textCues } from './mbp.ts'
import type { PresetDocument } from './mbp.ts'

export const allFieldColors: readonly FieldColor[] = [
  ...solidColumns.flat(),
  ...flashColors,
  ...specialColors,
]

const colorByName = new Map(allFieldColors.map((color) => [color.name, color]))

export const RAINBOW_CSS =
  'linear-gradient(90deg, #ef4444, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7)'
/** Off draws as a quiet step above the ground (--color-off), never as a colour. */
export const OFF_CSS = 'var(--color-off)'

/** CSS background for a colour name; unknown names and off draw as off. */
export const swatchBackground = (name: string): string => {
  if (name === OFF_COLOR) {
    return OFF_CSS
  }
  const color = colorByName.get(name)?.color
  if (!color) {
    return OFF_CSS
  }
  return color === 'rainbow' ? RAINBOW_CSS : color
}

export const isFlashColor = (name: string): boolean => name.endsWith('T')

/** A readable Chinese name for a colour, shown in tooltips and the inspector. */
const HUE_NAMES: Record<string, string> = {
  blu: '蓝',
  gre: '绿',
  off: '熄灯',
  ora: '橙',
  pin: '粉',
  pur: '紫',
  rai: '彩虹',
  red: '红',
  sky: '天蓝',
  whi: '白',
  yel: '黄',
}

export const colorLabel = (name: string): string => {
  if (name === OFF_COLOR) {
    return '熄灯'
  }
  const hue = HUE_NAMES[name.slice(0, 3)]
  if (!hue) {
    return '自定义'
  }
  const step = name.slice(3)
  if (step === 'T') {
    return `${hue}闪`
  }
  if (name === 'rai4') {
    return hue
  }
  return step === '4' ? hue : `${hue} ${step}`
}

export interface TimedLine {
  time: number
  text: string
}

/** Song lyrics (seconds in the song data) as timed lines in ms. */
export const songLyricLines = (
  detail: readonly { time: number; text: string }[] = []
): TimedLine[] =>
  detail.map(({ time, text }) => ({ text: text.trim(), time: Math.round(time * 1000) }))

/** Linked lyrics snapped to the grid, the way the player merges them. */
export const lyricCues = (lyrics: readonly TimedLine[]): TimedLine[] => {
  const merged = new Map<number, string>()
  for (const line of lyrics) {
    const time = Math.max(0, Math.round(line.time / TIME_STEP_MS) * TIME_STEP_MS)
    const text = [...line.text.replaceAll(/\s+/gu, ' ').trim()]
      .slice(0, MAX_CUE_LENGTH)
      .join('')
    if (text) {
      merged.set(time, text)
    }
  }
  return [...merged].map(([time, text]) => ({ text, time }))
}

/** Merges linked lyrics with authored cues; authored text wins at the same tick. */
export const presetLines = (
  document: PresetDocument,
  lyrics: readonly TimedLine[] = []
): TimedLine[] => {
  const merged = new Map<number, string>()
  if (document.lyrics) {
    for (const line of lyricCues(lyrics)) {
      merged.set(line.time, line.text)
    }
  }
  for (const { time, text } of textCues(document)) {
    merged.set(time, text)
  }
  return [...merged]
    .map(([time, text]) => ({ text, time }))
    .toSorted((a, b) => a.time - b.time)
}

/** The last line at or before `time`, or -1 before the first one. */
export const lineIndexAt = (lines: readonly TimedLine[], time: number): number =>
  lines.findLastIndex((line) => line.time <= time)
