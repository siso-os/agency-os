// origin: siso build. Who has room in the coming weeks, in half days: what they promised to customers by the month, what stands in their calendar and on the rota, the days
// they are off, and what is left. Not to the minute: a morning or an afternoon is one half, and two hours in it take it. Pure.
import { weekdayOf } from '@siso-blocks/bos'
import type { Person } from '../base/model.ts'
import type { Monthly } from './kinds.ts'
import { both, isIn, joined, workOf, type Span } from '../calendar/free.ts'
import { HOUR, dayAfter, dayIn, fromWall, timesOf, wallOf, zoneOf } from '../calendar/times.ts'
import { works } from '../base/line.ts'
import { mondayOn } from '../rota/plan.ts'
import { isOver, startOf, termOn, todayOf, type Here } from './deal.ts'
import { rowsOf } from './work.ts'

export const WEEKS = 6
const NOON = 13, TAKES = 2 * HOUR, HALF = 240
export interface RoomWeek { monday: string; /** Half days they work in a week like this. */ of: number; off: number; booked: number; promised: number; /** Below zero: so many too many. */ free: number }
export interface RoomLine { who: Person; weeks: RoomWeek[] }
/** Half days a week a deal takes of each: as somebody wrote it down, else all of it from whoever leads it. */
export function crewOf(one: Monthly, day: string): Record<string, number> {
  if (one.crew && Object.keys(one.crew).length) return one.crew
  const { unit, many } = termOn(one, day)
  return unit === 'hours' ? { [one.whose]: Math.max(1, Math.round((many * 12) / 52 / HALF)) } : {}
}
export const weeksFrom = (today: string, many = WEEKS) => Array.from({ length: many }, (_, n) => dayAfter(mondayOn(today), n * 7))
export function roomOf(here: Here, now: number, many = WEEKS): RoomLine[] {
  const zone = zoneOf(here), today = todayOf(here, now), mondays = weeksFrom(today, many), house = here.one('house', 'house'), usual = workOf(house), last = dayAfter(mondays.at(-1)!, 7), leaves = here.all('leave').filter((one) => one.state === 'yes')
  const deals = here.all('deal'), theirs = new Set(deals.flatMap((one) => [...rowsOf(here, one)])), times = timesOf(here.all('day'), fromWall(wallOf(mondays[0]!), zone), fromWall(wallOf(last), zone), zone).filter((one) => !one.all && !(one.row && theirs.has(one.row)))
  const duties = here.all('duty').filter((one) => !one.off && one.who && dayIn(one.end, zone) >= mondays[0]!)
  return here.all('person').filter(works).map((who): RoomLine => {
    const spans: Span[] = joined([...times.filter((one) => isIn(one, who.id)).map((one) => ({ from: one.start, until: one.end })), ...duties.filter((one) => one.who === who.id).map((one) => ({ from: one.start, until: one.end }))])
    const days = who.work?.days ?? usual.days, own = leaves.filter((one) => one.who === who.id)
    return { who, weeks: mondays.map((monday): RoomWeek => {
      let all = 0, off = 0, booked = 0
      for (let n = 0; n < 7; n++) {
        const day = dayAfter(monday, n); if (!days.includes(weekdayOf(day)) || house?.hours?.other?.[day] === null) continue
        const leave = own.find((one) => one.from <= day && one.until >= day), away = !!who.away && day >= today && who.away.until >= day
        for (const half of ['am', 'pm'] as const) {
          all += 1
          if (away || (leave && (!leave.half || leave.half === half))) { off += 1; continue }
          const at = (hour: number) => fromWall(wallOf(day) + hour * HOUR, zone), span = half === 'am' ? { from: at(0), until: at(NOON) } : { from: at(NOON), until: at(24) }
          if (both(spans, [span]).reduce((n_, one) => n_ + one.until - one.from, 0) >= TAKES) booked += 1
        }
      }
      // Somebody who works half the hours has half the halves; a day off takes its share of those.
      const share = Math.min(1, (who.hours ?? 40) / 40), of = Math.round(all * share), away = Math.min(of, Math.round(off * share)), end = dayAfter(monday, 6)
      const promised = deals.reduce((n, one) => (startOf(one) <= end && !isOver(one, monday) ? n + (crewOf(one, end)[who.id] ?? 0) : n), 0)
      return { monday, of, off: away, booked: Math.min(booked, of - away), promised, free: of - away - Math.min(booked, of - away) - promised }
    }) }
  }).filter((one) => one.weeks.some((week) => week.of)).sort((a, z) => Math.min(...a.weeks.map((one) => one.free)) - Math.min(...z.weeks.map((one) => one.free)) || a.who.name.localeCompare(z.who.name))
}
export const isFull = (one: RoomLine) => one.weeks.some((week) => week.free < 0)
/** Who could take so many half days a week, and from which week on without a break to the end of what is looked at. `from`: not before this day. The soonest first, then whoever has most room. */
export function fits(lines: readonly RoomLine[], need: number, from = ''): { who: Person; monday: string; free: number }[] {
  return lines.flatMap(({ who, weeks }) => { let at = weeks.length; while (at > 0 && weeks[at - 1]!.monday >= from && weeks[at - 1]!.free >= need) at -= 1; return at < weeks.length ? [{ who, monday: weeks[at]!.monday, free: Math.min(...weeks.slice(at).map((one) => one.free)) }] : [] }).sort((a, z) => a.monday.localeCompare(z.monday) || z.free - a.free || a.who.name.localeCompare(z.who.name))
}
