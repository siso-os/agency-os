// origin: siso build. When we answer, on the clock of the house: the hours of each day, the days that are not as the others, and how much of a wait
// fell in them. Somebody who writes at night waits from the morning on.
import { weekdayOf } from '@siso-blocks/bos'
import type { Hours, House, Otherwise } from '../base/model.ts'
import { DAY, MINUTE, dayAfter, dayIn, fromWall, wallOf } from '../base/clock.ts'
import { both, type Span } from '../calendar/free.ts'

export const USUAL_HOURS: Hours = { days: [1, 2, 3, 4, 5], from: '09:00', until: '18:00', soon: 60 }
/** What is asked of the house here, so a test needs no whole one. */
export type Doors = Pick<House, 'hours' | 'zone'>
export const hoursOf = (house: Partial<Doors> | undefined): Hours => house?.hours ?? USUAL_HOURS
const minutesIn = (clock: string) => { const [hour = 0, minute = 0] = clock.split(':').map(Number); return (hour * 60 + minute) * MINUTE }
export type Week = { days: number[]; from: string; until: string; other?: Otherwise }
/** The hours the doors are open, on the clock of the house. Open until two belongs to the evening before, and so does a day that is not as the others. */
export function openSpans(house: Partial<Doors> | undefined, from: number, until: number, own?: Week): Span[] {
  const zone = house?.zone ?? '', usual: Week = hoursOf(house), out: Span[] = []
  const on = (day: string, a: string, z: string): Span => { const first = minutesIn(a), last = minutesIn(z); return { from: fromWall(wallOf(day) + first, zone), until: fromWall(wallOf(day) + (last <= first ? last + DAY : last), zone) } }
  const of = (week: Week, day: string) => { const other = week.other?.[day]; return other === null ? [] : other ? [on(day, other.from, other.until)] : week.days.includes(weekdayOf(day)) ? [on(day, week.from, week.until)] : [] }
  for (let day = dayAfter(dayIn(from, zone), -1), last = dayIn(until, zone), n = 0; day <= last && n < 400; day = dayAfter(day), n++) {
    // The house shut, or open for less, holds for whatever has hours of its own as well.
    const some = own ? of(own, day) : of(usual, day)
    out.push(...(own && usual.other && day in usual.other ? both(some, of(usual, day)) : some))
  }
  return out.filter((one) => one.until > one.from && one.until > from && one.from < until)
}
export const isOpen = (house: Partial<Doors> | undefined, now = Date.now()): boolean => openSpans(house, now, now + 1).length > 0
/** How much of this time we were open, up to a month of it. A house that is never open counts every minute: nobody waits for ever because of that. */
export function openFor(house: Partial<Doors> | undefined, from: number, now: number): number {
  if (!hoursOf(house).days.length) return Math.max(0, now - from)
  const start = Math.max(from, now - 31 * DAY)
  return openSpans(house, start, now).reduce((n, one) => n + Math.min(one.until, now) - Math.max(one.from, start), 0)
}
