// Copied from mayday.blue-mp src/pages/preset/swatch.ts (the parts the editor
// uses), drawn for the site. Keep the two copies in sync by hand: styling is
// per platform and stays out of @may-today/mbp.
import type { CSSProperties } from 'react'

import { presetSwatch } from '@may-today/mbp/display'

const LIGHT_LUMINANCE = 0.8
const HEX_CHANNEL = 255
const RAINBOW_STOPS = '#df89b5, #bfd9fe'
/** The rainbow preview, run along the shape's long side. */
export const rainbowImage = (vertical: boolean): string =>
  `linear-gradient(${vertical ? 'to bottom' : 'to right'}, ${RAINBOW_STOPS})`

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
