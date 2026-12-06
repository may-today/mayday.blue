// The right panel: the live preview, then whatever is selected — a colour
// point, a text line or a range — with its exact time and actions.
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { MAX_CUE_LENGTH, OFF_COLOR, formatTime, parseTime } from '../domain/mbp.ts'
import type { ColorPoint, PresetDocument } from '../domain/mbp.ts'
import { colorLabel, swatchBackground } from '../domain/timeline.ts'
import { Button, Kbd, Segmented, Toggle } from '../components/ui.tsx'
import type { Selection } from './selection.ts'
import { StickPreview } from './stick-preview.tsx'

/** A `mm:ss.d` field that commits on Enter or blur and reverts on Escape. */
export const TimeField = ({
  value,
  onCommit,
  label,
}: {
  value: number
  onCommit: (time: number) => boolean
  label: string
}) => {
  const [text, setText] = useState(formatTime(value))
  const [invalid, setInvalid] = useState(false)
  useEffect(() => {
    setText(formatTime(value))
    setInvalid(false)
  }, [value])
  const commit = () => {
    const parsed = parseTime(text.trim())
    if (parsed === undefined || parsed % 100 !== 0) {
      setInvalid(true)
      return
    }
    if (parsed !== value && !onCommit(parsed)) {
      setInvalid(true)
      return
    }
    setInvalid(false)
  }
  return (
    <input
      aria-label={label}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          commit()
        } else if (event.key === 'Escape') {
          setText(formatTime(value))
          setInvalid(false)
        }
      }}
      className={`bg-ground num h-9 w-[112px] rounded-[10px] border px-3 font-mono text-[14px] outline-none ${invalid ? 'border-negative' : 'focus:border-accent border-[#2e2e2e]'}`}
    />
  )
}

const Section = ({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) => (
  <section className="border-border border-t px-4 py-4">
    <div className="mb-3 flex items-center justify-between">
      <h3 className="text-muted text-[13px]">{title}</h3>
      {aside}
    </div>
    {children}
  </section>
)

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex min-h-9 items-center justify-between gap-3">
    <span className="text-faint text-[13px]">{label}</span>
    <div className="flex items-center gap-1.5">{children}</div>
  </div>
)

export interface InspectorProps {
  doc: PresetDocument
  time: number
  playing: boolean
  litColor: string
  currentLine: string | undefined
  nextLine: string | undefined
  selection: Selection
  points: readonly ColorPoint[]
  songTitle: string | undefined
  hasSongLyrics: boolean
  clipLength: number | undefined
  onToggleLyrics: () => void
  onMovePoint: (from: number, to: number) => boolean
  onDeletePoint: (time: number) => void
  onText: (kind: 'cue' | 'note', time: number, text: string) => void
  onMoveText: (kind: 'cue' | 'note', from: number, to: number) => boolean
  onSwitchTextKind: (from: 'cue' | 'note', time: number) => void
  onRange: (action: 'copy' | 'cut' | 'delete' | 'paste' | 'clear') => void
  onAddOffAtEnd: () => void
}

const TextEditor = ({
  kind,
  time,
  text,
  onText,
  onMoveText,
  onSwitchTextKind,
}: {
  kind: 'cue' | 'note'
  time: number
  text: string
  onText: InspectorProps['onText']
  onMoveText: InspectorProps['onMoveText']
  onSwitchTextKind: InspectorProps['onSwitchTextKind']
}) => {
  const ref = useRef<HTMLTextAreaElement>(null)
  // The field keeps what was typed (spaces included); the document stores it cleaned.
  const [value, setValue] = useState(text)
  // A new empty line is focused at once so typing can start.
  useEffect(() => {
    if (!ref.current?.value) {
      ref.current?.focus()
    }
  }, [])
  return (
    <div className="flex flex-col gap-3">
      <Row label="类型">
        <Segmented
          label="文字类型"
          value={kind}
          onChange={(next) => next !== kind && onSwitchTextKind(kind, time)}
          options={[
            { label: '时间轴', value: 'cue' },
            { label: '注释', value: 'note' },
          ]}
        />
      </Row>
      <Row label="时间">
        <TimeField label="文字时间" value={time} onCommit={(next) => onMoveText(kind, time, next)} />
      </Row>
      <textarea
        ref={ref}
        value={value}
        maxLength={MAX_CUE_LENGTH}
        rows={3}
        placeholder={kind === 'cue' ? '播放时显示给大家，比如「副歌 全场举高」' : '只有你在编辑器里看得到'}
        onChange={(event) => {
          setValue(event.target.value)
          if (event.target.value.trim()) {
            onText(kind, time, event.target.value)
          }
        }}
        onBlur={() => {
          if (!value.trim()) {
            onText(kind, time, '')
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey)) {
            event.preventDefault()
            event.currentTarget.blur()
          }
        }}
        className="bg-ground placeholder:text-faint focus:border-accent w-full resize-none rounded-[10px] border border-[#2e2e2e] px-3 py-2 text-[14px] leading-relaxed outline-none"
      />
      <div className="flex items-center justify-between">
        <span className="text-faint num text-[12px]">
          {[...value].length} / {MAX_CUE_LENGTH}
        </span>
        <Button size="sm" variant="danger" onClick={() => onText(kind, time, '')}>
          删除这行
        </Button>
      </div>
    </div>
  )
}

export const Inspector = (props: InspectorProps) => {
  const { doc, selection, points } = props
  const selectedPoint =
    selection?.kind === 'color' ? points.find((point) => point.time === selection.time) : undefined
  const selectedText =
    selection?.kind === 'cue' || selection?.kind === 'note'
      ? doc.entries.find((entry) => entry.kind === selection.kind && entry.time === selection.time)
      : undefined
  const last = points.at(-1)

  return (
    <div className="flex flex-col">
      <div className="p-4">
        <StickPreview color={props.litColor} playing={props.playing} className="h-[150px]" />
        <div className="mt-3 min-h-[52px]">
          <p className="truncate text-[16px] leading-snug">{props.currentLine ?? '　'}</p>
          <p className="text-faint truncate text-[13px]">{props.nextLine ?? ''}</p>
        </div>
      </div>

      {selectedPoint ? (
        <Section title="颜色点">
          <div className="flex flex-col gap-2">
            <Row label="颜色">
              <span className="size-5 rounded-[5px]" style={{ background: swatchBackground(selectedPoint.color) }} />
              <span className="text-[14px]">{colorLabel(selectedPoint.color)}</span>
            </Row>
            <Row label="开始">
              <TimeField
                label="颜色点时间"
                value={selectedPoint.time}
                onCommit={(next) => props.onMovePoint(selectedPoint.time, next)}
              />
            </Row>
            <Row label="微调">
              <Button size="sm" onClick={() => props.onMovePoint(selectedPoint.time, selectedPoint.time - 100)}>
                −0.1 秒
              </Button>
              <Button size="sm" onClick={() => props.onMovePoint(selectedPoint.time, selectedPoint.time + 100)}>
                +0.1 秒
              </Button>
            </Row>
            <p className="text-faint text-[12px] leading-relaxed">
              点调色盘换颜色；<Kbd>,</Kbd> <Kbd>.</Kbd> 微调时间，<Kbd>Del</Kbd> 删除。
            </p>
            <div className="pt-1">
              <Button size="sm" variant="danger" onClick={() => props.onDeletePoint(selectedPoint.time)}>
                删除颜色点
              </Button>
            </div>
          </div>
        </Section>
      ) : null}

      {selection?.kind === 'cue' || selection?.kind === 'note' ? (
        <Section
          title={`${selectedText ? '' : '新'}${selection.kind === 'cue' ? '时间轴文字' : '注释'}`}
        >
          <TextEditor
            // One editor per line, kept mounted while the line goes from new to saved.
            key={`${selection.kind}-${selection.time}`}
            kind={selection.kind}
            time={selection.time}
            text={selectedText && selectedText.kind !== 'color' ? selectedText.text : ''}
            onText={props.onText}
            onMoveText={selectedText ? props.onMoveText : () => false}
            onSwitchTextKind={props.onSwitchTextKind}
          />
        </Section>
      ) : null}

      {selection?.kind === 'range' ? (
        <Section title="选区">
          <p className="num font-mono text-[14px]">
            {formatTime(selection.from)} – {formatTime(selection.to)}
          </p>
          <p className="text-faint mt-1 text-[12px]">
            {((selection.to - selection.from) / 1000).toFixed(1)} 秒
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button size="sm" onClick={() => props.onRange('copy')}>复制 ⌘C</Button>
            <Button size="sm" onClick={() => props.onRange('cut')}>剪切 ⌘X</Button>
            <Button size="sm" variant="danger" onClick={() => props.onRange('delete')}>删除内容</Button>
            <Button size="sm" variant="ghost" onClick={() => props.onRange('clear')}>取消选区</Button>
          </div>
        </Section>
      ) : null}

      {props.clipLength !== undefined ? (
        <Section title="剪贴板">
          <p className="text-faint text-[13px]">
            已复制 {(props.clipLength / 1000).toFixed(1)} 秒。<Kbd>⌘V</Kbd> 粘贴到播放头，覆盖那一段。
          </p>
          <div className="mt-3">
            <Button size="sm" onClick={() => props.onRange('paste')}>粘贴到 {formatTime(props.time)}</Button>
          </div>
        </Section>
      ) : null}

      <Section
        title="歌曲与歌词"
        aside={
          props.hasSongLyrics ? (
            <Toggle checked={doc.lyrics !== undefined} onChange={props.onToggleLyrics} label="关联歌词" />
          ) : undefined
        }
      >
        <p className="font-display text-[15px]">{props.songTitle ?? '未关联歌曲'}</p>
        <p className="text-faint mt-1 text-[12px] leading-relaxed">
          {props.hasSongLyrics
            ? doc.lyrics
              ? '播放时显示这首歌的最新歌词；你写的时间轴文字优先。'
              : '打开开关，播放时会显示这首歌的歌词。'
            : props.songTitle
              ? '这首歌暂时没有带时间的歌词。'
              : '在顶部选一首歌，就能对着歌词编排。'}
        </p>
      </Section>

      {last && last.color !== OFF_COLOR ? (
        <Section title="结尾">
          <p className="text-faint text-[13px] leading-relaxed">
            最后一个颜色不是熄灯，预设播完后荧光棒会一直亮着。
          </p>
          <div className="mt-3">
            <Button size="sm" onClick={props.onAddOffAtEnd}>在 {formatTime(last.time + 2000)} 熄灯</Button>
          </div>
        </Section>
      ) : null}
    </div>
  )
}
