// The professional preset editor: palette on the left, transport, multi-lane
// timeline and list/source panel in the middle, live preview and inspector on
// the right. Every edit goes through one document history.
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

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
import { OFF_COLOR, formatTime, presetDuration, textCues } from '../domain/mbp.ts'
import { BottomPanel } from './bottom-panel.tsx'
import { AuthorNameDialog, LrcImportDialog, MetaDialog, ShortcutsDialog, SongPickerDialog } from './dialogs.tsx'
import { Inspector } from './inspector.tsx'
import { Overview } from './overview.tsx'
import { Palette } from './palette.tsx'
import { Timeline } from './timeline.tsx'
import { MAX_ZOOM, MIN_ZOOM, useEditor } from './use-editor.ts'
import type { EditorProps } from './use-editor.ts'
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
      <BrandMark height={36} />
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

export const Editor = (props: EditorProps) => {
  const { id, songs } = props
  const {
    meta,
    setMeta,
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
    pickSong,
    save,
    loadAudio,
    unloadAudio,
    applyLrc,
    pickEntry,
    saveAuthorName,
    deletePoint,
    restoreDraft,
    discardDraft,
    songTitle,
    last,
  } = useEditor(props)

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
            onDeletePoint={deletePoint}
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
        onSave={saveAuthorName}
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
