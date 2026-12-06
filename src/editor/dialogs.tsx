import { useEffect, useMemo, useRef, useState } from 'react'

import type { SongSummary } from '../domain/song.ts'
import { formatSongLength } from '../domain/song.ts'
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_NAME_LENGTH,
  MAX_NICKNAME_LENGTH,
  MAX_SUB_NAME_LENGTH,
} from '../lib/types.ts'
import { Button, Dialog, Field, Kbd, Segmented, TextArea, TextInput, Toggle } from '../components/ui.tsx'
import type { TextKind } from '../domain/editor.ts'
import { fixPresetText } from '../domain/mbp-fix.ts'
import { colorPoints, formatTime, parsePreset, textCues, textNotes } from '../domain/mbp.ts'
import type { PresetDocument } from '../domain/mbp.ts'
import type { TimedLine } from '../domain/timeline.ts'
import { parseLrc } from './lrc.ts'
import type { LrcImportOptions } from './lrc.ts'
import type { EditorMeta } from './meta.ts'

export const MetaDialog = ({
  open,
  meta,
  onClose,
  onSave,
}: {
  open: boolean
  meta: EditorMeta
  onClose: () => void
  onSave: (meta: EditorMeta) => void
}) => {
  const [draft, setDraft] = useState(meta)
  useEffect(() => {
    if (open) {
      setDraft(meta)
    }
  }, [open, meta])
  const set = <K extends keyof EditorMeta>(key: K, value: EditorMeta[K]) =>
    setDraft((current) => ({ ...current, [key]: value }))
  return (
    <Dialog open={open} onClose={onClose} title="预设信息" width={520}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (draft.name.trim()) {
            onSave(draft)
          }
        }}
      >
        <Field label="标题" hint={`${[...draft.name].length} / ${MAX_NAME_LENGTH}`}>
          <TextInput
            required
            autoFocus
            value={draft.name}
            maxLength={MAX_NAME_LENGTH}
            onChange={(event) => set('name', event.target.value)}
          />
        </Field>
        <Field label="次级标题" hint="可选">
          <TextInput
            value={draft.subName}
            maxLength={MAX_SUB_NAME_LENGTH}
            onChange={(event) => set('subName', event.target.value)}
          />
        </Field>
        <Field label="介绍" hint={`${[...draft.description].length} / ${MAX_DESCRIPTION_LENGTH}`}>
          <TextArea
            rows={4}
            value={draft.description}
            maxLength={MAX_DESCRIPTION_LENGTH}
            onChange={(event) => set('description', event.target.value)}
          />
        </Field>
        <div className="bg-ground flex items-center justify-between gap-4 rounded-[14px] px-4 py-3">
          <div>
            <p className="text-[14px] font-medium">公开</p>
            <p className="text-faint text-[12px]">公开后会出现在搜索和歌曲页</p>
          </div>
          <Toggle checked={draft.public} onChange={(value) => set('public', value)} label="公开" />
        </div>
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button type="submit" variant="primary" disabled={!draft.name.trim()}>
            完成
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export const SongPickerDialog = ({
  open,
  songs,
  current,
  onClose,
  onPick,
}: {
  open: boolean
  songs: readonly SongSummary[]
  current: string | undefined
  onClose: () => void
  onPick: (slug: string | undefined) => void
}) => {
  const [query, setQuery] = useState('')
  const matches = useMemo(() => {
    const needle = query.replaceAll(/\s+/gu, '').toLowerCase()
    return needle
      ? songs.filter(
          (song) => song.title.toLowerCase().includes(needle) || song.slug.includes(needle)
        )
      : songs
  }, [songs, query])
  return (
    <Dialog open={open} onClose={onClose} title="关联歌曲" width={520}>
      <TextInput
        autoFocus
        placeholder="搜索歌名"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <ul className="mt-3 max-h-[420px] overflow-auto">
        {current ? (
          <li>
            <button
              type="button"
              onClick={() => onPick(undefined)}
              className="text-muted hover:bg-active flex h-10 w-full cursor-pointer items-center rounded-[10px] px-3 text-left text-[14px]"
            >
              不关联歌曲（自制）
            </button>
          </li>
        ) : null}
        {matches.map((song) => (
          <li key={song.slug}>
            <button
              type="button"
              onClick={() => onPick(song.slug)}
              className={`hover:bg-active flex h-10 w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 text-left ${song.slug === current ? 'bg-active' : ''}`}
            >
              <span className="min-w-0 flex-1 truncate text-[15px]">{song.title}</span>
              <span className="text-faint text-[12px]">{song.meta.album}</span>
              <span className="text-faint num w-10 text-right text-[12px]">
                {formatSongLength(song.meta.length)}
              </span>
            </button>
          </li>
        ))}
        {matches.length === 0 ? <li className="text-faint px-3 py-6 text-[14px]">没有找到这首歌</li> : null}
      </ul>
    </Dialog>
  )
}

export const AuthorNameDialog = ({
  open,
  onClose,
  onSave,
}: {
  open: boolean
  onClose: () => void
  onSave: (name: string) => Promise<void>
}) => {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Dialog open={open} onClose={onClose} title="先填写署名">
      <form
        className="flex flex-col gap-4"
        onSubmit={async (event) => {
          event.preventDefault()
          setBusy(true)
          try {
            await onSave(name.trim())
          } finally {
            setBusy(false)
          }
        }}
      >
        <p className="text-muted text-[14px] leading-relaxed">
          保存预设前需要署名
        </p>
        <Field label="署名" hint={`最多 ${MAX_NICKNAME_LENGTH} 个字`}>
          <TextInput autoFocus value={name} maxLength={MAX_NICKNAME_LENGTH} onChange={(event) => setName(event.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button type="submit" variant="primary" disabled={!name.trim() || busy}>
            保存并继续
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

const SHORTCUTS: [keys: string[], label: string][] = [
  [['Space'], '播放 / 暂停'],
  [['←', '→'], '播放头 ±0.1 秒（按住 ⇧ ±1 秒）'],
  [['Home', 'End'], '跳到开头 / 结尾'],
  [['[', ']'], '跳到上一个 / 下一个颜色点'],
  [['1–9', '0', 'P'], '在播放头处打颜色（⇧ 为闪烁版），播放时也可以'],
  [['B', 'Enter'], '用画笔颜色在播放头处打点'],
  [[',', '.'], '选中的颜色点 −/+0.1 秒（⇧ ±1 秒）'],
  [['T', 'N'], '在播放头处加时间轴文字 / 注释'],
  [['Del'], '删除选中的点、文字或选区内容'],
  [['⌘C', '⌘X', '⌘V'], '复制 / 剪切选区，粘贴到播放头'],
  [['⌘Z', '⇧⌘Z'], '撤销 / 重做'],
  [['⌘S'], '保存'],
  [['+', '−'], '放大 / 缩小时间轴（或 ⌘ + 滚轮）'],
  [['F'], '播放时跟随播放头'],
  [['Esc'], '取消选择'],
]

export const ShortcutsDialog = ({ open, onClose }: { open: boolean; onClose: () => void }) => (
  <Dialog open={open} onClose={onClose} title="键盘快捷键" width={560}>
    <p className="text-faint -mt-2 mb-4 text-[13px]">在时间轴上拖动可以选一段时间；拖动颜色块左边的竖条可以改时间。</p>
    <ul className="flex flex-col">
      {SHORTCUTS.map(([keys, label]) => (
        <li key={label} className="border-rule flex min-h-10 items-center justify-between gap-4 border-b py-1.5">
          <span className="text-[14px]">{label}</span>
          <span className="flex shrink-0 gap-1">
            {keys.map((key) => (
              <Kbd key={key}>{key}</Kbd>
            ))}
          </span>
        </li>
      ))}
    </ul>
  </Dialog>
)

const PREVIEW_LINES = 5

/** Pick or paste MBP text (or the legacy format); importing replaces the whole document. */
export const PresetImportDialog = ({
  open,
  songs,
  hasContent,
  onClose,
  onImport,
}: {
  open: boolean
  songs: readonly SongSummary[]
  hasContent: boolean
  onClose: () => void
  onImport: (document: PresetDocument, legacy: boolean) => void
}) => {
  const fileRef = useRef<HTMLInputElement>(null)
  const [source, setSource] = useState('')
  const [fileName, setFileName] = useState<string>()
  useEffect(() => {
    if (open) {
      setSource('')
      setFileName(undefined)
    }
  }, [open])
  const parsed = useMemo(() => (source.trim() ? parsePreset(source) : undefined), [source])
  const fixable = parsed !== undefined && parsed.errors.length > 0 && fixPresetText(source).count > 0
  const { document, errors = [], legacy = false } = parsed ?? {}
  const ready = document !== undefined && errors.length === 0 && document.entries.length > 0
  const songTitle = document?.song ? (songs.find((song) => song.slug === document.song)?.title ?? document.song) : undefined
  let summary = '还没有内容。'
  if (document && errors.length === 0) {
    summary =
      document.entries.length === 0
        ? '没有找到颜色或文字。'
        : [
            `${colorPoints(document).length} 个颜色点`,
            `${textCues(document).length} 条时间轴文字`,
            `${textNotes(document).length} 条注释`,
            ...(songTitle ? [`关联歌曲「${songTitle}」`] : []),
            ...(legacy ? ['旧版格式，会自动转换'] : []),
          ].join('，')
  }
  return (
    <Dialog open={open} onClose={onClose} title="导入预设" width={560}>
      <div className="flex flex-col gap-4">
        <input
          ref={fileRef}
          type="file"
          accept=".mbp,.txt,text/plain"
          className="hidden"
          onChange={async (event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) {
              setFileName(file.name)
              setSource(await file.text())
            }
          }}
        />
        <div className="flex items-center gap-3">
          <Button size="sm" onClick={() => fileRef.current?.click()}>
            选择文件
          </Button>
          <span className="text-faint min-w-0 truncate text-[13px]">{fileName ?? '或者把预设文本粘贴到下面'}</span>
        </div>
        <TextArea
          aria-label="预设文本"
          rows={8}
          spellCheck={false}
          placeholder={'@mbp 1\n@song juejiang\n\n01:38.4 skyT\n01:38.4 > 副歌！全场举高'}
          value={source}
          onChange={(event) => {
            setSource(event.target.value)
            setFileName(undefined)
          }}
          className="font-mono text-[13px] whitespace-pre"
        />
        <div className="bg-ground rounded-[14px] px-4 py-3 text-[13px]">
          {errors.length > 0 ? (
            <>
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="text-negative">{errors.length} 处错误，改好后才能导入</p>
                {fixable ? (
                  <Button size="sm" onClick={() => setSource(fixPresetText(source).text)}>
                    自动修复
                  </Button>
                ) : null}
              </div>
              <ul className="flex flex-col gap-1">
                {errors.slice(0, PREVIEW_LINES).map((issue) => (
                  <li key={`${issue.line}-${issue.message}`} className="flex gap-3">
                    <span className="text-faint num w-14 shrink-0 whitespace-nowrap">第 {issue.line} 行</span>
                    <span>{issue.message}</span>
                  </li>
                ))}
                {errors.length > PREVIEW_LINES ? <li className="text-faint">…</li> : null}
              </ul>
            </>
          ) : (
            <p className={ready ? 'text-muted' : 'text-faint'}>{summary}</p>
          )}
        </div>
        {hasContent ? (
          <p className="text-faint text-[12px]">
            导入后会覆盖编辑器里现有的颜色和文字{legacy ? '' : '，关联歌曲以导入的文本为准'}，可以撤销。
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" disabled={!ready} onClick={() => document && onImport(document, legacy)}>
            {hasContent ? '导入并覆盖' : '导入'}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

/** Pick or paste an LRC file and write its lines into the timeline as text. */
export const LrcImportDialog = ({
  open,
  hasCues,
  onClose,
  onImport,
}: {
  open: boolean
  hasCues: boolean
  onClose: () => void
  onImport: (lines: readonly TimedLine[], options: LrcImportOptions) => void
}) => {
  const fileRef = useRef<HTMLInputElement>(null)
  const [source, setSource] = useState('')
  const [fileName, setFileName] = useState<string>()
  const [kind, setKind] = useState<TextKind>('cue')
  const [replace, setReplace] = useState(false)
  const [offset, setOffset] = useState('0')
  useEffect(() => {
    if (open) {
      setSource('')
      setFileName(undefined)
      setOffset('0')
    }
  }, [open])
  const lines = useMemo(() => parseLrc(source), [source])
  const offsetSeconds = Number(offset)
  const offsetValid = offset.trim() !== '' && Number.isFinite(offsetSeconds)
  const offsetMs = offsetValid ? Math.round(offsetSeconds * 10) * 100 : 0
  return (
    <Dialog open={open} onClose={onClose} title="导入 LRC 歌词" width={560}>
      <div className="flex flex-col gap-4">
        <input
          ref={fileRef}
          type="file"
          accept=".lrc,.txt,text/plain"
          className="hidden"
          onChange={async (event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) {
              setFileName(file.name)
              setSource(await file.text())
            }
          }}
        />
        <div className="flex items-center gap-3">
          <Button size="sm" onClick={() => fileRef.current?.click()}>
            选择 .lrc 文件
          </Button>
          <span className="text-faint min-w-0 truncate text-[13px]">{fileName ?? '或者把 LRC 文本粘贴到下面'}</span>
        </div>
        <TextArea
          aria-label="LRC 文本"
          rows={6}
          spellCheck={false}
          placeholder={'[00:12.34]我和我最后的倔强\n[00:17.80]握紧双手绝对不放'}
          value={source}
          onChange={(event) => {
            setSource(event.target.value)
            setFileName(undefined)
          }}
          className="font-mono text-[13px]"
        />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Segmented
            label="导入为"
            value={kind}
            onChange={setKind}
            options={[
              { label: '时间轴文字', value: 'cue' },
              { label: '注释', value: 'note' },
            ]}
          />
          <label className="flex items-center gap-2 text-[13px] whitespace-nowrap">
            <span className="text-faint">整体偏移</span>
            <span className="w-[72px]">
              <TextInput
                aria-label="整体偏移秒数"
                inputMode="decimal"
                value={offset}
                onChange={(event) => setOffset(event.target.value)}
                className={`num font-mono ${offsetValid ? '' : 'border-negative'}`}
              />
            </span>
            <span className="text-faint">秒</span>
          </label>
          <span className="flex items-center gap-2 text-[13px] whitespace-nowrap">
            <Toggle checked={replace} onChange={setReplace} label="替换已有文字" />
            <span className="text-faint">替换已有{kind === 'cue' ? '时间轴文字' : '注释'}</span>
          </span>
        </div>
        <div className="bg-ground rounded-[14px] px-4 py-3 text-[13px]">
          {lines.length === 0 ? (
            <p className="text-faint">{source.trim() ? '没有找到带时间的歌词行，LRC 每行应以 [分:秒.百分秒] 开头。' : '还没有内容。'}</p>
          ) : (
            <>
              <p className="text-muted mb-2">
                共 {lines.length} 句，时间对齐到 0.1 秒{offsetMs ? `，整体${offsetMs > 0 ? '推后' : '提前'} ${Math.abs(offsetMs) / 1000} 秒` : ''}
              </p>
              <ul className="flex flex-col gap-1">
                {lines.slice(0, PREVIEW_LINES).map((line, index) => (
                  <li key={`${line.time}-${index}`} className="flex gap-3">
                    <span className="text-faint num font-mono">{formatTime(Math.max(0, Math.round((line.time + offsetMs) / 100) * 100))}</span>
                    <span className="truncate">{line.text}</span>
                  </li>
                ))}
                {lines.length > PREVIEW_LINES ? <li className="text-faint">…</li> : null}
              </ul>
            </>
          )}
        </div>
        {kind === 'cue' && hasCues && !replace ? (
          <p className="text-faint text-[12px]">同一时刻已有时间轴文字的，会被歌词覆盖。</p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button
            variant="primary"
            disabled={lines.length === 0 || !offsetValid}
            onClick={() => onImport(lines, { kind, offsetMs, replace })}
          >
            导入 {lines.length > 0 ? `${lines.length} 句` : ''}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
