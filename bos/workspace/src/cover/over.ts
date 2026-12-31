// origin: siso build. What one shift leaves for the next, written out of what happened: who still waits, what we promised and have not done, what comes back
// by itself. Whoever hands over puts it right. Nothing in here is made up, and nothing that was promised goes over without a name. No page here.
import type { Handover, HandoverItem, ShiftKey, Thread, Turn } from '../base/model.ts'
import { dayAfter } from '../base/clock.ts'
import { briefOf, promiseIn } from '../inbox/brief.ts'
import { heapOf } from '../inbox/threads.ts'
import { heldBy, holderOf } from './fields.ts'
import { partAfter, partsOf, type At, type Has } from './shifts.ts'

const SOON = 30 * 60_000
export const overId = (day: string, shift: ShiftKey, from: string) => `${day}.${shift}.${from}`
/** A promise is open until we write again later on: what is said within the same half hour still belongs to it. */
export function openPromise(turns: Turn[], thread: string): string | undefined {
  const ours = turns.filter((one) => one.thread === thread && one.way === 'out' && one.state !== 'failed').sort((a, z) => a.at - z.at), met = promiseIn(ours)
  return met && !ours.some((one) => one.at > met.at + SOON) ? met.words : undefined
}
/** The talks somebody answers for in that part of the day: on their accounts, and nobody else's. */
export const talksOf = (box: Has, who: string, at: Pick<At, 'day' | 'shift'>): Thread[] => { const mine = new Set(heldBy(box, at, who).map((one) => one.id)); return box.all('thread').filter((one) => one.whose === who ? !!one.desk : !one.whose && mine.has(one.desk ?? '')) }

/** The person who has it then. What was promised never goes to an agent: a lead gives it to somebody. */
const personOn = (box: Has, at: Pick<At, 'day' | 'shift'>, desk = ''): string | undefined => { const one = holderOf(box, at, desk); return one?.agent ? undefined : one?.id }
/** The draft. A talk is in it because somebody waits, because we promised something, or because it comes back during the next shift. */
export function drafted(box: Has, who: string, at: At, now: number): Pick<Handover, 'accounts' | 'open' | 'to'> {
  const turns = box.all('turn'), next = partAfter(box, at), accounts = heldBy(box, at, who).map((one) => one.id)
  const open = talksOf(box, who, at).flatMap((one): HandoverItem[] => {
    const heap = heapOf(one, now), promised = heap === 'done' ? undefined : openPromise(turns, one.id), waits = heap === 'open' ? one.since : undefined, back = heap === 'later' && (one.until ?? 0) < next.until
    if (!promised && !waits && !back) return []
    const brief = briefOf(box, one), said = brief.wants ?? brief.said, owner = personOn(box, next, one.desk)
    return [{ id: one.id, thread: one.id, ...(one.desk ? { desk: one.desk } : {}), ...(owner ? { owner } : {}), ...(promised ? { promised } : {}), ...(waits ? { waits } : {}), ...(said ? { said } : {}) }]
  }).sort((a, z) => Number(!a.promised) - Number(!z.promised) || (a.waits ?? now) - (z.waits ?? now))
  return { accounts, open, to: takersOf(box, accounts, open, next) }
}
/** Everybody it is for: who has these accounts next, and whoever was given one of the talks. */
export const takersOf = (box: Has, accounts: string[], open: HandoverItem[], next: Pick<At, 'day' | 'shift'>) => [...new Set([...accounts.map((one) => personOn(box, next, one)), ...open.filter((one) => !one.kept).map((one) => one.owner)].filter((one): one is string => !!one))]
/** The promises in it that nobody has yet: with one of these it does not go out. */
export const loose = (box: Has, open: HandoverItem[]) => open.filter((one) => { if (!one.promised || one.kept) return false; const who = box.one('person', one.owner); return !who || !!who.left || !!who.agent })
/** Promised by them, and in nobody's draft: the talk came to life after the draft was written. */
export const missed = (box: Has, one: Pick<Handover, 'from' | 'day' | 'shift' | 'open'>) => { const has = new Set(one.open.map((each) => each.thread)), turns = box.all('turn'); return talksOf(box, one.from, one).filter((each) => !has.has(each.id) && heapOf(each) !== 'done' && !!openPromise(turns, each.id)) }

/** What was left for somebody by the shifts before theirs, a day back at most: on an account they have now, or a talk with their name. */
export function leftFor(box: Has, who: string, at: At): Handover[] {
  const mine = new Set(heldBy(box, at, who).map((one) => one.id)), near = new Set(partsOf(box, dayAfter(at.day, -1), 2).filter((one) => one.from < at.from).slice(-shiftsBack(box)).map((one) => `${one.day}.${one.shift}`))
  return box.all('handover').filter((one) => one.sent && one.from !== who && near.has(`${one.day}.${one.shift}`) && (one.accounts.some((each) => mine.has(each)) || one.open.some((each) => each.owner === who && !each.kept))).sort((a, z) => z.sent! - a.sent!)
}
const shiftsBack = (box: Has) => partsOf(box, '2026-01-01').length
export const NOTE = 'note'
/** What of it is for them to read. */
export const forMe = (box: Has, one: Handover, who: string, at: At): HandoverItem[] => { const mine = new Set(heldBy(box, at, who).map((each) => each.id)); return one.open.filter((each) => !each.kept && (each.owner === who || (!each.owner && mine.has(each.desk ?? '')))) }
export const unread = (box: Has, one: Handover, who: string, at: At): string[] => { const had = one.read?.[who] ?? {}; return [...forMe(box, one, who, at).map((each) => each.id), ...(one.note.trim() ? [NOTE] : [])].filter((id) => !had[id]) }
export type Baton = 'none' | 'sent' | 'read'
/** How an account went from the shift before into this one. */
export function batonOf(box: Has, desk: string, before: At, at: At): Baton {
  const from = holderOf(box, before, desk), to = holderOf(box, at, desk), one = from ? box.one('handover', overId(before.day, before.shift, from.id)) : undefined
  return !one?.sent || !one.accounts.includes(desk) || to?.agent ? 'none' : to && Object.keys(one.read?.[to.id] ?? {}).length && !unread(box, one, to.id, at).length ? 'read' : 'sent'
}
