// origin: siso build. Do the bank and our books say the same, on any day? The difference is always made of things one can point at: a line
// nobody has booked, something in our books the bank does not know, something still on its way, or lines the bank itself left out.
import { daysBetween } from './figures.ts'
import type { Stand } from './sheet.ts'

export interface AtBank { id: string; on: string; cents: number }
/** Something in our books that went through this account; `line` is the line of the bank it stands beside. */
export interface InBooks { id: string; of: 'payment' | 'bill' | 'move' | 'drawer'; on: string; cents: number; line?: string }
export type Because = { why: 'open' | 'differs'; line: string; cents: number } | { why: 'absent' | 'way'; of: InBooks['of']; id: string; cents: number } | { why: 'hole'; on: string; cents: number }
export interface Proof { day: string; bank: number; books: number; diff: number; because: Because[]; /** Everything up to this day is booked and the same on both sides: the last such day. */ until?: string }

const total = (some: { cents: number }[]) => some.reduce((n, one) => n + one.cents, 0)
export function prove({ opens, stands = [], lines, books, day }: { opens: number; /** Balances the bank printed, each at the end of its day. */ stands?: Stand[]; lines: AtBank[]; books: InBooks[]; day: string }): Proof {
  const by = <T extends { on: string }>(some: T[]) => some.filter((one) => one.on <= day), printed = by(stands).sort((a, z) => (a.on < z.on ? -1 : 1)), last = printed.at(-1), because: Because[] = []
  const bank = last ? last.cents + total(by(lines).filter((one) => one.on > last.on)) : opens + total(by(lines)), ours = opens + total(by(books))
  const beside = new Map<string, InBooks[]>()
  for (const one of books) if (one.line) beside.set(one.line, [...(beside.get(one.line) ?? []), one])
  const there = new Set(lines.map((one) => one.id)), out = (one: { why: 'absent' | 'way' }, item: InBooks, cents: number) => because.push({ why: one.why, of: item.of, id: item.id, cents })
  for (const line of lines) {
    const mine = beside.get(line.id) ?? [], here = line.on <= day
    if (!mine.length) { if (here) because.push({ why: 'open', line: line.id, cents: line.cents }); continue }
    for (const one of mine) if ((one.on <= day) !== here) out({ why: 'way' }, one, here ? one.cents : -one.cents)
    if (here && total(mine) !== line.cents) because.push({ why: 'differs', line: line.id, cents: line.cents - total(mine) })
  }
  // A bag of cash is counted there days after it left the till: for a week it is on its way, and only then missing.
  for (const one of by(books)) if (!one.line || !there.has(one.line)) out({ why: one.of === 'drawer' && daysBetween(one.on, day) <= 7 ? 'way' : 'absent' }, one, -one.cents)
  let off = 0
  for (const one of printed) { const now = one.cents - opens - total(lines.filter((line) => line.on <= one.on)); if (now !== off) because.push({ why: 'hole', on: one.on, cents: now - off }); off = now }
  return { day, bank, books: ours, diff: bank - ours, because }
}
/** The last day up to which nothing is left to say yes to. */
export function bookedUntil(lines: (AtBank & { done: boolean })[]): string | undefined {
  const days = [...new Set(lines.map((one) => one.on))].sort(), open = lines.filter((one) => !one.done).map((one) => one.on).sort()[0]
  return open ? days.filter((one) => one < open).at(-1) : days.at(-1)
}
