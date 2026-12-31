// origin: siso build. A week as it is drawn: which part of a day, who stands on which line, where every piece goes, and what is missing.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import type { Box } from '../base/box.ts'
import type { Duty, Lang, Person, Post } from '../base/model.ts'
import { DAY, wallOf, zoneOf } from '../calendar/times.ts'
import { works } from '../base/line.ts'
import { openTaken, type Put } from './fill.ts'
import { MINUTE, axisOf, coverOf, dayAt, dayAfter, holesOf, laid, lanes, moment, needSpans, rulesOf, shown, truthOf, weekFrom, type Axis, type Cover, type Hole, type Rules, type Trouble, type Truth } from './plan.ts'
import { changed } from './acts.ts'
import { dutiesFor, mayPlan } from './who.ts'

export type Side = 'people' | 'jobs'
/** One piece on the page. `been`: where they still believe it is. */
export interface Item { id: string; kind: 'duty' | 'put' | 'been' | 'hole'; one: Duty; put?: Put; hole?: Hole; row: string; day: number; from: number; until: number; lane: number; draft?: boolean; /** Nothing stands over it. */ clear?: boolean; wrong?: Trouble; truth?: Truth }
export interface Line { id: string; person?: Person; post?: Post; items: Item[]; lanes: number; hours: number; agreed: number }
export interface Week { box: Box; me: string; monday: string; days: string[]; axis: Axis; zone: string; lang: Lang; side: Side; posts: Post[]; postBy: Map<string, Post>; people: Map<string, Person>; duties: Duty[]; week: Duty[]; rules: Rules; cover: Cover; holes: Hole[]; lines: Line[]; tight: boolean; now: number; mayPlan: (who?: string) => boolean }
export const OPEN = ''

/** Who has a line: everybody who can be on something here, or is. */
const onRota = (one: Person, posts: Post[], had: Set<string>, more: string[]) => works(one) && (had.has(one.id) || more.includes(one.id) || posts.some((post) => post.who.includes(one.id)))
export function useWeek(monday: string, side: Side, offer: Put[], { only, more = [], day, still, team }: { only?: string; /** Only these people. */ team?: Set<string>; /** What an offer leaves open. */ still?: string; more?: string[]; /** One day of it, on a small screen. */ day?: string } = {}): Week {
  const box = useBox(), me = useMe().id, house = useHouse(), zone = zoneOf(box), lang = house.lang, now = useNow(30_000), all = useAll('duty'), people = useAll('person'), kinds = useAll('post'), leaves = useAll('leave'), events = useAll('day'), shifts = useAll('shift')
  const posts = useMemo(() => kinds.filter((one) => !one.bin).sort((a, z) => a.order - z.order || a.name.localeCompare(z.name)), [kinds]), week = useMemo(() => weekFrom(monday), [monday]), days = useMemo(() => (day ? [day] : week), [day, week])
  const duties = useMemo(() => dutiesFor(box, me), [box, me, all, people]), rules = useMemo(() => rulesOf(box, duties, monday), [box, duties, monday, people, kinds, leaves, events])
  const axis = useMemo(() => { const near = duties.filter((one) => { const on = dayAt(one.start, zone); return on >= week[0]! && on <= week[6]! }); return axisOf([...near.map((one) => ({ from: shown(one.start, zone), until: shown(one.end, zone) })), ...needSpans(posts, week)]) }, [duties, posts, week, zone])
  const from = wallOf(days[0]!) + axis.cut * MINUTE, until = from + days.length * DAY
  const cover = useMemo(() => coverOf(duties, posts, from, until, zone), [duties, posts, from, until, zone]), holes = useMemo(() => holesOf(openTaken(duties, posts, from, until, zone), axis), [duties, posts, from, until, zone, axis])
  const minute = Math.floor(now / 60_000), planned = useMemo(() => laid(duties, week, axis, zone).map((each) => each.one), [duties, week, axis, zone])
  const lines = useMemo((): Line[] => {
    const had = new Set(duties.filter((one) => one.start > moment(dayAfter(monday, -28), 0, zone) && one.start < moment(dayAfter(monday, 14), 0, zone)).map((one) => one.who)), postOf = (id: string | undefined) => (posts.some((one) => one.id === id) ? id! : '')
    const items: Item[] = [], took = new Map(offer.flatMap((one) => (one.into ? [[one.into, one]] : []))), rowOf = (one: Duty) => (side === 'jobs' ? postOf(one.post) : one.who ?? OPEN), shows = (post: string | undefined) => !only || post === only
    for (const { one, day: n, from: a, until: z } of laid(duties, days, axis, zone)) {
      if (!shows(one.post) || (took.has(one.id) && !one.who)) continue
      items.push({ id: one.id, kind: 'duty', one, row: rowOf(one), day: n, from: a, until: z, lane: 0, draft: changed(one), wrong: rules.wrong(one).find((each) => each.what !== 'busy'), truth: truthOf(one, shifts, now) })
    }
    // What they were told stands there faintly until they are told anew.
    for (const { one, day: n, from: a, until: z } of laid(all.filter((one) => one.told && mayPlan(box, me, one.told.who) && (one.off || one.start !== one.told.start || one.end !== one.told.end || (side === 'people' && (one.who ?? '') !== (one.told.who ?? '')))).map((one) => ({ ...one, ...one.told!, who: one.told!.who, post: one.told!.post })), days, axis, zone)) if (shows(one.post)) items.push({ id: `${one.id}~was`, kind: 'been', one, row: rowOf(one), day: n, from: a, until: z, lane: 0 })
    for (const put of offer) for (const { one, day: n, from: a, until: z } of laid([{ id: put.id, who: put.who, start: put.start, end: put.end, post: put.post, by: '', at: 0 }], days, axis, zone)) if (shows(one.post)) items.push({ id: `put ${put.id}`, kind: 'put', one, put, row: rowOf(one), day: n, from: a, until: z, lane: 0 })
    const left = still?.split(' '); for (const hole of holes) if (shows(hole.post) && (!left || left.includes(hole.id)) && hole.until > shown(now, zone)) { const n = Math.floor((hole.from - from) / DAY), at = wallOf(days[n]!); items.push({ id: `hole ${hole.id}`, kind: 'hole', hole, one: { id: hole.id, post: hole.post, start: moment(days[n]!, (hole.from - at) / MINUTE, zone), end: moment(days[n]!, (hole.until - at) / MINUTE, zone), by: '', at: 0 }, row: side === 'jobs' ? hole.post : OPEN, day: n, from: (hole.from - at) / MINUTE, until: (hole.until - at) / MINUTE, lane: 0 }) }
    // Its hours stand at its end, so they are read only where nothing lies over that.
    for (const one of items) if (one.kind === 'been') one.clear = !items.some((each) => each.kind !== 'been' && each.row === one.row && each.day === one.day && each.from < one.until && each.until > one.until - (one.until - one.from) * .45)
    const heaps = new Map<string, Item[]>(); for (const one of items) { const heap = heaps.get(one.row); if (heap) heap.push(one); else heaps.set(one.row, [one]) }
    const line = (id: string, part: Pick<Line, 'person' | 'post'>): Line => {
      const own = heaps.get(id) ?? []; let many = 1
      for (let n = 0; n < days.length; n++) { const list = own.filter((one) => one.day === n && one.kind !== 'been'), on = lanes(list); many = Math.max(many, on.many); for (const one of list) one.lane = on.of.get(one)! }
      return { id, ...part, items: own.sort((a, z) => a.day - z.day || a.from - z.from), lanes: many, hours: part.person ? rules.hours(id) + offer.filter((one) => one.who === id && !one.into).reduce((n, one) => n + (one.end - one.start) / 3_600_000, 0) : own.reduce((n, one) => (one.kind === 'duty' && one.one.who ? n + (one.one.end - one.one.start) / 3_600_000 : n), 0), agreed: part.person ? rules.agreed(id) : 0 }
    }
    if (side === 'jobs') return [...posts.filter((one) => shows(one.id)).map((post) => line(post.id, { post })), ...(heaps.has('') ? [line('', {})] : [])]
    return [...(heaps.has(OPEN) ? [line(OPEN, {})] : []), ...people.filter((one) => (!team || team.has(one.id) || more.includes(one.id)) && onRota(one, posts, had as Set<string>, more) && mayPlan(box, me, one.id)).sort((a, z) => a.team.localeCompare(z.team)).map((person) => line(person.id, { person }))]
  }, [box, me, all, duties, days, axis, zone, posts, people, side, only, offer, rules, shifts, minute, holes, monday, still, more.join(), team])
  return { box, me, monday, days, axis, zone, lang, side, posts, postBy: useMemo(() => new Map(posts.map((one) => [one.id, one])), [posts]), people: useMemo(() => new Map(people.map((one) => [one.id, one])), [people]), duties, week: planned, rules, cover, holes, lines, tight: lines.length > 14, now, mayPlan: (who) => mayPlan(box, me, who) }
}
/** Where a piece stands across the week, in parts of a hundred. */
export const across = ({ axis, days }: Pick<Week, 'axis' | 'days'>, day: number, from: number, until: number) => { const one = (minutes: number) => (day + Math.max(0, Math.min(1.0001 * (days.length - day), (minutes - axis.cut) / axis.span))) / days.length * 100, left = one(from); return { insetInlineStart: `${left}%`, inlineSize: `${Math.max(.8, one(until) - left)}%` } }
