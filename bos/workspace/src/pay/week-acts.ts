// origin: siso build. What is done with a week: handed in, agreed, sent back, its share set, something put on or taken off, paid by itself. The server judges every
// one of them again and counts what it comes to (`week.ts`).
import type { Box } from '../base/box.ts'
import { newId, type Week, type WeekPayment } from '../base/model.ts'
import { mayAnswerFor, isOwner } from '../base/line.ts'
import { pays } from './run.ts'
import { checkSeen } from './seen.ts'
import { allocatePart, idOfWeek, kept, openPart, paidPartsOf, seesWorth, weekBalance, weekLines, withoutWorth, wrongAgree, wrongPay, wrongWeek, wrongWeekPayment, type WeekWrong } from './week.ts'

const meOf = (box: Box) => box.one('person', box.me)!
/** The week as a page may show it at once. `held`: what people are paid is held back on this page, so only the hours are counted here. */
const counted = (box: Box, was: Week | null, now: Week, at: number, held: boolean): Week => { const next = kept(box, was, now, box.me, at); if (!held) return next; const { pay: _pay, ...left } = next; return left }

/** Handed in for the first time, or again after it was sent back. An owner has nobody to ask: theirs stands at once. */
export function handIn(box: Box, monday: string, { now = Date.now(), held = false } = {}): WeekWrong | undefined {
  const id = idOfWeek(box.me, monday), was = box.one('week', id) ?? null, owner = isOwner(meOf(box)), { by: _by, why: _why, saw: _saw, ...left } = was ?? { id, who: box.me, monday, minutes: 0 }
  const next = counted(box, was, { ...left, state: owner ? 'yes' : 'sent', ...(owner ? { by: box.me } : {}), at: now } as Week, now, held), wrong = wrongWeek(box, was, next, meOf(box), now)
  if (!wrong) box.put('week', next)
  return wrong
}
/** Whether this page has all there is to count a week with. Else the hours are looked at here, and the server says about the rest. */
export const countsAll = (box: Box) => pays(box, box.me)
/** What somebody sees of a week when they say yes to it. */
export const sawOf = (box: Box, week: Week): NonNullable<Week['saw']> => ({ minutes: week.minutes, ...(week.pay && seesWorth(box, meOf(box), week.who) ? { cents: week.pay.sum } : {}) })
/** Yes to what was seen. `words` is what they are told, in the language of the house. */
export function sayYes(box: Box, id: string, words: string, saw?: Week['saw'], now = Date.now()): WeekWrong | undefined {
  const week = box.one('week', id); if (week?.state !== 'sent') return 'state'
  const seen = saw ?? sawOf(box, week), wrong = !mayAnswerFor(box, box.me, week.who, 'week') ? 'above' : countsAll(box) ? wrongAgree(box, week, seen, now) : wrongAgree(box, withoutWorth(week) as Week, { minutes: seen.minutes }, now); if (wrong) return wrong
  box.together(() => { box.patch('week', id, { state: 'yes', why: undefined, by: box.me, at: now, saw: seen }); if (week.who !== box.me) tell(box, week, words, now) })
}
/** Yes to several at once. What changed since it was handed in is left for somebody to look at. */
export function sayYesToAll(box: Box, ids: readonly string[], words: string, now = Date.now()): { done: string[]; left: string[] } {
  const done: string[] = [], left: string[] = []
  box.together(() => { for (const id of ids) (sayYes(box, id, words, undefined, now) ? left : done).push(id) })
  return { done, left }
}
export function sendBack(box: Box, id: string, why: string, words: string, now = Date.now()): WeekWrong | undefined {
  const week = box.one('week', id), said = why.trim(); if (!said) return 'why'; if (!week || week.state === 'back' || week.paid) return 'state'
  box.together(() => { box.patch('week', id, { state: 'back', why: said, by: box.me, at: now, saw: undefined }); if (week.who !== box.me) tell(box, week, `${words}: ${said}`, now) })
}
const tell = (box: Box, week: Week, words: string, at: number) => { box.put('notice', { id: newId(), to: week.who, by: box.me, at, words, on: { of: 'week', id: week.id } }) }
/** This week's share of what they sold, or something on top or off. `bps: undefined` goes back to the rule. */
export function setWeek(box: Box, id: string, set: Partial<Pick<Week, 'bps' | 'once'>>, now = Date.now()): WeekWrong | undefined {
  const was = box.one('week', id); if (!was) return 'state'
  const { bps, once, ...left } = { ...was, ...set }, next = kept(box, was, { ...left, ...(bps === undefined ? {} : { bps }), ...(once?.length ? { once } : {}) } as Week, box.me, now), wrong = wrongWeek(box, was, next, meOf(box), now)
  if (!wrong) box.put('week', next)
  return wrong
}
/** Paid by itself, before the month is: pays whatever open balance remains on the week. */
export function payWeek(box: Box, id: string, on: string, words: string, now = Date.now()): WeekWrong | undefined {
  const week = box.one('week', id), wrong = !week ? 'state' : !pays(box, box.me) ? 'role' : wrongPay(box, week); if (wrong || !week) return wrong
  const bal = weekBalance(box, week)
  if (week.payments?.length) return payWeekPart(box, id, bal.left, on, words, { kind: 'part', now })
  box.together(() => { box.patch('week', id, { paid: { on, of: openPart(box, week), by: box.me, at: now } }); if (week.who !== box.me) tell(box, week, words, now) })
}
/** Pay an advance or part of a week. Never exceeds what is left; appends a payment line and stamps `paid` when balance hits zero. */
export function payWeekPart(box: Box, id: string, cents: number, on: string, words: string, more: { kind?: 'advance' | 'part'; note?: string; seen?: number; now?: number } = {}): WeekWrong | undefined {
  const now = more.now ?? Date.now(), week = box.one('week', id), me = meOf(box)
  if (!week) return 'state'
  if (!me || me.agent || !pays(box, box.me)) return 'role'
  if (box.me === week.who && !isOwner(me)) return 'own'
  const bal = weekBalance(box, week)
  if (bal.openSum <= 0) return 'agreed'
  if (more.seen !== undefined && !checkSeen(more.seen, bal.left).ok) return 'moved'
  if (!Number.isSafeInteger(cents) || cents <= 0) return 'amount'
  if (cents > bal.left) return 'over'
  const of = allocatePart(bal.leftByMonth, cents); if (!of) return 'over'
  const line: WeekPayment = { id: newId(), kind: more.kind ?? 'part', cents, on, by: box.me, at: now, of, ...(more.note?.trim() ? { note: more.note.trim() } : {}) }
  const wrong = wrongWeekPayment(box, week, line); if (wrong) return wrong
  const payments = [...weekLines(week), line], settled = bal.left - cents === 0
  box.together(() => {
    box.patch('week', id, { payments, ...(settled ? { paid: { on, of: paidPartsOf({ id, paid: week.paid, payments }), by: box.me, at: now } } : {}) })
    if (week.who !== box.me) tell(box, week, words, now)
  })
}
/** Append a correction or refund line to a week's payments. Existing lines are never edited or removed. */
export function correctWeekPayment(box: Box, id: string, cents: number, on: string, note: string, words: string, more: { kind?: 'correction' | 'refund'; forId?: string; now?: number } = {}): WeekWrong | undefined {
  const now = more.now ?? Date.now(), week = box.one('week', id), me = meOf(box)
  if (!week) return 'state'
  if (!me || me.agent || !pays(box, box.me)) return 'role'
  if (box.me === week.who && !isOwner(me)) return 'own'
  if (!note.trim()) return 'why'
  const bal = weekBalance(box, week), kind = more.kind ?? (cents < 0 ? 'refund' : 'correction')
  const baseOf = cents < 0 ? bal.paid : bal.leftByMonth
  const of = allocatePart(baseOf, cents); if (!of) return cents < 0 ? 'under' : 'over'
  const line: WeekPayment = { id: newId(), kind, cents, on, by: box.me, at: now, of, note: note.trim(), ...(more.forId ? { for: more.forId } : {}) }
  const wrong = wrongWeekPayment(box, week, line); if (wrong) return wrong
  const payments = [...weekLines(week), line], nextBal = weekBalance(box, { ...week, payments })
  box.together(() => {
    box.patch('week', id, { payments, paid: nextBal.left === 0 ? (week.paid ?? { on, of: paidPartsOf({ id, paid: week.paid, payments }), by: box.me, at: now }) : undefined })
    if (week.who !== box.me) tell(box, week, words, now)
  })
}
export function notPaid(box: Box, id: string): WeekWrong | undefined {
  const week = box.one('week', id)
  if (!week) return 'state'
  if (week.payments?.length && weekBalance(box, week).left === 0) return 'fixed'
  box.patch('week', id, { paid: undefined })
  return undefined
}
