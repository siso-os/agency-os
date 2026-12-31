// origin: a partner's rules, taken over and set on the box. Money moved between places of ours: out of one and into the other, the same amount, never income
// and never a cost. It is one record, so the two sides cannot differ. A line of the bank is laid beside it and moves nothing a second time. Pure but for the deeds.
import type { Box } from '../base/box.ts'
import { newId, type Transfer } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { toBank } from '../till/drawer.ts'
import { dayKey } from '../fields/values.ts'
import { closedUntil } from './closed.ts'
import { reasoned, type Because } from '../proof/reasons.ts'
import { likeOne } from '../proof/twice.ts'

export const CASH = 'cash'
export type Wrong = 'amount' | 'same' | 'place' | 'day' | 'closed' | 'money' | 'twice' | 'turned' | 'why'
export interface Said { from: string; to: string; cents: number; day: string; why?: string }
type Here = Pick<World, 'all' | 'one'>
const turnedOf = (here: Pick<World, 'all'>) => new Set(here.all('transfer').flatMap((one) => one.turns ?? []))
export const standing = (here: Pick<World, 'all'>): Transfer[] => { const gone = turnedOf(here); return here.all('transfer').filter((one) => !one.turns && !gone.has(one.id)) }
/** The same amount between the same kinds of place, a day or three away: most likely this one, written down before. */
export function alike(here: Here, said: Said): { day: string; from: string; of: 'drawer' | 'transfer' }[] {
  const near = (day: string) => Math.abs(Date.parse(day) - Date.parse(said.day)) <= 3 * 86_400_000, own = new Set(standing(here).map((one) => one.id))
  return [...standing(here).flatMap((one) => (one.cents === said.cents && one.from === said.from && one.to === said.to && near(one.day) ? [{ day: one.day, from: '', of: 'transfer' as const }] : [])),
    ...(said.from === CASH ? toBank(here).flatMap(({ move, drawer }) => (!own.has(move.id) && move.amount === said.cents && near(dayKey(move.at)) ? [{ day: dayKey(move.at), from: drawer.till, of: 'drawer' as const }] : [])) : [])]
}
export function wrongMove(here: Here, said: Said, today: string, again = false): Wrong | undefined {
  const currency = here.one('house', 'house')?.currency, place = (id: string) => id === CASH || !!here.one('account', id)
  if (!Number.isSafeInteger(said.cents) || said.cents <= 0) return 'amount'
  if (!place(said.from) || !place(said.to)) return 'place'
  if (said.from === said.to) return 'same'
  if ([said.from, said.to].some((id) => id !== CASH && here.one('account', id)!.currency !== currency)) return 'money'
  if (!said.day || said.day > today) return 'day'
  const until = closedUntil(here); if (until && said.day <= until) return 'closed'
  return !again && alike(here, said).length ? 'twice' : undefined
}
/** `again`: somebody saw that one like it is there and says this is another. */
export function move(box: Box, said: Said, today: string, again = false): Wrong | Transfer {
  const stop = wrongMove(box, said, today, again); if (stop) return stop
  const one: Transfer = { id: newId(), day: said.day, from: said.from, to: said.to, cents: said.cents, currency: box.one('house', 'house')!.currency, ...(said.why?.trim() ? { why: said.why.trim() } : {}), by: box.me, at: Date.now() }, first = again ? likeOne(box, [{ of: 'transfer', item: one.id, was: null, now: one }]) : undefined
  return box.put('transfer', first ? { ...one, again: first.id } : one)
}
/** Written wrongly: another one takes it back, today, and both stay. */
export function takeBack(box: Box, id: string, why: string | Because, today: string): Wrong | Transfer {
  const was = box.one('transfer', id); if (!was || was.turns || turnedOf(box).has(id)) return 'turned'
  const said = reasoned(box.one('house', 'house'), why); if (!said) return 'why'
  return box.put('transfer', { id: newId(), day: today, from: was.to, to: was.from, cents: was.cents, currency: was.currency, ...said, turns: id, by: box.me, at: Date.now() })
}
