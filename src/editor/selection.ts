/** What the editor acts on: one colour point, one text line, or a time range. */
export type Selection =
  | { kind: 'color'; time: number }
  | { kind: 'cue' | 'note'; time: number }
  | { kind: 'range'; from: number; to: number }
  | null
