// One outline icon set, 1.5px strokes on a 24px grid, drawn at 16px by default.
import type { ReactNode, SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

const make = (paths: ReactNode) => {
  const Icon = ({ size = 16, ...props }: IconProps) => (
    <svg
      aria-hidden="true"
      fill="none"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.6}
      viewBox="0 0 24 24"
      width={size}
      {...props}
    >
      {paths}
    </svg>
  )
  return Icon
}

export const PlayIcon = make(<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none" />)
export const PauseIcon = make(
  <>
    <rect x="6" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none" />
    <rect x="14" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none" />
  </>
)
export const BackIcon = make(<path d="M15 5l-7 7 7 7" />)
export const ChevronRightIcon = make(<path d="M9 5l7 7-7 7" />)
export const PlusIcon = make(<path d="M12 5v14M5 12h14" />)
export const SearchIcon = make(
  <>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M20 20l-4.2-4.2" />
  </>
)
export const HeartIcon = make(
  <path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.3 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z" />
)
export const HeartFilledIcon = make(
  <path
    d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.3 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z"
    fill="currentColor"
  />
)
export const EditIcon = make(<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />)
export const CopyIcon = make(
  <>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" />
  </>
)
export const TrashIcon = make(<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />)
export const MoreIcon = make(
  <>
    <circle cx="5" cy="12" r="1.2" fill="currentColor" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    <circle cx="19" cy="12" r="1.2" fill="currentColor" />
  </>
)
export const UndoIcon = make(<path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" />)
export const RedoIcon = make(<path d="M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3" />)
export const MusicIcon = make(
  <>
    <path d="M9 18V5l11-2v13" />
    <circle cx="6.5" cy="18" r="2.5" />
    <circle cx="17.5" cy="16" r="2.5" />
  </>
)
export const ListIcon = make(<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />)
export const CodeIcon = make(<path d="M8 7l-5 5 5 5M16 7l5 5-5 5" />)
export const ZoomInIcon = make(
  <>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M20 20l-4.2-4.2M8.5 11h5M11 8.5v5" />
  </>
)
export const ZoomOutIcon = make(
  <>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M20 20l-4.2-4.2M8.5 11h5" />
  </>
)
export const UploadIcon = make(<path d="M12 15V4M7 9l5-5 5 5M4 15v4a1 1 0 001 1h14a1 1 0 001-1v-4" />)
export const KeyboardIcon = make(
  <>
    <rect x="2.5" y="6" width="19" height="12" rx="2" />
    <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" />
  </>
)
export const CheckIcon = make(<path d="M5 12.5l4.5 4.5L19 7.5" />)
export const QrCodeIcon = make(
  <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18v2M17 17h3v3h-3" />
)
export const CloseIcon = make(<path d="M6 6l12 12M18 6L6 18" />)
export const GlobeIcon = make(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z" />
  </>
)
export const LockIcon = make(
  <>
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 018 0v3" />
  </>
)
export const LogoutIcon = make(<path d="M14 4h4a2 2 0 012 2v12a2 2 0 01-2 2h-4M10 16l-4-4 4-4M6 12h10" />)
export const ExpandIcon = make(<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />)
export const ExternalIcon = make(<path d="M9 6h9v9M18 6L6 18" />)
export const BroadcastIcon = make(
  <>
    <circle cx="12" cy="12" r="1.8" />
    <path d="M8.5 8.5a5 5 0 000 7M15.5 8.5a5 5 0 010 7M5.6 5.6a9 9 0 000 12.8M18.4 5.6a9 9 0 010 12.8" />
  </>
)
export const SkipBackIcon = make(<path d="M6 5v14M19 5l-9 7 9 7z" />)
export const SettingsIcon = make(
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.5v3M12 18.5v3M4.2 6.2l2.1 2.1M17.7 15.7l2.1 2.1M2.5 12h3M18.5 12h3M4.2 17.8l2.1-2.1M17.7 8.3l2.1-2.1" />
  </>
)
export const LyricsIcon = make(<path d="M4 6h16M4 10h10M4 14h16M4 18h8" />)
export const PresetIcon = make(
  <>
    <rect x="3" y="9" width="4" height="6" rx="1" />
    <rect x="10" y="5" width="4" height="14" rx="1" />
    <rect x="17" y="8" width="4" height="8" rx="1" />
  </>
)
export const StarIcon = make(<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />)
export const CompassIcon = make(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M15.5 8.5l-2 5-5 2 2-5z" />
  </>
)
export const WaveIcon = make(<path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10M21 12h0" />)
export const MagnetIcon = make(<path d="M6 4v8a6 6 0 0012 0V4M6 8h4M14 8h4" />)
export const ScissorsIcon = make(
  <>
    <circle cx="6" cy="6" r="2.5" />
    <circle cx="6" cy="18" r="2.5" />
    <path d="M8 7.5L20 18M8 16.5L20 6" />
  </>
)
export const TextCueIcon = make(<path d="M5 5h14M12 5v14M9 19h6" />)
export const NoteIcon = make(<path d="M5 4h10l4 4v12H5zM15 4v4h4M8 12h8M8 16h5" />)
