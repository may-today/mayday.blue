// The colour palette: the field-control colours the lightsticks know, with
// their keyboard keys. Picking one sets the brush (and recolours the selected
// point); pressing a key paints at the playhead, also while playing.
import { flashColors, solidColumns, specialColors } from '@may-today/mbp/field-colors'
import { colorLabel, swatchBackground } from '../domain/timeline.ts'
import { Kbd } from '../components/ui.tsx'

/** Keyboard codes that paint a colour; Shift picks the flash version. */
export const COLOR_KEYS: Record<string, { plain?: string; shift?: string }> = {
  Digit0: { plain: 'off4' },
  Digit1: { plain: 'red4', shift: 'redT' },
  Digit2: { plain: 'ora4', shift: 'oraT' },
  Digit3: { plain: 'yel4', shift: 'yelT' },
  Digit4: { plain: 'gre4' },
  Digit5: { plain: 'sky4', shift: 'skyT' },
  Digit6: { plain: 'blu4', shift: 'bluT' },
  Digit7: { plain: 'pur4', shift: 'purT' },
  Digit8: { plain: 'whi4', shift: 'whiT' },
  Digit9: { plain: 'rai4' },
  KeyP: { plain: 'pin4', shift: 'pin2' },
}

const keyOf = new Map<string, string>()
for (const [code, { plain, shift }] of Object.entries(COLOR_KEYS)) {
  const label = code.replace('Digit', '').replace('Key', '')
  if (plain) {
    keyOf.set(plain, label)
  }
  if (shift) {
    keyOf.set(shift, `⇧${label}`)
  }
}

const FLASH_STRIPES = 'repeating-linear-gradient(90deg, transparent 0 5px, rgba(0,0,0,0.45) 5px 8px)'

const Swatch = ({
  name,
  brush,
  onPick,
  onPaint,
  flash = false,
  showKey = true,
}: {
  name: string
  brush: string
  onPick: (name: string) => void
  onPaint: (name: string) => void
  flash?: boolean
  showKey?: boolean
}) => {
  const key = keyOf.get(name)
  const selected = name === brush
  return (
    <button
      type="button"
      onClick={() => onPick(name)}
      onDoubleClick={() => onPaint(name)}
      title={`${colorLabel(name)}${key ? `（${key}）` : ''}，双击在播放头处上色`}
      aria-label={colorLabel(name)}
      aria-pressed={selected}
      className="group relative flex cursor-pointer flex-col items-center gap-1"
    >
      <span
        className={`block h-8 w-full rounded-[8px] transition-transform group-hover:scale-[1.06] ${selected ? 'ring-accent ring-2 ring-offset-2 ring-offset-surface' : ''}`}
        style={{
          background: swatchBackground(name),
          ...(flash ? { backgroundImage: FLASH_STRIPES } : {}),
          // Off and white would vanish into the panel without an outline in one of the themes.
          ...(name === 'off4' || name === 'whi4' ? { boxShadow: 'inset 0 0 0 1px var(--color-control)' } : {}),
        }}
      />
      {showKey && key ? <span className="text-faint num text-[11px] leading-none">{key}</span> : null}
    </button>
  )
}

export const Palette = ({
  brush,
  onPick,
  onPaint,
}: {
  brush: string
  onPick: (name: string) => void
  onPaint: (name: string) => void
}) => (
  <div className="flex flex-col gap-5 p-4">
    <section className="flex items-center gap-3">
      <span
        className="size-11 shrink-0 rounded-[10px]"
        style={{ background: swatchBackground(brush) }}
      />
      <div className="min-w-0">
        <p className="text-[14px] font-medium">画笔：{colorLabel(brush)}</p>
        <p className="text-faint mt-0.5 text-[12px] leading-snug">
          <Kbd>B</Kbd> 或双击颜色轨道上色
        </p>
      </div>
    </section>

    <section>
      <h3 className="text-muted mb-2 text-[13px]">纯色</h3>
      <div className="grid grid-cols-7 gap-1.5">
        {[0, 1, 2, 3].flatMap((level) =>
          solidColumns.map((column) => {
            const color = column[level]
            return color ? (
              <Swatch
                key={color.name}
                name={color.name}
                brush={brush}
                onPick={onPick}
                onPaint={onPaint}
                showKey={level === 0}
              />
            ) : null
          })
        )}
      </div>
    </section>

    <section>
      <h3 className="text-muted mb-2 text-[13px]">闪烁</h3>
      <div className="grid grid-cols-6 gap-1.5">
        {flashColors.map((color) => (
          <Swatch key={color.name} name={color.name} brush={brush} onPick={onPick} onPaint={onPaint} flash />
        ))}
      </div>
    </section>

    <section>
      <h3 className="text-muted mb-2 text-[13px]">白光、粉色、彩虹和熄灯</h3>
      <div className="grid grid-cols-6 gap-1.5">
        {specialColors.map((color) => (
          <Swatch
            key={color.name}
            name={color.name}
            brush={brush}
            onPick={onPick}
            onPaint={onPaint}
            flash={color.name === 'whiT'}
          />
        ))}
      </div>
    </section>
  </div>
)
