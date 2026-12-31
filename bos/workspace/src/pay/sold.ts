// origin: siso build. What somebody sold on a day, worked out in one place. The page of a week's pay and the day report both read it from here, so the two can
// never say another sum for the same person and the same day. Without tax, in the money of the house, and what came back is taken off on the day it came. Pure.
import type { Box } from '../base/box.ts'
import type { Kind } from '../base/model.ts'
import { earnedOf, type Fact } from '../profit/earned.ts'
import { sharesOf, type Part } from './run.ts'

type Here = Pick<Box, 'all' | 'one'>
/** One line that was sold, or some of it that came back: then `net` is less than nothing. */
export interface SoldLine { day: string; net: number; id: string; back?: true }
export interface SoldDay { /** Before returns. */ sold: number; /** What came back that day, whenever it was sold. */ back: number; /** After returns. */ net: number; /** In how many sales. */ sales: number }

/** All it is read from. A list that did not change is the same list, so what was worked out from them still stands. */
const FROM: Kind[] = ['order', 'bill', 'payment', 'share', 'week', 'house', 'table', 'row', 'trip', 'batch', 'make', 'buy', 'route']
const known = new WeakMap<object, { lists: readonly (readonly unknown[])[]; today: string; by: (who: string) => SoldLine[] }>()
/** Whoever has a share is paid for what was paid for, on the day it was: so the days come to what the share is of. Of anybody else it is what was handed over or invoiced. */
export function soldBy(here: Here): (who: string) => SoldLine[] {
  const lists = FROM.map((of) => here.all(of) as readonly unknown[]), today = new Date().toDateString(), had = known.get(here)
  if (had && had.today === today && had.lists.every((one, n) => one === lists[n] || (!one.length && !lists[n]!.length))) return had.by
  const lineOf = (day: string, one: Fact): SoldLine => ({ day, net: one.net, id: `${one.of} ${one.id}`, ...(one.back ? { back: true as const } : {}) }), people = new Map<string, SoldLine[]>()
  let parts: Part[] | undefined, facts: Fact[] | undefined
  const by = (who: string) => {
    let his = people.get(who); if (his) return his
    his = (parts ??= sharesOf(here)).filter((one) => one.seller === who).map((one) => lineOf(one.counts, one))
    if (!his.length) his = (facts ??= earnedOf(here, { costs: false }).facts).filter((one) => one.seller === who).map((one) => lineOf(one.day, one))
    people.set(who, his); return his
  }
  known.set(here, { lists, today, by })
  return by
}
export function soldOn(lines: readonly SoldLine[], day: string): SoldDay {
  const on = lines.filter((one) => one.day === day), sum = (some: SoldLine[]) => some.reduce((n, one) => n + one.net, 0), there = on.filter((one) => !one.back), sold = sum(there), net = sum(on)
  return { sold, back: sold - net, net, sales: new Set(there.map((one) => one.id)).size }
}
