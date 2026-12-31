// origin: siso build. What the app can count by itself, out of what is there already. Every count is of one person between two days, and says
// "not known" where this person's role hides what it is made of: a nought would be a lie.
import { dayIn, wall, zoneOf } from '../base/clock.ts'
import { isOn } from '../own/block.ts'
import type { House, Kind, Order, Quest, QuestWork } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { seesOf } from '../roles/sees.ts'
import { workOf } from '../wins/work.ts'

export interface Deed { who: string; at: number; /** An answer: how many minutes it took. */ took?: number }
/** What each count is made of. */
const FROM: Record<QuestWork, Kind[]> = { task: ['row'], check: ['round'], answer: ['turn'], line: ['turn'], order: ['order'], cover: ['duty'], thanks: ['thanks'], clean: ['row', 'round', 'turn', 'order'], show: ['show'], reach: ['reach'], known: ['known'], handover: ['handover'], commission: ['commission'] }
export const WORKS = Object.keys(FROM) as QuestWork[]
/** The page it is done on. Where a house has that page out, nobody can do it, so no set brings it and no button leads there. */
export const PAGE: Partial<Record<QuestWork, string>> = { check: 'checks', answer: 'inbox', line: 'inbox', order: 'orders', cover: 'rota', thanks: 'wins', show: 'shows', reach: 'reach', known: 'partners', handover: 'cover', commission: 'bespoke' }
export const doable = (house: Pick<House, 'places'>, { counts }: Pick<Quest, 'counts'>) => { const page = counts.by === 'app' ? PAGE[counts.what] : undefined; return !page || isOn(house, page) }
/** Does this person see what it is counted from? A quest that counts something this app does not know yet is not known either. */
export function readable(here: World, who: string, what: QuestWork): boolean {
  const from = FROM[what] as Kind[] | undefined, one = here.one('person', who)
  return !!from && (!one || seesOf(here, one, from) !== 'none')
}

const kept = new WeakMap<object, { of: unknown[]; is: Map<QuestWork, Deed[]> }>()
const LISTS = ['row', 'round', 'turn', 'duty', 'thanks', 'table', 'order', 'list', 'show', 'reach', 'known', 'handover', 'commission'] as const
/** Everything of one kind that anybody did, oldest first. */
export function deedsOf(here: World, what: QuestWork): Deed[] {
  const of = LISTS.map((one) => here.all(one)); let had = kept.get(here)
  if (!had || had.of.some((one, n) => one !== of[n])) kept.set(here, (had = { of, is: new Map() }))
  let some = had.is.get(what); if (!some) had.is.set(what, (some = (make[what]?.(here) ?? []).sort((a, z) => a.at - z.at)))
  return some
}
const fromWork = (rule: string) => (here: World): Deed[] => workOf(here).filter((one) => one.rule === rule).map((one) => ({ who: one.who, at: Date.parse(one.at) }))
/** Packed is the first time it was made ready, or handed over without ever standing ready. */
const packed = (one: Order) => one.steps.find((step) => step.to === 'ready') ?? one.steps.find((step) => step.to === 'over')
const make: Record<QuestWork, (here: World) => Deed[]> = {
  task: fromWork('finish'), check: fromWork('list'), cover: fromWork('cover'), thanks: fromWork('thanks'),
  line: (here) => here.all('turn').filter((one) => one.way === 'out' && !!one.by).map((one) => ({ who: one.by, at: one.at })),
  /** From the first thing they wrote that nobody had answered, to the first thing of ours. */
  answer(here) {
    const open = new Map<string, number>(), out: Deed[] = []
    for (const one of [...here.all('turn')].sort((a, z) => a.at - z.at)) {
      if (one.way === 'in') { if (!open.has(one.thread)) open.set(one.thread, one.at) } else if (one.way === 'out') { const since = open.get(one.thread); if (since !== undefined && one.by) out.push({ who: one.by, at: one.at, took: (one.at - since) / 60_000 }); open.delete(one.thread) }
    }
    return out
  },
  order: (here) => here.all('order').flatMap((one) => { const step = one.state === 'cancelled' ? undefined : packed(one); return step ? [{ who: step.by, at: step.at }] : [] }),
  /** Held is on air and ended: one that was called off, or never went on, is none. For each who was on. */
  show: (here) => here.all('show').flatMap((one) => { const end = one.state === 'over' && one.log.some((each) => each.kind === 'state' && each.text === 'on') ? one.log.findLast((each) => each.kind === 'state' && each.text === 'over') : undefined; return end ? one.on.map((who) => ({ who, at: end.at })) : [] }),
  /** The first thing anybody of us sent them. What comes after it is a chase. */
  reach: (here) => here.all('reach').flatMap((one) => { const first = one.log.filter((each) => each.status === 'sent').sort((a, z) => a.at - z.at)[0]; return first ? [{ who: first.by, at: first.at }] : [] }),
  known: (here) => here.all('known').map((one) => ({ who: one.by, at: one.at })),
  handover: (here) => here.all('handover').flatMap((one) => (one.sent ? [{ who: one.from, at: one.sent }] : [])),
  /** Finished is the first time it stood ready. It is the work of whoever made it, not of whoever pressed the button. */
  commission: (here) => here.all('commission').flatMap((one) => { const step = one.state === 'off' ? undefined : one.steps.find((each) => each.to === 'ready') ?? one.steps.find((each) => each.to === 'over'); return step ? [{ who: one.maker ?? step.by, at: step.at }] : [] }),
  /** One for each day somebody finished something, nothing they packed that day came back, and no list of theirs was late. */
  clean(here) {
    const zone = zoneOf(here) || 'UTC', days = new Map<string, Deed>(), bad = new Set<string>(), key = (who: string, at: number) => `${who} ${dayIn(at, zone)}`
    for (const what of ['task', 'check', 'answer', 'order'] as const) for (const one of deedsOf(here, what)) { const at = key(one.who, one.at), was = days.get(at); if (!was || was.at > one.at) days.set(at, { who: one.who, at: one.at }) }
    for (const one of here.all('order')) { const step = one.back?.length ? packed(one) : undefined; if (step) bad.add(key(step.by, step.at)) }
    for (const one of here.all('round')) { const list = one.done && one.by ? here.one('list', one.list) : undefined; if (!list?.time || !one.done) continue; const at = wall(one.done, zone); if (new Date(at).toISOString().slice(0, 16) > `${one.day}T${list.time}`) bad.add(key(one.by!, one.done)) }
    return [...days].filter(([at]) => !bad.has(at)).map(([, one]) => one)
  },
}
/** Theirs, between two days, both counted. */
export function countFor(here: World, { counts }: Pick<Quest, 'counts'>, who: string, from: string, to: string): Deed[] | null {
  if (counts.by !== 'app' || !readable(here, who, counts.what)) return null
  const zone = zoneOf(here) || 'UTC'
  return deedsOf(here, counts.what).filter((one) => one.who === who && (counts.within === undefined || (one.took ?? Infinity) <= counts.within) && (() => { const day = dayIn(one.at, zone); return day >= from && day <= to })())
}
/** How many each did between two days. Whoever asks has to see all of it (`table.ts`). */
export function manyIn(here: World, what: QuestWork, from: string, to: string): Map<string, number> {
  const zone = zoneOf(here) || 'UTC', out = new Map<string, number>()
  for (const one of deedsOf(here, what)) { const day = dayIn(one.at, zone); if (day >= from && day <= to) out.set(one.who, (out.get(one.who) ?? 0) + 1) }
  return out
}
