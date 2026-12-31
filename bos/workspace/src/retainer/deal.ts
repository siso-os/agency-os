// origin: siso build. Work agreed by the month: which terms hold on a day, what a month has in it, what is left over from the one before, and where this one ends at
// the pace it goes. Every sum is whole: minutes, pieces and cents. A month that was sent stands as it was sent. Pure: the server, a page and an agent ask the same.
import { weekdayOf } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { Monthly, MonthlySent, MonthlyTerm } from './kinds.ts'
import { workOf as hoursOfHouse } from '../calendar/free.ts'
import { dayAfter, dayIn, wallOf, zoneOf } from '../base/clock.ts'
import type { Work } from './work.ts'

export type Here = Pick<Box, 'one' | 'all'>
export const monthOf = (day: string) => day.slice(0, 7)
export const firstOf = (month: string) => `${month}-01`
export const monthAfter = (month: string, many = 1): string => { const at = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + many; return `${String(Math.floor(at / 12)).padStart(4, '0')}-${String((at % 12) + 1).padStart(2, '0')}` }
export const lastOf = (month: string) => dayAfter(firstOf(monthAfter(month)), -1)
export const daysBetween = (from: string, until: string) => Math.round((wallOf(until) - wallOf(from)) / 86_400_000)
export const todayOf = (here: Here, now: number) => dayIn(now, zoneOf(here))

export const startOf = (one: Pick<Monthly, 'terms'>) => one.terms[0]!.from
/** The terms that hold on a day: the latest that has begun. Before the first day it is the first ones. */
export const termOn = (one: Pick<Monthly, 'terms'>, day: string): MonthlyTerm => one.terms.findLast((each) => each.from <= day) ?? one.terms[0]!
/** Terms that are agreed and have not begun. */
export const nextTerm = (one: Pick<Monthly, 'terms'>, today: string): MonthlyTerm | undefined => one.terms.find((each) => each.from > today)
export const isOver = (one: Pick<Monthly, 'ends'>, today: string) => !!one.ends && one.ends.day < today
export const isOn = (one: Pick<Monthly, 'terms' | 'ends'>, today: string) => startOf(one) <= today && !isOver(one, today)
/** Is any day of this month in it? */
export const holdsIn = (one: Pick<Monthly, 'terms' | 'ends'>, month: string) => startOf(one) <= lastOf(month) && (!one.ends || one.ends.day >= firstOf(month))

const part = (whole: number, days: number, of: number) => (days === of ? whole : Math.round((whole * days) / of))
export interface Agreed { term: MonthlyTerm; many: number; cents: number; /** Only so many days of the month are in it. */ days: number; of: number }
/** What a month has in it by the terms alone. New terms in the middle of it count from their day; so do a first and a last month that are not whole. */
export function agreedIn(one: Pick<Monthly, 'terms' | 'ends'>, month: string): Agreed {
  const first = firstOf(month), last = lastOf(month), of = daysBetween(first, last) + 1, end = one.ends && one.ends.day < last ? one.ends.day : last
  let many = 0, cents = 0, days = 0
  for (const [n, term] of one.terms.entries()) {
    const next = one.terms[n + 1]?.from, from = term.from > first ? term.from : first, until = next && next <= end ? dayAfter(next, -1) : end; if (until < from) continue
    const its = daysBetween(from, until) + 1; days += its; many += part(term.many, its, of); cents += part(term.cents, its, of)
  }
  return { term: termOn(one, end), many, cents, days, of }
}

export interface Tally { month: string; term: MonthlyTerm; base: number; /** Left over from before. */ came: number; /** Both together. */ had: number; ok: number; waits: number; used: number; left: number; over: number; cents: number; extra: number; work: Work[]; /** It was sent: these are the figures they got. */ sent?: MonthlySent }
const sum = (all: readonly Work[], is?: Work['is']) => all.reduce((n, one) => (one.aside || (is && one.is !== is) ? n : n + one.many), 0)
export const sentOf = (one: Pick<Monthly, 'months'>, month: string) => one.months.find((each) => each.month === month)
export const lastSent = (one: Pick<Monthly, 'months'>) => one.months.at(-1)?.month
/** What an hour or a piece over it comes to, to the cent. */
export const extraOf = (term: Pick<MonthlyTerm, 'unit' | 'more'>, over: number) => (term.more === undefined ? 0 : term.unit === 'hours' ? Math.round((over * term.more) / 60) : over * term.more)
/** In which month a piece of work is counted: its own; when that was sent without it, the first one after that was not. */
export function countsIn(one: Pick<Monthly, 'months'>, work: Pick<Work, 'id' | 'day'>): string {
  const own = monthOf(work.day), at = sentOf(one, own), last = lastSent(one)
  const held = one.months.find((each) => each.items.includes(work.id)); if (held) return held.month
  return at || (last && own < last) ? monthAfter(last!) : own
}
/** What stays for the month after. Only agreed work counts against it: a month without any hours of its own is as good as any other. */
function staysOf(term: MonthlyTerm, base: number, came: number, ok: number): number {
  if (term.unit === 'care' || term.rest === 'gone') return 0
  // What came along is used first, and what is one month old is gone after this one.
  return Math.max(0, term.rest === 'once' ? base - Math.max(0, ok - came) : came + base - ok)
}
/** Month after month from the first one up to this one: each carries over to the next. */
export function tallies(one: Monthly, work: readonly Work[], until: string): Tally[] {
  const heaps = new Map<string, Work[]>(), out: Tally[] = []; for (const each of work) { const month = countsIn(one, each), heap = heaps.get(month); if (heap) heap.push(each); else heaps.set(month, [each]) }
  let came = 0
  for (let month = monthOf(startOf(one)), n = 0; month <= until && n < 600; month = monthAfter(month), n++) {
    const { term, many: base, cents } = agreedIn(one, month), mine = heaps.get(month) ?? [], sent = sentOf(one, month)
    // Terms in another unit begin anew.
    const before = out.at(-1); if (before && before.term.unit !== term.unit) came = 0
    if (sent) { const had = sent.base + sent.came; out.push({ month, term, base: sent.base, came: sent.came, had, ok: sent.used, waits: 0, used: sent.used, left: Math.max(0, had - sent.used), over: sent.over, cents: sent.cents, extra: sent.extra, work: mine, sent }); came = sent.left; continue }
    const ok = sum(mine, 'ok'), waits = sum(mine, 'waits'), used = ok + waits, had = base + came, counted = term.unit !== 'care', over = counted ? Math.max(0, used - had) : 0
    out.push({ month, term, base, came, had, ok, waits, used, left: counted ? Math.max(0, had - used) : 0, over, cents, extra: extraOf(term, over), work: mine })
    came = staysOf(term, base, came, ok)
  }
  return out
}
/** One month of it, whichever: one before the first has nothing in it. */
export const tallyOf = (one: Monthly, work: readonly Work[], month: string): Tally | undefined => tallies(one, work, month).find((each) => each.month === month)
/** What stays of a month when it is sent as it stands: only what somebody agreed to is counted then. */
export const closing = (tally: Tally) => { const over = tally.term.unit === 'care' ? 0 : Math.max(0, tally.ok - tally.had); return { used: tally.ok, over, extra: extraOf(tally.term, over), left: staysOf(tally.term, tally.base, tally.came, tally.ok) } }

/** Every day of it on which the house works, between two days, both counted. */
export function workDays(here: Here, from: string, until: string): string[] {
  const house = here.one('house', 'house'), { days } = hoursOfHouse(house), out: string[] = []
  for (let day = from, n = 0; day <= until && n < 400; day = dayAfter(day), n++) if (days.includes(weekdayOf(day)) && house?.hours?.other?.[day] !== null) out.push(day)
  return out
}
export type Pace = { is: 'none' } | { is: 'early' } | { is: 'over'; by: number } | { is: 'will'; by: number; /** The day on which it is all used. */ day: string; /** Nothing is left today. */ full: boolean; ends: number } | { is: 'fits'; ends: number; left: number }
/** Fewer working days than this say nothing about a month. */
const ENOUGH = 3
/** Where the month ends when it goes on like this. What came late from another month is in it once and says nothing of the pace. */
export function paceOf(here: Here, one: Monthly, tally: Tally, today: string): Pace {
  if (tally.term.unit === 'care' || tally.sent) return { is: 'none' }
  if (tally.over) return { is: 'over', by: tally.over }
  const first = firstOf(tally.month), last = lastOf(tally.month), from = startOf(one) > first ? startOf(one) : first, until = one.ends && one.ends.day < last ? one.ends.day : last
  if (today > until) return { is: 'fits', ends: tally.used, left: tally.left }
  const gone = workDays(here, from, today).length, ahead = workDays(here, dayAfter(today) > from ? dayAfter(today) : from, until), late = tally.work.reduce((n, each) => (each.aside || each.day >= from ? n : n + each.many), 0), fresh = tally.used - late
  if (gone < ENOUGH && ahead.length) return { is: 'early' }
  const ends = tally.used + (gone ? Math.round((fresh * ahead.length) / gone) : 0)
  if (ends <= tally.had) return { is: 'fits', ends, left: tally.had - ends }
  const steps = ahead.findIndex((_, n) => tally.used + (fresh * (n + 1)) / gone >= tally.had)
  return { is: 'will', by: ends - tally.had, day: ahead[steps] ?? ahead.at(-1)!, full: !tally.left, ends }
}
/** How far the month is, from 0 to 1, by its days. */
export const markOf = (tally: Pick<Tally, 'month'>, today: string) => { const first = firstOf(tally.month), last = lastOf(tally.month); return today < first ? 0 : today > last ? 1 : (daysBetween(first, today) + 1) / (daysBetween(first, last) + 1) }
/** The earliest month that is over and was not sent. One from before the last that was sent is history. */
export function dueMonth(one: Monthly, today: string): string | undefined {
  const last = lastSent(one), first = last ? monthAfter(last) : monthOf(startOf(one)), before = monthAfter(monthOf(today), -1)
  return first <= before && holdsIn(one, first) ? first : undefined
}
