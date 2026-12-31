// origin: siso build. How many are in against how many are needed, over the whole week, as one shape: what is there, what is proposed,
// and in red what is missing. It changes under the hand while a shift is still being moved.
import { memo, useMemo, useState, type PointerEvent, type ReactNode } from 'react'
import { TONE } from '../base/glyph.tsx'
import type { Duty, Post } from '../base/model.ts'
import { DAY, wallOf } from '../calendar/times.ts'
import { MINUTE, SLOT, coverOf, dayAt, holesOf, moment, type Cover, type Hole } from './plan.ts'
import { sayDay, sayTimes } from './say.ts'
import { across, type Week } from './use-week.ts'
import { useHold, type Held, type Hold } from './use-hold.ts'
import type { Put } from './fill.ts'
import { useT } from './words.ts'

const H = 100
/** Steps from left to right, always as many as there are quarters of an hour, so one shape can turn into the next. */
export function path(tops: number[][], spans: number, per: number, most: number): string {
  const out = [`M0 ${H}`]
  for (let day = 0; day < spans; day++) { const list = tops[day]!; for (let at = 0; at < per; at++) out.push(`V${(H - (list[at]! / most) * H).toFixed(2)}H${(day * per + at + 1)}`); out.push(`V${H}`) }
  return `${out.join('')}Z`
}
const withHeld = (duties: Duty[], held: Held): Duty[] => { const one: Duty = { ...(held.item?.one ?? { by: '', at: 0 }), ...held.one, id: 'held' }; return [...(held.item?.kind === 'duty' && !held.copy ? duties.filter((each) => each.id !== held.item!.one.id) : duties), one] }
interface Layers { tops: number[][][]; most: number; need: number; in: number }
function layersOf(cover: Cover, plus: Cover | undefined, days: number, per: number, only?: string): Layers {
  const tops = Array.from({ length: 4 }, () => Array.from({ length: days }, () => new Array<number>(per).fill(0))), whole = DAY / SLOT; let most = 2, need = 0, there = 0
  for (let day = 0; day < days; day++) for (let at = 0; at < per; at++) {
    let c = 0, p = 0, m = 0, s = 0
    cover.posts.forEach((one, n) => { if (only && one.id !== only) return; const slot = day * whole + at, has = one.in[slot] ?? 0, wants = one.need[slot] ?? 0, more = plus?.posts[n]?.in[slot] ?? 0, fills = Math.min(Math.max(0, wants - has), more); c += Math.min(has, wants); p += fills; m += Math.max(0, wants - has - more); s += Math.max(0, has + more - Math.max(wants, 0)) })
    tops[0]![day]![at] = c; tops[1]![day]![at] = c + p; tops[2]![day]![at] = c + p + m; tops[3]![day]![at] = c + p + m + s
    most = Math.max(most, c + p + m + s); need += c + p + m; there += c + p
  }
  return { tops, most, need: need / 4, in: there / 4 }
}
const asDuty = (one: Put): Duty => ({ id: one.id, who: one.who, start: one.start, end: one.end, post: one.post, by: '', at: 0 })
/** A stretch with something missing, whatever is missing in it: one thing to press. */
export interface Gap { id: string; day: number; from: number; until: number; holes: Hole[] }
export function gapsOf(week: Week, holes: Hole[]): Gap[] {
  const out: Gap[] = []
  for (const one of holes) {
    const day = Math.floor((one.from - wallOf(week.days[0]!) - week.axis.cut * MINUTE) / DAY), at = wallOf(week.days[day]!), from = (one.from - at) / MINUTE, until = (one.until - at) / MINUTE, last = out.at(-1)
    if (last && last.day === day && from < last.until) { last.until = Math.max(last.until, until); last.holes.push(one) } else out.push({ id: one.id, day, from, until, holes: [one] })
  }
  return out
}
export const inAll = (week: Week, offer: Put[]) => coverOf([...week.duties, ...offer.map(asDuty)], week.posts, week.cover.from, week.cover.from + week.cover.slots * SLOT, week.zone)

export const Shape = memo(function Shape({ week, offer, hold, only, gap }: { week: Week; offer: Put[]; hold: Hold; only?: string; /** What a gap opens. */ gap: (one: Gap, piece: ReactNode, style: object) => ReactNode }) {
  const t = useT(), held = useHold(hold, (one) => one), [at, setAt] = useState<{ day: number; slot: number } | null>(null), { days, axis, zone, lang, posts } = week, per = axis.span / 15
  const from = week.cover.from, until = from + week.cover.slots * SLOT, cover = useMemo(() => (held ? coverOf(withHeld(week.duties, held), posts, from, until, zone) : week.cover), [held, week.duties, week.cover, posts, from, until, zone]), plus = useMemo(() => (offer.length ? coverOf(offer.map(asDuty), posts, from, until, zone) : undefined), [offer, posts, from, until, zone])
  const layers = useMemo(() => layersOf(cover, plus, days.length, per, only), [cover, plus, days.length, per, only]), { tops } = layers
  // Held still while something is in the hand, so it is the shape that moves and not the ruler.
  const [ruler, setRuler] = useState(layers.most), most = held ? Math.max(ruler, layers.most) : layers.most
  if (!held && ruler !== layers.most) setRuler(layers.most)
  const gaps = useMemo(() => (held ? [] : gapsOf(week, holesOf(plus ? inAll(week, offer) : cover, axis).filter((one) => !only || one.post === only))), [held, week, plus, offer, cover, axis, only])
  const look = (event: PointerEvent<HTMLElement>) => { if (event.pointerType !== 'mouse') return; const box = event.currentTarget.getBoundingClientRect(), over = (event.clientX - box.left) / box.width * days.length, day = Math.max(0, Math.min(days.length - 1, Math.floor(over))), slot = Math.max(0, Math.min(per - 1, Math.floor((over - day) * per))); setAt((was) => (was?.day === day && was.slot === slot ? was : { day, slot })) }
  const told = at && !held ? { left: (at.day + (at.slot + .5) / per) / days.length * 100, time: moment(days[at.day]!, axis.cut + at.slot * 15, zone), posts: cover.posts.flatMap((one, n) => { const slot = at.day * (DAY / SLOT) + at.slot, there = (one.in[slot] ?? 0) + (plus?.posts[n]?.in[slot] ?? 0), need = one.need[slot] ?? 0, post = posts[n]!; return there || need ? [{ post, there, need }] : [] }) } : null
  return (
    <div className="ws-rota-shape" onPointerMove={look} onPointerLeave={() => setAt(null)} data-live={!!held || undefined}>
      <svg viewBox={`0 0 ${days.length * per} ${H}`} preserveAspectRatio="none" aria-hidden="true">{(['over', 'gap', 'pale', 'in'] as const).map((name, n) => { const d = path(tops[3 - n]!, days.length, per, most * 1.06); return <path key={name} data-of={name} style={{ d: `path("${d}")` } as object} d={d} /> })}</svg>
      {gaps.map((one) => gap(one, <button type="button" className="ws-rota-gap" aria-label={`${one.holes.map((hole) => week.postBy.get(hole.post)?.name).join(', ')}, ${sayDay(days[one.day]!, { weekday: 'long' }, lang)} ${sayTimes({ start: moment(days[one.day]!, one.from, zone), end: moment(days[one.day]!, one.until, zone) }, zone)}`} style={across(week, one.day, one.from, one.until)} />, across(week, one.day, one.from, one.until)))}
      {told ? <><i className="ws-rota-hair" style={{ insetInlineStart: `${told.left}%` }} /><div className="ws-rota-tell" data-end={told.left > 60 || undefined} style={{ insetInlineStart: `${told.left}%` }}><b>{sayDay(dayAt(told.time, zone), { weekday: 'short' }, lang)} {sayTimes({ start: told.time, end: told.time }, zone).split(' ')[0]}</b>{told.posts.length ? told.posts.map(({ post, there, need }) => <span key={post.id} data-less={there < need || undefined} style={TONE[post.tone]}>{post.name}<em>{there}{need ? ` ${t.of} ${need}` : ''}</em></span>) : <span>{t.nobody}</span>}</div></> : null}
    </div>
  )
})
/** The same for one day, as large as a word: what to press on a small screen. */
export function Small({ week, day, posts }: { week: Week; day: string; posts: Post[] }) {
  const { axis, zone } = week, per = axis.span / 15, d = useMemo(() => { const from = wallOf(day) + axis.cut * MINUTE, { tops, most } = layersOf(coverOf(week.duties, posts, from, from + DAY, zone), undefined, 1, per); return [tops[2]!, tops[0]!].map((one) => path(one, 1, per, most * 1.06)) }, [week.duties, posts, day, axis, zone, per])
  return <svg viewBox={`0 0 ${per} ${H}`} preserveAspectRatio="none" aria-hidden="true" className="ws-rota-small"><path data-of="gap" d={d[0]} /><path data-of="in" d={d[1]} /></svg>
}
