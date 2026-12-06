import { useCallback, useState } from 'react'

import type { PresetDocument } from '../domain/mbp.ts'

const MAX_HISTORY = 200
/** Edits with the same key inside this window become one undo step (typing, dragging). */
const MERGE_MS = 1200

interface HistoryState {
  past: PresetDocument[]
  present: PresetDocument
  future: PresetDocument[]
  mergeKey?: string
  mergedAt: number
}

export interface DocumentHistory {
  doc: PresetDocument
  commit: (next: PresetDocument, mergeKey?: string) => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
}

export const useDocumentHistory = (initial: PresetDocument): DocumentHistory => {
  const [state, setState] = useState<HistoryState>({
    future: [],
    mergedAt: 0,
    past: [],
    present: initial,
  })

  const commit = useCallback((next: PresetDocument, mergeKey?: string) => {
    setState((current) => {
      if (next === current.present) {
        return current
      }
      const now = Date.now()
      const merge =
        mergeKey !== undefined &&
        mergeKey === current.mergeKey &&
        now - current.mergedAt < MERGE_MS
      return {
        future: [],
        mergeKey,
        mergedAt: now,
        past: merge ? current.past : [...current.past, current.present].slice(-MAX_HISTORY),
        present: next,
      }
    })
  }, [])

  const undo = useCallback(() => {
    setState((current) => {
      const previous = current.past.at(-1)
      if (!previous) {
        return current
      }
      return {
        future: [current.present, ...current.future],
        mergedAt: 0,
        past: current.past.slice(0, -1),
        present: previous,
      }
    })
  }, [])

  const redo = useCallback(() => {
    setState((current) => {
      const [next, ...rest] = current.future
      if (!next) {
        return current
      }
      return {
        future: rest,
        mergedAt: 0,
        past: [...current.past, current.present],
        present: next,
      }
    })
  }, [])

  return {
    canRedo: state.future.length > 0,
    canUndo: state.past.length > 0,
    commit,
    doc: state.present,
    redo,
    undo,
  }
}
