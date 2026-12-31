// origin: siso build. The board of the shift desk: which fields need somebody, who can stand in one and why another cannot, and a whole day filled in
// one go, to be looked at before it is kept. No page here: a drag, a list, a tool and the server ask the same.
import type { CoverSlot, Desk, Person, ShiftKey, Wire } from '../base/model.ts'
import { both, offOn } from '../calendar/free.ts'
import { DAY, dayAfter } from '../base/clock.ts'
import { leashOf } from '../hands/may.ts'
import { works } from '../base/line.ts'
import { known } from '../rota/who.ts'
import { mostOf, needs, partsOf, type At, type Has } from './shifts.ts'

export const slotId = (day: string, shift: ShiftKey, desk: string) => `${day}.${shift}.${desk}`
export const slotOf = (box: Has, day: string, shift: ShiftKey, desk: string): CoverSlot | undefined => box.one('cover', slotId(day, shift, desk))
export const desksOf = (box: Has): Desk[] => box.all('desk').filter((one) => !one.off).sort((a, z) => a.name.localeCompare(z.name))
/** The account a new talk belongs to, when this is the only one its wire can mean. With two, a person says which. */
export const deskFor = (box: Has, wire: Wire): string | undefined => { const some = box.all('desk').filter((one) => !one.off && one.channels.includes(wire)); return some.length === 1 ? some[0]!.id : undefined }
/** May this agent answer customers with nobody saying yes first? An owner sets that, and the stop switch of the house takes it back. */
export const mayAnswer = (box: Has, one: Person | undefined): boolean => !!one?.agent && !one.left && !one.off && !box.one('house', 'house')?.still && leashOf(one, 'customers') === 'alone'
/** Who answers for an account in that part of the day: nobody who has left, and no agent that may not any more. */
export const holderOf = (box: Has, at: Pick<At, 'day' | 'shift'>, desk: string): Person | undefined => { const one = box.one('person', slotOf(box, at.day, at.shift, desk)?.who); return one && !one.left && (!one.agent || mayAnswer(box, one)) ? one : undefined }
/** What somebody has then. */
export const heldBy = (box: Has, at: Pick<At, 'day' | 'shift'>, who: string): Desk[] => desksOf(box).filter((one) => slotOf(box, at.day, at.shift, one.id)?.who === who)

export type Unfit = 'gone' | 'new' | 'away' | 'off' | 'full' | 'asks' | 'held'
/** On the rota for at least half of it. A day nobody is planned on says nothing, and then everybody counts who is not off. */
export function isOn(box: Has, who: string, at: At): boolean {
  const all = known(box), near = all.filter((one) => one.start < at.until + DAY / 2 && one.end > at.from - DAY / 2); if (!near.length) return true
  return both(near.filter((one) => one.who === who).map((one) => ({ from: one.start, until: one.end })), [at]).reduce((n, one) => n + one.until - one.from, 0) * 2 >= at.until - at.from
}
/** Why somebody cannot stand in this field, the reason hardest to change first; nothing when they can. */
export function unfit(box: Has, who: string, desk: Desk, at: At, taken: Pick<CoverSlot, 'day' | 'shift' | 'desk' | 'who'>[] = []): Unfit | undefined {
  const one = box.one('person', who); if (!one || (!one.agent && !works(one)) || one.left || one.off) return 'gone'
  if (!desk.knows.includes(who) && desk.lead !== who) return 'new'
  // An agent is never away and never full. It answers only where the house lets it, and only for hours no person has.
  if (one.agent) { const has = holderOf(box, at, desk.id); return !mayAnswer(box, one) ? 'asks' : has && !has.agent ? 'held' : undefined }
  if (offOn(box, one, at.day)) return 'away'
  if (!isOn(box, who, at)) return 'off'
  const has = new Set([...heldBy(box, at, who).map((each) => each.id), ...taken.filter((each) => each.who === who && each.day === at.day && each.shift === at.shift).map((each) => each.desk)]); has.delete(desk.id)
  return has.size >= mostOf(box.one('house', 'house')) ? 'full' : undefined
}
/** Everybody who may be asked for this field, those who can first. */
export const choices = (box: Has, desk: Desk, at: At): { person: Person; why?: Unfit; has: number }[] => box.all('person').filter((one) => (one.agent ? !one.left && !one.off : works(one)) && (desk.knows.includes(one.id) || desk.lead === one.id)).map((person) => ({ person, why: unfit(box, person.id, desk, at), has: heldBy(box, at, person.id).length })).sort((a, z) => Number(!!a.why) - Number(!!z.why) || Number(!!a.person.agent) - Number(!!z.person.agent) || a.has - z.has || a.person.name.localeCompare(z.person.name))

export interface Cell { at: At; need: boolean; who?: Person; slot?: CoverSlot; /** It is needed, not over yet, and nobody has it. */ open: boolean }
export interface Row { desk: Desk; cells: Cell[]; open: number }
/** The board of one day: what still needs somebody stands first. */
export function boardOf(box: Has, day: string, now: number): Row[] {
  const parts = partsOf(box, day)
  return desksOf(box).map((desk) => { const cells = parts.map((at): Cell => { const slot = slotOf(box, day, at.shift, desk.id), who = holderOf(box, at, desk.id), need = needs(box, desk, at); return { at, need, slot, who, open: need && !who && at.until > now } }); return { desk, cells, open: cells.filter((one) => one.open).length } }).sort((a, z) => z.open - a.open || a.desk.name.localeCompare(z.desk.name))
}
export interface Put { day: string; shift: ShiftKey; desk: string; who: string; /** They had it the day before, or they have the least to do; an agent, where no person can. */ why: 'had' | 'least' | 'agent' }
/** Somebody for every open field of a day, if there is anybody: the field with the fewest who can goes first, and whoever had it yesterday keeps it. */
export function suggest(box: Has, day: string, now: number, only?: ShiftKey): { puts: Put[]; left: number } {
  const puts: Put[] = [], open = boardOf(box, day, now).flatMap((row) => row.cells.filter((one) => one.open && (!only || one.at.shift === only)).map(({ at }) => ({ at, desk: row.desk }))), can = (one: (typeof open)[number]) => { const all = box.all('person').filter((each) => !unfit(box, each.id, one.desk, one.at, puts)), people = all.filter((each) => !each.agent); return people.length ? people : all }
  let left = 0
  while (open.length) {
    const next = open.map((one) => ({ one, who: can(one) })).sort((a, z) => a.who.length - z.who.length || a.one.at.from - z.one.at.from || a.one.desk.id.localeCompare(z.one.desk.id))[0]!, { at, desk } = next.one
    open.splice(open.indexOf(next.one), 1); if (!next.who.length) { left++; continue }
    const load = (id: string) => heldBy(box, at, id).length + puts.filter((put) => put.shift === at.shift && put.who === id).length, had = slotOf(box, dayAfter(day, -1), at.shift, desk.id)?.who
    const who = next.who.sort((a, z) => Number(z.id === had) - Number(a.id === had) || load(a.id) - load(z.id) || a.id.localeCompare(z.id))[0]!
    puts.push({ day, shift: at.shift, desk: desk.id, who: who.id, why: who.agent ? 'agent' : who.id === had ? 'had' : 'least' })
  }
  return { puts, left }
}
/** Everybody who is on some time that day, with how much they have in each part. */
export const crewOf = (box: Has, day: string): { person: Person; on: At[]; has: number }[] => { const all = desksOf(box), parts = partsOf(box, day); return box.all('person').filter((one) => (one.agent ? mayAnswer(box, one) : works(one)) && all.some((desk) => desk.knows.includes(one.id) || desk.lead === one.id) && (one.agent || !offOn(box, one, day))).map((person) => { const on = person.agent ? parts : parts.filter((at) => isOn(box, person.id, at)); return { person, on, has: parts.reduce((n, at) => n + heldBy(box, at, person.id).length, 0) } }).filter((one) => one.on.length || one.has).sort((a, z) => Number(!!a.person.agent) - Number(!!z.person.agent) || (a.on[0]?.from ?? 0) - (z.on[0]?.from ?? 0) || a.person.name.localeCompare(z.person.name)) }
