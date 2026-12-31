// origin: siso build. One clock for everything that moves on a page of studio: every film on it follows the clock, so two versions play in step.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { stepClock, type Span } from './changes.ts'

export interface Clock { at: number; playing: boolean; only: boolean; seek: (at: number) => void; toggle: () => void; play: (only?: boolean) => void; stop: () => void }
export function useClock(duration: number, spans?: readonly Span[]): Clock {
  const [at, setAt] = useState(0), [playing, setPlaying] = useState(false), [only, setOnly] = useState(false), now = useRef(0), long = useRef({ duration, spans, only })
  useEffect(() => { long.current = { duration, spans, only } })
  useEffect(() => {
    if (!playing) return
    let frame = 0, last = performance.now()
    const run = (time: number) => {
      const by = Math.min(0.1, (time - last) / 1000); last = time
      const step = stepClock(now.current, by, long.current.duration, long.current.only ? long.current.spans : undefined)
      now.current = step.at; setAt(step.at)
      if (step.over) { setPlaying(false); setOnly(false) } else frame = requestAnimationFrame(run)
    }
    frame = requestAnimationFrame(run)
    return () => cancelAnimationFrame(frame)
  }, [playing])
  const seek = useCallback((to: number) => { now.current = Math.max(0, Math.min(long.current.duration, to)); setAt(now.current) }, [])
  const play = useCallback((some = false) => { if (some) seek(long.current.spans?.[0]?.[0] ?? 0); else if (now.current >= long.current.duration - 0.05) seek(0); setOnly(some); setPlaying(true) }, [seek])
  const stop = useCallback(() => setPlaying(false), [])
  return { at, playing, only, seek, play, stop, toggle: () => (playing ? stop() : play(only && now.current > 0 ? only : false)) }
}

/** A film goes where the clock is: it runs by itself while the clock runs and is put right only when it has drifted. */
export function useFollow(film: RefObject<HTMLVideoElement | null>, at: number, playing: boolean, src: string | null | undefined) {
  useEffect(() => {
    const one = film.current
    if (!one || !src) return
    if (playing && one.paused) void one.play().catch(() => {}); else if (!playing && !one.paused) one.pause()
    const off = Math.abs(one.currentTime - at)
    if (!one.seeking && off > (playing ? 0.25 : 0.03)) one.currentTime = at
  }, [film, at, playing, src])
}
/** Space, and the arrows a second at a time, for a page that is about one film. */
export function useFilmKeys(clock: Clock, on: boolean) {
  const held = useRef(clock)
  useEffect(() => { held.current = clock })
  useEffect(() => {
    if (!on) return
    const key = (event: KeyboardEvent) => {
      const at = event.target as HTMLElement | null
      if (event.metaKey || event.ctrlKey || event.altKey || at?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"], [role="radio"], [role="tab"]') || (event.key === ' ' && at?.closest('button, a'))) return
      if (event.key === ' ') held.current.toggle()
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { held.current.stop(); held.current.seek(held.current.at + (event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 1 / 24 : 1)) }
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [on])
}
/** How wide something stands, now and after every change. */
export function useWide<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const at = useRef<T>(null), [wide, setWide] = useState(0)
  useEffect(() => {
    const one = at.current
    if (!one) return
    const look = () => setWide(Math.floor(one.clientWidth)), eye = new ResizeObserver(look)
    look(); eye.observe(one)
    return () => eye.disconnect()
  }, [])
  return [at, wide]
}
