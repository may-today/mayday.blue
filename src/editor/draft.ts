// Unsaved work kept in localStorage, one draft per preset (or one for a new
// preset), so a closed tab or a failed save loses nothing.
import type { EditorMeta } from './meta.ts'

export interface Draft {
  content: string
  meta: EditorMeta
  savedAt: number
}

const key = (id: string | undefined): string => `mb-draft:${id ?? 'new'}`

export const readDraft = (id: string | undefined): Draft | undefined => {
  try {
    const raw = localStorage.getItem(key(id))
    return raw ? (JSON.parse(raw) as Draft) : undefined
  } catch {
    return undefined
  }
}

export const writeDraft = (id: string | undefined, draft: Draft): void => {
  try {
    localStorage.setItem(key(id), JSON.stringify(draft))
  } catch {
    // Storage can be full or disabled; the editor still works without drafts.
  }
}

export const clearDraft = (id: string | undefined): void => {
  try {
    localStorage.removeItem(key(id))
  } catch {
    // See writeDraft.
  }
}
