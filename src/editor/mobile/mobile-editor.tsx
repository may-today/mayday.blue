// The phone and tablet editor: the mini program's edit page (mayday.blue-mp
// src/pages/preset/edit.tsx) on the shared useEditor state. Narrow: the view
// over the bar and palette. Wide (tablet): the view on the left, the picked
// cell and the palette in a side column. 文本 always fills the page. The web's
// own settings (title, song, local audio, LRC) sit in the 更多 menu.
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import { BackIcon, MoreIcon } from '../../components/icons.tsx'
import { Button, Dialog } from '../../components/ui.tsx'
import { colorStartsAt, moveTextAt, paintFrom, removeColorAt, setColorAt, setTextAt, snapTime } from '../../domain/editor.ts'
import type { TextKind } from '../../domain/editor.ts'
import type { FieldColor } from '../../domain/field-colors.ts'
import { fixPresetText } from '../../domain/mbp-fix.ts'
import { isLegacyText, parsePreset, presetDuration, serializePreset, textCues, textNotes, TIME_STEP_MS } from '../../domain/mbp.ts'
import type { ParseIssue, TextCue, TextNote } from '../../domain/mbp.ts'
import type { useEditor } from '../use-editor.ts'
import { CellSummary } from './cell-summary.tsx'
import { EditorBar, FrameNudge, MiniPalette, ModeSwitch, TextPanel } from './editor-parts.tsx'
import type { EditorMode } from './editor-parts.tsx'
import { LightLane } from './light-lane.tsx'
import { FormatSheet, insertCode, TextFooter, TextMode } from './text-mode.tsx'
import { gridRowId, ROW_MS, TimelineGrid } from './timeline-grid.tsx'

/** Blank time added by 再加 30 秒, and while recording near the end. */
const PAD_MS = 30_000
/** Seconds before the end at which recording grows the grid by itself. */
const GROW_AHEAD_MS = 5000

/** The 时间轴 or 注释 line being written, and the one it replaces. */
interface OpenText {
  time: number
  kind: TextKind
  text: string
  origin: { time: number; kind: TextKind } | undefined
}

const openTextAt = (
  at: number,
  kind: TextKind | undefined,
  ownCues: readonly TextCue[],
  cues: readonly TextCue[],
  notes: readonly TextNote[]
): Omit<OpenText, 'time'> & { linked?: boolean } => {
  const cue = ownCues.find((item) => item.time === at)
  const lyric = cues.find((item) => item.time === at)
  const note = notes.find((item) => item.time === at)
  if (kind === 'note' || (kind === undefined && !cue && note)) {
    return {
      kind: 'note',
      origin: note ? { kind: 'note', time: at } : undefined,
      text: note?.text ?? '',
    }
  }
  return {
    kind: 'cue',
    linked: !cue && lyric !== undefined,
    origin: cue ? { kind: 'cue', time: at } : undefined,
    text: (cue ?? lyric)?.text ?? '',
  }
}

/**
 * The part of the page above the soft keyboard. iOS Safari (and Chrome on
 * Android since 108) keep 100dvh at full height while the keyboard is open and
 * only shrink the visual viewport, so the bottom panel would sit under the
 * keyboard. Undefined while nothing covers the page, or while pinch-zoomed.
 */
const useVisibleBox = (): { top: number; height: number } | undefined => {
  const [box, setBox] = useState<{ top: number; height: number }>()
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) {
      return
    }
    const update = () => {
      const covered = window.innerHeight - viewport.height > 1 && Math.abs(viewport.scale - 1) < 0.01
      setBox(covered ? { height: viewport.height, top: viewport.offsetTop } : undefined)
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [])
  return box
}

interface Confirm {
  title: string
  content: string
  confirmText: string
  cancelText: string
  onConfirm: () => void
}

/** Stands in for Taro.showModal. */
const ConfirmDialog = ({ confirm, onClose }: { confirm: Confirm | undefined; onClose: () => void }) => (
  <Dialog open={confirm !== undefined} onClose={onClose} title={confirm?.title ?? ''} width={360}>
    <p className="text-muted text-[14px] leading-relaxed">{confirm?.content}</p>
    <div className="mt-6 flex justify-end gap-2">
      <Button onClick={onClose}>{confirm?.cancelText}</Button>
      <Button
        variant="primary"
        onClick={() => {
          onClose()
          confirm?.onConfirm()
        }}
      >
        {confirm?.confirmText}
      </Button>
    </div>
  </Dialog>
)

interface MoreMenuProps {
  open: boolean
  hasAudio: boolean
  onClose: () => void
  onMeta: () => void
  onSong: () => void
  onAudio: () => void
  onRemoveAudio: () => void
  onLrc: () => void
  onImport: () => void
}

/** The web's own settings, which the mini program does not have. */
const MoreMenu = ({ open, hasAudio, onClose, onMeta, onSong, onAudio, onRemoveAudio, onLrc, onImport }: MoreMenuProps) => {
  if (!open) {
    return null
  }
  const items: [string, () => void][] = [
    ['标题、介绍与公开', onMeta],
    ['关联歌曲', onSong],
    [hasAudio ? '换本地音频' : '载入本地音频', onAudio],
    ...(hasAudio ? ([['移除音频', onRemoveAudio]] as [string, () => void][]) : []),
    ['导入 LRC', onLrc],
    ['导入预设', onImport],
  ]
  return (
    <>
      <button type="button" aria-label="关闭菜单" className="fixed inset-0 z-30 cursor-default" onClick={onClose} />
      <div
        role="menu"
        className="bg-card border-outline absolute top-full right-3 z-40 mt-1 flex w-52 flex-col rounded-2xl border-1 border-solid py-1.5 shadow-lg"
      >
        {items.map(([label, action]) => (
          <button
            key={label}
            type="button"
            role="menuitem"
            className="text-ink-strong active:bg-fill hover:bg-fill h-11 cursor-pointer px-4 text-left text-[15px]"
            onClick={() => {
              onClose()
              action()
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </>
  )
}

interface EditorFrameProps {
  wide: boolean
  mode: EditorMode
  body: ReactNode
  floatingControls: ReactNode
  panel: ReactNode
  summary: ReactNode
  /** Under the text in 文本 mode: problems, 格式 and 导入旧版. */
  textFooter: ReactNode
}

/**
 * Narrow: the body over the editor panel. Wide (tablet): the body on the left,
 * the picked cell and the panel in a side column. 文本 always fills the page.
 */
const EditorFrame = ({ wide, mode, body, floatingControls, panel, summary, textFooter }: EditorFrameProps) => {
  if (mode === 'text') {
    return (
      <>
        {body}
        {textFooter}
      </>
    )
  }
  if (!wide) {
    return (
      <>
        <div className="relative flex min-h-0 flex-1 flex-col">
          {body}
          {floatingControls}
        </div>
        <div className="border-separator shrink-0 border-t border-solid">{panel}</div>
      </>
    )
  }
  return (
    <div className="flex min-h-0 flex-1 flex-row">
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        {body}
        {floatingControls}
      </div>
      <div className="border-separator flex w-90 shrink-0 flex-col overflow-y-auto border-l border-solid">
        {summary}
        {panel}
      </div>
    </div>
  )
}

interface MobileEditorProps {
  editor: ReturnType<typeof useEditor>
  /** Undefined for a new preset. */
  id: string | undefined
  /** Tablet: the side column instead of the bottom panel. */
  wide: boolean
}

export const MobileEditor = ({ editor, id, wide }: MobileEditorProps) => {
  const {
    doc,
    commit,
    history,
    transport,
    points,
    lines,
    totalMs,
    setExtraMs,
    hasSongLyrics,
    flash,
    status,
    dirty,
    saving,
    save,
    meta,
    audio,
    draft,
    setDialog,
    fileRef,
    unloadAudio,
    restoreDraft,
    discardDraft,
  } = editor
  const navigate = useNavigate()
  const { time, playing } = transport
  const [mode, setMode] = useState<EditorMode>('grid')
  const [text, setText] = useState('')
  const [issues, setIssues] = useState<ParseIssue[]>([])
  const [issueIndex, setIssueIndex] = useState(0)
  const [focusLine, setFocusLine] = useState<number | undefined>()
  const [cursor, setCursor] = useState(0)
  const [formatOpen, setFormatOpen] = useState(false)
  const [open, setOpen] = useState<OpenText | undefined>()
  const [selectedFrame, setSelectedFrame] = useState<number | undefined>()
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirm, setConfirm] = useState<Confirm>()

  // 导入预设 replaces the document; 文本 mode shows the imported text.
  const { imported } = editor
  useEffect(() => {
    if (imported) {
      setText(serializePreset(imported))
      setIssues([])
    }
  }, [imported])
  const [saveQueued, setSaveQueued] = useState(false)
  const visible = useVisibleBox()

  const ownCues = useMemo(() => textCues(doc), [doc])
  const cues = useMemo(() => lines.map(({ time: at, text: cueText }) => ({ kind: 'cue' as const, text: cueText, time: at })), [lines])
  const notes = useMemo(() => textNotes(doc), [doc])
  const durationMs = presetDuration(doc)
  // Whole seconds that fit before the transport's end.
  const rows = Math.floor(totalMs / ROW_MS)
  const endTime = rows * ROW_MS - TIME_STEP_MS

  // Recording into the blank tail grows the grid ahead of the playhead.
  const nearEnd = playing && time > endTime - GROW_AHEAD_MS
  useEffect(() => {
    if (nearEnd) {
      setExtraMs((ms) => ms + PAD_MS)
    }
  }, [nearEnd, setExtraMs])

  // The grid keeps the picked row in view: centred while playing, without
  // jumping under the finger when a cell is tapped.
  const row = gridRowId(time)
  useEffect(() => {
    if (mode === 'grid') {
      document.getElementById(row)?.scrollIntoView({ block: playing ? 'center' : 'nearest' })
    }
  }, [row, mode, playing])

  // Saving reads the document of the render it runs in, so it waits for one
  // after 文本 has been applied.
  useEffect(() => {
    if (saveQueued) {
      setSaveQueued(false)
      void save()
    }
  }, [saveQueued, save])

  /** The tick being edited: the playhead, snapped while it runs. */
  const now = (): number => (playing ? snapTime(transport.timeRef.current) : time)

  const pick = (color: FieldColor): void => {
    const at = now()
    const result = paintFrom(doc, at, color.name, endTime)
    if (!result.ok) {
      flash(result.message, 'negative')
      return
    }
    commit(result.document)
    setSelectedFrame(at)
  }

  /** Moves the open line, or else the colour starting here, by `delta`. */
  const step = (delta: number): void => {
    const target = time + delta
    if (target < 0) {
      return
    }
    if (open) {
      setOpen({ ...open, time: target })
    } else if (colorStartsAt(doc, time)) {
      const color = points.find((point) => point.time === time)?.color ?? ''
      const result = setColorAt(removeColorAt(doc, time), target, color)
      if (!result.ok) {
        flash(result.message, 'negative')
        return
      }
      commit(result.document)
    }
    setSelectedFrame(target)
    transport.seek(target)
  }

  const clear = (): void => {
    if (colorStartsAt(doc, time)) {
      commit(removeColorAt(doc, time))
    } else {
      flash('这一格没有颜色起点')
    }
  }

  /** Opens the line of `kind` at `at`; without a kind, whichever is there. */
  const openText = (at: number, kind?: TextKind): void => {
    transport.pause()
    transport.seek(at)
    setSelectedFrame(at)
    const resolved = openTextAt(at, kind, ownCues, cues, notes)
    if (resolved.linked) {
      setOpen(undefined)
      flash('关联歌词不可编辑')
      return
    }
    setOpen({ kind: resolved.kind, origin: resolved.origin, text: resolved.text, time: at })
  }

  const finishText = (keep: boolean): void => {
    if (!open) {
      return
    }
    const { origin } = open
    let next = doc
    if (origin) {
      next =
        keep && origin.kind === open.kind
          ? moveTextAt(next, origin.time, open.time, open.kind)
          : setTextAt(next, origin.time, '', origin.kind)
    }
    if (keep) {
      next = setTextAt(next, open.time, open.text, open.kind)
    }
    if (serializePreset(next) !== serializePreset(doc)) {
      commit(next)
    }
    setOpen(undefined)
  }

  const seek = (at: number): void => {
    setOpen(undefined)
    setSelectedFrame(at)
    transport.seek(at)
  }

  /** Applies the text; stays in text mode and lists problems if any. */
  const applyText = (showError = true): boolean => {
    const parsed = parsePreset(text)
    if (parsed.errors.length > 0) {
      setIssues(parsed.errors)
      setIssueIndex(0)
      setFocusLine(undefined)
      if (showError) {
        flash('文本格式有误，请先修改', 'negative')
      }
      return false
    }
    setIssues([])
    const next = parsed.legacy ? { ...parsed.document, lyrics: doc.lyrics, song: doc.song } : parsed.document
    if (parsed.legacy) {
      setText(serializePreset(next))
      flash('已从旧格式转换')
    }
    if (serializePreset(next) !== serializePreset(doc)) {
      commit(next)
    }
    return true
  }

  const importLegacy = async (): Promise<void> => {
    let source = text
    if (!isLegacyText(source)) {
      try {
        source = await navigator.clipboard.readText()
      } catch {
        flash('读取剪贴板失败，请手动粘贴', 'negative')
        return
      }
    }
    if (!isLegacyText(source)) {
      flash('请先粘贴旧版预设文本', 'negative')
      return
    }
    const parsed = parsePreset(source)
    if (parsed.errors.length > 0) {
      flash(`第 ${parsed.errors[0]?.line} 行：${parsed.errors[0]?.message}`, 'negative')
      return
    }
    const next = { ...parsed.document, lyrics: doc.lyrics, song: doc.song }
    setConfirm({
      cancelText: '取消',
      confirmText: '导入',
      content: '导入后会替换当前时间轴的颜色和文字。',
      onConfirm: () => {
        commit(next)
        setText(serializePreset(next))
        setIssues([])
        flash('已转换为 MBP 格式')
      },
      title: '导入旧版预设？',
    })
  }

  const fixable = useMemo(() => (issues.length > 0 ? fixPresetText(text).count : 0), [issues, text])

  /** Selects a problem line in the text. */
  const pickLine = (line: number): void => {
    setFormatOpen(false)
    const index = issues.findIndex((issue) => issue.line === line)
    if (index !== -1) {
      setIssueIndex(index)
    }
    // Re-selecting the same line after typing needs the value to change.
    setFocusLine(undefined)
    setTimeout(() => setFocusLine(line), 0)
  }

  const stepIssue = (delta: number): void => {
    const count = issues.length
    const next = (issueIndex + delta + count) % count
    pickLine(issues[next]?.line ?? 1)
  }

  const fixText = (): void => {
    const fixed = fixPresetText(text)
    setText(fixed.text)
    setFocusLine(undefined)
    const left = parsePreset(fixed.text).errors
    setIssues(left)
    setIssueIndex(0)
    flash(left.length > 0 ? `已修正 ${fixed.count} 处，还有 ${left.length} 处` : `已修正 ${fixed.count} 处`)
  }

  const insertColor = (code: string): void => {
    setFormatOpen(false)
    const next = insertCode(text, cursor, code)
    setText(next.text)
    setCursor(next.cursor)
  }

  const changeMode = (next: EditorMode): void => {
    if (next === mode) {
      return
    }
    if (next === 'text') {
      transport.pause()
      setOpen(undefined)
      setText(serializePreset(doc))
      setIssues([])
      setMode('text')
    } else if (mode !== 'text' || applyText()) {
      setMode(next)
    }
  }

  /** 完成 saves, as the desktop editor's 保存 does. */
  const done = (): void => {
    transport.pause()
    if (open) {
      finishText(true)
    }
    if (mode === 'text' && !applyText()) {
      return
    }
    setSaveQueued(true)
  }

  const leave = (): void => {
    void navigate(id ? { params: { id }, to: '/presets/$id' } : { search: { tab: 'mine' }, to: '/presets' })
  }

  const back = (): void => {
    transport.pause()
    if (mode === 'text' && !applyText(false)) {
      setConfirm({
        cancelText: '继续修改',
        confirmText: '放弃返回',
        content: '返回后，尚未应用的文本修改会丢失。',
        onConfirm: leave,
        title: '文本格式有误',
      })
      return
    }
    leave()
  }

  const canShowLyrics = mode !== 'text' && (doc.lyrics !== undefined || (doc.song !== undefined && hasSongLyrics))
  const toggleLyrics = (): void => {
    editor.toggleLyrics()
    flash(doc.lyrics ? '已取消歌词关联' : '已关联歌词')
  }
  const selected = open ? { kind: open.kind, time: open.time } : undefined
  const movableTime = open?.time ?? selectedFrame
  const floatingControls =
    playing || movableTime === undefined || (open === undefined && !colorStartsAt(doc, movableTime)) ? null : (
      <div className="absolute right-4 bottom-4 z-10">
        <FrameNudge canBack={movableTime > 0} canForward={movableTime < endTime} onStep={step} />
      </div>
    )
  // The moment the panel speaks for: the open line's, or the playhead's.
  const picked = open?.time ?? time

  let body: ReactNode
  if (mode === 'lane') {
    body = (
      <div className="min-h-0 flex-1">
        <LightLane
          wide={wide}
          durationMs={durationMs}
          editor
          extentMs={rows * ROW_MS}
          lines={cues}
          notes={notes}
          onSeek={seek}
          onSelectText={(kind, at) => openText(at, kind)}
          points={points}
          selected={selected}
          time={time}
        />
      </div>
    )
  } else {
    body = (
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {mode === 'text' ? (
          <TextMode
            focusLine={focusLine}
            onCursor={setCursor}
            onInput={(next, at) => {
              setText(next)
              setCursor(at)
              setFocusLine(undefined)
              // Once problems are shown, they follow the edits.
              if (issues.length > 0) {
                const left = parsePreset(next).errors
                setIssues(left)
                setIssueIndex((index) => Math.min(index, Math.max(left.length - 1, 0)))
              }
            }}
            text={text}
          />
        ) : (
          <>
            <TimelineGrid
              cues={cues}
              durationMs={durationMs}
              editor
              notes={notes}
              onSelect={seek}
              onSelectText={(kind, at) => openText(at, kind)}
              points={points}
              rows={rows}
              selected={selected}
              time={time}
            />
            <div className="flex flex-row justify-center pb-6">
              <button
                type="button"
                className="label-mono text-ink-secondary border-outline h-8 w-auto cursor-pointer rounded-full border-1 border-solid bg-transparent px-3.5"
                onClick={() => setExtraMs((ms) => ms + PAD_MS)}
              >
                再加 30 秒
              </button>
            </div>
          </>
        )}
      </div>
    )
  }

  const panel = (
    <div className="pb-safe-bottom flex shrink-0 flex-col">
      <EditorBar
        canUndo={history.canUndo}
        onClear={clear}
        onText={() => openText(time)}
        onToggle={
          playing
            ? transport.pause
            : () => {
                setOpen(undefined)
                setSelectedFrame(undefined)
                transport.play()
              }
        }
        onUndo={history.undo}
        playing={playing}
        showTime={!wide}
        time={picked}
      />
      {open ? (
        <TextPanel
          kind={open.kind}
          onDelete={() => finishText(false)}
          onDone={() => finishText(true)}
          onInput={(next) => setOpen({ ...open, text: next })}
          onKind={(kind) => setOpen({ ...open, kind })}
          text={open.text}
          time={open.time}
        />
      ) : (
        <MiniPalette onPick={pick} selected={playing ? undefined : points.findLast((point) => point.time <= time)?.color} />
      )}
      <div className="h-4" />
    </div>
  )

  let saveState = id ? '已保存' : '新预设'
  if (saving) {
    saveState = '保存中…'
  } else if (dirty) {
    saveState = '未保存'
  }

  return (
    <div
      className="mp-editor bg-page text-ink flex h-dvh flex-col overflow-hidden"
      // While the keyboard is open the editor fits the visible part, so the text panel stays above it.
      // oxlint-disable-next-line shadcn/no-inline-styles -- measured at run time.
      style={visible ? { height: visible.height, left: 0, position: 'fixed', right: 0, top: visible.top } : undefined}
    >
      <header className="bg-page border-separator relative shrink-0 border-b border-solid pt-[env(safe-area-inset-top)]">
        <div className="flex h-12 flex-row items-center px-5">
          <button
            type="button"
            aria-label="返回"
            className="text-ink-strong -ml-3.5 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full"
            onClick={back}
          >
            <BackIcon size={20} />
          </button>
          <button
            type="button"
            className="flex min-w-0 flex-1 cursor-pointer flex-row items-baseline gap-2 pl-1 text-left"
            onClick={() => setDialog('meta')}
            title="编辑标题、介绍和公开设置"
          >
            <span className="text-ink-strong truncate text-[17px] leading-none font-semibold">
              {meta.name.trim() || '未命名预设'}
            </span>
            <span className="label-mono text-ink-tertiary shrink-0">{saveState}</span>
          </button>
          <button
            type="button"
            aria-label="更多"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="text-ink-strong -mr-2 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full"
            onClick={() => setMenuOpen((value) => !value)}
          >
            <MoreIcon size={20} />
          </button>
        </div>
        <div className="flex flex-row items-end justify-between pr-4">
          <ModeSwitch onChange={changeMode} value={mode} />
          <div className="flex flex-row items-center gap-2 pb-1.5">
            {canShowLyrics && (
              <button
                type="button"
                className="border-outline text-ink-secondary flex h-8 w-auto shrink-0 cursor-pointer items-center justify-center rounded-full border-1 border-solid bg-transparent px-2.5 text-xs"
                onClick={toggleLyrics}
              >
                {doc.lyrics === undefined ? '关联歌词' : '取消关联'}
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              className="bg-ink-strong text-on-ink flex h-8 w-auto shrink-0 cursor-pointer items-center justify-center rounded-full px-3 text-xs disabled:opacity-50"
              onClick={done}
            >
              完成
            </button>
          </div>
        </div>
        <MoreMenu
          open={menuOpen}
          hasAudio={audio !== undefined}
          onClose={() => setMenuOpen(false)}
          onMeta={() => setDialog('meta')}
          onSong={() => setDialog('song')}
          onAudio={() => fileRef.current?.click()}
          onRemoveAudio={unloadAudio}
          onLrc={() => setDialog('lrc')}
          onImport={() => setDialog('import')}
        />
        {status ? (
          <div
            role="status"
            className="pointer-events-none absolute top-full right-0 left-0 z-20 mt-2 flex justify-center px-5"
          >
            <span
              className={`max-w-full rounded-full px-4 py-2 text-[13px] shadow-lg ${status.tone === 'negative' ? 'bg-danger text-white' : 'bg-ink-strong text-on-ink'}`}
            >
              {status.text}
            </span>
          </div>
        ) : null}
      </header>

      {draft ? (
        <div className="bg-warning-bg text-warning flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2 text-[13px]">
          <span>
            有一份 {new Date(draft.savedAt).toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short' })} 的未保存草稿
          </span>
          <button type="button" className="cursor-pointer font-medium" onClick={restoreDraft}>
            恢复
          </button>
          <button type="button" className="cursor-pointer opacity-80" onClick={discardDraft}>
            丢弃
          </button>
        </div>
      ) : null}

      <EditorFrame
        body={body}
        floatingControls={floatingControls}
        mode={mode}
        textFooter={
          <>
            <TextFooter
              current={issueIndex}
              fixable={fixable}
              issues={issues}
              onFix={fixText}
              onFormat={() => setFormatOpen(true)}
              onImportLegacy={() => void importLegacy()}
              onPickLine={pickLine}
              onStep={stepIssue}
            />
            <FormatSheet onClose={() => setFormatOpen(false)} onInsert={insertColor} open={formatOpen} />
          </>
        }
        panel={panel}
        summary={<CellSummary cues={cues} notes={notes} points={points} time={picked} />}
        wide={wide}
      />
      <ConfirmDialog confirm={confirm} onClose={() => setConfirm(undefined)} />
    </div>
  )
}
