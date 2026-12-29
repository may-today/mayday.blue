// Copied from mayday.blue-mp src/pages/preset/editor-parts.tsx, with Taro
// components as HTML elements and the icon images inlined as SVG in the text
// colour, so there is no colour-scheme prop. Keep the two copies in sync by
// hand: views are per platform and stay out of @may-today/mbp.
import { useEffect, useState } from 'react'

import type { TextKind } from '@may-today/mbp/editor'
import { flashColors, solidColumns, specialColors } from '@may-today/mbp/field-colors'
import type { FieldColor } from '@may-today/mbp/field-colors'
import { formatTime, MAX_CUE_LENGTH } from '@may-today/mbp'
import { swatchStyle } from './swatch.ts'

/** The mini program's icons (src/assets/icons/nd), drawn in currentColor. */
const ICON_PATHS = {
  edit: 'M5 18.89H6.41421L15.7279 9.57627L14.3137 8.16206L5 17.4758V18.89ZM21 20.89H3V16.6473L16.435 3.21231C16.8256 2.82179 17.4587 2.82179 17.8492 3.21231L20.6777 6.04074C21.0682 6.43126 21.0682 7.06443 20.6777 7.45495L9.24264 18.89H21V20.89ZM15.7279 6.74785L17.1421 8.16206L18.5563 6.74785L17.1421 5.33363L15.7279 6.74785Z',
  erase:
    'M8.58564 8.85449L3.63589 13.8042L8.83021 18.9985L9.99985 18.9978V18.9966H11.1714L14.9496 15.2184L8.58564 8.85449ZM9.99985 7.44027L16.3638 13.8042L19.1922 10.9758L12.8283 4.61185L9.99985 7.44027ZM13.9999 18.9966H20.9999V20.9966H11.9999L8.00229 20.9991L1.51457 14.5113C1.12405 14.1208 1.12405 13.4877 1.51457 13.0971L12.1212 2.49053C12.5117 2.1 13.1449 2.1 13.5354 2.49053L21.3136 10.2687C21.7041 10.6592 21.7041 11.2924 21.3136 11.6829L13.9999 18.9966Z',
  pause: 'M6 5H8V19H6V5ZM16 5H18V19H16V5Z',
  play: 'M19.376 12.4161L8.77735 19.4818C8.54759 19.635 8.23715 19.5729 8.08397 19.3432C8.02922 19.261 8 19.1645 8 19.0658V4.93433C8 4.65818 8.22386 4.43433 8.5 4.43433C8.59871 4.43433 8.69522 4.46355 8.77735 4.5183L19.376 11.584C19.6057 11.7372 19.6678 12.0477 19.5146 12.2774C19.478 12.3323 19.4309 12.3795 19.376 12.4161Z',
  undo: 'M5.82843 6.99955L8.36396 9.53509L6.94975 10.9493L2 5.99955L6.94975 1.0498L8.36396 2.46402L5.82843 4.99955H13C17.4183 4.99955 21 8.58127 21 12.9996C21 17.4178 17.4183 20.9996 13 20.9996H4V18.9996H13C16.3137 18.9996 19 16.3133 19 12.9996C19 9.68584 16.3137 6.99955 13 6.99955H5.82843Z',
} as const

const Icon = ({ name, className }: { name: keyof typeof ICON_PATHS; className: string }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d={ICON_PATHS[name]} />
  </svg>
)

/** Brightness 4 / 3 / 2 / 1 as steps 0–3, and the flash step after them. */
const FLASH_LEVEL = 4
const LEVELS = [0, 1, 2, 3, FLASH_LEVEL] as const
type Level = (typeof LEVELS)[number]
/** Dots that fade with the step, standing for brightness. */
const LEVEL_DOT_OPACITY = [1, 0.66, 0.42, 0.22] as const
/** The flash list skips green (column 3). */
const GREEN_COLUMN = 3
const BRIGHTEST = 4

const special = (name: string): FieldColor | undefined => specialColors.find((color) => color.name === name)

const hueAt = (column: number, level: Level): FieldColor | undefined => {
  if (level === FLASH_LEVEL) {
    if (column === GREEN_COLUMN) {
      return undefined
    }
    return flashColors[column < GREEN_COLUMN ? column : column - 1]
  }
  return solidColumns[column]?.[level]
}

/** White, pink, rainbow and off, at the chosen step where they have one. */
const specialsAt = (level: Level): (FieldColor | undefined)[] => [
  special(level === FLASH_LEVEL ? 'whiT' : 'whi4'),
  level === FLASH_LEVEL ? undefined : special(level === 0 ? 'pin4' : 'pin2'),
  special('rai4'),
  special('off4'),
]
const SPECIAL_KEYS = ['white', 'pink', 'rainbow', 'off'] as const

/** The step of a hue or white, so the palette follows the picked cell. */
const levelOf = (name: string): Level | undefined => {
  if (name.endsWith('T')) {
    return FLASH_LEVEL
  }
  if (!/^(?:red|ora|yel|gre|sky|blu|pur)\d$/u.test(name)) {
    return undefined
  }
  const step = BRIGHTEST - Number(name.slice(-1))
  return LEVELS.find((level) => level === step)
}

/* oxlint-disable shadcn/no-inline-styles -- Swatches are data colours. */
interface SwatchButtonProps {
  color: FieldColor | undefined
  /** What to draw when the step has no such colour (green has no flash). */
  fallback: string
  selected: boolean
  className: string
  onPick: (color: FieldColor) => void
}

const SwatchButton = ({ color, fallback, selected, className, onPick }: SwatchButtonProps) => {
  const name = color?.name ?? fallback
  const off = name === 'off4'
  return (
    <button
      type="button"
      aria-label={color?.name ?? '无'}
      aria-pressed={selected}
      disabled={!color}
      className={`relative block cursor-pointer ${className} ${color ? '' : 'opacity-25'} ${selected ? 'ring-ink-strong ring-offset-page ring-2 ring-offset-2' : ''} ${off ? 'border-outline bg-page border-1 border-solid' : ''}`}
      onClick={color ? () => onPick(color) : undefined}
      style={off ? undefined : swatchStyle(name)}
    >
      {name.endsWith('T') && (
        <span
          className={`text-nano absolute top-0.5 right-1 leading-none ${name === 'whiT' ? 'text-black/50' : 'text-white'}`}
        >
          ✦
        </span>
      )}
      {off && (
        <span className="bg-ink-tertiary absolute top-1/2 left-1/2 h-px w-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-45" />
      )}
    </button>
  )
}

interface MiniPaletteProps {
  selected: string | undefined
  onPick: (color: FieldColor) => void
}

/**
 * Every field colour in two rows: seven hues, then white / pink / rainbow /
 * off beside the step (4 3 2 1 ✦). The step stays put, so recording is still
 * one tap per colour; picking a cell moves it to that cell's step.
 */
export const MiniPalette = ({ selected, onPick }: MiniPaletteProps) => {
  const [level, setLevel] = useState<Level>(0)
  useEffect(() => {
    const next = selected ? levelOf(selected) : undefined
    if (next !== undefined) {
      setLevel(next)
    }
  }, [selected])
  return (
    <div className="flex flex-col px-5 pt-1">
      <div className="flex flex-row">
        {solidColumns.map((column, index) => {
          const color = hueAt(index, level)
          return (
            <div key={column[0]?.id} className={`flex min-w-0 flex-1 ${index === 0 ? '' : 'ml-1.5'}`}>
              <SwatchButton
                className="h-11 w-full rounded-xl"
                color={color}
                fallback={column[0]?.name ?? 'off4'}
                onPick={onPick}
                selected={color !== undefined && color.name === selected}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-2.5 flex flex-row items-center">
        {specialsAt(level).map((color, index) => (
          <div key={SPECIAL_KEYS[index]} className={index === 0 ? '' : 'ml-1.5'}>
            <SwatchButton
              className="h-9 w-9 rounded-xl"
              color={color}
              fallback="pin4"
              onPick={onPick}
              selected={color !== undefined && color.name === selected}
            />
          </div>
        ))}
        <div role="tablist" className="bg-fill ml-3 flex h-9 min-w-0 flex-1 flex-row rounded-xl p-0.5">
          {LEVELS.map((step) => (
            <button
              type="button"
              key={step}
              aria-label={step === FLASH_LEVEL ? '闪烁' : `亮度 ${BRIGHTEST - step}`}
              aria-selected={step === level}
              role="tab"
              className={`flex h-full min-w-0 flex-1 cursor-pointer items-center justify-center rounded-lg ${step === level ? 'bg-card' : ''}`}
              onClick={() => setLevel(step)}
            >
              {step === FLASH_LEVEL ? (
                <span className={`text-xs ${step === level ? 'text-ink-strong' : 'text-ink-tertiary'}`}>✦</span>
              ) : (
                <span className="bg-ink-strong h-2 w-2 rounded-full" style={{ opacity: LEVEL_DOT_OPACITY[step] }} />
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
/* oxlint-enable shadcn/no-inline-styles */

interface EditorBarProps {
  playing: boolean
  time: number
  canUndo: boolean
  /** Off in the wide layout, where the side panel already shows the time. */
  showTime?: boolean
  onToggle: () => void
  onText: () => void
  onClear: () => void
  onUndo: () => void
}

export const STEP_MS = 100

interface EditorActionProps {
  label: string
  icon: 'undo' | 'edit' | 'erase'
  disabled: boolean
  onClick: () => void
}

const EditorAction = ({ label, icon, disabled, onClick }: EditorActionProps) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    disabled={disabled}
    className={`text-ink-strong flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full ${disabled ? 'opacity-40' : ''}`}
    onClick={disabled ? undefined : onClick}
  >
    <Icon name={icon} className="h-4.5 w-4.5 opacity-60" />
  </button>
)

interface FrameNudgeProps {
  canBack: boolean
  canForward: boolean
  onStep: (delta: number) => void
}

/** Floating fine adjustment for a selected colour point or text line. */
export const FrameNudge = ({ canBack, canForward, onStep }: FrameNudgeProps) => (
  <div className="bg-card border-outline flex flex-row items-center rounded-full border-1 border-solid p-0.5 shadow-lg">
    <button
      type="button"
      disabled={!canBack}
      aria-label="前移 0.1 秒"
      className={`flex h-8 min-w-12 cursor-pointer items-center justify-center rounded-full ${canBack ? '' : 'opacity-40'}`}
      onClick={canBack ? () => onStep(-STEP_MS) : undefined}
    >
      <span className="text-ink-strong font-mono text-xs">−0.1</span>
    </button>
    <div className="bg-separator h-4 w-px" />
    <button
      type="button"
      disabled={!canForward}
      aria-label="后移 0.1 秒"
      className={`flex h-8 min-w-12 cursor-pointer items-center justify-center rounded-full ${canForward ? '' : 'opacity-40'}`}
      onClick={canForward ? () => onStep(STEP_MS) : undefined}
    >
      <span className="text-ink-strong font-mono text-xs">+0.1</span>
    </button>
  </div>
)

/** Play / record, the time, and compact editing actions. */
export const EditorBar = ({
  playing,
  time,
  canUndo,
  showTime = true,
  onToggle,
  onText,
  onClear,
  onUndo,
}: EditorBarProps) => (
  <div className="flex flex-row items-center px-5 pt-3 pb-3">
    <button
      type="button"
      aria-label={playing ? '暂停' : '播放并录制'}
      className="bg-ink-strong text-on-ink flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full"
      onClick={onToggle}
    >
      <Icon name={playing ? 'pause' : 'play'} className="h-4.5 w-4.5" />
    </button>
    <div className="ml-2.5 flex min-w-0 flex-1 flex-row items-center">
      {playing && <div className="bg-danger mr-1.5 h-1.5 w-1.5 rounded-full" />}
      {showTime && <span className="text-ink-strong font-mono text-base">{formatTime(time)}</span>}
    </div>
    <div className="bg-fill ml-1.5 flex flex-row items-center rounded-full p-0.5">
      <EditorAction disabled={!canUndo} icon="undo" label="撤销" onClick={onUndo} />
      <div className="bg-separator h-4 w-px" />
      <EditorAction disabled={playing} icon="edit" label="在这一格写时间轴或注释" onClick={onText} />
      <div className="bg-separator h-4 w-px" />
      <EditorAction disabled={playing} icon="erase" label="清除这一格的颜色" onClick={onClear} />
    </div>
  </div>
)

const KINDS: readonly (readonly [TextKind, string, string])[] = [
  ['cue', '时间轴', '播放时显示，点它可以跳到这里'],
  ['note', '注释', '只在编辑时显示'],
]

interface TextPanelProps {
  time: number
  kind: TextKind
  text: string
  onKind: (kind: TextKind) => void
  onInput: (text: string) => void
  onDelete: () => void
  onDone: () => void
}

/** Takes the palette's place while a 时间轴 or 注释 line is open. */
export const TextPanel = ({ time, kind, text, onKind, onInput, onDelete, onDone }: TextPanelProps) => (
  <div className="flex flex-col px-5 pt-1">
    <div role="tablist" className="bg-fill flex h-9 flex-row rounded-xl p-0.5">
      {KINDS.map(([value, label]) => (
        <button
          type="button"
          key={value}
          aria-selected={value === kind}
          role="tab"
          className={`flex h-full min-w-0 flex-1 cursor-pointer items-center justify-center rounded-lg ${value === kind ? 'bg-card' : ''}`}
          onClick={() => onKind(value)}
        >
          <span className={`text-caption ${value === kind ? 'text-ink-strong font-semibold' : 'text-ink-tertiary'}`}>
            {label}
          </span>
        </button>
      ))}
    </div>
    <div className="bg-card mt-2.5 flex h-12 flex-row items-center rounded-xl px-3.5">
      <span className="label-mono text-ink-tertiary shrink-0">{formatTime(time)}</span>
      <input
        aria-label={kind === 'cue' ? '时间轴文字' : '注释'}
        // The panel opens on purpose to type into it.
        // oxlint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        enterKeyHint="done"
        className="text-ink-strong placeholder:text-ink-tertiary ml-3 min-w-0 flex-1 bg-transparent text-[16px] outline-none"
        maxLength={MAX_CUE_LENGTH}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            onDone()
          }
        }}
        onChange={(event) => onInput(event.target.value)}
        placeholder={kind === 'cue' ? '这一段的名字或歌词' : '写给自己的说明'}
        value={text}
      />
    </div>
    <span className="text-micro text-ink-tertiary mt-2">{KINDS.find(([value]) => value === kind)?.[2]}</span>
    <div className="mt-2.5 flex flex-row items-center justify-between">
      <button
        type="button"
        className="bg-fill flex h-10 cursor-pointer flex-row items-center rounded-full px-4"
        onClick={onDelete}
      >
        <span className="text-ink-strong text-sm">删除</span>
      </button>
      <button
        type="button"
        className="bg-ink-strong flex h-10 cursor-pointer flex-row items-center rounded-full px-5"
        onClick={onDone}
      >
        <span className="text-on-ink text-sm">完成</span>
      </button>
    </div>
  </div>
)

export type EditorMode = 'grid' | 'lane' | 'text'

const MODES: readonly (readonly [EditorMode, string])[] = [
  ['grid', '方格'],
  ['lane', '光轨'],
  ['text', '文本'],
]

interface ModeSwitchProps {
  value: EditorMode
  onChange: (mode: EditorMode) => void
}

/** 方格 / 光轨 / 文本 tabs under the nav title. */
export const ModeSwitch = ({ value, onChange }: ModeSwitchProps) => (
  <div role="tablist" className="flex flex-row items-end gap-5.5 pl-5.5">
    {MODES.map(([mode, label]) => (
      <button
        type="button"
        role="tab"
        key={mode}
        aria-selected={mode === value}
        className={`text-callout -mb-px w-auto flex-none cursor-pointer border-b-2 border-solid pt-1 pb-2.5 ${mode === value ? 'text-ink-strong border-ink-strong' : 'text-ink-tertiary border-transparent'}`}
        onClick={() => onChange(mode)}
      >
        {label}
      </button>
    ))}
  </div>
)
