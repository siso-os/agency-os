// origin: siso build. Good lines: short texts with places to fill in, for one account or for all, for one moment of a talk. How well each does is counted from
// the talks themselves: it was sent, they answered within a day, they bought within a week. Two versions take turns until one is better. No page here.
import type { LineSituation, Saying, Thread, Turn } from '../base/model.ts'
import { DAY } from '../base/clock.ts'
import type { Has } from './shifts.ts'

export const SITUATIONS: LineSituation[] = ['greeting', 'delay', 'price', 'booking', 'follow', 'closing', 'other']
/** Fewer than this of each, and nobody can say which is better. */
export const ENOUGH = 20
export interface Did { used: number; answered: number; sold: number }
const zero = (): Did => ({ used: 0, answered: 0, sold: 0 })
/** What came of every line. One talk that got the same line twice counts what followed once for each time it was sent, up to the next. */
export function didOf(box: Pick<Has, 'all'>): Map<string, Did> {
  const out = new Map<string, Did>(), talks = new Map<string, Turn[]>(), sales = new Map<string, number[]>()
  for (const one of box.all('turn')) { const all = talks.get(one.thread); if (all) all.push(one); else talks.set(one.thread, [one]) }
  for (const one of box.all('order')) if (one.thread && one.state !== 'draft' && one.state !== 'cancelled') { const all = sales.get(one.thread); if (all) all.push(one.at); else sales.set(one.thread, [one.at]) }
  for (const [thread, all] of talks) {
    all.sort((a, z) => a.at - z.at)
    all.forEach((one, n) => {
      if (!one.saying || one.way !== 'out' || one.state === 'failed') return
      let did = out.get(one.saying); if (!did) out.set(one.saying, did = zero())
      const until = all.slice(n + 1).find((each) => each.saying && each.way === 'out')?.at ?? Infinity; did.used++
      if (all.some((each) => each.way === 'in' && each.at > one.at && each.at < Math.min(until, one.at + DAY))) did.answered++
      if (sales.get(thread)?.some((at) => at > one.at && at < Math.min(until, one.at + 7 * DAY))) did.sold++
    })
  }
  return out
}
export const pairOf = (all: Saying[], one: Saying) => all.find((each) => each.id !== one.id && (each.id === one.pair || each.pair === one.id))
export type Better = { is: 'early'; left: number } | { is: 'same' } | { is: 'one'; id: string }
/** Which of two gets more answers. Not before both were used often enough, and not for a difference that chance makes too (twice the spread). */
export function betterOf(a: { id: string; did: Did }, z: { id: string; did: Did }): Better {
  const few = Math.min(a.did.used, z.did.used); if (few < ENOUGH) return { is: 'early', left: ENOUGH - few }
  const p = a.did.answered / a.did.used, q = z.did.answered / z.did.used, all = (a.did.answered + z.did.answered) / (a.did.used + z.did.used), spread = Math.sqrt(all * (1 - all) * (1 / a.did.used + 1 / z.did.used))
  return Math.abs(p - q) <= 2 * spread ? { is: 'same' } : { is: 'one', id: p > q ? a.id : z.id }
}
/** The lines for this talk: for its account or for all of them, mine and the team's. Of two versions the one that was used less, until one is better. */
export function linesFor(all: Saying[], thread: Pick<Thread, 'desk'>, me: string, did: Map<string, Did>): Saying[] {
  const mine = all.filter((one) => !one.ready && (!one.desk || one.desk === thread.desk) && (one.scope !== 'mine' || one.by === me)), of = (one: Saying) => ({ id: one.id, did: did.get(one.id) ?? zero() })
  return mine.filter((one) => { const other = pairOf(mine, one); if (!other) return true; const best = betterOf(of(one), of(other)); if (best.is === 'one') return best.id === one.id; const a = of(one).did.used, z = of(other).did.used; return a < z || (a === z && one.id < other.id) }).sort((a, z) => Number(z.desk === thread.desk && !!z.desk) - Number(a.desk === thread.desk && !!a.desk) || of(z).did.used - of(a).did.used)
}
const HOLE = /\{(item|món|day|ngày)\}/i
/** The first place nobody has filled in yet, from its bracket to its bracket. */
export const holeIn = (words: string, from = 0): [number, number] | undefined => { const met = HOLE.exec(words.slice(from)); return met ? [from + met.index, from + met.index + met[0].length] : undefined }
/** What can be known is put in: the thing they last had here. A day is for whoever promises it. */
export const withItem = (words: string, item: string | undefined) => (item ? words.replace(/\{(item|món)\}/gi, item) : words)
