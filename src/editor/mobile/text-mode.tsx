// Copied from mayday.blue-mp src/pages/preset/text-mode.tsx, with Taro
// components as HTML elements and the 格式 sheet as the site's Dialog. Keep the
// two copies in sync by hand: views are per platform and stay out of
// @may-today/mbp.
import { useEffect, useRef } from 'react'

import { Dialog } from '../../components/ui.tsx'
import { flashColors, solidColumns, specialColors } from '@may-today/mbp/field-colors'
import type { ParseIssue } from '@may-today/mbp'
import { swatchStyle } from './swatch.ts'

const pillClassName =
  'label-mono h-8 w-auto shrink-0 cursor-pointer rounded-full border-1 border-solid px-3.5 flex flex-row items-center'

/** Character range of a 1-based line, for selecting it in the textarea. */
export const lineRange = (
  text: string,
  line: number
): { start: number; end: number } => {
  const lines = text.split('\n')
  let start = 0
  for (let index = 0; index < line - 1 && index < lines.length; index += 1) {
    start += (lines[index]?.length ?? 0) + 1
  }
  return { end: start + (lines[line - 1]?.length ?? 0), start }
}

/** Puts a colour code at the cursor, spaced from the time before it. */
export const insertCode = (
  text: string,
  cursor: number,
  code: string
): { text: string; cursor: number } => {
  const at = Math.min(Math.max(cursor, 0), text.length)
  const before = text.slice(0, at)
  const gap = before && !/\s$/u.test(before) ? ' ' : ''
  const piece = `${gap}${code}`
  return {
    cursor: at + piece.length,
    text: `${before}${piece}${text.slice(at)}`,
  }
}

interface TextModeProps {
  text: string
  /** The line picked from the issue bar; selected in the textarea. */
  focusLine: number | undefined
  onInput: (text: string, cursor: number) => void
  onCursor: (cursor: number) => void
}

/**
 * The whole MBP 1 text. Problems are not listed above it: the bar under the
 * page names them one at a time, so the text always keeps its room.
 */
export const TextMode = ({ text, focusLine, onInput, onCursor }: TextModeProps) => {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const area = ref.current
    if (!area || !focusLine) {
      return
    }
    const range = lineRange(area.value, focusLine)
    area.focus()
    area.setSelectionRange(range.start, range.end)
  }, [focusLine])
  return (
    <div className="px-4 pt-3 pb-6">
      <div className="bg-card rounded-3xl p-4">
        <textarea
          ref={ref}
          aria-label="时间轴文本"
          className="text-ink min-h-80 w-full resize-none bg-transparent font-mono text-[16px] leading-relaxed outline-none [field-sizing:content] md:text-caption"
          spellCheck={false}
          onSelect={(event) => onCursor(event.currentTarget.selectionStart)}
          onChange={(event) => onInput(event.target.value, event.target.selectionStart)}
          value={text}
        />
      </div>
    </div>
  )
}

interface TextFooterProps {
  issues: readonly ParseIssue[]
  /** Which issue the bar shows. */
  current: number
  /** Lines 修正 would rewrite; the button shows only when there are some. */
  fixable: number
  onStep: (delta: number) => void
  onPickLine: (line: number) => void
  onFix: () => void
  onFormat: () => void
  onImportLegacy: () => void
}

interface StepButtonProps {
  label: string
  glyph: string
  onClick: () => void
}

const StepButton = ({ label, glyph, onClick }: StepButtonProps) => (
  <button type="button"
    aria-label={label}
        className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center"
    onClick={onClick}
  >
    <span className="text-ink-secondary font-mono text-sm">{glyph}</span>
  </button>
)

/**
 * Under the text: one line for the current problem (tap to select its line,
 * ↑↓ to step), then 格式 / 导入旧版 and, when it can help, 修正 N 处.
 */
export const TextFooter = ({
  issues,
  current,
  fixable,
  onStep,
  onPickLine,
  onFix,
  onFormat,
  onImportLegacy,
}: TextFooterProps) => {
  const issue = issues[current]
  return (
    <div className="border-separator pb-safe-bottom shrink-0 border-t border-solid">
      <div className="flex flex-col px-4 pt-3 pb-4">
        {issue && (
          <div className="bg-card mb-3 flex h-12 flex-row items-center rounded-2xl pr-1.5 pl-4">
            <div className="bg-danger h-1.5 w-1.5 shrink-0 rounded-full" />
            <button type="button"
                            className="ml-2.5 flex min-w-0 flex-1 cursor-pointer flex-row items-center text-left"
              onClick={() => onPickLine(issue.line)}
            >
              <span className="label-mono text-danger shrink-0">
                L{issue.line}
              </span>
              <span className="text-caption text-ink-strong ml-2.5 min-w-0 flex-1 truncate">
                {issue.message}
              </span>
            </button>
            <span className="label-mono text-ink-tertiary ml-2 shrink-0">
              {current + 1}/{issues.length}
            </span>
            <div className="ml-1 flex shrink-0 flex-row">
              <StepButton
                glyph="↑"
                label="上一个问题"
                onClick={() => onStep(-1)}
              />
              <StepButton
                glyph="↓"
                label="下一个问题"
                onClick={() => onStep(1)}
              />
            </div>
          </div>
        )}
        <div className="flex flex-row items-center">
          <button type="button"
                        className={`${pillClassName} border-outline text-ink-secondary`}
            onClick={onFormat}
          >
            <span>格式</span>
          </button>
          <button type="button"
                        className={`${pillClassName} border-outline text-ink-secondary ml-2`}
            onClick={onImportLegacy}
          >
            <span>导入旧版</span>
          </button>
          <div className="min-w-0 flex-1" />
          {fixable > 0 && (
            <button type="button"
                            className={`${pillClassName} bg-ink-strong border-ink-strong text-on-ink`}
              onClick={onFix}
            >
              <span>修正 {fixable} 处</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

const EXAMPLE_COLOR = 'blu4'

const FORMAT_ROWS = [
  { code: `00:12.0 ${EXAMPLE_COLOR}`, label: '颜色' },
  { code: '00:24.5 > 副歌', label: '时间轴 · 播放时显示' },
  { code: '00:24.5 # 举高', label: '注释 · 只在编辑时可见' },
] as const

const LEVEL_LABELS = ['4', '3', '2', '1', '✦'] as const
const FLASH_ROW = 4
const SPECIAL_ROW = 5

const flashFor = (column: number): string | undefined => {
  const green = 3
  if (column === green) {
    return undefined
  }
  return flashColors[column < green ? column : column - 1]?.name
}

/** The code in the sheet's grid: hue columns by step, then the specials. */
const codeAt = (column: number, row: number): string | undefined => {
  if (row === SPECIAL_ROW) {
    return specialColors[column]?.name
  }
  return row === FLASH_ROW
    ? flashFor(column)
    : solidColumns[column]?.[row]?.name
}

interface CodeCellProps {
  column: number
  row: number
  onInsert: (code: string) => void
}

const CodeCell = ({ column, row, onInsert }: CodeCellProps) => {
  const name = codeAt(column, row)
  return (
    <button type="button"
            disabled={!name}
      className={`flex min-w-0 flex-1 cursor-pointer flex-col items-center ${name ? '' : 'opacity-0'}`}
      onClick={name ? () => onInsert(name) : undefined}
    >
      {name ? (
        <div
          className="h-5 w-full rounded-md"
          // oxlint-disable-next-line shadcn/no-inline-styles -- Swatch fills come from the field colour table, as elsewhere in the editor.
          style={swatchStyle(name)}
        />
      ) : (
        <div className="h-5 w-full" />
      )}
      <span className="text-ink-secondary text-nano mt-1 font-mono leading-none">
        {name ?? ''}
      </span>
    </button>
  )
}

interface FormatSheetProps {
  open: boolean
  onClose: () => void
  onInsert: (code: string) => void
}

/** One line per entry, then every colour code; tapping a code inserts it. */
export const FormatSheet = ({ open, onClose, onInsert }: FormatSheetProps) => (
  <Dialog onClose={onClose} open={open} title="格式">
    <div className="flex flex-col">
      <span className="text-caption text-ink-secondary mt-1">
        一行一条，时间精确到 0.1 秒，相邻颜色至少隔 0.1 秒。
      </span>
      <div className="bg-fill mt-3 flex flex-col rounded-2xl px-3.5 py-1">
        {FORMAT_ROWS.map((row, index) => (
          <div
            key={row.code}
            className={`flex h-10 flex-row items-center ${index === 0 ? '' : 'border-separator border-t border-solid'}`}
          >
            <span className="text-ink-strong text-caption w-32 shrink-0 font-mono">
              {row.code}
            </span>
            {index === 0 && (
              <div
                className="mr-2 h-3 w-3 rounded-full"
                // oxlint-disable-next-line shadcn/no-inline-styles -- Swatch fills come from the field colour table, as elsewhere in the editor.
                style={swatchStyle(EXAMPLE_COLOR)}
              />
            )}
            <span className="text-caption text-ink-secondary">{row.label}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-row items-baseline justify-between">
        <span className="label-mono text-ink-tertiary">颜色代码</span>
        <span className="label-mono text-ink-tertiary">点一下插入</span>
      </div>
      <div className="mt-2 flex flex-col">
        {LEVEL_LABELS.map((level, row) => (
          <div
            key={level}
            className={`flex flex-row items-center ${row === 0 ? '' : 'mt-2'}`}
          >
            <span className="text-ink-tertiary text-nano w-4 shrink-0 font-mono">
              {level}
            </span>
            {solidColumns.map((column, index) => (
              <div
                key={column[0]?.id}
                className={`flex min-w-0 flex-1 ${index === 0 ? '' : 'ml-1.5'}`}
              >
                <CodeCell column={index} onInsert={onInsert} row={row} />
              </div>
            ))}
          </div>
        ))}
        <div className="mt-2 flex flex-row items-center">
          <div className="w-4 shrink-0" />
          {specialColors.map((color, index) => (
            <div
              key={color.id}
              className={`flex min-w-0 flex-1 ${index === 0 ? '' : 'ml-1.5'}`}
            >
              <CodeCell column={index} onInsert={onInsert} row={SPECIAL_ROW} />
            </div>
          ))}
          <div className="ml-1.5 flex min-w-0 flex-1" />
        </div>
      </div>
    </div>
  </Dialog>
)
