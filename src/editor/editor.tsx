// The preset editor. Every layout runs on one useEditor: one document history,
// playback, saving and drafts. Phones get the mini program's editor, tablets
// its wide layout (src/editor/mobile/), and computers the professional one:
// palette on the left, transport, multi-lane timeline and list/source panel in
// the middle, live preview and inspector on the right.
import { Link } from '@tanstack/react-router'
import { useSyncExternalStore } from 'react'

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
  CodeIcon,
  LyricsIcon,
  UndoIcon,
  UploadIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from '../components/icons.tsx'
import { Button, IconButton, Pill } from '../components/ui.tsx'
import { OFF_COLOR, formatTime, presetDuration, textCues } from '../domain/mbp.ts'
import { BottomPanel } from './bottom-panel.tsx'
import { AuthorNameDialog, LrcImportDialog, MetaDialog, PresetImportDialog, ShortcutsDialog, SongPickerDialog } from './dialogs.tsx'
import { Inspector } from './inspector.tsx'
import { MobileEditor } from './mobile/mobile-editor.tsx'
import { Overview } from './overview.tsx'
import { Palette } from './palette.tsx'
import { Timeline } from './timeline.tsx'
import { MAX_ZOOM, MIN_ZOOM, useEditor } from './use-editor.ts'
import type { EditorProps } from './use-editor.ts'
type Layout = 'phone' | 'tablet' | 'desktop'

const TABLET_QUERY = '(max-width: 1180px)'
const PHONE_QUERY = '(max-width: 767px)'

const readLayout = (): Layout => {
  if (window.matchMedia(PHONE_QUERY).matches) {
    return 'phone'
  }
  return window.matchMedia(TABLET_QUERY).matches ? 'tablet' : 'desktop'
}

const subscribeLayout = (onChange: () => void) => {
  const queries = [window.matchMedia(PHONE_QUERY), window.matchMedia(TABLET_QUERY)]
  for (const query of queries) {
    query.addEventListener('change', onChange)
  }
  return () => {
    for (const query of queries) {
      query.removeEventListener('change', onChange)
    }
  }
}

/** Phones and tablets by width; nothing on the server, so no layout flashes. */
const useLayout = (): Layout | undefined =>
  useSyncExternalStore<Layout | undefined>(subscribeLayout, readLayout, () => undefined)

export const Editor = (props: EditorProps) => {
  const { id, songs } = props
  const editor = useEditor(props)
  const layout = useLayout()
  const { meta, setMeta, dialog, setDialog, audio, setAudioEl, doc, fileRef, loadAudio, pickSong, saveAuthorName, applyLrc, importPreset } =
    editor
  let screen = <div className="bg-ground h-dvh" />
  if (layout === 'desktop') {
    screen = <DesktopEditor editor={editor} id={id} />
  } else if (layout) {
    screen = <MobileEditor editor={editor} id={id} wide={layout === 'tablet'} />
  }
  return (
    <>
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
      {screen}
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
      <AuthorNameDialog open={dialog === 'author'} onClose={() => setDialog(null)} onSave={saveAuthorName} />
      <ShortcutsDialog open={dialog === 'keys'} onClose={() => setDialog(null)} />
      <LrcImportDialog
        open={dialog === 'lrc'}
        hasCues={textCues(doc).length > 0}
        onClose={() => setDialog(null)}
        onImport={applyLrc}
      />
      <PresetImportDialog
        open={dialog === 'import'}
        songs={songs}
        hasContent={doc.entries.length > 0}
        onClose={() => setDialog(null)}
        onImport={importPreset}
      />
    </>
  )
}

const DesktopEditor = ({ editor, id }: { editor: ReturnType<typeof useEditor>; id: string | undefined }) => {
  const {
    meta,
    selection,
    setSelection,
    brush,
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
    setDialog,
    audio,
    draft,
    history,
    doc,
    commit,
    fileRef,
    dirty,
    lyricLane,
    hasSongLyrics,
    points,
    lines,
    totalMs,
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
    toggleLyrics,
    save,
    unloadAudio,
    pickEntry,
    deletePoint,
    restoreDraft,
    discardDraft,
    songTitle,
    last,
  } = editor

  return (
    <div className="bg-ground flex h-dvh flex-col overflow-hidden">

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
        <BrandMark height={18} />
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
          <span className={songTitle ? 'text-text text-[14px]' : ''}>{songTitle ?? '关联歌曲'}</span>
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
            onClick={restoreDraft}
          >
            恢复草稿
          </button>
          <button
            type="button"
            className="cursor-pointer opacity-80 hover:opacity-100"
            onClick={discardDraft}
          >
            丢弃
          </button>
        </div>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-[264px_minmax(0,1fr)_320px]">
        <aside className="border-border min-h-0 overflow-y-auto border-r" aria-label="调色盘">
          <Palette brush={brush} onPick={pick} onPaint={(color) => paint(color, transport.timeRef.current)} />
        </aside>

        <main className="flex min-h-0 min-w-0 flex-col">
          {/* Transport. Button labels collapse to icons when the column is narrow (container query). */}
          <div className="border-border @container flex h-12 shrink-0 items-center gap-1.5 border-b px-3">
            <IconButton label="回到开头 Home" onClick={() => transport.seek(0)}>
              <SkipBackIcon />
            </IconButton>
            <button
              type="button"
              onClick={transport.toggle}
              aria-label={transport.playing ? '暂停' : '播放'}
              title="播放 / 暂停（空格）"
              className="bg-text text-ground flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-primary-hover"
            >
              {transport.playing ? <PauseIcon /> : <PlayIcon />}
            </button>
            <span className="num ml-1 shrink-0 font-mono text-[14px] whitespace-nowrap">
              {formatTime(time)}
              <span className="text-faint text-[12px]"> / {formatTime(Math.max(presetDuration(doc), audio?.durationMs ?? 0))}</span>
            </span>
            <span className="bg-border mx-1.5 h-5 w-px shrink-0" />
            <Button size="sm" variant="ghost" className="@max-[800px]:px-2" title={audio ? '换音频' : '载入音频'} onClick={() => fileRef.current?.click()}>
              <UploadIcon size={14} /> <span className="@max-[800px]:hidden">{audio ? '换音频' : '载入音频'}</span>
            </Button>
            {audio ? (
              <>
                <span className="text-faint max-w-[200px] min-w-[3em] truncate text-[12px]" title={audio.name}>
                  {audio.name}
                </span>
                <IconButton label="移除音频" className="-ml-1" onClick={unloadAudio}>
                  <CloseIcon size={14} />
                </IconButton>
              </>
            ) : null}
            <Button size="sm" variant="ghost" className="@max-[800px]:px-2" title="导入 LRC" onClick={() => setDialog('lrc')}>
              <LyricsIcon size={14} /> <span className="@max-[800px]:hidden">导入 LRC</span>
            </Button>
            <Button size="sm" variant="ghost" className="@max-[800px]:px-2" title="导入预设" onClick={() => setDialog('import')}>
              <CodeIcon size={14} /> <span className="@max-[800px]:hidden">导入预设</span>
            </Button>
            <div className="ml-auto flex shrink-0 items-center gap-0.5 pl-2">
              <button
                type="button"
                onClick={() => setFollow((value) => !value)}
                aria-pressed={follow}
                title="播放时跟随播放头（F）"
                className={`mr-1 h-8 shrink-0 cursor-pointer rounded-full px-3 text-[13px] whitespace-nowrap ${follow ? 'bg-active text-text' : 'text-faint hover:text-text'}`}
              >
                跟随
              </button>
              <IconButton label="缩小 −" onClick={() => setZoom((value) => Math.max(MIN_ZOOM, value / 1.25))}>
                <ZoomOutIcon />
              </IconButton>
              <span className="text-faint num w-[60px] text-center text-[12px] whitespace-nowrap">{Math.round(zoom)} px/秒</span>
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
            onDeletePoint={deletePoint}
            onText={setText}
            onMoveText={moveText}
            onSwitchTextKind={switchTextKind}
            onRange={rangeAction}
            onAddOffAtEnd={() => last && paint(OFF_COLOR, last.time + 2000)}
          />
        </aside>
      </div>

    </div>
  )
}
