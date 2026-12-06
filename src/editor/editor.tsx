// The professional preset editor: palette on the left, transport, multi-lane
// timeline and list/source panel in the middle, live preview and inspector on
// the right. Every edit goes through one document history.
import { Link, useBlocker, useRouter } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { BrandMark } from '../components/app-shell.tsx'
import {
  BackIcon,
  KeyboardIcon,
  MusicIcon,
  PauseIcon,
  PlayIcon,
  RedoIcon,
  SkipBackIcon,
  CloseIcon,
  LyricsIcon,
  UndoIcon,
  UploadIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from '../components/icons.tsx'
import { Button, IconButton, Pill } from '../components/ui.tsx'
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
} from '../domain/editor.ts'
import type { EditResult } from '../domain/editor.ts'
import {
  OFF_COLOR,
  colorAt,
  colorPoints,
  formatTime,
  parsePreset,
  presetDuration,
  serializePreset,
  textCues,
} from '../domain/mbp.ts'
import type { Entry, ParseIssue, PresetDocument } from '../domain/mbp.ts'
import type { Song, SongSummary } from '../domain/song.ts'
import { lineIndexAt, lyricCues, presetLines, songLyricLines } from '../domain/timeline.ts'
import type { TimedLine } from '../domain/timeline.ts'
import { createPreset, setAuthorName, updatePreset } from '../lib/preset.functions.ts'
import { getSong } from '../lib/song.functions.ts'
import type { Viewer } from '../lib/types.ts'
import { forgetViewer } from '../lib/viewer.ts'
import { loadAudioFile, restoreAudio } from './audio.ts'
import { audioKey, readStoredAudio, removeStoredAudio, storeAudio } from './audio-store.ts'
import type { LoadedAudio } from './audio.ts'
import { BottomPanel } from './bottom-panel.tsx'
import type { BottomTab } from './bottom-panel.tsx'
import { AuthorNameDialog, LrcImportDialog, MetaDialog, ShortcutsDialog, SongPickerDialog } from './dialogs.tsx'
import { clearDraft, readDraft, writeDraft } from './draft.ts'
import { importLrc } from './lrc.ts'
import type { LrcImportOptions } from './lrc.ts'
import type { Draft } from './draft.ts'
import { Inspector } from './inspector.tsx'
import { sameMeta } from './meta.ts'
import type { EditorMeta } from './meta.ts'
import { copyRange, deleteRange, movePoint, pasteClip } from './ops.ts'
import type { Clip } from './ops.ts'
import { Overview } from './overview.tsx'
import { COLOR_KEYS, Palette } from './palette.tsx'
import type { Selection } from './selection.ts'
import { Timeline } from './timeline.tsx'
import { useDocumentHistory } from './use-history.ts'

const MIN_ZOOM = 2
const MAX_ZOOM = 400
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

/**
 * The editor's three columns, keyboard shortcuts and drag editing need a
 * computer screen. On a phone it says so first, and can still be opened.
 */
const EditorScreenNotice = ({ id }: { id: string | undefined }) => {
  const [dismissed, setDismissed] = useState(false)
  if (dismissed) {
    return null
  }
  return (
    <div className="bg-ground fixed inset-0 z-40 hidden flex-col items-center justify-center gap-6 px-8 text-center max-md:flex">
      <BrandMark size={32} />
      <div>
        <h1 className="text-[20px] font-semibold">请在电脑上编辑预设</h1>
        <p className="text-muted mt-3 text-[14px] leading-relaxed">
          编辑器是为电脑大屏和键盘设计的多轨时间线，在手机上很难操作。浏览和管理预设不受影响。
        </p>
      </div>
      <div className="flex flex-col items-center gap-3">
        <Link
          to={id ? '/presets/$id' : '/presets'}
          params={id ? { id } : undefined}
          search={id ? undefined : { tab: 'mine' }}
          className="bg-text text-ground inline-flex h-10 items-center rounded-full px-6 text-[14px] font-medium"
        >
          返回
        </Link>
        <button type="button" onClick={() => setDismissed(true)} className="text-faint cursor-pointer py-2 text-[13px]">
          仍要打开编辑器
        </button>
      </div>
    </div>
  )
}

export const Editor = ({ id, initialDoc, initialMeta, initialSong, songs, viewer }: EditorProps) => {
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
  const [dialog, setDialog] = useState<'meta' | 'song' | 'author' | 'keys' | 'lrc' | null>(null)
  const [audio, setAudio] = useState<LoadedAudio>()
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null)
  const [draft, setDraft] = useState<Draft>()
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
  )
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

  return (
    <div className="bg-ground flex h-dvh flex-col overflow-hidden">
      {audio ? <audio ref={setAudioEl} src={audio.url} preload="auto" /> : null}
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(event) => {
          void loadAudio(event.target.files?.[0])
          event.target.value = ''
        }}
      />

      {/* Top bar */}
      <header className="border-border flex h-[52px] shrink-0 items-center gap-3 border-b px-3">
        <Link
          to={id ? '/presets/$id' : '/presets'}
          params={id ? { id } : undefined}
          search={id ? undefined : { tab: 'mine' }}
          aria-label="返回"
          title="返回"
          className="text-muted hover:bg-active hover:text-text flex size-8 items-center justify-center rounded-full"
        >
          <BackIcon />
        </Link>
        <BrandMark size={20} />
        <button
          type="button"
          onClick={() => setDialog('meta')}
          className="hover:bg-active flex min-w-0 cursor-pointer items-baseline gap-2 rounded-[10px] px-2 py-1 text-left"
          title="编辑标题、介绍和公开设置"
        >
          <span className="truncate text-[16px] font-semibold">{meta.name.trim() || '未命名预设'}</span>
          {meta.subName ? <span className="text-faint truncate text-[13px]">{meta.subName}</span> : null}
        </button>
        <Pill>{meta.public ? '公开' : '仅自己'}</Pill>
        <button
          type="button"
          onClick={() => setDialog('song')}
          className="bg-surface hover:bg-active text-muted hover:text-text flex h-8 cursor-pointer items-center gap-2 rounded-full px-3 text-[13px]"
        >
          <MusicIcon size={14} />
          <span className={songTitle ? 'font-display text-text text-[14px]' : ''}>{songTitle ?? '关联歌曲'}</span>
        </button>

        <div className="ml-auto flex items-center gap-1">
          {status ? (
            <span className={`mr-2 text-[13px] ${status.tone === 'negative' ? 'text-negative' : 'text-muted'}`} role="status">
              {status.text}
            </span>
          ) : (
            <span className="text-faint mr-2 text-[13px]">{dirty ? '未保存' : id ? '已保存' : '新预设'}</span>
          )}
          <IconButton label="撤销 ⌘Z" onClick={history.undo} disabled={!history.canUndo}>
            <UndoIcon />
          </IconButton>
          <IconButton label="重做 ⇧⌘Z" onClick={history.redo} disabled={!history.canRedo}>
            <RedoIcon />
          </IconButton>
          <IconButton label="键盘快捷键 ?" onClick={() => setDialog('keys')}>
            <KeyboardIcon />
          </IconButton>
          <span className="bg-border mx-2 h-6 w-px" />
          <Button variant="primary" onClick={() => void save()} disabled={saving || (!dirty && Boolean(id))}>
            {saving ? '保存中…' : '保存'}
          </Button>
        </div>
      </header>

      {draft ? (
        <div className="bg-warning-bg text-warning flex h-10 shrink-0 items-center gap-3 px-4 text-[13px]">
          <span>
            这台电脑上有一份 {new Date(draft.savedAt).toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short' })} 的未保存草稿。
          </span>
          <button
            type="button"
            className="cursor-pointer font-medium underline-offset-2 hover:underline"
            onClick={() => {
              setMeta(draft.meta)
              commit(parsePreset(draft.content).document)
              setDraft(undefined)
            }}
          >
            恢复草稿
          </button>
          <button
            type="button"
            className="cursor-pointer opacity-80 hover:opacity-100"
            onClick={() => {
              clearDraft(id)
              setDraft(undefined)
            }}
          >
            丢弃
          </button>
        </div>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-[264px_minmax(0,1fr)_320px] max-[1180px]:grid-cols-[232px_minmax(0,1fr)_288px]">
        <aside className="border-border min-h-0 overflow-y-auto border-r" aria-label="调色盘">
          <Palette brush={brush} onPick={pick} onPaint={(color) => paint(color, transport.timeRef.current)} />
        </aside>

        <main className="flex min-h-0 min-w-0 flex-col">
          {/* Transport */}
          <div className="border-border flex h-12 shrink-0 items-center gap-2 border-b px-3">
            <IconButton label="回到开头 Home" onClick={() => transport.seek(0)}>
              <SkipBackIcon />
            </IconButton>
            <button
              type="button"
              onClick={transport.toggle}
              aria-label={transport.playing ? '暂停' : '播放'}
              title="播放 / 暂停（空格）"
              className="bg-text text-ground flex size-9 cursor-pointer items-center justify-center rounded-full hover:bg-[#e6e6e6]"
            >
              {transport.playing ? <PauseIcon /> : <PlayIcon />}
            </button>
            <span className="num ml-1 font-mono text-[15px]">{formatTime(time)}</span>
            <span className="text-faint num font-mono text-[13px]">/ {formatTime(presetDuration(doc))}</span>
            <span className="bg-border mx-2 h-6 w-px" />
            <Button size="sm" variant="ghost" onClick={() => fileRef.current?.click()}>
              <UploadIcon size={14} /> {audio ? '换音频' : '载入音频'}
            </Button>
            {audio ? (
              <>
                <span className="text-faint max-w-[200px] truncate text-[12px]" title={audio.name}>
                  {audio.name}
                </span>
                <IconButton label="移除音频" onClick={unloadAudio}>
                  <CloseIcon size={14} />
                </IconButton>
              </>
            ) : (
              <span className="text-faint text-[12px] max-[1400px]:hidden">对着本地音乐编排，文件不会上传</span>
            )}
            <Button size="sm" variant="ghost" onClick={() => setDialog('lrc')}>
              <LyricsIcon size={14} /> 导入 LRC
            </Button>
            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                onClick={() => setFollow((value) => !value)}
                aria-pressed={follow}
                title="播放时跟随播放头（F）"
                className={`h-8 cursor-pointer rounded-full px-3 text-[13px] ${follow ? 'bg-active text-text' : 'text-faint hover:text-text'}`}
              >
                跟随
              </button>
              <IconButton label="缩小 −" onClick={() => setZoom((value) => Math.max(MIN_ZOOM, value / 1.25))}>
                <ZoomOutIcon />
              </IconButton>
              <span className="text-faint num w-[72px] text-center text-[12px] whitespace-nowrap">{Math.round(zoom)} px/秒</span>
              <IconButton label="放大 +" onClick={() => setZoom((value) => Math.min(MAX_ZOOM, value * 1.25))}>
                <ZoomInIcon />
              </IconButton>
            </div>
          </div>

          <Overview points={points} cues={textCues(doc)} totalMs={totalMs} transport={transport} />
          <div className="flex shrink-0 flex-col">
            <Timeline
              doc={doc}
              lyrics={lyricLane}
              totalMs={totalMs}
              pxPerSec={zoom}
              onZoom={(value) => setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)))}
              transport={transport}
              follow={follow}
              selection={selection}
              onSelect={setSelection}
              onPaintAt={(at) => paint(brush, at)}
              onMovePoint={(from, to) => doMovePoint(from, to, 'drag-point')}
              onMoveText={(kind, from, to) => moveText(kind, from, to)}
              onAddText={(kind, at) => setSelection({ kind, time: at })}
              audio={audio}
            />
          </div>

          <div className="border-border min-h-[200px] flex-1 border-t">
            <BottomPanel
              tab={bottomTab}
              onTab={setBottomTab}
              doc={doc}
              currentIndex={currentIndex}
              selection={selection}
              onPick={pickEntry}
              onApply={(next) => commit(next, 'source')}
              serverIssues={serverIssues}
            />
          </div>
        </main>

        <aside className="border-border min-h-0 overflow-y-auto border-l" aria-label="检查器">
          <Inspector
            doc={doc}
            time={time}
            playing={transport.playing}
            litColor={litColor}
            currentLine={lines[lineIndex]?.text}
            nextLine={lines[lineIndex + 1]?.text}
            selection={selection}
            points={points}
            songTitle={songTitle}
            hasSongLyrics={hasSongLyrics}
            clipLength={clip?.length}
            onToggleLyrics={toggleLyrics}
            onMovePoint={(from, to) => doMovePoint(from, to)}
            onDeletePoint={(at) => {
              commit(removeColorAt(doc, at))
              setSelection(null)
            }}
            onText={setText}
            onMoveText={moveText}
            onSwitchTextKind={switchTextKind}
            onRange={rangeAction}
            onAddOffAtEnd={() => last && paint(OFF_COLOR, last.time + 2000)}
          />
        </aside>
      </div>

      <MetaDialog
        open={dialog === 'meta'}
        meta={meta}
        onClose={() => setDialog(null)}
        onSave={(next) => {
          setMeta(next)
          setDialog(null)
        }}
      />
      <SongPickerDialog
        open={dialog === 'song'}
        songs={songs}
        current={doc.song}
        onClose={() => setDialog(null)}
        onPick={pickSong}
      />
      <AuthorNameDialog
        open={dialog === 'author'}
        onClose={() => setDialog(null)}
        onSave={async (name) => {
          await setAuthorName({ data: name })
          setAuthor(name)
          setDialog(null)
          forgetViewer()
          await router.invalidate()
          flash('署名已保存，再按一次保存')
        }}
      />
      <ShortcutsDialog open={dialog === 'keys'} onClose={() => setDialog(null)} />
      <LrcImportDialog
        open={dialog === 'lrc'}
        hasCues={textCues(doc).length > 0}
        onClose={() => setDialog(null)}
        onImport={applyLrc}
      />
      <EditorScreenNotice id={id} />
    </div>
  )
}
