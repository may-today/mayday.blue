// What a lightstick shows at the playhead: the lit colour, blinking for flash
// colours and cycling for rainbow while playing.
import { OFF_COLOR } from '../domain/mbp.ts'
import { colorLabel, isFlashColor, swatchBackground } from '../domain/timeline.ts'

export const StickPreview = ({
  color,
  playing,
  className = '',
}: {
  color: string
  playing: boolean
  className?: string
}) => {
  const off = color === OFF_COLOR
  const flash = playing && isFlashColor(color)
  const rainbow = color === 'rai4'
  return (
    <div className={`relative overflow-hidden rounded-[14px] bg-[#0b0b0b] ${className}`}>
      <style>{`
        @keyframes mb-flash { 0%, 49% { opacity: 1 } 50%, 100% { opacity: 0.12 } }
        @keyframes mb-rainbow { from { filter: hue-rotate(0deg) } to { filter: hue-rotate(360deg) } }
      `}</style>
      {off ? (
        <span className="text-faint absolute inset-0 flex items-center justify-center text-[13px]">熄灯</span>
      ) : (
        <div
          className="absolute inset-0"
          style={{
            animation: flash
              ? 'mb-flash 0.25s steps(1) infinite'
              : rainbow && playing
                ? 'mb-rainbow 2s linear infinite'
                : undefined,
            background: rainbow ? '#ef4444' : swatchBackground(color),
          }}
        />
      )}
      {off ? null : (
        <span className="absolute bottom-2 left-3 rounded-full bg-black/55 px-2 py-0.5 text-[12px] text-white">
          {colorLabel(color)}
        </span>
      )}
    </div>
  )
}
