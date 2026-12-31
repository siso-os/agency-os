// origin: siso build. What the bar does by itself: it runs back from now when it opens, shakes when somebody tries to change the past,
// and colours the frame by the hour.
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Then } from './then.ts'

const LASTS = 1_500
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
/** Runs the clock from one hour to another, fast at first, unless somebody takes it. */
export function useRewind(then: Then, until: number, show: (clock: number) => void) {
  const run = useRef(show); run.current = show
  useEffect(() => {
    if (!then.runs) return
    then.runs = false
    const from = then.at, began = performance.now(), length = still() ? 0 : LASTS
    let frame = 0
    const stop = () => { cancelAnimationFrame(frame); removeEventListener('pointerdown', stop); removeEventListener('keydown', stop) }
    const step = (now: number) => { const part = length ? Math.min(1, (now - began) / length) : 1; run.current(from + (until - from) * (1 - (1 - part) ** 3)); if (part < 1) frame = requestAnimationFrame(step); else stop() }
    // The page first stands as it is now: what goes is seen going.
    frame = requestAnimationFrame(step); addEventListener('pointerdown', stop); addEventListener('keydown', stop)
    return stop
  }, [then, until])
}
/** True for a moment after somebody tried to change something here. */
export function useTried(then: Then): boolean {
  const [tried, setTried] = useState(false)
  useEffect(() => {
    let wait: ReturnType<typeof setTimeout> | undefined
    then.tried = () => { clearTimeout(wait); setTried(true); wait = setTimeout(() => setTried(false), 2_600) }
    return () => { then.tried = () => {}; clearTimeout(wait) }
  }, [then])
  return tried
}
/** The frame round the page is the sky of that hour for as long as the bar is there. */
export function useFrame(bar: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const frame = bar.current?.closest<HTMLElement>('.bos-notch')
    if (!frame) return
    frame.dataset.then = ''
    return () => { delete frame.dataset.then; for (const one of ['--night', '--glow']) frame.style.removeProperty(one) }
  }, [bar])
}
