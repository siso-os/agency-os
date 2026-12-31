// origin: siso build. A week of somebody day by day: the hours, what they sold, and who worked beside them. Who was beside them is read from the rota as everybody was
// told it for that day, so whoever left or was taken off later still stands on the days before.
import type { Box } from '../base/box.ts'
import type { Duty, Shift, Week } from '../base/model.ts'
import { dayAfter, dayIn, fromWall, wallOf, zoneOf } from '../calendar/times.ts'
import { minutesIn } from '../time/hours.ts'
import { rested } from './run.ts'
import { soldBy, soldOn } from './sold.ts'

type Here = Pick<Box, 'all' | 'one'>
export interface WeekDay { day: string; minutes: number; /** Of it, taken off for breaks nobody wrote down. */ off: number; shifts: Shift[]; /** What they sold after returns, and in how many sales. */ sold: number; sales: number; beside: string[] }
/** `duties`: the rota as whoever looks may know it (`rota/who.ts`). */
export function weekDays(here: Here, week: Pick<Week, 'who' | 'monday'>, duties: readonly Duty[], now = Date.now()): WeekDay[] {
  const { who, monday } = week, zone = zoneOf(here), moment = (day: string) => fromWall(wallOf(day), zone), his = here.all('shift').filter((one) => one.who === who), less = rested(here, who, his), last = dayAfter(monday, 6)
  const lines = soldBy(here)(who).filter((one) => one.day >= monday && one.day <= last)
  return Array.from({ length: 7 }, (_, n): WeekDay => {
    const day = dayAfter(monday, n), from = moment(day), until = moment(dayAfter(day)), on = (one: Shift) => one.start < until && (one.end ?? now) > from, count = (all: Shift[]) => all.reduce((sum, one) => sum + minutesIn(one, from, until, now), 0), minutes = count(his), { net, sales } = soldOn(lines, day)
    return { day, minutes, off: minutes - count(less), shifts: his.filter(on).sort((a, z) => a.start - z.start), sold: net, sales, beside: besideOn(duties, who, day, zone) }
  })
}
/** Two shifts stand beside each other when they are at one place; where nobody writes places down, when they are at one post. */
const near = (a: Duty, z: Duty) => (a.place || z.place ? a.place === z.place : a.post === z.post)
/** Whoever had a shift at the same time and in the same place on a day, in the order they began. */
export function besideOn(duties: readonly Duty[], who: string, day: string, zone: string): string[] {
  const told = duties.filter((one) => one.who && !one.off && dayIn(one.start, zone) === day), mine = told.filter((one) => one.who === who)
  return [...new Set(told.filter((one) => one.who !== who && mine.some((each) => each.start < one.end && each.end > one.start && near(each, one))).sort((a, z) => a.start - z.start).map((one) => one.who!))]
}
