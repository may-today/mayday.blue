// The editor's state and actions, shared by every layout: one document
// history, playback, selection, saving, drafts, local audio and the keyboard.
import { useBlocker, useRouter } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useTransport } from '../components/use-transport.ts'
import {
  importLyrics,
  moveTextAt,
  removeColorAt,
  setColorAt,
  setSong,
  setTextAt,
  snapTime,
  unlinkLyrics,
} from '@may-today/mbp/editor'
import type { EditResult } from '@may-today/mbp/editor'
import { colorAt, colorPoints, parsePreset, presetDuration, serializePreset } from '@may-today/mbp'
import type { Entry, ParseIssue, PresetDocument } from '@may-today/mbp'
import type { Song, SongSummary } from '../domain/song.ts'
import { lineIndexAt, presetLines, songLyricLines } from '@may-today/mbp/playback'
import { lyricCues } from '../domain/timeline.ts'
import type { TimedLine } from '@may-today/mbp/playback'
import { createPreset, setAuthorName, updatePreset } from '../lib/preset.functions.ts'
import { getSong } from '../lib/song.functions.ts'
import type { Viewer } from '../lib/types.ts'
import { forgetViewer } from '../lib/viewer.ts'
import { loadAudioFile, restoreAudio } from './audio.ts'
import { audioKey, readStoredAudio, removeStoredAudio, storeAudio } from './audio-store.ts'
import type { LoadedAudio } from './audio.ts'
import type { BottomTab } from './bottom-panel.tsx'
import { clearDraft, readDraft, writeDraft } from './draft.ts'
import type { Draft } from './draft.ts'
import { importLrc } from './lrc.ts'
import type { LrcImportOptions } from './lrc.ts'
import { sameMeta } from './meta.ts'
import type { EditorMeta } from './meta.ts'
import { copyRange, deleteRange, movePoint, pasteClip } from './ops.ts'
import type { Clip } from './ops.ts'
import { COLOR_KEYS } from './palette.tsx'
import type { Selection } from './selection.ts'
import { useDocumentHistory } from './use-history.ts'

export const MIN_ZOOM = 2
export const MAX_ZOOM = 400
const DEFAULT_ZOOM = 24
/** Blank time kept after the last point so there is room to keep going. */
const TAIL_MS = 30_000
const MIN_TOTAL_MS = 60_000
const DRAFT_DELAY_MS = 800
const STATUS_MS = 2600

export interface EditorProps {
  /** Undefined for a new preset. */
  id: string | undefined
  initialDoc: PresetDocument
  initialMeta: EditorMeta
  initialSong: Song | undefined
  songs: readonly SongSummary[]
  viewer: Viewer
}

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable)

const dialogOpen = (): boolean => document.querySelector('dialog[open]') !== null

export const useEditor = ({ id, initialDoc, initialMeta, initialSong, songs, viewer }: EditorProps) => {
  const router = useRouter()
  const history = useDocumentHistory(initialDoc)
  const { doc, commit } = history
  const [meta, setMeta] = useState(initialMeta)
  const [baseline, setBaseline] = useState(() => ({
    content: serializePreset(initialDoc),
    meta: initialMeta,
  }))
  const [authorName, setAuthor] = useState(viewer.name)
  const [song, setSongData] = useState<Song | undefined>(initialSong)
  const [selection, setSelection] = useState<Selection>(null)
  const [brush, setBrush] = useState('sky4')
  const [clip, setClip] = useState<Clip>()
  const [zoom, setZoom] = useState(DEFAULT_ZOOM)
  const [follow, setFollow] = useState(true)
  const [bottomTab, setBottomTab] = useState<BottomTab>('list')
  const [serverIssues, setServerIssues] = useState<ParseIssue[]>([])
  const [status, setStatus] = useState<{ text: string; tone: 'neutral' | 'negative' } | null>(null)
  const [saving, setSaving] = useState(false)
  const [dialog, setDialog] = useState<'meta' | 'song' | 'author' | 'keys' | 'lrc' | 'import' | null>(null)
  const [audio, setAudio] = useState<LoadedAudio>()
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null)
  const [draft, setDraft] = useState<Draft>()
  /** Blank time added past the usual tail, by the mobile editor's 再加 30 秒. */
  const [extraMs, setExtraMs] = useState(0)
  /** The last document from 导入预设, so a layout holding its own copy of the text can refresh it. */
  const [imported, setImported] = useState<PresetDocument>()
  const fileRef = useRef<HTMLInputElement>(null)
  const storeKey = audioKey(id, doc.song)

  // Audio loaded earlier for this song (or this preset) comes back from
  // IndexedDB. Linking a song later files the loaded audio under that song.
  const audioRef = useRef(audio)
  audioRef.current = audio
  useEffect(() => {
    let stale = false
    readStoredAudio(storeKey)
      .then((stored) => {
        if (stale) {
          return
        }
        if (stored) {
          setAudio(restoreAudio(stored))
        } else if (audioRef.current) {
          void storeAudio(storeKey, audioRef.current).catch(() => undefined)
        }
      })
      .catch(() => undefined)
    return () => {
      stale = true
    }
  }, [storeKey])
  useEffect(
    () => () => {
      if (audio) {
        URL.revokeObjectURL(audio.url)
      }
    },
    [audio]
  )
  const skipBlockRef = useRef(false)

  const content = useMemo(() => serializePreset(doc), [doc])
  const dirty = content !== baseline.content || !sameMeta(meta, baseline.meta)
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty

  const flash = useCallback((text: string, tone: 'neutral' | 'negative' = 'neutral') => {
    setStatus({ text, tone })
  }, [])
  useEffect(() => {
    if (!status) {
      return
    }
    const timer = setTimeout(() => setStatus(null), STATUS_MS)
    return () => clearTimeout(timer)
  }, [status])

  // The linked song's lyrics follow the `@song` line.
  useEffect(() => {
    if (!doc.song) {
      setSongData(undefined)
      return
    }
    if (song?.slug === doc.song) {
      return
    }
    let stale = false
    getSong({ data: doc.song })
      .then((next) => !stale && setSongData(next))
      .catch(() => !stale && setSongData(undefined))
    return () => {
      stale = true
    }
  }, [doc.song, song?.slug])

  const lyricLines = useMemo(() => songLyricLines(song?.detail), [song])
  const lyricLane = useMemo(() => lyricCues(lyricLines), [lyricLines])
  const hasSongLyrics = lyricLane.length > 0
  const points = useMemo(() => colorPoints(doc), [doc])
  const lines = useMemo(() => presetLines(doc, lyricLines), [doc, lyricLines])
  const songMs = (song?.meta.length ?? 0) * 1000
  const totalMs = Math.max(
    snapTime(presetDuration(doc) + TAIL_MS),
    snapTime(songMs),
    snapTime(audio?.durationMs ?? 0),
    MIN_TOTAL_MS
  ) + extraMs
  const transport = useTransport(totalMs, audio ? audioEl : null)
  const { time } = transport
  const litColor = colorAt(points, time)
  const lineIndex = lineIndexAt(lines, time)
  const currentIndex = doc.entries.findLastIndex((entry) => entry.time <= time)

  // Drafts: offer the one left from last time, then keep the current one.
  useEffect(() => {
    const saved = readDraft(id)
    if (saved && (saved.content !== baseline.content || !sameMeta(saved.meta, baseline.meta))) {
      setDraft(saved)
    }
    // Only on open.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  useEffect(() => {
    if (!dirty || draft) {
      return
    }
    const timer = setTimeout(
      () => writeDraft(id, { content, meta, savedAt: Date.now() }),
      DRAFT_DELAY_MS
    )
    return () => clearTimeout(timer)
  }, [content, meta, dirty, draft, id])

  useBlocker({
    enableBeforeUnload: () => dirtyRef.current && !skipBlockRef.current,
    shouldBlockFn: () =>
      dirtyRef.current && !skipBlockRef.current && !window.confirm('有未保存的修改，确定离开吗？草稿会保留在这台电脑上。'),
  })

  const apply = useCallback(
    (result: EditResult, mergeKey?: string): boolean => {
      if (!result.ok) {
        flash(result.message, 'negative')
        return false
      }
      commit(result.document, mergeKey)
      return true
    },
    [commit, flash]
  )

  const paint = useCallback(
    (color: string, at: number) => {
      const t = snapTime(at)
      if (apply(setColorAt(doc, t, color))) {
        setSelection({ kind: 'color', time: t })
      }
    },
    [apply, doc]
  )

  const pick = (color: string) => {
    setBrush(color)
    if (selection?.kind === 'color') {
      apply(setColorAt(doc, selection.time, color))
    }
  }

  const doMovePoint = (from: number, to: number, mergeKey = 'move-point'): boolean => {
    const result = movePoint(doc, from, to)
    if (apply(result, mergeKey)) {
      setSelection({ kind: 'color', time: snapTime(to) })
      return true
    }
    return false
  }

  const setText = (kind: 'cue' | 'note', at: number, text: string) => {
    commit(setTextAt(doc, at, text, kind), `text-${kind}-${at}`)
    if (!text) {
      setSelection(null)
    }
  }

  const moveText = (kind: 'cue' | 'note', from: number, to: number): boolean => {
    const target = snapTime(to)
    commit(moveTextAt(doc, from, target, kind), `move-${kind}`)
    setSelection({ kind, time: target })
    return true
  }

  const switchTextKind = (from: 'cue' | 'note', at: number) => {
    const entry = doc.entries.find((item) => item.kind === from && item.time === at)
    const to = from === 'cue' ? 'note' : 'cue'
    if (entry && (entry.kind === 'cue' || entry.kind === 'note')) {
      commit(setTextAt(setTextAt(doc, at, '', from), at, entry.text, to))
    }
    setSelection({ kind: to, time: at })
  }

  const rangeAction = (action: 'copy' | 'cut' | 'delete' | 'paste' | 'clear') => {
    if (action === 'paste') {
      if (!clip) {
        return
      }
      const pasted = pasteClip(doc, transport.timeRef.current, clip)
      commit(pasted.document)
      const from = snapTime(transport.timeRef.current)
      setSelection({ from, kind: 'range', to: from + clip.length })
      flash(pasted.dropped > 0 ? `已粘贴，${pasted.dropped} 个颜色离相邻点太近被跳过` : '已粘贴')
      return
    }
    if (action === 'clear') {
      setSelection(null)
      return
    }
    if (selection?.kind !== 'range') {
      return
    }
    const { from, to } = selection
    if (action === 'copy' || action === 'cut') {
      const copied = copyRange(doc, from, to)
      setClip(copied)
      flash(`已复制 ${copied.entries.length} 条，${((to - from) / 1000).toFixed(1)} 秒`)
    }
    if (action === 'cut' || action === 'delete') {
      commit(deleteRange(doc, from, to))
      setSelection(null)
    }
  }

  const deleteSelection = () => {
    if (selection?.kind === 'color') {
      commit(removeColorAt(doc, selection.time))
      setSelection(null)
    } else if (selection?.kind === 'cue' || selection?.kind === 'note') {
      setText(selection.kind, selection.time, '')
    } else if (selection?.kind === 'range') {
      rangeAction('delete')
    }
  }

  const toggleLyrics = () => {
    if (doc.lyrics) {
      commit(unlinkLyrics(doc))
    } else if (doc.song) {
      commit(importLyrics(doc, doc.song))
    }
  }

  const pickSong = (slug: string | undefined) => {
    let next = setSong(doc, slug)
    // A newly linked song brings its lyrics along; unlinking keeps the toggle's state.
    if (slug && !doc.song && !next.lyrics) {
      next = importLyrics(next, slug)
    }
    commit(next)
    if (slug && !meta.name.trim()) {
      const title = songs.find((item) => item.slug === slug)?.title
      if (title) {
        setMeta((current) => ({ ...current, name: title }))
      }
    }
    setDialog(null)
  }

  const save = async () => {
    if (saving) {
      return
    }
    if (!meta.name.trim()) {
      setDialog('meta')
      flash('先给预设起个标题', 'negative')
      return
    }
    if (!authorName?.trim()) {
      setDialog('author')
      return
    }
    setSaving(true)
    const fields = {
      content,
      description: meta.description.trim() || null,
      name: meta.name.trim(),
      public: meta.public,
      subName: meta.subName.trim() || null,
    }
    try {
      const result = id
        ? await updatePreset({ data: { id, ...fields } })
        : await createPreset({ data: fields })
      if (!result.ok) {
        setServerIssues(result.issues)
        if (result.issues.length > 0) {
          setBottomTab('source')
        }
        if (result.message.includes('署名')) {
          setDialog('author')
        }
        flash(result.message, 'negative')
        return
      }
      setServerIssues([])
      clearDraft(id)
      setBaseline({ content, meta })
      flash('已保存，小程序里也能看到')
      if (!id) {
        skipBlockRef.current = true
        await router.navigate({ params: { id: result.id }, replace: true, to: '/edit/$id' })
      }
    } catch {
      flash('保存失败，网络不太好，草稿已留在这台电脑上', 'negative')
    } finally {
      setSaving(false)
    }
  }
  const saveRef = useRef(save)
  saveRef.current = save

  const loadAudio = async (file: File | undefined) => {
    if (!file) {
      return
    }
    try {
      const loaded = await loadAudioFile(file)
      setAudio(loaded)
      try {
        await storeAudio(storeKey, loaded)
        flash(`已载入 ${file.name}，保存在这台电脑的浏览器里，不会上传`)
      } catch {
        flash(`已载入 ${file.name}，但浏览器空间不足，下次打开需要重新载入`)
      }
    } catch {
      flash('这个文件无法解码，换一个 mp3 或 m4a 试试', 'negative')
    }
  }

  const unloadAudio = () => {
    setAudio(undefined)
    void removeStoredAudio(storeKey).catch(() => undefined)
  }

  const applyLrc = (lines: readonly TimedLine[], options: LrcImportOptions) => {
    const result = importLrc(doc, lines, options)
    commit(result.document)
    setDialog(null)
    flash(`已导入 ${result.count} 句${options.kind === 'cue' ? '时间轴文字' : '注释'}`)
  }

  /** Replaces the whole document; legacy text has no headers, so it keeps the linked song. */
  const importPreset = (imported: PresetDocument, legacy: boolean) => {
    const next = legacy ? { ...imported, lyrics: doc.lyrics, song: doc.song } : imported
    commit(next)
    setImported(next)
    setSelection(null)
    setDialog(null)
    if (next.song && !meta.name.trim()) {
      const title = songs.find((item) => item.slug === next.song)?.title
      if (title) {
        setMeta((current) => ({ ...current, name: title }))
      }
    }
    flash(legacy ? '已导入并从旧格式转换，可以撤销' : '已导入预设，可以撤销')
  }

  const keyHandler = (event: KeyboardEvent) => {
    const mod = event.metaKey || event.ctrlKey
    // Saving works from anywhere, also while typing in the source view.
    if (mod && event.key.toLowerCase() === 's' && !dialogOpen()) {
      event.preventDefault()
      void saveRef.current()
      return
    }
    if (isTyping(event.target) || dialogOpen()) {
      return
    }
    const t = transport.timeRef.current
    const handled = () => event.preventDefault()
    if (mod) {
      const key = event.key.toLowerCase()
      if (key === 's') {
        handled()
        void saveRef.current()
      } else if (key === 'z') {
        handled()
        if (event.shiftKey) {
          history.redo()
        } else {
          history.undo()
        }
      } else if (key === 'y') {
        handled()
        history.redo()
      } else if (key === 'c') {
        handled()
        rangeAction('copy')
      } else if (key === 'x') {
        handled()
        rangeAction('cut')
      } else if (key === 'v') {
        handled()
        rangeAction('paste')
      }
      return
    }
    if (event.altKey) {
      return
    }
    const colorKey = COLOR_KEYS[event.code]
    const color = event.shiftKey ? colorKey?.shift : colorKey?.plain
    if (color) {
      handled()
      setBrush(color)
      paint(color, t)
      return
    }
    const step = event.shiftKey ? 1000 : 100
    switch (event.key) {
      case ' ':
        handled()
        transport.toggle()
        break
      case 'ArrowLeft':
        handled()
        transport.seek(t - step)
        break
      case 'ArrowRight':
        handled()
        transport.seek(t + step)
        break
      case 'Home':
        handled()
        transport.seek(0)
        break
      case 'End':
        handled()
        transport.seek(presetDuration(doc))
        break
      case '[': {
        handled()
        const previous = points.findLast((point) => point.time < t)
        if (previous) {
          transport.seek(previous.time)
          setSelection({ kind: 'color', time: previous.time })
        }
        break
      }
      case ']': {
        handled()
        const next = points.find((point) => point.time > t)
        if (next) {
          transport.seek(next.time)
          setSelection({ kind: 'color', time: next.time })
        }
        break
      }
      case 'b':
      case 'B':
      case 'Enter':
        handled()
        paint(brush, t)
        break
      case ',':
      case '<':
      case '.':
      case '>':
        if (selection?.kind === 'color') {
          handled()
          const delta = event.key === ',' || event.key === '<' ? -step : step
          doMovePoint(selection.time, selection.time + delta, 'nudge-point')
        }
        break
      case 't':
      case 'T':
        handled()
        setSelection({ kind: 'cue', time: snapTime(t) })
        break
      case 'n':
      case 'N':
        handled()
        setSelection({ kind: 'note', time: snapTime(t) })
        break
      case 'Delete':
      case 'Backspace':
        handled()
        deleteSelection()
        break
      case 'Escape':
        setSelection(null)
        break
      case '+':
      case '=':
        handled()
        setZoom((value) => Math.min(MAX_ZOOM, value * 1.25))
        break
      case '-':
      case '_':
        handled()
        setZoom((value) => Math.max(MIN_ZOOM, value / 1.25))
        break
      case 'f':
      case 'F':
        handled()
        setFollow((value) => !value)
        break
      case '?':
        handled()
        setDialog('keys')
        break
      default:
    }
  }
  const keyRef = useRef(keyHandler)
  keyRef.current = keyHandler
  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyRef.current(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  const pickEntry = (entry: Entry) => {
    if (entry.kind === 'comment') {
      return
    }
    transport.seek(entry.time)
    setSelection({ kind: entry.kind, time: entry.time })
  }

  const songTitle = songs.find((item) => item.slug === doc.song)?.title ?? song?.title
  const last = points.at(-1)


  const saveAuthorName = async (name: string) => {
    await setAuthorName({ data: name })
    setAuthor(name)
    setDialog(null)
    forgetViewer()
    await router.invalidate()
    flash('署名已保存，再按一次保存')
  }

  const deletePoint = (at: number) => {
    commit(removeColorAt(doc, at))
    setSelection(null)
  }

  const restoreDraft = () => {
    if (!draft) {
      return
    }
    setMeta(draft.meta)
    commit(parsePreset(draft.content).document)
    setDraft(undefined)
  }

  const discardDraft = () => {
    clearDraft(id)
    setDraft(undefined)
  }

  return {
    meta,
    setMeta,
    song,
    selection,
    setSelection,
    brush,
    setBrush,
    clip,
    zoom,
    setZoom,
    follow,
    setFollow,
    bottomTab,
    setBottomTab,
    serverIssues,
    status,
    saving,
    dialog,
    setDialog,
    audio,
    setAudioEl,
    draft,
    history,
    doc,
    commit,
    fileRef,
    dirty,
    flash,
    lyricLane,
    hasSongLyrics,
    points,
    lines,
    totalMs,
    setExtraMs,
    transport,
    time,
    litColor,
    lineIndex,
    currentIndex,
    paint,
    pick,
    doMovePoint,
    setText,
    moveText,
    switchTextKind,
    rangeAction,
    deleteSelection,
    toggleLyrics,
    pickSong,
    save,
    loadAudio,
    unloadAudio,
    applyLrc,
    importPreset,
    imported,
    pickEntry,
    songTitle,
    last,
    saveAuthorName,
    deletePoint,
    restoreDraft,
    discardDraft,
  }
}
