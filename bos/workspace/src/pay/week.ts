// origin: siso build. One week of somebody: the hours, what they are worth and who said yes to it, as one thing. It is counted when it is handed in and stands like
// that; whoever agrees says what they saw, and is told when something is different by now. Counted by the engine of the month (`run.ts`), so both come to the same.
import { privateParts } from './commission.ts'
import { seesCosts } from '../profit/earned.ts'
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import type { Abroad, PayPart, Person, Shift, Week, WeekPay, WeekPayment } from '../base/model.ts'
import { dayAfter, dayIn, fromWall, wallOf, zoneOf } from '../calendar/times.ts'
import { isAbove, isOwner, mayAnswerFor, works } from '../base/line.ts'
import { mondayOn } from '../rota/plan.ts'
import { shut } from '../time/hours.ts'
import { paidIn, ratesOf } from './abroad.ts'
import { agreedIn, daysOf, heaped, lastDay, monthOf, pays, pieces, sharesOf, standing, sundayOf, termsOf, worked, type Part } from './run.ts'

export { sundayOf } from './run.ts'
type Here = Pick<Box, 'all' | 'one'>
export const idOfWeek = (who: string, monday: string) => `${who} ${monday}`
export const lastMonday = (now: number, zone: string) => dayAfter(mondayOn(dayIn(now, zone)), -7)
export const add = (parts: readonly { cents: number }[]) => parts.reduce((n, one) => n + one.cents, 0)

// ---- what it comes to

export interface Counted { days: number[]; minutes: number; pay?: WeekPay }
type Put = Pick<Week, 'bps' | 'once'>
/** Counts any week of anybody. The sales are gone through once and kept, so a whole team costs one look. */
export function counter(here: Here, now = Date.now()): (who: string, monday: string, set?: Put) => Counted {
  const zone = zoneOf(here), moment = (day: string) => fromWall(wallOf(day), zone), shifts = here.all('shift').filter((one) => one.end !== undefined), home = here.one('house', 'house'), house = home && { ...home, rates: ratesOf(here) }, rules = here.all('share')
  let kept: Part[] | undefined
  const sales = (id: string, set: Put | undefined): Part[] => {
    const had = here.one('week', id), all = here.all('week')
    if (had?.bps === set?.bps) return (kept ??= sharesOf(here, rules, all, now))
    const [who = '', monday = ''] = id.split(' '), week: Week = { ...(had ?? { id, who, monday, state: 'sent', minutes: 0, at: now }), bps: set?.bps }
    return sharesOf(here, rules, [...all.filter((one) => one.id !== id), week], now)
  }
  return (who, monday, set = here.one('week', idOfWeek(who, monday))) => {
    const person = here.one('person', who), sunday = dayAfter(monday, 6), his = shifts.filter((one) => one.who === who), days = daysOf(his, monday, moment, now), minutes = days.reduce((n, one) => n + one, 0), own = pieces(here, who, monday, sunday), sold = sales(idOfWeek(who, monday), set).filter((one) => one.seller === who && one.counts >= monday && one.counts <= sunday)
    const some = (first: string, last: string) => [...worked(here, who, pieces(here, who, first, last), his, now), ...heaped(sold.filter((one) => one.counts >= first && one.counts <= last))], once = (set?.once ?? []).map((one): PayPart => ({ is: 'once', words: one.words, cents: one.cents })), parts = [...some(monday, sunday), ...once], sum = add(parts)
    const has = termsOf(here, who).some((one) => one.from <= sunday); if (!has && !parts.length && (!person || isOwner(person) || !works(person))) return { days, minutes }
    const first = monthOf(monday), last = monthOf(sunday), early = first === last ? 0 : add(some(monday, lastDay(first))), currency = own.at(-1)?.terms.in, there = paidIn(house, currency, sum, sunday), wants = !has ? 'terms' as const : currency && currency !== house?.currency && !there ? 'rate' as const : undefined
    const shares = standing(rules, sunday).filter((one) => (!one.who || one.who === who) && (one.who === who || own.some(({ terms }) => terms.is === 'sales') || sold.length > 0)).map(({ id, bps, channel, group, kind, earned }) => ({ id, bps, ...(channel ? { channel } : {}), ...(group ? { group } : {}), ...(kind ? { kind } : {}), ...(earned ? { earned } : {}) }))
    return { days, minutes, pay: { parts, sum, months: first === last ? { [first]: sum } : { [first]: early, [last]: sum - early }, terms: own.map(({ terms: { is, cents, from, over, pause } }) => ({ is, cents, from, ...(over ? { over } : {}), ...(pause ? { pause } : {}) })), ...(shares.length ? { shares } : {}), ...(wants ? { wants } : {}), ...(there ? { in: there } : {}) } }
  }
}
export const countWeek = (here: Here, who: string, monday: string, now = Date.now(), set?: Put): Counted => (set ? counter(here, now)(who, monday, set) : counter(here, now)(who, monday))
/** Whether this person has any shift (running or ended) overlapping the Monday–Sunday week. */
export function hasShiftInWeek(shifts: readonly Shift[], who: string, monday: string, zone: string): boolean {
  const sunday = dayAfter(monday, 6)
  return shifts.some((one) => one.who === who && dayIn(one.start, zone) <= sunday && dayIn(one.end ?? one.start, zone) >= monday)
}

/** What is not as it was when the week was handed in. */
export type Moved = { is: 'day'; n: number; was: number; now: number } | { is: 'hours' | 'sales' | 'sum'; was: number; now: number } | { is: 'terms'; was: WeekPay['terms']; now: WeekPay['terms'] } | { is: 'share'; was: number; now: number } | { is: 'money'; was?: Abroad; now?: Abroad }
const SOLD = new Set<PayPart['is']>(['share', 'back'])
export function movedIn(week: Pick<Week, 'minutes' | 'days' | 'pay'>, now: Counted): Moved[] {
  const out: Moved[] = [], was = week.pay, is = now.pay
  if (week.days) week.days.forEach((minutes, n) => { if (minutes !== now.days[n]) out.push({ is: 'day', n, was: minutes, now: now.days[n] ?? 0 }) })
  if (week.minutes !== now.minutes) out.push({ is: 'hours', was: week.minutes, now: now.minutes })
  if (!was || !is) return out
  const sold = (pay: WeekPay) => pay.parts.filter((one) => SOLD.has(one.is)), base = (pay: WeekPay) => sold(pay).reduce((n, one) => n + (one.base ?? 0), 0)
  const cents = was.sum !== is.sum, terms = !same(was.terms, is.terms)
  if (cents && terms) out.push({ is: 'terms', was: was.terms, now: is.terms })
  if (base(was) !== base(is) && add(sold(was)) !== add(sold(is))) out.push({ is: 'sales', was: base(was), now: base(is) })
  else if (add(sold(was)) !== add(sold(is))) out.push({ is: 'share', was: add(sold(was)), now: add(sold(is)) })
  if (cents) out.push({ is: 'sum', was: was.sum, now: is.sum })
  if (!same(was.in, is.in) && (!cents || was.in?.rate !== is.in?.rate || was.in?.currency !== is.in?.currency)) out.push({ is: 'money', ...(was.in ? { was: was.in } : {}), ...(is.in ? { now: is.in } : {}) })
  return out
}

// ---- who may, and what stands

/** Whoever sees what a week of somebody is worth: they themselves, those above them, and whoever pays. Never an agent. */
export const seesWorth = (here: Here, me: Person | undefined, who: string) => !!me && !me.agent && !me.left && (me.id === who || isOwner(me) || isAbove(here, me.id, who) || pays(here, me.id))
/** A week without what it is worth, for whoever only answers for the hours. */
export function withoutWorth(week: Partial<Week>): Partial<Week> { const { pay: _pay, bps: _bps, once: _once, paid: _paid, payments: _payments, saw, ...left } = week; return { ...left, ...(saw ? { saw: { minutes: saw.minutes } } : {}) } }

/** Week approvals and their history use the same privacy boundary as monthly slips. */
export function visibleWeek(here: Here, me: Person | undefined, who: string, week: Partial<Week>): Partial<Week> {
  if (!me || !seesWorth(here,me,who)) return withoutWorth(week)
  if (!week.pay || (pays(here,me.id) && seesCosts(here,me.id))) return week
  const parts = privateParts(here,week.pay.parts), shares = week.pay.shares?.filter(rule => !rule.earned)
  const safe = { ...week, pay:{ ...week.pay, parts, ...(shares ? { shares } : {}) } }
  if (parts.some(p => p.earned)) delete safe.bps
  return safe
}

/** The week as it is kept: what it comes to is counted here and nowhere else. Handed in, or handed in again, it is counted anew; so it is when its share or what is on
 *  top is set. Else it stays as it stood. */
export function kept(here: Here, was: Week | null, now: Week, me: string, at = Date.now()): Week {
  const { days: _days, pay: _pay, minutes: _minutes, ...said } = now, own = me === now.who && was, set: Put = own ? was : now, next = { ...said } as Week
  if (own) { delete next.bps; delete next.once; if (was.bps !== undefined) next.bps = was.bps; if (was.once) next.once = was.once }
  if (now.state === 'back') return { ...next, ...stood(was ?? now) }
  const anew = !was || was.state === 'back' || (was.state === 'sent' && (!same([was.bps, was.once], [now.bps, now.once]) || (own && now.state === 'yes')))
  if (!anew && was.pay) return { ...next, ...stood(was) }
  const counted = countWeek(here, now.who, now.monday, at, { ...(set.bps === undefined ? {} : { bps: set.bps }), ...(set.once ? { once: set.once } : {}) })
  // One that was handed in before weeks were worth anything keeps its hours, and is counted when somebody agrees.
  return !anew ? { ...next, ...stood(was), ...(now.state === 'yes' && !was.paid && counted.pay ? { pay: counted.pay } : {}) } : { ...next, ...counted }
}
const stood = ({ minutes, days, pay }: Week): Pick<Week, 'minutes' | 'days' | 'pay'> => ({ minutes, ...(days ? { days } : {}), ...(pay ? { pay } : {}) })

export type WeekWrong = 'name' | 'own' | 'fixed' | 'above' | 'role' | 'theirs' | 'why' | 'moved' | 'state' | 'agreed' | 'worth' | 'early' | 'over' | 'amount' | 'under' | 'raced'
const differ = (was: object, now: object) => [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((key) => !same((was as Record<string, unknown>)[key], (now as Record<string, unknown>)[key]))
const COUNTED = ['minutes', 'days', 'pay']
const sumValues = (of: Record<string, number>) => Object.values(of).reduce((n, one) => n + one, 0)
/** Every payment as a line of its own. A week paid in one go has none written down and reads as one line; the first line that is added writes it out before itself. */
export const weekLines = (week: Pick<Week, 'id' | 'paid' | 'payments'>): WeekPayment[] => {
  const { paid } = week
  return week.payments?.length || !paid ? week.payments ?? [] : [{ id: `${week.id}.whole`, kind: 'part', cents: sumValues(paid.of), of: paid.of, on: paid.on, by: paid.by, at: paid.at }]
}
/** Total paid per month, all lines together. */
export function paidPartsOf(week: Pick<Week, 'id' | 'paid' | 'payments'>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const one of weekLines(week)) for (const [month, cents] of Object.entries(one.of)) if (cents) out[month] = (out[month] ?? 0) + cents
  return Object.fromEntries(Object.entries(out).filter(([, cents]) => cents !== 0))
}
/** Total paid across all months for a week (net of refunds and negative corrections). */
export const paidSumOf = (week: Pick<Week, 'id' | 'paid' | 'payments'>): number => sumValues(paidPartsOf(week))
/** The part of a week each month still has to pay: a month that is agreed has it in it already. */
export const openPart = (here: Here, week: Pick<Week, 'pay'>): Record<string, number> => Object.fromEntries(Object.entries(week.pay?.months ?? {}).filter(([month, cents]) => cents && !agreedIn(here, month).length))
/** Open, paid, remaining and overpaid figures for a week, split by month. */
export function weekBalance(here: Here, week: Pick<Week, 'id' | 'pay' | 'paid' | 'payments'>): { open: Record<string, number>; openSum: number; paid: Record<string, number>; paidSum: number; leftByMonth: Record<string, number>; left: number; over: number } {
  const open = openPart(here, week), paid = paidPartsOf(week), openSum = sumValues(open), paidSum = sumValues(paid)
  const leftByMonth: Record<string, number> = {}
  for (const [month, cents] of Object.entries(open)) { const rem = Math.max(0, cents - (paid[month] ?? 0)); if (rem > 0) leftByMonth[month] = rem }
  const left = Math.max(0, openSum - paidSum), over = Math.max(0, paidSum - openSum)
  return { open, openSum, paid, paidSum, leftByMonth, left, over }
}
/** Split a payment amount chronologically across open months; negative amounts (correction/refund) reverse the newest paid months first. */
export function allocatePart(of: Record<string, number>, cents: number): Record<string, number> | undefined {
  if (!Number.isSafeInteger(cents) || cents === 0) return undefined
  const out: Record<string, number> = {}, keys = Object.keys(of).sort()
  let left = Math.abs(cents)
  if (cents < 0) keys.reverse()
  for (const month of keys) {
    if (left <= 0) break
    const room = Math.max(0, of[month] ?? 0)
    if (!room) continue
    const take = Math.min(room, left)
    out[month] = cents < 0 ? -take : take
    left -= take
  }
  return left === 0 ? out : undefined
}
/** Check whether appending one payment, advance, correction or refund line is allowed. */
export function wrongWeekPayment(here: Here, week: Week, line: WeekPayment): WeekWrong | undefined {
  if (week.state !== 'yes') return 'state'
  if (!week.pay || week.pay.wants) return 'worth'
  if (!Number.isSafeInteger(line.cents) || line.cents === 0) return 'amount'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(line.on)) return 'fixed'
  if (sumValues(line.of) !== line.cents || Object.values(line.of).some((v) => !Number.isSafeInteger(v) || (line.cents > 0 ? v < 0 : v > 0))) return 'amount'
  const bal = weekBalance(here, week)
  if (line.kind === 'advance' || line.kind === 'part') {
    if (line.cents < 0) return 'amount'
    if (bal.openSum <= 0) return 'agreed'
    if (line.cents > bal.left) return 'over'
    return undefined
  }
  if (line.kind === 'refund') {
    if (line.cents > 0) return 'amount'
    if (!line.note?.trim()) return 'why'
    if (Math.abs(line.cents) > bal.paidSum) return 'under'
    return undefined
  }
  if (!line.note?.trim()) return 'why'
  if (bal.paidSum + line.cents < 0) return 'under'
  if (line.cents > 0 && line.cents > bal.left) return 'over'
  return undefined
}
/** What stands in the way of paying a week by itself. */
export function wrongPay(here: Here, week: Week): WeekWrong | undefined { return week.state !== 'yes' ? 'state' : !week.pay || week.pay.wants ? 'worth' : !Object.keys(openPart(here, week)).length ? 'agreed' : weekBalance(here, week).left <= 0 ? 'worth' : undefined }
/** Why somebody may not make this week into that. `now` has been counted (`kept`). */
export function wrongWeek(here: Here, was: Week | null, now: Week | null, me: Person, at = Date.now()): WeekWrong | undefined {
  const owner = isOwner(me)
  if (!now) return was!.who !== me.id ? 'theirs' : was!.paid || was!.payments?.length || (!owner && (was!.state === 'yes' || was!.bps !== undefined || !!was!.once?.length)) ? 'own' : undefined
  if (now.id !== idOfWeek(now.who, now.monday) || !/^\d{4}-\d{2}-\d{2}$/.test(now.monday) || mondayOn(now.monday) !== now.monday) return 'fixed'
  if (!was) return now.who !== me.id ? 'name' : now.paid || now.payments?.length || now.saw || (!owner && (now.bps !== undefined || now.once)) ? 'fixed' : now.monday > dayIn(at, zoneOf(here)) ? 'early' : now.state === 'sent' ? (now.by ? 'own' : undefined) : owner && now.state === 'yes' && now.by === me.id ? undefined : 'own'
  if (was.who !== now.who || was.monday !== now.monday) return 'fixed'
  const keys = differ(was, now).filter((key) => !COUNTED.includes(key)), only = (...may: string[]) => keys.every((key) => may.includes(key))
  if (keys.includes('payments')) {
    if (!only('payments', 'paid')) return 'fixed'
    if (me.agent || !pays(here, me.id)) return 'role'
    if (me.id === was.who && !owner) return 'own'
    const before = weekLines(was), after = now.payments ?? []
    if (after.length < before.length) return 'fixed'
    const prefixBad = before.some((one, n) => !same(one, after[n]))
    if (prefixBad) {
      const raced = before.some((one) => !after.some((each) => each.id === one.id)) && after.some((one) => !before.some((each) => each.id === one.id))
      return raced ? 'raced' : 'fixed'
    }
    if (after.length === before.length) return 'fixed'
    let running: Week = { ...was, payments: [...before] }
    for (const entry of after.slice(before.length)) {
      if (entry.by !== me.id) return 'name'
      const wrong = wrongWeekPayment(here, running, entry); if (wrong) return wrong
      running = { ...running, payments: [...(running.payments ?? []), entry] }
    }
    const nextBal = weekBalance(here, running)
    if (now.paid) {
      if (now.paid.by !== me.id && !was.paid) return 'name'
      if (nextBal.left > 0) return 'amount'
    } else if (was.paid && nextBal.left === 0) {
      return 'fixed'
    }
    return undefined
  }
  if (keys.includes('paid')) {
    if (!only('paid')) return 'fixed'
    if (me.agent || !pays(here, me.id)) return 'role'
    if (me.id === was.who && !owner) return 'own'
    if (!now.paid) {
      if (was.payments?.length && weekBalance(here, was).left === 0) return 'fixed'
      return Object.keys(paidPartsOf(was)).some((month) => agreedIn(here, month).length) ? 'agreed' : undefined
    }
    return was.paid ? 'fixed' : now.paid.by !== me.id ? 'name' : wrongPay(here, was) ?? (same(now.paid.of, openPart(here, was)) ? undefined : 'moved')
  }
  if (was.paid || was.payments?.length) return 'fixed'
  if (keys.includes('bps') || keys.includes('once')) {
    if (was.state !== 'sent' || !only('bps', 'once')) return 'state'
    if (was.who === me.id ? !owner : !mayAnswerFor(here, me.id, was.who, 'week')) return was.who === me.id ? 'own' : 'above'
    if (!seesWorth(here, me, was.who)) return 'role'
    if ((now.bps !== undefined && !(Number.isInteger(now.bps) && now.bps >= 0 && now.bps <= 10_000)) || (now.once ?? []).some((one) => one.who !== was.who || !Number.isSafeInteger(one.cents) || !one.cents || !one.words.trim())) return 'fixed'
    return movedIn(was, countWeek(here, was.who, was.monday, at, was)).length ? 'moved' : undefined
  }
  if (was.who === me.id && !owner) return was.state !== 'yes' && now.state === 'sent' && only('state', 'by', 'why', 'at', 'saw') && !now.by ? undefined : 'own'
  if (was.who === me.id) return now.by === me.id || (now.state === 'sent' && !now.by) ? undefined : 'name'
  if (!mayAnswerFor(here, me.id, was.who, 'week')) return 'above'
  if (!only('state', 'by', 'why', 'at', 'saw')) return 'theirs'
  if (now.by !== me.id && !(now.state === 'sent' && !now.by)) return 'name'
  if (now.state === 'back') return now.why?.trim() ? undefined : 'why'
  if (now.state !== 'yes' || was.state === 'yes') return undefined
  if (was.state !== 'sent') return 'state'
  return wrongAgree(here, was, now.saw, at)
}
/** A yes says what it saw, and it is one only to that: the hours, and what they are worth for whoever sees it. */
export function wrongAgree(here: Here, week: Week, saw: Week['saw'], at = Date.now()): WeekWrong | undefined {
  const now = countWeek(here, week.who, week.monday, at, week)
  return !saw || saw.minutes !== week.minutes || (saw.cents !== undefined && saw.cents !== (week.pay ?? now.pay)?.sum) || movedIn(week, now).length ? 'moved' : undefined
}

/** The weeks of theirs that no longer change by their own hand: handed in or agreed. Whoever is above them may still put an hour right, and then the week says so. */
export const holdsShift = (here: Here, one: { who: string; start: number; end?: number }) => { const zone = zoneOf(here), first = mondayOn(dayIn(one.start, zone)), last = mondayOn(dayIn(Math.max(one.start, (one.end ?? one.start) - 1), zone)); return [...new Set([first, last])].some((monday) => shut(here.one('week', idOfWeek(one.who, monday)))) }

// ---- in words that can be counted

/** What was taken off, and why: breaks nobody wrote down, what came back, what somebody took off. */
export const takenOff = (parts: readonly PayPart[]) => parts.filter((one) => one.off || one.is === 'back' || (one.is === 'once' && one.cents < 0))
/** What a box for this week's share says: nothing typed keeps what is there, and a word is not a number. */
export function typedShare(typed: string, had: number | undefined): { bps: number | undefined } | 'number' {
  const text = typed.replace('%', '').replace(',', '.').trim(); if (!text) return { bps: had }
  return /^\d{1,3}(\.\d{1,2})?$/.test(text) && Number(text) <= 100 ? { bps: Math.round(Number(text) * 100) } : 'number'
}
