// origin: siso build. What the numbers listen to: the store, the minute, the eye that reaches a card.
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import type { Goal, Question } from '../base/model.ts'
import { answerTo, tagOf, type Answer } from './facts.ts'
import { toWin, win } from './goals.ts'
import { firstBoard } from './start.ts'

const MINUTE = 60_000
/** The answer as it stands now. Drawn anew only when something it is made of has changed, or the minute that it counts by. */
export function useAnswer(ask: Question, on = true): Answer | null | undefined {
  const box = useBox(), now = useNow(MINUTE, on)
  useSyncExternalStore(box.subscribe, () => (on ? tagOf(box, ask, now) : ''))
  return on ? answerTo(box, ask, now) : undefined
}
/** True once it has come near the screen, and from then on. */
export function useSeen(near = '160px'): [RefObject<HTMLDivElement | null>, boolean] {
  const at = useRef<HTMLDivElement>(null), [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    if (seen || !at.current) return
    const watch = new IntersectionObserver(([one]) => { if (one?.isIntersecting) { setSeen(true); watch.disconnect() } }, { rootMargin: near })
    watch.observe(at.current); return () => { watch.disconnect() }
  }, [seen, near])
  return [at, seen]
}
/** How large the room is that a drawing may fill. */
export function useRoom(): [RefObject<HTMLDivElement | null>, { width: number; height: number }] {
  const at = useRef<HTMLDivElement>(null), [room, setRoom] = useState({ width: 0, height: 0 })
  useEffect(() => {
    if (!at.current) return
    const watch = new ResizeObserver(([one]) => { const { width, height } = one!.contentRect; setRoom((was) => (Math.abs(was.width - width) < 1 && Math.abs(was.height - height) < 1 ? was : { width, height })) })
    watch.observe(at.current); return () => { watch.disconnect() }
  }, [])
  return [at, room]
}
const SEEN = 'ws-num-won', WEEK = 7 * 86_400_000
/** The goal that was reached since this person last looked, and the word that they have seen it. Whoever is here when it happens writes it down. */
export function useNews(): [Goal | undefined, () => void] {
  const box = useBox(), goals = useAll('goal'), now = useNow(MINUTE), [seen, setSeen] = useState(() => Math.max(Number(localStorage.getItem(`${SEEN} ${box.me}`)) || 0, Date.now() - WEEK)), rows = useAll('row'), bills = useAll('bill'), rounds = useAll('round'), shifts = useAll('shift'), turns = useAll('turn')
  useEffect(() => { const wins = toWin(box, now); for (const { goal, standing } of wins) win(box, goal, standing) }, [box, goals, rows, bills, rounds, shifts, turns, now])
  return [goals.filter((one) => one.won && one.won.at > seen).sort((a, z) => z.won!.at - a.won!.at)[0], () => { const at = Date.now(); localStorage.setItem(`${SEEN} ${box.me}`, String(at)); setSeen(at) }]
}
/** The first board makes itself when there is none. */
export function useFirst(name: string, on: boolean): void { const box = useBox(); useEffect(() => { if (on) firstBoard(box, name) }, [box, name, on]) }

/** What hangs on a wall does not go to sleep. */
export function useAwake(): void {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined, gone = false
    const ask = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((one) => { if (gone) void one.release(); else lock = one }, () => undefined) }
    ask(); document.addEventListener('visibilitychange', ask); return () => { gone = true; document.removeEventListener('visibilitychange', ask); void lock?.release() }
  }, [])
}
/** A board on the wall: dark by the clock of the house, awake, and on to the next screen by itself. */
export function useWall(many: number, every: number, zone: string): { at: number; go: (by: number) => void; still: boolean; hold: () => void; now: number } {
  const [at, setAt] = useState(0), [still, setStill] = useState(false), now = useNow(30_000), hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', timeZone: zone }).format(now)), dark = hour < 7 || hour >= 19
  useEffect(() => { const root = document.documentElement, was = root.dataset.mode; root.dataset.mode = dark ? 'dark' : 'light'; return () => { if (was === undefined) delete root.dataset.mode; else root.dataset.mode = was } }, [dark])
  useEffect(() => { if (still || many < 2) return; const timer = setTimeout(() => { setAt((one) => (one + 1) % many) }, every); return () => { clearTimeout(timer) } }, [at, still, many, every])
  useAwake()
  return { at: Math.min(at, Math.max(0, many - 1)), go: (by) => { setAt((one) => (one + by + many) % Math.max(1, many)) }, still, hold: () => { setStill(!still) }, now }
}
/** What is at the wall's size. */
export function useScreen(): { width: number; height: number } {
  const read = () => ({ width: innerWidth, height: innerHeight }), [is, set] = useState(read)
  useEffect(() => { const on = () => { set(read()) }; window.addEventListener('resize', on); return () => { window.removeEventListener('resize', on) } }, [])
  return is
}
