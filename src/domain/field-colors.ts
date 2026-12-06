// Copied from mayday.blue-mp src/lightstick/field-colors.ts. Keep the two copies in sync until they move to a shared package.
/**
 * Field-control colours: each entry names a packet stored in the WASM module that
 * lightsticks in range decode as a colour. Copied from the legacy app's
 * colour tables (main branch src/utils/color.ts and field/color-slider.mpx).
 */
export interface FieldColor {
  /** Opaque local index of the 16-byte broadcast payload. */
  id: string
  /** Legacy short name such as red4; 1 to 4 is the brightness step. */
  name: string
  /** Preview colour; `rainbow` marks the colour-cycle packet. */
  color: string
}


/** Seven hue columns, four steps each, in the legacy order. */
export const solidColumns: readonly (readonly FieldColor[])[] = [
  [
    { color: '#ef4444', id: '0', name: 'red4' },
    { color: '#f87171', id: '1', name: 'red3' },
    { color: '#fca5a5', id: '2', name: 'red2' },
    { color: '#fecaca', id: '3', name: 'red1' },
  ],
  [
    { color: '#f97316', id: '4', name: 'ora4' },
    { color: '#fb923c', id: '5', name: 'ora3' },
    { color: '#fdba74', id: '6', name: 'ora2' },
    { color: '#fed7aa', id: '7', name: 'ora1' },
  ],
  [
    { color: '#eab308', id: '8', name: 'yel4' },
    { color: '#facc15', id: '9', name: 'yel3' },
    { color: '#fde047', id: '10', name: 'yel2' },
    { color: '#fef08a', id: '11', name: 'yel1' },
  ],
  [
    { color: '#22c55e', id: '12', name: 'gre4' },
    { color: '#15803d', id: '13', name: 'gre3' },
    { color: '#14532d', id: '14', name: 'gre2' },
    { color: '#052e16', id: '15', name: 'gre1' },
  ],
  [
    { color: '#06b6d4', id: '16', name: 'sky4' },
    { color: '#22d3ee', id: '17', name: 'sky3' },
    { color: '#67e8f9', id: '18', name: 'sky2' },
    { color: '#a5f3fc', id: '19', name: 'sky1' },
  ],
  [
    { color: '#3b82f6', id: '20', name: 'blu4' },
    { color: '#60a5fa', id: '21', name: 'blu3' },
    { color: '#93c5fd', id: '22', name: 'blu2' },
    { color: '#bfdbfe', id: '23', name: 'blu1' },
  ],
  [
    { color: '#a855f7', id: '24', name: 'pur4' },
    { color: '#c084fc', id: '25', name: 'pur3' },
    { color: '#d8b4fe', id: '26', name: 'pur2' },
    { color: '#e9d5ff', id: '27', name: 'pur1' },
  ],
]

/** Flashing versions of six hues. */
export const flashColors: readonly FieldColor[] = [
  { color: '#ef4444', id: '28', name: 'redT' },
  { color: '#f97316', id: '29', name: 'oraT' },
  { color: '#eab308', id: '30', name: 'yelT' },
  { color: '#06b6d4', id: '31', name: 'skyT' },
  { color: '#3b82f6', id: '32', name: 'bluT' },
  { color: '#a855f7', id: '33', name: 'purT' },
]

/** Off, pinks, white, white flash and rainbow. */
export const specialColors: readonly FieldColor[] = [
  { color: '#333333', id: '34', name: 'off4' },
  { color: '#ec4899', id: '35', name: 'pin4' },
  { color: '#f472b6', id: '36', name: 'pin2' },
  { color: '#ffffff', id: '37', name: 'whi4' },
  { color: '#eeeeee', id: '38', name: 'whiT' },
  { color: 'rainbow', id: '39', name: 'rai4' },
]
