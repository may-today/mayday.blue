// Shared controls. Primary is an inverted white pill; everything else is a
// #222 pill or plain text. The accent never fills a control.
import { useEffect, useRef } from 'react'
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  TextareaHTMLAttributes,
} from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  danger: 'bg-negative-bg text-negative hover:bg-[#3a2029]',
  ghost: 'text-muted hover:text-text hover:bg-active',
  primary: 'bg-text text-ground hover:bg-[#e6e6e6]',
  secondary: 'bg-active text-text hover:bg-raised',
}

export const Button = ({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: 'sm' | 'md'
}) => (
  <button
    // oxlint-disable-next-line react/button-has-type -- the default is set above.
    type={type}
    className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${size === 'sm' ? 'h-8 px-3 text-[13px]' : 'h-9 px-4 text-[14px]'} ${VARIANTS[variant]} ${className}`}
    {...props}
  />
)

export const IconButton = ({
  label,
  className = '',
  active = false,
  type = 'button',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string
  active?: boolean
  children: ReactNode
}) => (
  <button
    // oxlint-disable-next-line react/button-has-type -- the default is set above.
    type={type}
    aria-label={label}
    title={label}
    className={`inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${active ? 'bg-active text-text' : 'text-muted hover:bg-active hover:text-text'} ${className}`}
    {...props}
  >
    {children}
  </button>
)

export const Pill = ({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: 'neutral' | 'warning' | 'negative' | 'accent'
}) => {
  const tones = {
    accent: 'bg-accent-deep text-accent',
    negative: 'bg-negative-bg text-negative',
    neutral: 'bg-active text-muted',
    warning: 'bg-warning-bg text-warning',
  }
  return (
    <span
      className={`inline-flex h-5 flex-none items-center gap-1 rounded-full px-2 text-[12px] font-medium whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  )
}

// Text fields are 16px on phones: iOS Safari zooms the page into anything smaller.
export const TextInput = ({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) => (
  <input
    className={`bg-surface placeholder:text-faint focus:border-accent h-9 w-full rounded-[10px] border border-[#2e2e2e] px-3 text-[14px] outline-none max-md:text-[16px] ${className}`}
    {...props}
  />
)

export const TextArea = ({ className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea
    className={`bg-surface placeholder:text-faint focus:border-accent w-full rounded-[10px] border border-[#2e2e2e] px-3 py-2 text-[14px] leading-relaxed outline-none max-md:text-[16px] ${className}`}
    {...props}
  />
)

export const Field = ({
  label,
  hint,
  children,
}: {
  label: string
  hint?: ReactNode
  children: ReactNode
}) => (
  // oxlint-disable-next-line jsx-a11y/label-has-associated-control -- the control is a child.
  <label className="block">
    <span className="mb-2 flex items-baseline justify-between text-[14px] font-medium">
      {label}
      {hint ? <span className="text-faint text-[12px] font-normal">{hint}</span> : null}
    </span>
    {children}
  </label>
)

export interface SegmentOption<T extends string> {
  value: T
  label: ReactNode
}

/** A row of choices; the selected one is a #2a2a2a pill with white text. */
export const Segmented = <T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: readonly SegmentOption<T>[]
  onChange: (value: T) => void
  label: string
}) => (
  <div role="radiogroup" aria-label={label} className="bg-surface inline-flex h-8 items-center gap-0.5 rounded-full p-0.5">
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        role="radio"
        aria-checked={option.value === value}
        onClick={() => onChange(option.value)}
        className={`h-7 cursor-pointer rounded-full px-3 text-[13px] whitespace-nowrap transition-colors ${option.value === value ? 'bg-raised text-text' : 'text-muted hover:text-text'}`}
      >
        {option.label}
      </button>
    ))}
  </div>
)

export const Toggle = ({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors ${checked ? 'bg-text' : 'bg-raised'}`}
  >
    <span
      className={`absolute top-0.5 left-0 size-4 rounded-full transition-transform ${checked ? 'bg-ground translate-x-[18px]' : 'bg-muted translate-x-0.5'}`}
    />
  </button>
)

export const Kbd = ({ children }: { children: ReactNode }) => (
  <kbd className="bg-active text-muted inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] px-1 font-sans text-[11px]">
    {children}
  </kbd>
)

/** A modal built on <dialog>, so focus trapping and Escape come from the browser. */
export const Dialog = ({
  open,
  onClose,
  title,
  children,
  width = 440,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  width?: number
}) => {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) {
      return
    }
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) {
          onClose()
        }
      }}
      style={{ width }}
      className="bg-surface text-text m-auto max-w-[calc(100vw-32px)] rounded-[20px] p-0 shadow-[0_24px_64px_rgba(0,0,0,0.6)] backdrop:bg-black/70"
    >
      {open ? (
        <div className="p-6">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-[16px] font-semibold">{title}</h2>
            <IconButton label="关闭" onClick={onClose}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </IconButton>
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  )
}

/** One-line message for an empty or failed block, inside the block's frame. */
export const EmptyBlock = ({ children, action }: { children: ReactNode; action?: ReactNode }) => (
  <div className="text-muted flex min-h-[120px] flex-col items-center justify-center gap-3 rounded-[14px] border border-dashed border-[#2e2e2e] px-6 py-8 text-center text-[14px]">
    <p>{children}</p>
    {action}
  </div>
)
