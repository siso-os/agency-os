// origin: siso build. Who could stand in every hole. The same people and the same holes give the same answer every time: the hole with
// the fewest who can is filled first, and among those who can it goes by the hours they still have, by who had the late ones and the
// weekends last month, and by who does it anyway. Nobody is put where a rule says no.
import { weekdayOf } from '@siso-blocks/bos'
import type { Duty, Person, Post, Wrong } from '../base/model.ts'
import { fromWall, wallOf, zoneOf } from '../calendar/times.ts'
import { works, type World } from '../base/line.ts'
import { DAY, HOUR, SLOT, coverOf, dayAt, dayAfter, holesOf, hoursOf, lasts, moment, needsOn, rulesOf, shown, type Asked, type Axis, type Rules, type Trouble } from './plan.ts'

/** Why this one: a word, and its figure. */
export interface Why { what: 'only' | 'late' | 'weekend' | 'usual' | 'room' | 'stays'; n?: number }
export interface Put extends Asked { id: string; who: string; post?: string; why: Why; /** The shift it goes into: an open one, or their own that gets longer. */ into?: string; place?: string }
export interface Blank extends Asked { id: string; into?: string; place?: string }
const LONGEST = 10, SHORT = 3 * HOUR

/** Late is past ten at night. */
export const isLate = (one: Asked, zone: string) => { const from = shown(one.start, zone), day = Math.floor(from / DAY) * DAY; return shown(one.end, zone) > day + 22 * HOUR }
export const isWeekend = (one: Asked, zone: string) => weekdayOf(dayAt(one.start, zone)) > 5

/** What is missing, as shifts somebody could work: one for each who is missing, none longer than a day's work. */
export function blanksOf(duties: Duty[], posts: Post[], days: string[], { cut, span }: Axis, zone: string, now: number): Blank[] {
  const from = wallOf(days[0]!) + cut * 60_000, until = wallOf(days.at(-1)!) + cut * 60_000 + DAY, open = duties.filter((one) => !one.who && !one.off)
  const out: Blank[] = open.filter((one) => one.start > now && shown(one.start, zone) >= from && shown(one.start, zone) < until).map((one) => ({ id: one.id, into: one.id, start: one.start, end: one.end, post: one.post, place: one.place }))
  return [...out, ...holesOf(openTaken(duties, posts, from, until, zone), { cut, span }).flatMap((one) => { const start = Math.max(fromWall(one.from, zone), Math.ceil(now / (4 * SLOT)) * 4 * SLOT), end = fromWall(one.until, zone); return end - start < SLOT * 2 ? [] : [{ id: one.id, start, end, post: one.post }] })].sort((a, z) => a.start - z.start || a.end - z.end || (a.id < z.id ? -1 : 1))
}
/** An open one is somebody already asked for: what is missing is counted as if it were taken. */
export const openTaken = (duties: Duty[], posts: Post[], from: number, until: number, zone: string) => coverOf(duties.map((one) => (one.who || one.off ? one : { ...one, who: '?' })), posts, from, until, zone)

interface Past { late: number; weekend: number; posts: Map<string, number>; days: Set<string> }
/** The four weeks before, and this one as it stands. */
function pastOf(duties: Duty[], monday: string, zone: string): Map<string, Past> {
  const from = moment(dayAfter(monday, -28), 0, zone), until = moment(dayAfter(monday, 7), 0, zone), out = new Map<string, Past>()
  for (const one of duties) if (one.who && !one.off && one.start >= from && one.start < until) count(out, one as Asked & { who: string }, zone, 1)
  return out
}
function count(all: Map<string, Past>, one: Asked & { who: string }, zone: string, n: 1 | -1) {
  let past = all.get(one.who); if (!past) all.set(one.who, past = { late: 0, weekend: 0, posts: new Map(), days: new Set() })
  if (isLate(one, zone)) past.late += n; if (isWeekend(one, zone)) past.weekend += n
  if (one.post) { past.posts.set(one.post, (past.posts.get(one.post) ?? 0) + n); if (n > 0) past.days.add(`${one.post} ${weekdayOf(dayAt(one.start, zone))}`) }
}
const NONE: Past = { late: 0, weekend: 0, posts: new Map(), days: new Set() }
/** Lower comes first. */
function worth(one: Asked, who: Person, rules: Rules, past: Past): number {
  const agreed = who.hours ?? 40, after = agreed ? (rules.hours(who.id, one.id) + hoursOf(one)) / agreed : 9
  return after * 100 + (isLate(one, rules.zone) ? past.late * 14 : 0) + (isWeekend(one, rules.zone) ? past.weekend * 18 : 0) - (one.post && past.days.has(`${one.post} ${weekdayOf(dayAt(one.start, rules.zone))}`) ? 16 : one.post && past.posts.get(one.post) ? 7 : 0)
}
function because(one: Asked, who: Person, rules: Rules, all: Map<string, Past>, others: Person[]): Why {
  const past = all.get(who.id) ?? NONE, less = (what: 'late' | 'weekend') => others.every((each) => each === who || (all.get(each.id) ?? NONE)[what] > past[what])
  if (others.length === 1) return { what: 'only' }
  if (isWeekend(one, rules.zone) && less('weekend')) return { what: 'weekend', n: past.weekend }
  if (isLate(one, rules.zone) && less('late')) return { what: 'late', n: past.late }
  if (one.post && past.days.has(`${one.post} ${weekdayOf(dayAt(one.start, rules.zone))}`)) return { what: 'usual', n: weekdayOf(dayAt(one.start, rules.zone)) }
  return { what: 'room', n: Math.max(0, (who.hours ?? 40) - rules.hours(who.id, one.id)) }
}

export interface Pick { who: Person; why?: Why; wrong: Trouble[] }
/** Everybody for one shift, the best first, and those with something in the way after them. */
export function picks(box: World, duties: Duty[], one: Asked, monday: string, may: (who: string) => boolean): Pick[] {
  const rules = rulesOf(box, duties, monday), past = pastOf(duties, monday, rules.zone), all = box.all('person').filter((who) => works(who) && may(who.id)).map((who) => ({ who, wrong: rules.wrong({ ...one, who: who.id }) })), can = all.filter((each) => !each.wrong.length).map((each) => each.who)
  const rank = (each: Pick) => (each.wrong.length ? 10_000 + each.wrong.reduce((n, wrong) => n + WEIGHS[wrong.what], 0) * 100 : 0) + worth(one, each.who, rules, past.get(each.who.id) ?? NONE)
  return all.map((each): Pick => ({ ...each, why: each.wrong.length ? undefined : because(one, each.who, rules, past, can) })).map((each) => ({ each, at: rank(each) })).sort((a, z) => a.at - z.at).map(({ each }) => each)
}
const WEIGHS: Record<Wrong, number> = { holiday: 1, hours: 1, asked: 2, rest: 3, busy: 4, cannot: 6, twice: 9, off: 12 }

export interface Filled { puts: Put[]; /** Nobody can. */ left: Blank[] }
/** The whole week at once. `may`: whom the one who asks plans for. */
export function fill(box: World, duties: Duty[], days: string[], axis: Axis, monday: string, may: (who: string) => boolean, now = Date.now()): Filled {
  const zone = zoneOf(box), posts = box.all('post').filter((one) => !one.bin), people = box.all('person').filter((one) => works(one) && may(one.id)), past = pastOf(duties, monday, zone)
  let blanks = blanksOf(duties, posts, days, axis, zone, now)
  const puts: Put[] = [], left: Blank[] = [], rules = rulesOf(box, duties, monday)
  const stand = (put: Put) => { const id = put.into ?? put.id; rules.set(id, { id, who: put.who, start: put.start, end: put.end, post: put.post, by: '', at: 0 }) }
  const lay = (put: Put) => { stand(put); puts.push(put); count(past, put, zone, 1) }
  // Nobody comes twice on one day.
  const can = (one: Blank, who: string) => !rules.wrong({ ...one, id: one.into, who }).length && !rules.on(who, dayAt(one.start, zone), one.into)
  // An hour or two at the edge is no shift of its own: whoever stands beside it stays, or comes sooner.
  blanks = blanks.filter((one) => {
    if (one.into || one.end - one.start >= SHORT) return true
    const beside = duties.filter((other) => other.who && other.post === one.post && may(other.who) && (other.end === one.start || other.start === one.end) && other.start > now && !puts.some((put) => put.into === other.id)).map((other) => ({ other, asked: { ...other, start: Math.min(other.start, one.start), end: Math.max(other.end, one.end) } })).filter(({ asked }) => hoursOf(asked) <= LONGEST && !rules.wrong(asked).length).sort((a, z) => hoursOf(a.asked) - hoursOf(z.asked))[0]
    if (!beside) return true
    lay({ id: one.id, into: beside.other.id, who: beside.other.who!, start: beside.asked.start, end: beside.asked.end, post: one.post, place: beside.other.place, why: { what: 'stays', n: hoursOf(one) } }); return false
  })
  const fits = new Map(blanks.map((one) => [one.id, new Set(people.filter((who) => can(one, who.id)).map((who) => who.id))]))
  const again = (who: string) => { for (const one of blanks) { const set = fits.get(one.id)!; if (set.has(who) && !can(one, who)) set.delete(who) } }
  while (blanks.length) {
    const one = blanks.reduce((best, each) => (fits.get(each.id)!.size < fits.get(best.id)!.size ? each : best)), free = people.filter((who) => fits.get(one.id)!.has(who.id))
    blanks = blanks.filter((each) => each !== one)
    if (!free.length) { if (!swap(one)) left.push(one); continue }
    const who = free.map((each) => ({ each, at: worth(one, each, rules, past.get(each.id) ?? NONE) })).reduce((a, z) => (z.at < a.at ? z : a)).each
    lay({ ...one, who: who.id, why: because(one, who, rules, past, free) }); again(who.id)
  }
  /** Nobody is free, but somebody is on another of these that a third could do. */
  function swap(one: Blank): boolean {
    for (const put of puts) {
      if (put.why.what === 'stays') continue
      rules.set(put.into ?? put.id)
      const next = !can(one, put.who) ? [] : people.filter((who) => who.id !== put.who && can({ ...put, into: put.into ?? put.id }, who.id))
      if (!next.length) { stand(put); continue }
      const who = next.map((each) => ({ each, at: worth(put, each, rules, past.get(each.id) ?? NONE) })).reduce((a, z) => (z.at < a.at ? z : a)).each, was = put.who
      count(past, put, zone, -1); put.who = who.id; put.why = because(put, who, rules, past, next); stand(put); count(past, put, zone, 1)
      lay({ ...one, who: was, why: { what: 'only' } }); again(was); again(who.id)
      return true
    }
    return false
  }
  return { puts: puts.sort((a, z) => a.start - z.start || (a.id < z.id ? -1 : 1)), left }
}

/** What somebody most likely works that day: as on that weekday lately, else as last time, else what is needed. */
export function usualFor(duties: Duty[], posts: Post[], who: string | undefined, post: string | undefined, day: string, zone: string): { from: number; until: number; post?: string; place?: string } {
  const own = duties.filter((one) => one.who && (who ? one.who === who : true) && (post ? one.post === post : true) && dayAt(one.start, zone) < day).sort((a, z) => z.start - a.start), last = own.find((one) => weekdayOf(dayAt(one.start, zone)) === weekdayOf(day)) ?? own[0]
  if (last && (who || post)) { const at = wallOf(dayAt(last.start, zone)); return { from: (shown(last.start, zone) - at) / 60_000, until: (shown(last.end, zone) - at) / 60_000, post: post ?? last.post, place: last.place } }
  for (const each of posts) if ((!post || each.id === post) && (!who || !each.who.length || each.who.includes(who))) { const need = needsOn(each, day)[0]; if (need) { const [from, until] = lasts(need); return { from, until, post: each.id } } }
  return { from: 9 * 60, until: 17 * 60, post: post ?? posts.find((each) => who && each.who.includes(who))?.id ?? posts[0]?.id }
}
