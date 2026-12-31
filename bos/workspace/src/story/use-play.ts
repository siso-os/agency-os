// origin: siso build. Runs a film: the hour is written straight to the page sixty times a second, and the page is told only when
// something new has happened.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Box } from '../base/box.ts'
import type { Kind } from '../base/model.ts'
import type { Film } from './film.ts'

const KINDS: Kind[] = ['person', 'deed', 'message', 'turn', 'bill', 'shift', 'round', 'job', 'doc', 'board', 'leave', 'week', 'ran', 'day', 'row', 'file']
/** Turns new when anything the film is made of does. */
export function useKept(box: Box): unknown {
  const kept = useRef<unknown[]>([])
  return useSyncExternalStore(box.subscribe, () => { const now = KINDS.map((one) => box.all(one)); if (now.some((one, n) => one !== kept.current[n])) kept.current = now; return kept.current })
}

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
/** `times` are the hours of what happened, in order; `passed` is how many of them are behind us. */
export function usePlay(film: Film, times: number[], draw: (clock: number) => void, start = film.from) {
  const second = useRef(0), [playing, setPlaying] = useState(false), [passed, setPassed] = useState(0), [over, setOver] = useState(false), drawn = useRef(draw)
  drawn.current = draw
  const show = useCallback((at: number) => { second.current = Math.min(film.length, Math.max(0, at)); const clock = film.clockAt(second.current); drawn.current(clock); let n = 0; while (n < times.length && times[n]! <= clock) n++; setPassed(n); setOver(second.current >= film.length - .05) }, [film, times])
  // More has happened, or it is another day: the hour stays, and who stood at the end stays at the end.
  const clockNow = useRef(start), ended = useRef(false)
  useLayoutEffect(() => { show(ended.current ? film.length : film.secondOf(clockNow.current)); return () => { clockNow.current = film.clockAt(second.current); ended.current = second.current >= film.length - .05 } }, [film, show])
  useEffect(() => {
    if (!playing) return
    let last = performance.now(), frame = 0
    const run = (now: number) => {
      const next = second.current + Math.min(.1, (now - last) / 1000); last = now
      if (next >= film.length) { show(film.length); setPlaying(false); return }
      // Without movement the hour steps from one thing to the next.
      if (still()) { const at = film.clockAt(next), before = times.findLast((one) => one <= at); second.current = next; if (before !== undefined) drawn.current(before); let n = 0; while (n < times.length && times[n]! <= at) n++; setPassed(n) } else show(next)
      frame = requestAnimationFrame(run)
    }
    frame = requestAnimationFrame(run)
    return () => cancelAnimationFrame(frame)
  }, [playing, film, times, show])
  /** From the beginning when it stands at the end. */
  const play = useCallback(() => { if (second.current >= film.length - .05) show(0); setPlaying(true) }, [film, show])
  return { playing, passed, over, play, pause: useCallback(() => setPlaying(false), []), seek: useCallback((clock: number) => { setPlaying(false); show(film.secondOf(clock)) }, [film, show]), show }
}
/** Begins by itself once the page stands, again for every other day. */
export function useOpening(key: string, begin: () => void, ready: boolean) {
  const run = useRef(begin); run.current = begin
  useEffect(() => { if (!ready) return; const wait = setTimeout(() => run.current(), 350); return () => clearTimeout(wait) }, [key, ready])
}
/** The space bar plays and stops, the arrows step. */
export function useKeysOf(does: Record<string, () => void>) {
  const run = useRef(does); run.current = does
  useEffect(() => {
    const press = (event: KeyboardEvent) => { if (event.ctrlKey || event.metaKey || event.altKey || (event.target as HTMLElement).closest?.('input, textarea, select, [contenteditable=true], [role=dialog], [role=menu]')) return; const act = run.current[event.key]; if (act && !(event.key === ' ' && (event.target as HTMLElement).closest?.('button, a'))) { event.preventDefault(); act() } }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [])
}
