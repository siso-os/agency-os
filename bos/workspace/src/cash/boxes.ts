// origin: a partner's rules, taken over and set on the box. Every place our money is in: each till, the safe and each bank account. What it opened with, what
// is in it now by our books, what somebody counted or the statement says, and the difference, which stays until something explains it. Together they
// come to what the cash book has. What was counted once never changes: what comes late stands on a later day and says which day it belongs to. Pure.
import { linesOf, proofOf, standsOf } from '../bank/books.ts'
import type { Box } from '../base/box.ts'
import type { Bill, Drawer } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { differs, expectedIn, tillsOf } from '../till/drawer.ts'
import { inDrawer } from '../till/pay.ts'
import type { Book } from './book.ts'

type Reads = Pick<Box, 'all' | 'one'>
export interface MoneyAt {
  id: string; /** `way`: ours, and on no account yet, like what a card machine still has to pay. */ kind: 'till' | 'safe' | 'bank' | 'way'; name: string
  opened?: { on: string; cents: number }; now: number; /** Counted in it, or on the statement. */ said?: { on: string; cents: number }
  /** What is really there less what our books have, as long as nothing explains it. */ off: number; /** So many things make the difference. */ of?: number; /** A till that is open. */ open?: true
}
const add = <T>(all: readonly T[], of: (one: T) => number) => all.reduce((n, one) => n + of(one), 0)
const sorted = (box: Reads, currency: string) => box.all('drawer').filter((one) => one.currency === currency).sort((a, z) => a.at - z.at)
/** What was in this till on the evening of a day. */
function heldOn(box: Reads, drawers: readonly Drawer[], day: string): number {
  const last = drawers.filter((one) => dayKey(one.at) <= day).at(-1); if (!last) return 0
  if (last.closed && dayKey(last.closed.at) <= day) return last.closed.count
  return last.float + add(last.moves.filter((one) => dayKey(one.at) <= day), (one) => (one.dir === 'in' ? one.amount : -one.amount)) + add(box.all('payment').filter((one) => one.drawer === last.id && dayKey(one.at) <= day), inDrawer)
}
/** A row of the cash book that came after the safe was counted, and belongs before it. */
const lateFor = (box: Reads, on: string, at: number): Bill[] => box.all('bill').filter((one) => !!one.cash && one.state === 'paid' && !!one.of && one.of <= on && one.at >= at)

export function boxesOf(box: Reads, book: Book, today: string): MoneyAt[] {
  const house = box.one('house', 'house'); if (!house) return []
  const all = sorted(box, house.currency), names = [...new Set([...tillsOf(house), ...all.map((one) => one.till)])]
  const tills = names.flatMap((name): MoneyAt[] => {
    const mine = all.filter((one) => one.till === name), last = mine.at(-1), counted = mine.findLast((one) => one.closed); if (!last) return []
    // Too much or too little, and somebody said why: it stands in the book as that, and there is nothing left to look for.
    const end = counted?.closed, off = end && !end.why?.trim() && differs(end).how !== 'none' ? end.count - end.expected : 0
    return [{ id: `till/${name}`, kind: 'till', name, opened: { on: dayKey(last.at), cents: last.float }, now: last.closed ? last.closed.count : expectedIn(box, last), ...(end ? { said: { on: dayKey(end.at), cents: end.count } } : {}), off, ...(last.closed ? {} : { open: true as const }) }]
  })
  const { opens, now } = book, safe = house.safe
  const inSafe: MoneyAt[] = opens && now ? [{ id: 'safe', kind: 'safe', name: '', opened: { on: opens.on, cents: opens.cash - add(names, (name) => heldOn(box, all.filter((one) => one.till === name), opens.on)) }, now: now.cash - add(tills, (one) => one.now), ...(safe ? { said: { on: safe.on, cents: safe.cents } } : {}), off: safeOff(box) }] : []
  const banks = box.all('account').filter((one) => one.currency === house.currency).sort((a, z) => a.at - z.at).map((one): MoneyAt => {
    const start = standsOf(box, one)[0], last = linesOf(box, one.id).at(-1)?.on, proof = proofOf(box, one, today)
    return { id: `bank/${one.id}`, kind: 'bank', name: one.name, ...(start ? { opened: start } : {}), now: proof.books, ...(last ? { said: { on: last, cents: proof.bank } } : {}), off: proof.diff, ...(proof.because.length ? { of: proof.because.length } : {}) }
  })
  const rest = now && banks.length ? now.bank - add(banks, (one) => one.now) : 0
  return [...tills, ...inSafe, ...banks, ...(rest ? [{ id: 'way', kind: 'way' as const, name: '', now: rest, off: 0 }] : [])]
}
/** What the safe was short or over when it was counted, less what came to light since. */
export function safeOff(box: Reads): number {
  const safe = box.one('house', 'house')?.safe; if (!safe) return 0
  return safe.cents - safe.was - add(lateFor(box, safe.on, safe.at), (one) => (one.way === 'in' ? 1 : -1) * add(one.lines, (line) => line.count * line.price))
}
/** The first day that cash may still be written on: the day of the last count is over, unless that is today. */
export const cashDay = (box: Reads, day: string, today: string): { day: string; of?: string } => {
  const on = box.one('house', 'house')?.safe?.on; if (!on || day > on || day === today) return { day }
  const next = new Date(Date.parse(on) + 86_400_000).toISOString().slice(0, 10); return { day: next < today ? next : today, of: day }
}
