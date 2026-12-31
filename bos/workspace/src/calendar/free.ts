// origin: siso build. Who is busy, who is off, and the hours that everybody has. No page here: a tool for agents asks the same.
import { weekdayOf } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { Day, House, Person } from '../base/model.ts'
import { DAY, HOUR, MINUTE, dayAfter, dayIn, fromWall, repeats, timesOf, wallOf, zoneOf, type Time } from './times.ts'

type Here = Pick<Box, 'one' | 'all'>
export interface Span { from: number; until: number }
/** Laid together where they touch, in order. */
export function joined(spans: Span[]): Span[] {
  const out: Span[] = []
  for (const one of [...spans].filter((each) => each.until > each.from).sort((a, z) => a.from - z.from)) { const last = out.at(-1); if (last && one.from <= last.until) last.until = Math.max(last.until, one.until); else out.push({ ...one }) }
  return out
}
/** What is left of some spans without others. */
export function without(spans: Span[], taken: Span[]): Span[] {
  let left = joined(spans)
  for (const one of joined(taken)) left = left.flatMap((each) => (one.until <= each.from || one.from >= each.until ? [each] : [{ from: each.from, until: one.from }, { from: one.until, until: each.until }].filter((part) => part.until > part.from)))
  return left
}
/** Only what is in both. */
export const both = (a: Span[], z: Span[]): Span[] => joined(a).flatMap((one) => joined(z).flatMap((two) => { const from = Math.max(one.from, two.from), until = Math.min(one.until, two.until); return until > from ? [{ from, until }] : [] }))

export const workOf = (house: House | undefined) => house?.work ?? { from: 9, until: 18, days: [1, 2, 3, 4, 5] }
/** Off that day: their page says so, or days off that were agreed. */
export const offOn = (box: Here, one: Person, day: string, today = dayIn(Date.now(), zoneOf(box))) => (!!one.away && one.away.until >= day && day >= today) || box.all('leave').some((off) => off.who === one.id && off.state === 'yes' && off.from <= day && off.until >= day)
/** The hours somebody works, on the clock where they are, without the days they are off. */
export function hoursOf(box: Here, one: Person, from: number, until: number): Span[] {
  const work = workOf(box.one('house', 'house')), zone = one.zone || zoneOf(box), out: Span[] = [], now = dayIn(Date.now(), zone)
  for (let day = dayIn(from, zone), last = dayIn(until, zone), n = 0; day <= last && n < 100; day = dayAfter(day), n++) if (work.days.includes(weekdayOf(day)) && !offOn(box, one, day, now)) out.push({ from: fromWall(wallOf(day) + work.from * HOUR, zone), until: fromWall(wallOf(day) + work.until * HOUR, zone) })
  return both(out, [{ from, until }])
}
/** They are there then, unless they said no. */
export const isIn = (one: Day, who: string) => one.people.includes(who) && one.says?.[who] !== 'no'
/** The hours all of them have, and all the rooms and cars asked for, at least this long. */
export function freeFor(box: Here, who: string[], from: number, until: number, minutes: number, { books = [], not }: { books?: string[]; /** An event that does not count: the one being moved. */ not?: string } = {}): Span[] {
  const times = timesOf(box.all('day'), from, until, zoneOf(box)).filter((one) => one.root !== not), taken = times.filter((one) => who.some((id) => isIn(one, id)) || books.some((id) => one.books?.includes(id))).map((one) => ({ from: one.start, until: one.end }))
  let open: Span[] = [{ from, until }]
  for (const id of who) { const one = box.one('person', id); if (one && !one.agent) open = both(open, hoursOf(box, one, from, until)) }
  if (!who.some((id) => !box.one('person', id)?.agent)) { const house = box.one('house', 'house'); open = both(open, hoursOf(box, { id: '', zone: house?.zone } as Person, from, until)) }
  return without(open, taken).filter((one) => one.until - one.from >= minutes * MINUTE)
}
export interface Clash { who?: string; book?: string; with?: Time; /** Off that day. */ off?: boolean }
/** What stands in the way of an event as it would be: somebody busy or off, a room that is taken. One that repeats is tried for half a year. */
export function clashes(box: Here, day: Day): Clash[] {
  const zone = zoneOf(box), ahead = repeats(day) ? 182 * DAY : 0, own = timesOf([day], day.start, day.end + ahead, zone), others = timesOf(box.all('day').filter((one) => one.id !== day.id), day.start, day.end + ahead, zone), out: Clash[] = []
  const meets = (one: Time) => others.filter((other) => other.start < one.end && other.end > one.start)
  for (const book of day.books ?? []) for (const one of own) { const found = meets(one).find((other) => other.books?.includes(book)); if (found) { out.push({ book, with: found }); break } }
  for (const who of day.people) {
    const person = box.one('person', who), first = own[0]
    if (!person || !first) continue
    if (offOn(box, person, dayIn(first.start, zone))) { out.push({ who, off: true }); continue }
    const found = day.all ? undefined : meets(first).find((other) => !other.all && isIn(other, who))
    if (found) out.push({ who, with: found })
  }
  return out
}
