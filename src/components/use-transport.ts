// A play clock for previewing presets. Against wall time by default, or
// following a loaded <audio> element so lights stay on the music. `time` is
// published about ten times a second for React; `timeRef` and `subscribe`
// give the exact time every frame to things like a playhead.
import { useCallback, useEffect, useRef, useState } from 'react'

import { TIME_STEP_MS } from '../domain/mbp.ts'

type Listener = (time: number) => void

export interface Transport {
  time: number
  playing: boolean
  timeRef: { readonly current: number }
  play: () => void
  pause: () => void
  toggle: () => void
  seek: (time: number) => void
  nudge: (delta: number) => void
  /** Calls `listener` on every animation frame while playing, and on seeks. */
  subscribe: (listener: Listener) => () => void
}

/** React state updates while playing: often enough for text, cheap for big trees. */
const PUBLISH_MS = 100

export const useTransport = (
  durationMs: number,
  audio?: HTMLAudioElement | null
): Transport => {
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const timeRef = useRef(0)
  const anchorRef = useRef({ from: 0, startedAt: 0 })
  const listenersRef = useRef(new Set<Listener>())
  const lastPublishRef = useRef(0)
  const durationRef = useRef(durationMs)
  durationRef.current = durationMs

  const emit = useCallback((next: number, publish: boolean) => {
    timeRef.current = next
    for (const listener of listenersRef.current) {
      listener(next)
    }
    if (publish) {
      lastPublishRef.current = performance.now()
      setTime(Math.floor(next / TIME_STEP_MS) * TIME_STEP_MS)
    }
  }, [])

  const clamp = (value: number): number => Math.min(Math.max(value, 0), durationRef.current)

  useEffect(() => {
    if (!playing) {
      return
    }
    let frame = 0
    const tick = () => {
      const now = audio
        ? audio.currentTime * 1000
        : anchorRef.current.from + performance.now() - anchorRef.current.startedAt
      if (now >= durationRef.current || (audio?.ended ?? false)) {
        audio?.pause()
        emit(clamp(now), true)
        setPlaying(false)
        return
      }
      emit(now, performance.now() - lastPublishRef.current >= PUBLISH_MS)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, audio, emit])

  const seek = useCallback(
    (target: number) => {
      const next = clamp(target)
      anchorRef.current = { from: next, startedAt: performance.now() }
      if (audio) {
        audio.currentTime = next / 1000
      }
      emit(next, true)
    },
    [audio, emit]
  )

  const play = useCallback(() => {
    const from = timeRef.current >= durationRef.current ? 0 : timeRef.current
    anchorRef.current = { from, startedAt: performance.now() }
    if (audio) {
      audio.currentTime = from / 1000
      audio.play().catch(() => setPlaying(false))
    }
    emit(from, true)
    setPlaying(true)
  }, [audio, emit])

  const pause = useCallback(() => {
    audio?.pause()
    const now = audio
      ? audio.currentTime * 1000
      : anchorRef.current.from + performance.now() - anchorRef.current.startedAt
    setPlaying(false)
    emit(clamp(playing ? now : timeRef.current), true)
  }, [audio, emit, playing])

  // Switching the audio source keeps the position.
  useEffect(() => {
    if (audio) {
      audio.currentTime = timeRef.current / 1000
    }
    setPlaying(false)
  }, [audio])

  return {
    nudge: (delta: number) => seek(timeRef.current + delta),
    pause,
    play,
    playing,
    seek,
    subscribe: useCallback((listener: Listener) => {
      listenersRef.current.add(listener)
      return () => {
        listenersRef.current.delete(listener)
      }
    }, []),
    time,
    timeRef,
    toggle: () => (playing ? pause() : play()),
  }
}
