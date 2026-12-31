// origin: siso build. When things happen. An event that repeats is kept once and worked out for the days asked for, on the clock of the
// house's zone: nine stays nine when the clocks change. No page here, so a server and an agent ask the same.
import { nextRepeats, weekdayOf, type Repeat } from '@siso-blocks/bos'
import { toTheEnd, type Bites } from '../base/bites.ts'
import type { Box } from '../base/box.ts'
import type { Day } from '../base/model.ts'
import { DAY, wall, fromWall, keyOf, wallOf, dayAfter, dayIn, zoneOf } from './clock.ts'

export * from './clock.ts'

/** One time of an event. `root` is what is kept, `on` the day of it for one that repeats. */
export interface Time extends Day { root: string; on?: string }
export const repeats = (one: Day) => !!one.repeat && one.repeat.every !== 'never'
export const rootOf = (id: string): [root: string, on?: string] => { const [root = id, on] = id.split('~'); return [root, on] }
const timeOn = (one: Day, on: string, zone: string): Time => {
  const first = wall(one.start, zone), start = wallOf(on) + (first - wallOf(keyOf(first)))
  return { ...one, id: `${one.id}~${on}`, root: one.id, on, start: fromWall(start, zone), end: fromWall(start + wall(one.end, zone) - first, zone) }
}
/** Everything that touches these days, first come first. */
export function timesOf(days: Day[], from: number, until: number, zone: string): Time[] {
  return toTheEnd(timesInBites(days, from, until, zone))
}
export function* timesInBites(days: Day[], from: number, until: number, zone: string): Bites<Time[]> {
  const out: Time[] = [], meets = (one: Day) => one.start < until && (one.end > from || one.start >= from)
  for (const [index, one] of days.entries()) {
    if (index % 100 === 0) yield
    if (one.cancelled) continue
    if (!repeats(one)) { if (meets(one)) out.push({ ...one, root: one.id }); continue }
    if (one.start >= until) continue
    const start = dayIn(one.start, zone), last = dayIn(until, zone), stop = one.repeat!.until && one.repeat!.until < last ? one.repeat!.until : last, back = Math.ceil((one.end - one.start) / DAY) + 1
    for (const on of nextRepeats({ ...one.repeat!, until: stop }, start, dayAfter(dayIn(from, zone), -back), Math.ceil((until - from) / DAY) + back + 2)) { yield; if (one.skip?.[on]) continue; const time = timeOn(one, on, zone); if (meets(time)) out.push(time) }
  }
  return out.sort((a, z) => a.start - z.start || z.end - a.end)
}
export const timesIn = (box: Pick<Box, 'one' | 'all'>, from: number, until: number) => timesOf(box.all('day'), from, until, zoneOf(box))
/** An event by its address. A repeating one without a day is its next time, or its last. */
export function timeBy(box: Pick<Box, 'one'>, id: string | undefined, now = Date.now()): Time | undefined {
  if (!id) return
  const [root, on] = rootOf(id), one = box.one('day', root), zone = zoneOf(box)
  if (!one) return
  if (!repeats(one)) return { ...one, root }
  const start = dayIn(one.start, zone), day = on ?? firstOn(one, dayIn(now, zone), zone) ?? start
  return (on && (one.skip?.[on] || nextRepeats(one.repeat!, start, on, 1)[0] !== on)) ? undefined : timeOn(one, day, zone)
}
/** The first day from `from` on that it does fall on. */
export const firstOn = (one: Day, from: string, zone: string) => nextRepeats(one.repeat!, dayIn(one.start, zone), from, 1 + Object.keys(one.skip ?? {}).length).find((day) => !one.skip?.[day])
/** The last day it touches: the end of a whole day is the midnight after it. */
export const lastMoment = (one: { start: number; end?: number }) => Math.max(one.start, (one.end ?? one.start) - 1)
/** The same rule for an event that now falls on another day: Tuesdays become Wednesdays, the 14th becomes the 15th. */
export function turned(repeat: Repeat, was: string, now: string): Repeat {
  if (was === now) return repeat
  if (repeat.every === 'month') return repeat.date === undefined ? repeat : { ...repeat, date: Number(now.slice(8)) }
  if (repeat.every !== 'week' || !repeat.days?.length) return repeat
  const from = weekdayOf(was), to = weekdayOf(now)
  return repeat.days.includes(from) ? { ...repeat, days: [...new Set(repeat.days.map((one) => (one === from ? to : one)))].sort((a, z) => a - z) } : repeat
}
/** From ten in the evening until seven nobody is rung, and a phone holds its peace (`server/phone.ts`). It goes past midnight. */
export const NIGHT = { from: 22, until: 7 }
export const isNight = (shown: number) => { const hour = new Date(shown).getUTCHours(); return hour >= NIGHT.from || hour < NIGHT.until }
