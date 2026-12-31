// origin: siso build. The sums of a rota: how many are in for every quarter of an hour against how many are needed, and what stands in
// the way of a shift. All of it on the clock of the house, counted as if that clock hung in Greenwich (`calendar/times.ts`), so a night
// is as long on the page as it is on the wall, and the hours worked are the real ones. No page here: the tool and the tests ask the same.
import { weekdayOf } from '@siso-blocks/bos'
import type { Day, Duty, Need, Post, Shift, Wage, Wrong } from '../base/model.ts'
import { isIn, type Span } from '../calendar/free.ts'
import { DAY, HOUR, MINUTE, dayAfter, fromWall, keyOf, repeats, timesOf, wall, wallOf, zoneOf } from '../calendar/times.ts'
import { isAbove, isOwner, type World } from '../base/line.ts'
import { holidayOn, type PublicHoliday } from '../time/holidays.ts'

export { DAY, HOUR, MINUTE, dayAfter }
export const SLOT = 15 * MINUTE
/** Between two days of work. */
export const REST = 11 * HOUR
/** A night that ends by then belongs to the day it began on. */
const DAWN = 6 * HOUR

// The clocks change on a quarter of an hour, so one look at the wall does for all of it.
const seen = new Map<string, number>()
const off = (at: number, zone: string) => { const slot = Math.floor(at / SLOT), key = `${zone}${slot}`; let one = seen.get(key); if (one === undefined) { if (seen.size > 20_000) seen.clear(); seen.set(key, one = wall(slot * SLOT, zone) - slot * SLOT) } return one }
/** What the clock of the house shows then. */
export const shown = (at: number, zone: string) => at + off(at, zone)
export const dayAt = (at: number, zone: string) => keyOf(shown(at, zone))
export const mondayOn = (day: string) => dayAfter(day, 1 - weekdayOf(day))
export const weekFrom = (monday: string) => Array.from({ length: 7 }, (_, n) => dayAfter(monday, n))
/** "18:00" is 1080. */
export const minutesOf = (time: string) => { const [h = 0, m = 0] = time.split(':').map(Number); return h * 60 + m }
export const timeOf = (minutes: number) => { const at = ((Math.round(minutes) % 1440) + 1440) % 1440; return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}` }
/** The moment the clock of the house shows that time on that day; past midnight is the next day. */
export const moment = (day: string, minutes: number, zone: string) => fromWall(wallOf(day) + minutes * MINUTE, zone)
export const hoursOf = (one: { start: number; end: number }) => (one.end - one.start) / HOUR

/** Which part of a day is drawn: from `cut` minutes after midnight, `span` minutes long. The hours nobody works are left out, and a day
 *  is cut where the fewest shifts would be, so a night stands whole in the day it began on. */
export interface Axis { cut: number; span: number }
export function axisOf(spans: Span[], least = 12 * 60): Axis {
  const hours = new Array<number>(24).fill(0), cuts = new Array<number>(24).fill(0)
  for (const { from, until } of spans) {
    for (let at = Math.floor(from / HOUR), end = Math.min(Math.ceil(until / HOUR), at + 24); at < end; at++) { const hour = ((at % 24) + 24) % 24; hours[hour]!++; if (at * HOUR > from) cuts[hour]!++ }
  }
  if (!hours.some(Boolean)) return { cut: 8 * 60, span: least }
  let best = 0, start = 0
  for (let from = 0; from < 24; from++) { let n = 0; while (n < 24 && !hours[(from + n) % 24]) n++; if (n > best) { best = n; start = from } }
  if (best < 3) { const few = Math.min(...cuts), cut = [6, 7, 5, 8, 4, 9, 3, 10, 2, 11, 1, 12, 0, 23, 22, 21, 20, 19, 18, 13, 14, 15, 16, 17].find((hour) => cuts[hour] === few)!; return { cut: cut * 60, span: 1440 } }
  const busy = 24 - best, span = Math.min(24, Math.max(least / 60, busy + 1)), pad = Math.min(best - 1, Math.floor((span - busy) / 2))
  return { cut: ((start + best - pad + 24) % 24) * 60, span: span * 60 }
}

export interface Laid { one: Duty; /** Which of the days, and the minutes on it. */ day: number; from: number; until: number }
/** Where shifts stand on those days. */
export function laid(duties: Duty[], days: string[], { cut }: Axis, zone: string): Laid[] {
  const first = wallOf(days[0]!) + cut * MINUTE
  return duties.flatMap((one) => { const from = shown(one.start, zone), day = Math.floor((from - first) / DAY), at = wallOf(days[0]!) + day * DAY; return day < 0 || day >= days.length ? [] : [{ one, day, from: (from - at) / MINUTE, until: (shown(one.end, zone) - at) / MINUTE }] })
}
/** On how many lines they stand when some overlap, and on which one each. */
export function lanes<T extends { from: number; until: number }>(list: T[]): { many: number; of: Map<T, number> } {
  const ends: number[] = [], of = new Map<T, number>()
  for (const one of [...list].sort((a, z) => a.from - z.from || z.until - a.until)) { let lane = ends.findIndex((end) => end <= one.from); if (lane < 0) lane = ends.length; ends[lane] = one.until; of.set(one, lane) }
  return { many: Math.max(1, ends.length), of }
}

export const needsOn = (post: Post, day: string): Need[] => post.dates?.[day] ?? post.needs.filter((one) => one.days.includes(weekdayOf(day)))
export const lasts = (one: Pick<Need, 'from' | 'until'>): [number, number] => { const from = minutesOf(one.from), until = minutesOf(one.until); return [from, until <= from ? until + 1440 : until] }
/** Each time somebody is needed on those days, on the wall. */
export const needSpans = (posts: Post[], days: string[]): (Span & { post: Post; need: Need; day: string })[] => posts.flatMap((post) => days.flatMap((day) => needsOn(post, day).map((need) => { const [from, until] = lasts(need); return { post, need, day, from: wallOf(day) + from * MINUTE, until: wallOf(day) + until * MINUTE } })))

/** In and needed, for every quarter of an hour from `from` on. */
export interface Cover { from: number; slots: number; posts: { id: string; in: number[]; need: number[]; /** Where one stretch ends and the next begins: two shifts, not one. */ turns: Set<number> }[] }
export function coverOf(duties: Duty[], posts: Post[], from: number, until: number, zone: string): Cover {
  const slots = Math.round((until - from) / SLOT), rows = new Map(posts.map((one) => [one.id, { id: one.id, in: new Array<number>(slots).fill(0), need: new Array<number>(slots).fill(0), turns: new Set<number>() }]))
  const add = (list: number[], a: number, z: number, n: number) => { for (let at = Math.max(0, Math.round((a - from) / SLOT)), end = Math.min(slots, Math.round((z - from) / SLOT)); at < end; at++) list[at]! += n }
  for (const one of duties) { const row = one.who && one.post ? rows.get(one.post) : undefined; if (row) add(row.in, shown(one.start, zone), shown(one.end, zone), 1) }
  const days: string[] = []; for (let day = dayAfter(keyOf(from), -1); wallOf(day) < until; day = dayAfter(day)) days.push(day)
  const starts = new Set<string>(), ends: [string, number][] = [], slot = (at: number) => Math.round((at - from) / SLOT)
  for (const { post, need, from: a, until: z } of needSpans(posts, days)) { add(rows.get(post.id)!.need, a, z, need.many); starts.add(`${post.id} ${slot(a)}`); ends.push([post.id, slot(z)]) }
  for (const [id, at] of ends) if (starts.has(`${id} ${at}`)) rows.get(id)!.turns.add(at)
  return { from, slots, posts: [...rows.values()] }
}
/** Somebody is missing: one shift that nobody has. `from` and `until` on the wall. */
export interface Hole extends Span { id: string; post: string }
/** None is longer than this many hours. */
const LONGEST = 10
/** What is missing as shifts somebody could work: one for each who is missing, cut where a day ends and where the next shift takes over. */
export function holesOf(cover: Cover, axis: Axis): Hole[] {
  const out: Hole[] = [], day = DAY / SLOT, first = Math.round(((axis.cut * MINUTE - (cover.from % DAY) + DAY) % DAY) / SLOT)
  for (const { id, in: there, need, turns } of cover.posts) {
    const less = need.map((n, at) => Math.max(0, n - there[at]!))
    for (let layer = 0; layer < 60 && less.some(Boolean); layer++) {
      let start = -1
      for (let at = 0; at <= less.length; at++) {
        if (start >= 0 && (!less[at] || (at - first) % day === 0 || turns.has(at))) {
          const parts = Math.max(1, Math.ceil((at - start) / 4 / LONGEST)), size = Math.round((at - start) / parts / 4) * 4 || at - start
          for (let n = 0; n < parts; n++) { const from = cover.from + (start + n * size) * SLOT; out.push({ id: `${id}~${from / SLOT}~${layer}`, post: id, from, until: cover.from + (n === parts - 1 ? at : start + (n + 1) * size) * SLOT }) }
          start = -1
        }
        if (less[at]) { if (start < 0) start = at; less[at]!-- }
      }
    }
  }
  return out.sort((a, z) => a.from - z.from || a.until - z.until || (a.id < z.id ? -1 : 1))
}

/** Heaviest first. */
export const WRONGS: Wrong[] = ['off', 'twice', 'busy', 'rest', 'cannot', 'hours', 'asked', 'holiday']
/** Those that cannot be done at all, however much somebody wants to. */
export const HARD = new Set<Wrong>(['off', 'twice'])
export interface Trouble { what: Wrong; /** The other shift, or the hours: how long the rest is, how far over. */ with?: Duty; name?: string; hours?: number }
export interface Asked { id?: string; who?: string; start: number; end: number; post?: string }
export interface Rules { /** What stands in the way, heaviest first. */ wrong(one: Asked): Trouble[]; /** Hours planned for somebody that week, without this shift. */ hours(who: string, but?: string): number; agreed(who: string): number; zone: string; /** Public holiday on this day, when the house set a country. */ holiday(day: string): PublicHoliday | undefined; /** They come that day already. */ on(who: string, day: string, but?: string): boolean; /** As if this one stood so, or did not stand at all. */ set(id: string, one?: Duty): void }
/** Looked up once for a week, asked for every piece on it and for each step of one that is held. `duties` reach over its edges. */
export function rulesOf(box: World, duties: Duty[], monday: string): Rules {
  const zone = zoneOf(box), from = moment(monday, 0, zone), until = moment(dayAfter(monday, 7), 0, zone), people = new Map(box.all('person').map((one) => [one.id, one])), posts = new Map(box.all('post').map((one) => [one.id, one]))
  const by = new Map<string, Duty[]>(), days = new Map<string, Day[]>(), today = dayAt(Date.now(), zone)
  const add = (one: Duty) => { if (one.who && !one.off && one.end > from - 2 * DAY && one.start < until + 2 * DAY) { const list = by.get(one.who); if (list) list.push(one); else by.set(one.who, [one]) } }
  for (const one of duties) add(one)
  // What the team does every week is part of the work; what happens once, or is somebody's own, is in its way.
  for (const one of timesOf(box.all('day').filter((day) => !day.all && day.people.length && (!repeats(day) || day.private)), from - DAY, until + DAY, zone)) for (const who of one.people) if (isIn(one, who)) { const list = days.get(who); if (list) list.push(one); else days.set(who, [one]) }
  const leaves = box.all('leave').filter((one) => one.state !== 'no'), agreed = (who: string) => people.get(who)?.hours ?? 40
  const house = box.one('house', 'house'), country = house?.off?.country, holiday = (day: string) => holidayOn(country, day)
  const hours = (who: string, but?: string) => (by.get(who) ?? []).reduce((n, one) => (one.id !== but && one.start >= from && one.start < until ? n + hoursOf(one) : n), 0)
  const wrong = (one: Asked): Trouble[] => {
    const { who } = one, person = who ? people.get(who) : undefined, out: Trouble[] = []
    if (!who || !person) return out
    const day = dayAt(one.start, zone), last = keyOf(shown(one.end, zone) - DAWN - 1), on = last > day ? [day, last] : [day]
    if (person.away && on.some((each) => each >= today && each <= person.away!.until)) out.push({ what: 'off' })
    else for (const leave of leaves) if (leave.who === who && on.some((each) => leave.from <= each && leave.until >= each)) out.push({ what: leave.state === 'yes' ? 'off' : 'asked' })
    const pub = on.map(holiday).find(Boolean)
    if (pub) out.push({ what: 'holiday', name: house?.lang === 'vi' ? pub.vi : pub.en })
    for (const other of by.get(who) ?? []) {
      if (other.id === one.id) continue
      if (other.start < one.end && other.end > one.start) out.push({ what: 'twice', with: other })
      else if (dayAt(other.start, zone) !== day) { const gap = one.start >= other.end ? one.start - other.end : other.start - one.end; if (gap < REST) out.push({ what: 'rest', with: other, hours: gap / HOUR }) }
    }
    const meets = days.get(who)?.find((each) => each.start < one.end && each.end > one.start)
    if (meets) out.push({ what: 'busy', name: meets.title })
    const post = one.post ? posts.get(one.post) : undefined
    if (post?.who.length && !post.who.includes(who)) out.push({ what: 'cannot', name: post.name })
    if (one.start >= from && one.start < until) { const all = hours(who, one.id) + hoursOf(one); if (all > agreed(who) + .01) out.push({ what: 'hours', hours: all - agreed(who) }) }
    return out.sort((a, z) => WRONGS.indexOf(a.what) - WRONGS.indexOf(z.what))
  }
  return { wrong, hours, agreed, zone, holiday, on: (who, day, but) => !!by.get(who)?.some((one) => one.id !== but && dayAt(one.start, zone) === day), set: (id, one) => { for (const [who, list] of by) { const at = list.findIndex((each) => each.id === id); if (at >= 0) by.set(who, list.toSpliced(at, 1)) } if (one) add(one) } }
}

/** What a shift was in truth, from the clock somebody pressed. Those who never press one are not judged by it. */
export interface Truth { from?: number; until?: number; /** Minutes. */ late?: number; early?: number; stayed?: number; /** It has begun, and there is nobody. */ missing?: boolean; now?: boolean }
const NEAR = 5
export function truthOf(one: Duty, shifts: Shift[], now: number): Truth | undefined {
  if (!one.who || one.start > now) return
  const own = shifts.filter((each) => each.who === one.who), near = own.filter((each) => each.start < one.end && (each.end ?? now) > one.start - HOUR && each.start > one.start - 6 * HOUR)
  if (!own.some((each) => each.start > one.start - 14 * DAY && each.start < one.end)) return
  if (!near.length) return now - one.start > NEAR * MINUTE ? { missing: true, late: Math.floor((Math.min(now, one.end) - one.start) / MINUTE), now: one.end > now } : undefined
  const from = Math.min(...near.map((each) => each.start)), runs = near.some((each) => each.end === undefined), until = runs ? now : Math.max(...near.map((each) => each.end!)), over = (n: number) => { const minutes = Math.round(n / MINUTE); return minutes > NEAR ? minutes : undefined }
  return { from, until, late: over(from - one.start), early: runs ? undefined : over(one.end - until), stayed: over(until - one.end), now: runs }
}

/** What people cost is for an owner, and for whoever is above them. */
export const seesPay = (box: World, me: string, who: string) => isOwner(box.one('person', me)) || (who !== 'week' && who !== me && !box.one('person', me)?.agent && isAbove(box, me, who))
export function costOf(box: World, me: string, duties: Duty[], wages: Wage[]): { cents: number; most?: number; /** Those whose hour has no price yet. */ blank: number } | undefined {
  const by = new Map(wages.map((one) => [one.id, one.cents])), most = seesPay(box, me, 'week') ? by.get('week') : undefined, people = new Set(duties.flatMap((one) => one.who ?? []).filter((id) => seesPay(box, me, id)))
  if (!people.size && most === undefined) return
  let cents = 0
  for (const one of duties) if (one.who && people.has(one.who)) cents += hoursOf(one) * (by.get(one.who) ?? 0)
  return { cents: Math.round(cents), most, blank: [...people].filter((id) => !by.has(id)).length }
}
