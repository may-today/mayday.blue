// Copied from mayday.blue-mp src/pages/preset/swatch.ts (the parts the editor
// uses) and presetSwatch from src/presets/display.ts. Keep the two copies in
// sync until they move to a shared package.
import type { CSSProperties } from 'react'

import { flashColors, solidColumns, specialColors } from '../../domain/field-colors.ts'
import { colorAt, OFF_COLOR } from '../../domain/mbp.ts'
import type { ColorPoint } from '../../domain/mbp.ts'

const LIGHT_LUMINANCE = 0.8
const HEX_CHANNEL = 255
const RAINBOW_STOPS = '#df89b5, #bfd9fe'
/** The rainbow preview, run along the shape's long side. */
export const rainbowImage = (vertical: boolean): string =>
  `linear-gradient(${vertical ? 'to bottom' : 'to right'}, ${RAINBOW_STOPS})`

const swatches = new Map<string, string>(
  [...solidColumns.flat(), ...flashColors, ...specialColors].map(({ name, color }) => [name, color])
)

export type Swatch = { kind: 'off' } | { kind: 'rainbow' } | { kind: 'color'; color: string }

/** How a field colour is drawn in previews; colour names are never shown. */
export const presetSwatch = (name: string): Swatch => {
  if (name === OFF_COLOR) {
    return { kind: 'off' }
  }
  const color = swatches.get(name)
  if (color === undefined) {
    return { kind: 'off' }
  }
  return color === 'rainbow' ? { kind: 'rainbow' } : { color, kind: 'color' }
}

/** Pale swatches need a hairline to stand out on light surfaces. */
export const isPale = (hex: string): boolean => {
  const value = Number.parseInt(hex.slice(1), 16)
  // oxlint-disable-next-line no-bitwise -- Unpacking RGB channels.
  const [red, green, blue] = [value >> 16, (value >> 8) & 0xff, value & 0xff]
  return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / HEX_CHANNEL > LIGHT_LUMINANCE
}

export const isOffName = (name: string): boolean => presetSwatch(name).kind === 'off'

/** Flash colours end in T (redT … whiT). */
export const isFlashName = (name: string): boolean => name.endsWith('T')

export const isPaleName = (name: string): boolean => {
  const swatch = presetSwatch(name)
  return swatch.kind === 'color' && isPale(swatch.color)
}

/**
 * Inline fill for a field colour. Off is the neutral fill token (an empty
 * slot), rainbow a gradient; pale colours get a hairline.
 */
export const swatchStyle = (name: string, vertical = false): CSSProperties => {
  const swatch = presetSwatch(name)
  if (swatch.kind === 'off') {
    return { backgroundColor: 'var(--color-fill)' }
  }
  if (swatch.kind === 'rainbow') {
    return { backgroundImage: rainbowImage(vertical) }
  }
  return isPale(swatch.color)
    ? {
        backgroundColor: swatch.color,
        border: '1px solid var(--color-outline)',
      }
    : { backgroundColor: swatch.color }
}

/** A stretch of one colour: [start, end). */
export interface ColorRun {
  color: string
  start: number
  end: number
  /** A colour point starts the run (not just the edge of a window). */
  starts: boolean
}

/** The colours lit inside [start, end), in order. */
export const runsBetween = (points: readonly ColorPoint[], start: number, end: number): ColorRun[] => {
  const runs: ColorRun[] = []
  let from = start
  let color = colorAt(points, start)
  let starts = points.some((point) => point.time === start)
  for (const point of points) {
    if (point.time <= start || point.time >= end) {
      continue
    }
    runs.push({ color, end: point.time, start: from, starts })
    ;({ color, time: from } = point)
    starts = true
  }
  runs.push({ color, end, start: from, starts })
  return runs
}
