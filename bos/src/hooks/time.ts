// origin: siso build. Waiting and telling the time, in one place: every wait here is dropped when the part leaves the page.
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFollowing } from './page.ts'

/** One wait at a time: starting another drops the one before. */
export function useTimer() {
  const id = useRef(0)
  const timer = useMemo(() => {
    const stop = () => window.clearTimeout(id.current)
    return { stop, start: (then: () => void, ms: number) => { stop(); id.current = window.setTimeout(then, ms) } }
  }, [])
  useEffect(() => timer.stop, [timer])
  return timer
}
/** Runs once the page has been drawn. Asking again drops the one before. */
export function useNextFrame(): (then: () => void) => void {
  const id = useRef(0)
  useEffect(() => () => cancelAnimationFrame(id.current), [])
  return useCallback((then: () => void) => { cancelAnimationFrame(id.current); id.current = requestAnimationFrame(then) }, [])
}
/** A value shown for a moment and then gone: "Copied", a row that lights up. Setting `rest` ends it at once. */
export function useBrief<T extends string | number | boolean | null>(rest: T, ms: number): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(rest), timer = useTimer()
  return [value, useCallback((next: T) => { setValue(next); if (next === rest) timer.stop(); else timer.start(() => setValue(rest), ms) }, [rest, ms, timer])]
}
/** Runs `then` once `on` has stood for `ms`. Another `on` starts the wait again; null or false stops it. */
export function useAfter(on: unknown, ms: number, then: () => void) {
  const run = useRef(then), wait = useRef(ms)
  run.current = then; wait.current = ms
  useEffect(() => {
    if (!on) return
    const id = window.setTimeout(() => run.current(), Math.max(0, wait.current))
    return () => window.clearTimeout(id)
  }, [on])
}
/** The time, kept up to date every `every` ms while `on`. It turns when a clock on the wall does. */
/** Another clock for all that stands under it: a page shown as it was reads the hour it shows. */
export interface Clock { now(): number; hear(run: () => void): () => void }
export const ClockContext = createContext<Clock | null>(null)
export function useNow(every: number, on = true): number {
  const clock = use(ClockContext), [now, setNow] = useState(() => clock?.now() ?? Date.now())
  useEffect(() => {
    if (clock) { const read = () => setNow(Math.floor(clock.now() / every) * every); read(); return clock.hear(read) }
    if (!on) return
    let id = 0
    const next = () => { id = window.setTimeout(() => { setNow(Date.now()); next() }, every - (Date.now() % every)) }
    setNow(Date.now()); next()
    return () => window.clearTimeout(id)
  }, [every, on, clock])
  return now
}
/** Seconds counted down to nothing, and a way to start them again. They also start again when `key` changes. */
export function useCountdown(from: number, running = true, key: unknown = from): [number, (seconds: number) => void] {
  const [left, setLeft] = useFollowing(Math.max(0, from), key), on = running && left > 0
  useEffect(() => {
    if (!on) return
    const id = window.setInterval(() => setLeft((now) => Math.max(0, now - 1)), 1000)
    return () => window.clearInterval(id)
  }, [on, setLeft])
  return [left, setLeft]
}
/** Asks once the person has stopped typing, and only the newest answer counts. `null` asks nothing. */
export function useAnswer<Q, A>(question: Q | null, ask: ((question: Q) => Promise<A>) | undefined, ms: number): { state: 'idle' | 'asking' | 'failed' } | { state: 'done'; answer: A } {
  const [said, setSaid] = useState<{ to: Q; answer?: A; failed?: true } | null>(null)
  useEffect(() => {
    if (question === null || !ask) return
    let alive = true
    const id = window.setTimeout(() => ask(question).then((answer) => { if (alive) setSaid({ to: question, answer }) }, () => { if (alive) setSaid({ to: question, failed: true }) }), ms)
    return () => { alive = false; window.clearTimeout(id) }
  }, [question, ask, ms])
  if (question === null || !ask) return { state: 'idle' }
  if (!said || !Object.is(said.to, question)) return { state: 'asking' }
  return said.failed ? { state: 'failed' } : { state: 'done', answer: said.answer as A }
}
