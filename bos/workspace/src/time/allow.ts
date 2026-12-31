// origin: a partner's rule, taken over and widened. How many days off somebody has in a year: base + tenure, monthly accrual,
// carryover with a cap and expiry, and statutory public holidays excluded from leave. Pure: page, rota, pay, and server share it.
import type { House, Leave, Person } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { holidaySet } from './holidays.ts'

export type OffRule = NonNullable<House['off']>
/** Until a house says otherwise. */
export const USUAL: OffRule = { days: 25 }
export function fullYears(from: string, until: string): number {
  const difference = Number(until.slice(0, 4)) - Number(from.slice(0, 4))
  return Math.max(0, difference - Number(until.slice(5) < from.slice(5)))
}

function eligibleMonths(year: number, through: number, since?: string) {
  if (!since || since < String(year)) return through
  if (Number(since.slice(0, 4)) !== year) return 0
  const month = Number(since.slice(5, 7))
  const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
  return Math.max(0, through - month + Number(since <= end))
}
export const monthsFrom = (year: number, since: string) => eligibleMonths(year, 12, since)
function earnedMonths(year: number, on: string, since?: string) {
  return eligibleMonths(year, Number(on.slice(5, 7)), since)
}
const halves = (n: number) => Math.floor(n * 2 + 1e-9) / 2
export interface Allowed {
  days: number
  /** Full-year allowance before monthly accrual (equals `days` when `earn` is not `'month'`). */
  yearDays: number
  /** Months earned so far this year when `earn === 'month'`. */
  earnedMonths?: number
  /** How it came to that. `own`: it was agreed with them. */
  base: number
  more: number
  years: number
  months: number
  own?: true
}

/** What somebody has in the year of `on`, as it stands that day. */
export function allowed(rule: OffRule | undefined, person: Pick<Person, 'since' | 'daysOff'>, on: string): Allowed {
  const { days: base, per, part, earn } = rule ?? USUAL, since = /^\d{4}-\d{2}-\d{2}/.exec(person.since ?? '')?.[0], year = Number(on.slice(0, 4)), years = since ? fullYears(since, on) : 0
  const yearBase = person.daysOff !== undefined ? person.daysOff : base + (per ? Math.floor(years / per) : 0)
  const months = person.daysOff !== undefined ? 12 : !part || !since || since < `${year}-01-01` ? 12 : since > `${year}-12-31` ? 0 : monthsFrom(year, since)
  const yearDays = person.daysOff !== undefined ? person.daysOff : halves((yearBase * months) / 12)
  if (earn === 'month') {
    const em = since && since > `${year}-12-31` ? 0 : earnedMonths(year, on, since && since >= `${year}-01-01` ? since : undefined)
    const earned = halves((yearBase * em) / 12)
    return { days: Math.min(yearDays, earned), yearDays, earnedMonths: em, base: person.daysOff ?? base, more: person.daysOff !== undefined ? 0 : (per ? Math.floor(years / per) : 0), years, months, ...(person.daysOff !== undefined ? { own: true as const } : {}) }
  }
  if (person.daysOff !== undefined) return { days: person.daysOff, yearDays: person.daysOff, base: person.daysOff, more: 0, years, months: 12, own: true }
  return { days: yearDays, yearDays, base, more: per ? Math.floor(years / per) : 0, years, months }
}

export const WORKS = [1, 2, 3, 4, 5]
function* shifts(from: string, until: string, works: readonly number[], limit: number) {
  const cursor = new Date(from + 'T00:00:00Z'), last = Date.parse(until + 'T00:00:00Z')
  for (let offset = 0; offset < limit && cursor.getTime() <= last; offset++) {
    if (works.includes(cursor.getUTCDay() || 7)) yield cursor.toISOString().slice(0, 10)
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
}

export function lasts(one: Pick<Leave, 'from' | 'until' | 'half'>, works: readonly number[] = WORKS, year?: number, holidays?: ReadonlySet<string>): number {
  const unit = one.half && one.from === one.until ? 0.5 : 1
  let days = 0
  for (const key of shifts(one.from, one.until, works, 800)) {
    if (year !== undefined && Number(key.slice(0, 4)) !== year) continue
    if (!holidays?.has(key)) days += unit
  }
  return days
}
/** Days of a leave taken on or before `cutoff` ("YYYY-MM-DD") within `year`, excluding public holidays. */
function lastsUpTo(one: Pick<Leave, 'from' | 'until' | 'half'>, works: readonly number[], year: number, cutoff: string, holidays: ReadonlySet<string>): number {
  const endDay = one.until < cutoff ? one.until : cutoff
  if (endDay < one.from) return 0
  return lasts({ ...one, until: endDay }, works, year, holidays)
}

export interface CarryInfo {
  /** Carried days currently counting toward `left`. */
  carried: number
  /** Carried days that expired past `until`. */
  carriedExpired: number
  /** Expiry day in this year ("YYYY-MM-DD"), if configured. */
  carryUntil?: string
}

/** Unused holiday days carried from `year - 1` into `year`, capped by `carry.most`, expiring after `carry.until` ("MM-DD"). */
export function carriedOf(here: Pick<World, 'all' | 'one'>, who: string, on: string, not?: string): CarryInfo {
  const house = here.one('house', 'house'), carry = house?.off?.carry
  if (!carry || carry.most <= 0) return { carried: 0, carriedExpired: 0 }
  const person = here.one('person', who), year = Number(on.slice(0, 4)), prevYear = year - 1
  const since = /^\d{4}-\d{2}-\d{2}/.exec(person?.since ?? '')?.[0]
  // Nobody carries days from a year before they joined.
  if (since && since > `${prevYear}-12-31`) return { carried: 0, carriedExpired: 0 }
  const works = house.work?.days ?? WORKS, holidays = holidaySet(house.off?.country, [prevYear, year])
  const prevRule: OffRule = { ...(house.off ?? USUAL), earn: undefined }
  const prevAllowed = allowed(prevRule, person ?? {}, `${prevYear}-12-31`).yearDays
  const prevTaken = here.all('leave')
    .filter((one) => one.who === who && one.kind === 'holiday' && one.state === 'yes')
    .reduce((n, one) => n + lasts(one, works, prevYear, holidays), 0)
  const raw = Math.min(carry.most, Math.max(0, halves(prevAllowed - prevTaken)))
  if (!raw) return { carried: 0, carriedExpired: 0 }
  const until = carry.until && /^\d{2}-\d{2}$/.test(carry.until) ? `${year}-${carry.until}` : undefined
  if (!until || on <= until) return { carried: raw, carriedExpired: 0, ...(until ? { carryUntil: until } : {}) }
  // Past expiry date: only carried days actually used on or before `until` remain credited; the rest expired.
  const usedBefore = here.all('leave')
    .filter((one) => one.who === who && one.kind === 'holiday' && one.id !== not && (one.state === 'yes' || one.state === 'asked'))
    .reduce((n, one) => n + lastsUpTo(one, works, year, until, holidays), 0)
  const kept = Math.min(raw, usedBefore)
  return { carried: kept, carriedExpired: halves(raw - kept), carryUntil: until }
}

/** What of a year is taken, waits, carried over, and is left. `not`: a leave that is not counted with, for it is the one that is asked about. */
export function standing(here: Pick<World, 'all' | 'one'>, who: string, on: string, not?: string) {
  const house = here.one('house', 'house'), person = here.one('person', who), year = Number(on.slice(0, 4)), works = house?.work?.days ?? WORKS
  const holidays = holidaySet(house?.off?.country, [year])
  const own = here.all('leave').filter((one) => one.who === who && one.kind === 'holiday' && one.id !== not)
  const sum = (state: Leave['state']) => own.reduce((n, one) => (one.state === state ? n + lasts(one, works, year, holidays) : n), 0)
  const has = allowed(house?.off, person ?? {}, on), carry = carriedOf(here, who, on, not)
  const taken = sum('yes'), asked = sum('asked')
  return { ...has, ...carry, taken, asked, left: has.days + carry.carried - taken - asked }
}

/** How many days more than there are this one takes, in the year where it is the most: nothing for being ill. */
export function tooMany(here: Pick<World, 'all' | 'one'>, one: Pick<Leave, 'id' | 'who' | 'from' | 'until' | 'kind' | 'half'>): number {
  if (one.kind !== 'holiday' || one.until < one.from) return 0
  const house = here.one('house', 'house'), works = house?.work?.days ?? WORKS, from = Number(one.from.slice(0, 4)), until = Math.min(from + 2, Number(one.until.slice(0, 4)))
  const holidays = holidaySet(house?.off?.country, Array.from({ length: until - from + 1 }, (_, n) => from + n))
  return Math.max(0, ...Array.from({ length: until - from + 1 }, (_, n) => {
    const year = from + n, on = n ? `${year}-01-01` : one.from
    return lasts(one, works, year, holidays) - Math.max(0, standing(here, one.who, on, one.id).left)
  }))
}

/** Paid days off in `[from, until]` for pay runs: agreed holiday/sick leave + statutory public holidays on workdays, never double-counting worked days. */
export function paidOffDays(here: Pick<World, 'all' | 'one'>, who: string, from: string, until: string, workedDays: ReadonlySet<string> = new Set()): { holiday: number; sick: number; publicDays: number; paidDays: number } {
  const house = here.one('house', 'house'), works = house?.work?.days ?? WORKS
  const y0 = Number(from.slice(0, 4)), y1 = Number(until.slice(0, 4))
  const holidays = holidaySet(house?.off?.country, Array.from({ length: Math.max(1, y1 - y0 + 1) }, (_, n) => y0 + n))
  const leaves = here.all('leave').filter(leave => leave.state === 'yes' && leave.who === who &&
    ['holiday', 'sick'].includes(leave.kind) && leave.until >= from && leave.from <= until)
  let publicDays = 0, holiday = 0, sick = 0
  for (const key of shifts(from, until, works, 400)) {
    if (workedDays.has(key)) continue
    if (holidays.has(key)) { publicDays++; continue }
    const hit = leaves.find((one) => one.from <= key && one.until >= key)
    if (!hit) continue
    const amt = hit.half && hit.from === hit.until ? 0.5 : 1
    if (hit.kind === 'sick') sick += amt
    else holiday += amt
  }
  return { holiday, sick, publicDays, paidDays: holiday + sick + publicDays }
}
