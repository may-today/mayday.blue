// 舞台模式: a full-screen teleprompter for a big screen or projector. Step -1
// is the title cover; every other step is one non-empty lyric line.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { getLineText, formatSongLength } from '../domain/song.ts'
import type { LyricLine, Song, ToneIndex } from '../domain/song.ts'
import { CloseIcon, PauseIcon, PlayIcon } from './icons.tsx'
import { Kbd } from './ui.tsx'

const COVER = -1
const HINT_IDLE_MS = 3000
const MS_PER_SECOND = 1000
/** When the song length is unknown, the last line is shown this long. */
const TAIL_SECONDS = 5

const NEXT_KEYS = new Set(['ArrowRight', ' ', 'PageDown', 'ArrowDown'])
const PREV_KEYS = new Set(['ArrowLeft', 'PageUp', 'ArrowUp'])

export const StageMode = ({
  song,
  tone,
  onClose,
}: {
  song: Song
  tone: ToneIndex
  onClose: () => void
}) => {
  const rootRef = useRef<HTMLDivElement>(null)
  const lines = useMemo<LyricLine[]>(() => song.detail.filter((line) => line.text.trim()), [song.detail])
  const [step, setStep] = useState(COVER)
  const [playing, setPlaying] = useState(false)
  const [clock, setClock] = useState(0)
  const [hintVisible, setHintVisible] = useState(true)
  /** Wall-clock anchor for auto-play: song time `at` was reached at `wall`. */
  const anchor = useRef({ at: 0, wall: 0 })

  const lastLine = lines.at(-1)
  const songEnd = song.meta.length ?? (lastLine ? lastLine.time + TAIL_SECONDS : 0)
  const timeOf = useCallback((index: number) => (index === COVER ? 0 : (lines[index]?.time ?? 0)), [lines])

  const goTo = useCallback(
    (index: number) => {
      const next = Math.min(lines.length - 1, Math.max(COVER, index))
      setStep(next)
      anchor.current = { at: timeOf(next), wall: performance.now() }
      setClock(timeOf(next))
    },
    [lines.length, timeOf]
  )

  const togglePlay = useCallback(() => {
    setPlaying((value) => {
      if (!value) {
        anchor.current = { at: timeOf(step), wall: performance.now() }
      }
      return !value
    })
  }, [step, timeOf])

  // Auto-play follows the lyric timestamps from the anchor.
  useEffect(() => {
    if (!playing) {
      return
    }
    let frame = 0
    const tick = () => {
      const now = anchor.current.at + (performance.now() - anchor.current.wall) / MS_PER_SECOND
      setClock(Math.min(now, songEnd))
      let index = COVER
      for (const [at, line] of lines.entries()) {
        if (line.time <= now) {
          index = at
        } else {
          break
        }
      }
      setStep((current) => (index > current ? index : current))
      if (now >= songEnd) {
        setPlaying(false)
        return
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [lines, playing, songEnd])

  // Fullscreen when the browser allows it; the fixed overlay works without.
  const enteredFullscreen = useRef(false)
  useEffect(() => {
    const root = rootRef.current
    root?.focus()
    if (root?.requestFullscreen && !document.fullscreenElement) {
      root
        .requestFullscreen()
        .then(() => {
          enteredFullscreen.current = true
        })
        .catch(() => undefined)
    }
    const onFullscreenChange = () => {
      // Esc in fullscreen is taken by the browser; leaving fullscreen closes the stage.
      if (!document.fullscreenElement && enteredFullscreen.current) {
        enteredFullscreen.current = false
        onClose()
      }
    }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      document.body.style.overflow = overflow
      if (document.fullscreenElement) {
        enteredFullscreen.current = false
        void document.exitFullscreen().catch(() => undefined)
      }
    }
  }, [onClose])

  // Captured on window so the page underneath never sees these keys.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return
      }
      event.stopPropagation()
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      } else if (NEXT_KEYS.has(event.key)) {
        event.preventDefault()
        goTo(step + 1)
      } else if (PREV_KEYS.has(event.key)) {
        event.preventDefault()
        goTo(step - 1)
      } else if (event.key === 'Home') {
        event.preventDefault()
        goTo(COVER)
      } else if (event.key === 'End') {
        event.preventDefault()
        goTo(lines.length - 1)
      } else if (event.key === 'a' || event.key === 'A') {
        event.preventDefault()
        togglePlay()
      }
    }
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  }, [goTo, lines.length, onClose, step, togglePlay])

  // The hint and cursor go away after a few seconds without the mouse or a touch.
  useEffect(() => {
    let timer = setTimeout(() => setHintVisible(false), HINT_IDLE_MS)
    const onMove = () => {
      setHintVisible(true)
      clearTimeout(timer)
      timer = setTimeout(() => setHintVisible(false), HINT_IDLE_MS)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerdown', onMove)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onMove)
    }
  }, [])

  const current = step === COVER ? null : lines[step]
  const next = lines[step + 1]
  const toned = (line: LyricLine): string | null => {
    if (tone === 0) {
      return null
    }
    const text = getLineText(line, tone)
    return text === line.text ? null : text
  }
  const progress = songEnd > 0 ? Math.min(1, clock / songEnd) : 0
  const meta = [song.meta.album, song.meta.year].filter(Boolean).join(' · ')

  return createPortal(
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- keys are handled on window above.
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`舞台模式：${song.title}`}
      tabIndex={-1}
      onClick={(event) => goTo(event.clientX < window.innerWidth / 2 ? step - 1 : step + 1)}
      className={`bg-ground text-text fixed inset-0 z-50 flex flex-col overflow-hidden outline-none select-none ${hintVisible ? '' : 'cursor-none'}`}
    >
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-[6vw] text-center">
        {current ? (
          <>
            <p className="text-[clamp(36px,7vw,120px)] leading-[1.25] font-semibold tracking-tight break-words" aria-live="polite">
              {current.text}
            </p>
            {toned(current) ? (
              <p className="text-muted mt-[1.5vh] text-[clamp(22px,2.6vw,44px)] leading-snug">{toned(current)}</p>
            ) : null}
            <p className="text-faint mt-[6vh] min-h-[1.4em] text-[clamp(24px,3vw,52px)] leading-snug">
              {next?.text ?? ''}
            </p>
          </>
        ) : (
          <>
            <h2 className="font-display text-[clamp(48px,11vw,200px)] leading-[1.1] break-words">{song.title}</h2>
            {meta ? <p className="font-display text-muted mt-[3vh] text-[clamp(20px,2vw,36px)]">{meta}</p> : null}
            {lines.length === 0 ? <p className="text-faint mt-[6vh] text-[clamp(18px,1.6vw,28px)]">这首歌没有歌词</p> : null}
          </>
        )}
      </div>

      <div className="h-[3px] w-full bg-[#141414]">
        <div className="bg-accent h-full" style={{ width: `${progress * 100}%` }} />
      </div>

      <div
        className={`text-faint absolute inset-x-0 bottom-0 flex items-center gap-5 px-8 pb-6 text-[13px] whitespace-nowrap max-md:gap-3 max-md:px-5 transition-opacity duration-500 ${hintVisible ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      >
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            togglePlay()
          }}
          className="bg-active hover:bg-raised text-text flex h-9 cursor-pointer items-center gap-2 rounded-full px-4 text-[14px]"
        >
          {playing ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
          {playing ? '暂停' : '自动播放'}
        </button>
        <span className="num font-mono text-muted">
          {formatSongLength(clock)} / {formatSongLength(songEnd)}
        </span>
        <span className="num text-faint max-md:hidden">
          {step === COVER ? '封面' : `${step + 1} / ${lines.length}`}
        </span>
        <span className="ml-auto hidden max-md:inline">点左右切换</span>
        <span className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 max-md:hidden">
          <span className="flex items-center gap-1.5">
            <Kbd>←</Kbd>
            <Kbd>→</Kbd> 上一句 / 下一句
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>A</Kbd> 自动播放
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>Home</Kbd> 封面
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>Esc</Kbd> 退出
          </span>
        </span>
      </div>

      <button
        type="button"
        aria-label="退出舞台模式"
        title="退出舞台模式"
        onClick={(event) => {
          event.stopPropagation()
          onClose()
        }}
        className={`text-muted hover:text-text hover:bg-active absolute top-6 right-6 flex size-10 max-md:top-4 max-md:right-4 cursor-pointer items-center justify-center rounded-full transition-opacity duration-500 ${hintVisible ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      >
        <CloseIcon size={20} />
      </button>
    </div>,
    document.body
  )
}
