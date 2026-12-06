// Below the timeline: every entry as a list, or the preset as MBP text.
// The text stays in sync both ways: valid text updates the timeline as you
// type, and timeline edits rewrite the text.
import { memo, useEffect, useMemo, useRef, useState } from 'react'

import { fixPresetText } from '../domain/mbp-fix.ts'
import { formatTime, parsePreset, serializePreset } from '../domain/mbp.ts'
import type { Entry, ParseIssue, PresetDocument } from '../domain/mbp.ts'
import { colorLabel, swatchBackground } from '../domain/timeline.ts'
import { Button, Segmented } from '../components/ui.tsx'
import type { Selection } from './selection.ts'

export type BottomTab = 'list' | 'source'

const KIND_LABEL: Record<Entry['kind'], string> = {
  color: '颜色',
  comment: '备注行',
  cue: '时间轴',
  note: '注释',
}

const EntryList = memo(
  ({
    doc,
    currentIndex,
    selection,
    onPick,
  }: {
    doc: PresetDocument
    currentIndex: number
    selection: Selection
    onPick: (entry: Entry) => void
  }) => {
    const currentRef = useRef<HTMLTableRowElement>(null)
    useEffect(() => {
      currentRef.current?.scrollIntoView({ block: 'nearest' })
    }, [currentIndex])
    if (doc.entries.length === 0) {
      return (
        <p className="text-faint px-6 py-8 text-[14px]">
          还没有内容。选一个颜色，按 B 或双击颜色轨道开始。
        </p>
      )
    }
    return (
      <table className="w-full border-collapse text-[13px]">
        <thead className="bg-ground sticky top-0 z-10">
          <tr className="text-faint h-8 text-left text-[12px]">
            <th className="w-[110px] pl-6 font-normal">时间</th>
            <th className="w-[90px] font-normal">类型</th>
            <th className="font-normal">内容</th>
          </tr>
        </thead>
        <tbody>
          {doc.entries.map((entry, index) => {
            const selected =
              selection !== null &&
              selection.kind === entry.kind &&
              'time' in selection &&
              selection.time === entry.time
            const timed = entry.kind !== 'comment'
            return (
              <tr
                // Entries at one time differ by kind; comments keep their order.
                key={`${entry.kind}-${entry.time}-${index}`}
                ref={index === currentIndex ? currentRef : undefined}
                onClick={() => onPick(entry)}
                className={`border-rule h-9 cursor-pointer border-b ${selected ? 'bg-active' : 'hover:bg-[#0c0c0c]'}`}
              >
                <td className="num relative pl-6 font-mono">
                  {index === currentIndex ? (
                    <span className="bg-accent absolute top-2 bottom-2 left-2 w-[3px] rounded-full" />
                  ) : null}
                  {timed ? formatTime(entry.time) : '—'}
                </td>
                <td className="text-faint">{KIND_LABEL[entry.kind]}</td>
                <td className="pr-6">
                  {entry.kind === 'color' ? (
                    <span className="flex items-center gap-2">
                      <span className="size-3.5 rounded-[4px]" style={{ background: swatchBackground(entry.color) }} />
                      {colorLabel(entry.color)}
                      <span className="text-faint font-mono text-[12px]">{entry.color}</span>
                    </span>
                  ) : (
                    <span className={entry.kind === 'cue' ? '' : 'text-muted'}>{entry.text}</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    )
  }
)

const SourceEditor = ({
  doc,
  onApply,
  serverIssues,
}: {
  doc: PresetDocument
  onApply: (doc: PresetDocument) => void
  serverIssues: readonly ParseIssue[]
}) => {
  const [text, setText] = useState(() => serializePreset(doc))
  const [issues, setIssues] = useState<ParseIssue[]>([])
  const appliedRef = useRef<PresetDocument>(doc)
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const gutterRef = useRef<HTMLDivElement>(null)

  // Edits made on the timeline rewrite the text; our own edits do not.
  useEffect(() => {
    if (doc !== appliedRef.current) {
      appliedRef.current = doc
      setText(serializePreset(doc))
      setIssues([])
    }
  }, [doc])

  const change = (next: string) => {
    setText(next)
    const parsed = parsePreset(next)
    setIssues(parsed.errors)
    if (parsed.errors.length === 0) {
      appliedRef.current = parsed.document
      onApply(parsed.document)
    }
  }

  const shown = issues.length > 0 ? issues : serverIssues
  const errorLines = useMemo(() => new Set(shown.map((issue) => issue.line)), [shown])
  const lineCount = text.split('\n').length

  const goToLine = (line: number) => {
    const area = areaRef.current
    if (!area) {
      return
    }
    const lines = text.split('\n')
    const start = lines.slice(0, line - 1).reduce((sum, item) => sum + item.length + 1, 0)
    area.focus()
    area.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0))
    area.scrollTop = Math.max(0, (line - 4) * 21)
  }

  const fixable = issues.length > 0 && fixPresetText(text).count > 0

  return (
    <div className="flex min-h-0 flex-1">
      <div className="relative flex min-h-0 flex-1">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="text-faint num w-12 shrink-0 overflow-hidden py-3 pr-3 text-right font-mono text-[12px] leading-[21px]"
        >
          {Array.from({ length: lineCount }, (_, index) => (
            <div key={index} className={errorLines.has(index + 1) ? 'text-negative' : undefined}>
              {index + 1}
            </div>
          ))}
        </div>
        <textarea
          ref={areaRef}
          aria-label="MBP 源码"
          value={text}
          spellCheck={false}
          onChange={(event) => change(event.target.value)}
          onScroll={(event) => {
            if (gutterRef.current) {
              gutterRef.current.scrollTop = event.currentTarget.scrollTop
            }
          }}
          className="bg-ground min-h-0 flex-1 resize-none py-3 pr-4 font-mono text-[13px] leading-[21px] whitespace-pre outline-none"
        />
      </div>
      <aside className="border-border flex w-[320px] shrink-0 flex-col border-l">
        <div className="flex items-center justify-between px-4 py-3">
          <span className={`text-[13px] ${shown.length > 0 ? 'text-negative' : 'text-muted'}`}>
            {shown.length > 0 ? `${shown.length} 处错误，时间线暂停同步` : '格式正确，已同步到时间线'}
          </span>
          {fixable ? (
            <Button size="sm" onClick={() => change(fixPresetText(text).text)}>
              自动修复
            </Button>
          ) : null}
        </div>
        <ul className="min-h-0 flex-1 overflow-auto px-2 pb-3">
          {shown.map((issue) => (
            <li key={`${issue.line}-${issue.message}`}>
              <button
                type="button"
                onClick={() => goToLine(issue.line)}
                className="hover:bg-active flex w-full cursor-pointer gap-3 rounded-[8px] px-2 py-1.5 text-left text-[13px]"
              >
                <span className="text-faint num w-14 shrink-0 whitespace-nowrap">第 {issue.line} 行</span>
                <span>{issue.message}</span>
              </button>
            </li>
          ))}
          {shown.length === 0 ? (
            <li className="text-faint px-2 text-[12px] leading-relaxed">
              每行一条：<code className="font-mono">01:38.4 skyT</code> 是颜色，
              <code className="font-mono">01:38.4 &gt; 文字</code> 是时间轴，
              <code className="font-mono">01:38.4 # 文字</code> 是注释。可以直接粘贴旧版「毫秒,颜色名」格式。
            </li>
          ) : null}
        </ul>
      </aside>
    </div>
  )
}

export const BottomPanel = ({
  tab,
  onTab,
  doc,
  currentIndex,
  selection,
  onPick,
  onApply,
  serverIssues,
}: {
  tab: BottomTab
  onTab: (tab: BottomTab) => void
  doc: PresetDocument
  currentIndex: number
  selection: Selection
  onPick: (entry: Entry) => void
  onApply: (doc: PresetDocument) => void
  serverIssues: readonly ParseIssue[]
}) => (
  <div className="flex h-full min-h-0 flex-col">
    <div className="flex h-11 shrink-0 items-center gap-3 px-4">
      <Segmented
        label="下方面板"
        value={tab}
        onChange={onTab}
        options={[
          { label: `列表 ${doc.entries.length}`, value: 'list' },
          { label: serverIssues.length > 0 ? `源码 · ${serverIssues.length} 处错误` : '源码', value: 'source' },
        ]}
      />
    </div>
    <div className="border-border flex min-h-0 flex-1 flex-col overflow-auto border-t">
      {tab === 'list' ? (
        <EntryList doc={doc} currentIndex={currentIndex} selection={selection} onPick={onPick} />
      ) : (
        <SourceEditor doc={doc} onApply={onApply} serverIssues={serverIssues} />
      )}
    </div>
  </div>
)
