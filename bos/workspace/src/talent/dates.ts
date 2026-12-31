// origin: siso build. Days of talent: which hold comes first, what stands in the way of a new one, and what goes when one is sure. A hold is never marked
// as first or second: that follows from when it was made, so one that runs out moves the others up by itself.
import type { Booking, Talent } from '../base/model.ts'
import { DAY, HOUR, dayAfter, wallOf } from '../base/clock.ts'

/** So long a hold stands before it runs out, and so long before that it warns. */
export const HOLDS = 7 * DAY, WARNS = 36 * HOUR, IDLE = 30, MOST_DAYS = 366
export type Span = Pick<Booking, 'from' | 'until'>
/** `lapsed` and `over` are never written down: they come with time. */
export type Stand = 'first' | 'later' | 'sure' | 'over' | 'lapsed' | 'off'
export const isLapsed = (one: Pick<Booking, 'state' | 'lapses'>, now: number) => one.state === 'hold' && one.lapses !== undefined && one.lapses <= now
export const holds = (one: Booking, now: number) => one.state === 'hold' && !isLapsed(one, now)
/** Does it still keep the days: a hold that has not run out, or a sure one. */
export const keeps = (one: Booking, now: number) => one.state === 'sure' || holds(one, now)
export const meet = (a: Span, z: Span) => a.from <= z.until && z.from <= a.until
export const daysOf = ({ from, until }: Span): string[] => { const out: string[] = []; for (let day = from; day <= until && out.length < MOST_DAYS; day = dayAfter(day)) out.push(day); return out }
/** 1 for Monday, 7 for Sunday. */
export const weekdayOf = (day: string) => ((new Date(wallOf(day)).getUTCDay() + 6) % 7) + 1
export const lengthOf = ({ from, until }: Span) => Math.round((wallOf(until) - wallOf(from)) / DAY) + 1
export const moveTo = (one: Span, from: string): Span => ({ from, until: dayAfter(from, lengthOf(one) - 1) })
const DATE = /^2\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
export const isDate = (day: unknown): day is string => typeof day === 'string' && DATE.test(day) && new Date(wallOf(day)).toISOString().slice(0, 10) === day
export const goodSpan = ({ from, until }: Span) => isDate(from) && isDate(until) && from <= until && lengthOf({ from, until }) <= MOST_DAYS
const before = (a: Booking, z: Booking) => a.at - z.at || (a.id < z.id ? -1 : 1)

/** 1 for the first hold on those days, 2 for the second. Only what was there before it and meets it counts. */
export const rankOf = (one: Booking, all: Booking[], now: number) => 1 + all.filter((each) => each.id !== one.id && each.talent === one.talent && holds(each, now) && meet(each, one) && before(each, one) < 0).length
export function standOf(one: Booking, all: Booking[], now: number, today: string): Stand {
  if (one.state === 'off') return 'off'
  if (one.state === 'sure') return one.until < today ? 'over' : 'sure'
  return isLapsed(one, now) || one.until < today ? 'lapsed' : rankOf(one, all, now) === 1 ? 'first' : 'later'
}
/** It runs out soon, so somebody decides now. */
export const warns = (one: Booking, now: number) => holds(one, now) && one.lapses !== undefined && one.lapses - now <= WARNS

/** What is in the way of these days for this talent: days they said no to, sure bookings, and holds that came first. */
export interface Clash { off: string[]; sure: Booking[]; held: Booking[] }
export function clashOf(talent: Pick<Talent, 'id' | 'off'>, span: Span & { id?: string; at?: number }, all: Booking[], now: number): Clash {
  const theirs = all.filter((one) => one.talent === talent.id && one.id !== span.id && keeps(one, now) && meet(one, span))
  return { off: (talent.off ?? []).filter((day) => span.from <= day && day <= span.until), sure: theirs.filter((one) => one.state === 'sure'), held: theirs.filter((one) => one.state === 'hold' && (span.at === undefined || one.at < span.at || (one.at === span.at && one.id < (span.id ?? '')))).sort(before) }
}
export const isClear = (clash: Clash) => !clash.off.length && !clash.sure.length && !clash.held.length
/** The other holds that go when this one is sure. */
export const freedBy = (one: Booking, all: Booking[], now: number) => all.filter((each) => each.id !== one.id && each.talent === one.talent && holds(each, now) && meet(each, one)).sort(before)
export const isFree = (talent: Pick<Talent, 'id' | 'off' | 'state'>, span: Span, all: Booking[], now: number) => talent.state !== 'left' && !(talent.off ?? []).some((day) => span.from <= day && day <= span.until) && !all.some((one) => one.talent === talent.id && one.state === 'sure' && meet(one, span))

/** The one thing to know of somebody today, the most pressing first. */
export type Matter = { is: 'paper'; title: string; until: string; over: boolean } | { is: 'signs'; n: number } | { is: 'hold'; booking: Booking } | { is: 'on'; booking: Booking } | { is: 'idle'; days: number | null } | { is: 'next'; booking: Booking } | { is: 'free' } | { is: 'resting' }
export const PAPER_SOON = 30
export function matterOf(talent: Talent, all: Booking[], now: number, today: string): Matter {
  const own = all.filter((one) => one.talent === talent.id), sure = own.filter((one) => one.state === 'sure'), soon = dayAfter(today, PAPER_SOON)
  const paper = talent.papers.filter((one) => one.until && one.until <= soon).sort((a, z) => (a.until! < z.until! ? -1 : 1))[0]
  if (paper) return { is: 'paper', title: paper.title, until: paper.until!, over: paper.until! < today }
  if (talent.state === 'resting') return { is: 'resting' }
  const hold = own.filter((one) => warns(one, now) && one.until >= today).sort((a, z) => a.lapses! - z.lapses!)[0]
  if (hold) return { is: 'hold', booking: hold }
  const signs = talent.papers.filter((one) => one.signs && !one.signed).length
  if (signs) return { is: 'signs', n: signs }
  const on = sure.find((one) => one.from <= today && today <= one.until)
  if (on) return { is: 'on', booking: on }
  const next = sure.filter((one) => one.from > today).sort((a, z) => (a.from < z.from ? -1 : 1))[0]
  if (next) return { is: 'next', booking: next }
  const last = sure.map((one) => one.until).sort().at(-1), days = last ? Math.round((wallOf(today) - wallOf(last)) / DAY) : null
  return talent.state === 'working' && (days === null || days >= IDLE) ? { is: 'idle', days } : { is: 'free' }
}
/** Lanes for bookings that meet, so none lies on another. */
export function lanes<T extends Span & { id: string }>(all: T[]): Map<string, number> {
  const ends: string[] = [], out = new Map<string, number>()
  for (const one of [...all].sort((a, z) => (a.from === z.from ? (a.until > z.until ? -1 : 1) : a.from < z.from ? -1 : 1))) { let n = ends.findIndex((end) => end < one.from); if (n < 0) n = ends.length; ends[n] = one.until; out.set(one.id, n) }
  return out
}
