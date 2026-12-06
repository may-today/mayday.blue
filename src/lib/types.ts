// Shapes returned by the `preset` cloud function (mini program
// src/presets/contract.ts).
import type { ParseIssue } from '../domain/mbp.ts'

export const MAX_NAME_LENGTH = 140
export const MAX_SUB_NAME_LENGTH = 40
export const MAX_DESCRIPTION_LENGTH = 500
export const MAX_NICKNAME_LENGTH = 20

export interface PresetSummary {
  id: string
  song: string | null
  name: string
  subName: string | null
  durationMs: number
  colorCount: number
  strip: string[]
  public: boolean
  mine: boolean
  author: { name: string | null }
  updatedAt: string
}

export interface PresetDetail extends PresetSummary {
  favorite: boolean
  description: string | null
  content: string
  createdAt: string
}

/** What a save sends; `@song` in `content` decides the linked song. */
export interface PresetFields {
  name: string
  subName: string | null
  description: string | null
  content: string
  public: boolean
}

/** A save either succeeds or explains why, with timeline errors by line. */
export type SaveResult =
  | { ok: true; id: string }
  | { ok: false; message: string; issues: ParseIssue[] }

export interface Viewer {
  name: string | null
}

export type LoginPoll =
  | { status: 'pending' | 'expired' | 'cancelled' | 'used' }
  | { status: 'confirmed' }
