// origin: siso build. Made-up finished work, for the bank's demos, a showroom and a demo business's history. Never a real person's.
import { addDays, type WorkEvent } from './engine.ts'

/** Ten weeks of made-up work: some people do more, nobody works every day, and the same seed gives the same work. */
export function madeUpWork(who: readonly string[], today = '2026-12-23', weeks = 10): WorkEvent[] {
  let s = 20261223
  const next = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  const events: WorkEvent[] = []
  who.forEach((id, p) => {
    const keen = .92 - (p % 8) * .085
    for (let back = weeks * 7; back >= 0; back--) {
      const day = addDays(today, -back), working = ![0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())
      if (!working || next() > keen) continue
      const much = 1 + Math.floor(next() * (5 - (p % 8) * .4))
      for (let i = 0; i < much; i++) events.push({ id: `${id}:${day}:${i}`, who: id, at: `${day}T0${1 + i}:${10 + Math.floor(next() * 49)}:00Z`, rule: next() > .55 ? 'finish' : next() > .35 ? 'forward' : next() > .4 ? 'decide' : next() > .35 ? 'add' : 'thanks' })
    }
  })
  return events
}
