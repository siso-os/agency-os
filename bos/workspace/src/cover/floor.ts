// origin: siso build. The floor of the shift desk: who waits, for how long, and how many were answered as fast as each account promised. Figures to help by,
// never to rank people by: they stand in the order of names. No page here.
import type { Desk, Person, Thread, Turn } from '../base/model.ts'
import { dayStartIn } from './day.ts'
import { openFor } from '../inbox/opening.ts'
import { heapOf, waited } from '../inbox/threads.ts'
import { desksOf, holderOf } from './fields.ts'
import { doorsOf, partNow, type At, type Has } from './shifts.ts'

/** Whose a talk is: whoever took it, else whoever has its account now. */
export const ownerOf = (box: Has, thread: Thread, at: Pick<At, 'day' | 'shift'>): Person | undefined => { const own = box.one('person', thread.whose); return own && !own.left ? own : thread.desk ? holderOf(box, at, thread.desk) : undefined }
export const waitingOf = (threads: Thread[], now: number) => threads.filter((one) => one.desk && one.since && heapOf(one, now) === 'open').sort((a, z) => a.since! - z.since!)
export interface Sum { n: number; /** Since when the first of them waits. */ since?: number; /** Longer than was promised. */ late: number; /** Answered today as fast as was promised, of all that were due. */ inTime: number; due: number }
const nothing = (): Sum => ({ n: 0, late: 0, inTime: 0, due: 0 })

/** Every wait that ended today, and whether it was as short as promised. A second word before our answer belongs to the same wait. A rule's own answer ends none. */
export function answersOf(box: Has, desk: Desk, thread: string, turns: Turn[], from: number): { by: string; inTime: boolean }[] {
  const out: { by: string; inTime: boolean }[] = [], doors = doorsOf(box, desk); let since: number | undefined
  for (const one of turns.filter((each) => each.thread === thread && each.way !== 'note').sort((a, z) => a.at - z.at)) {
    if (one.way === 'in') { since ??= one.at; continue }
    if (since !== undefined && !one.via && one.state !== 'failed') { if (one.at >= from) out.push({ by: one.by, inTime: openFor(doors, since, one.at) <= desk.hours.soon * 60_000 }); since = undefined }
  }
  return out
}
/** How many talks an agent gave to a person since then. */
export const passedOn = (box: Has, who: string, from: number): number => new Set(box.all('turn').filter((one) => one.by === who && one.way === 'note' && one.at >= from && !!one.brief?.to && !box.one('person', one.brief.to)?.agent && !!box.one('thread', one.thread)?.desk).map((one) => one.thread)).size
export interface Floor { all: Sum; desks: { desk: Desk; who?: Person; sum: Sum }[]; people: { person: Person; desks: Desk[]; sum: Sum; /** The one who waits longest with them. */ first?: Thread; /** An agent: how many it answered today, and how many it gave to a person. */ did?: { answered: number; passed: number } }[]; /** Talks of no account yet. */ loose: Thread[] }
export function floorOf(box: Has, now: number): Floor {
  const at = partNow(box, now), from = dayStartIn(box, now), threads = box.all('thread'), turns = box.all('turn'), all = nothing(), per = new Map<string, Sum>(), mine = new Map<string, Sum>(), firsts = new Map<string, Thread>(), sumIn = (map: Map<string, Sum>, id: string) => { let one = map.get(id); if (!one) map.set(id, one = nothing()); return one }
  const desks = desksOf(box), byId = new Map(desks.map((one) => [one.id, one]))
  for (const one of waitingOf(threads, now)) {
    const desk = byId.get(one.desk!); if (!desk) continue
    const late = waited(one, doorsOf(box, desk), now) >= 1, who = ownerOf(box, one, at)
    for (const sum of [all, sumIn(per, desk.id), ...(who ? [sumIn(mine, who.id)] : [])]) { sum.n++; sum.since ??= one.since; if (late) { sum.late++; sum.due++ } }
    if (who && !firsts.has(who.id)) firsts.set(who.id, one)
  }
  const answered = new Map<string, number>()
  for (const one of threads) { const desk = byId.get(one.desk ?? ''); if (desk) for (const said of answersOf(box, desk, one.id, turns, from)) for (const sum of [all, sumIn(per, desk.id), sumIn(mine, said.by)]) { sum.due++; if (said.inTime) sum.inTime++; if (sum === all) answered.set(said.by, (answered.get(said.by) ?? 0) + 1) } }
  const people = new Map<string, Desk[]>(); for (const desk of desks) { const who = holderOf(box, at, desk.id); if (who) people.set(who.id, [...(people.get(who.id) ?? []), desk]) }
  for (const id of firsts.keys()) if (!people.has(id)) people.set(id, [])
  // An agent stands here for what it did today, also when its hours are over.
  for (const one of box.all('person')) if (one.agent && !one.left && !people.has(one.id) && (answered.get(one.id) || passedOn(box, one.id, from))) people.set(one.id, [])
  return { all, desks: desks.map((desk) => ({ desk, who: holderOf(box, at, desk.id), sum: per.get(desk.id) ?? nothing() })), people: [...people].map(([id, some]) => ({ person: box.one('person', id)!, ...(box.one('person', id)!.agent ? { did: { answered: answered.get(id) ?? 0, passed: passedOn(box, id, from) } } : {}), desks: some, sum: mine.get(id) ?? nothing(), first: firsts.get(id) })).sort((a, z) => a.person.name.localeCompare(z.person.name)), loose: threads.filter((one) => !one.desk && one.since && heapOf(one, now) === 'open').sort((a, z) => a.since! - z.since!) }
}
