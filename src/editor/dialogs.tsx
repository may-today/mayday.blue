import { useEffect, useMemo, useState } from 'react'

import type { SongSummary } from '../domain/song.ts'
import { formatSongLength } from '../domain/song.ts'
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_NAME_LENGTH,
  MAX_NICKNAME_LENGTH,
  MAX_SUB_NAME_LENGTH,
} from '../lib/types.ts'
import { Button, Dialog, Field, Kbd, TextArea, TextInput, Toggle } from '../components/ui.tsx'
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
        <Field label="次级标题" hint="可选，比如场次或版本">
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
            <p className="text-faint text-[12px]">公开后会出现在搜索和歌曲页。不公开也可以用 ID 分享。</p>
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
              <span className="font-display min-w-0 flex-1 truncate text-[15px]">{song.title}</span>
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
          保存预设前需要署名，它会显示在你公开的预设上，小程序里也一样。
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
