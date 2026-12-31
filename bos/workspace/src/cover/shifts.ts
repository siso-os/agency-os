// origin: siso build. The parts of a day on the shift desk, as the house names them, and in which of them an account must be covered. On the clock of the
// house. A night that begins after midnight belongs to the day before it. No page here.
import type { CoverShift, Desk, House, ShiftKey } from '../base/model.ts'
import { DAY, dayAfter, dayIn, zoneOf } from '../base/clock.ts'
import { both, type Span } from '../calendar/free.ts'
import { openSpans } from '../inbox/opening.ts'
import { minutesOf, moment } from '../rota/plan.ts'

export type Has = Pick<import('../base/box.ts').Box, 'one' | 'all'>
export const USUAL_SHIFTS: CoverShift[] = [{ id: 'early', from: '06:00', until: '12:00' }, { id: 'day', from: '12:00', until: '18:00' }, { id: 'late', from: '18:00', until: '00:00' }, { id: 'night', from: '00:00', until: '06:00' }]
export const KEYS: ShiftKey[] = ['early', 'day', 'late', 'night']
/** So many accounts one person has at once, until the house says otherwise. */
export const MOST = 3
export const mostOf = (house: House | undefined) => house?.desk?.most ?? MOST
export const shiftsOf = (house: House | undefined): CoverShift[] => { const own = house?.desk?.shifts; return own?.length ? own : USUAL_SHIFTS }

export function spanOf(shifts: CoverShift[], id: ShiftKey, day: string, zone: string): Span {
  const one = shifts.find((each) => each.id === id) ?? USUAL_SHIFTS.find((each) => each.id === id)!, first = minutesOf(shifts[0]?.from ?? '06:00')
  const from = minutesOf(one.from) + (minutesOf(one.from) < first ? 1440 : 0), end = minutesOf(one.until), until = end + 1440 * Math.ceil((from + 1 - end) / 1440)
  return { from: moment(day, from, zone), until: moment(day, until, zone) }
}
export interface At { day: string; shift: ShiftKey; from: number; until: number }
/** Every part of these days, in their order. */
export const partsOf = (box: Has, day: string, days = 1): At[] => { const shifts = shiftsOf(box.one('house', 'house')), zone = zoneOf(box); return Array.from({ length: days }, (_, n) => dayAfter(day, n)).flatMap((on) => shifts.map((one) => ({ day: on, shift: one.id, ...spanOf(shifts, one.id, on, zone) }))) }
/** The part of the day it is now; in a gap between two, the next one. */
export function partNow(box: Has, now: number): At { const all = partsOf(box, dayAfter(dayIn(now, zoneOf(box)), -1), 3).sort((a, z) => a.from - z.from); return all.find((one) => one.from <= now && now < one.until) ?? all.find((one) => one.from > now)! }
/** The one after it. */
export const partAfter = (box: Has, at: Pick<At, 'day' | 'shift'>): At => { const all = partsOf(box, at.day, 2), n = all.findIndex((one) => one.day === at.day && one.shift === at.shift); return all[n + 1]! }
export const partBefore = (box: Has, at: Pick<At, 'day' | 'shift'>): At => { const all = partsOf(box, dayAfter(at.day, -1), 2), n = all.findIndex((one) => one.day === at.day && one.shift === at.shift); return all[n - 1]! }

const hoursHouse = (box: Has, desk: Desk) => ({ hours: desk.hours, zone: zoneOf(box) })
/** Must somebody be on this account then? As soon as its hours touch that part of the day by a quarter of an hour. */
export const needs = (box: Has, desk: Desk, { from, until }: Span): boolean => !desk.off && both(openSpans(hoursHouse(box, desk), from - DAY, until), [{ from, until }]).some((one) => one.until - one.from >= 900_000)
/** The hours of an account, to count a wait by (`inbox/threads.ts` waited). */
export const doorsOf = hoursHouse
