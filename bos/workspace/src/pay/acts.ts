// origin: siso build. What is done with a month's pay: proposed, agreed or sent back, and paid. The server judges every one of them again (`run.ts`).
import type { Box } from '../base/box.ts'
import { newId, type PayOnce, type PayRun, type PayRunPayment } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { ownLine, paidAt, paidLast, paidLines, pays, runBalance, wrongAsk, wrongRunPayment, wrongYes, type Count, type Wrong } from './run.ts'
import { checkSeen } from './seen.ts'

export const runId = (month: string, n: number) => `${month}.${n}`
/** What somebody adds or takes for this month only, before it is proposed. A proposal that is changed is none any more. */
export function keepOnce(box: Box, count: Count, once: PayOnce[], why?: string) {
  const id = runId(count.month, count.n), had = box.one('payrun', id), said = why ?? had?.why
  if (!once.length && !said && !had) return
  box.put('payrun', { id, month: count.month, n: count.n, state: 'draft', once, lines: [], ...(said ? { why: said } : {}), by: box.me, at: Date.now() })
}
/** This is what it comes to: for an owner to look at. */
export function askPay(box: Box, count: Count, once: PayOnce[], why?: string, now = Date.now()): Wrong | undefined {
  const id = runId(count.month, count.n), wrong = wrongAsk(box, count, why, dayKey(now), id)
  if (!wrong) box.put('payrun', { id, month: count.month, n: count.n, state: 'asked', once, lines: count.lines, ...(count.n > 1 && why?.trim() ? { why: why.trim() } : {}), by: box.me, at: now })
  return wrong
}
/** Agreed: it stands, and everybody in it is told, each about their own. `words` is that, in the language of the house. */
export function agree(box: Box, id: string, now = Date.now(), words = 'Your pay is agreed'): Wrong | undefined {
  const run = box.one('payrun', id), wrong = run ? wrongYes(box, run, box.me, now) : 'state'
  if (wrong || !run) return wrong
  const yes: PayRun = { ...run, state: 'yes', said: { by: box.me, at: now } }
  box.together(() => {
    box.put('payrun', yes)
    for (const { who } of yes.lines) if (who !== box.me && ownLine(yes, who)) box.put('notice', { id: newId(), to: who, by: box.me, at: now, words, on: { of: 'payrun', id } })
  })
}
export function sayNo(box: Box, id: string, why: string, words = 'sent the pay back'): Wrong | undefined {
  const run = box.one('payrun', id); if (!why.trim()) return 'why'; if (run?.state !== 'asked') return 'state'
  box.together(() => {
    box.patch('payrun', id, { state: 'no', said: { by: box.me, at: Date.now(), why: why.trim() } })
    if (run.by !== box.me) box.put('notice', { id: newId(), to: run.by, by: box.me, at: Date.now(), words: `${words}: ${why.trim()}`, on: { of: 'payrun', id } })
  })
}
/** Pay an advance or part of one person's agreed month pay. Refuses overpayment, agents, or stale seen balance; stamps `paid` only when nothing is left in the run. */
export function payRunPart(
  box: Box,
  id: string,
  who: string,
  cents: number,
  on: string,
  more: { kind?: 'advance' | 'part'; note?: string; seen?: number; words?: string; now?: number } = {},
): Wrong | 'fixed' | undefined {
  const now = more.now ?? Date.now(), run = box.one('payrun', id), me = box.one('person', box.me)
  if (!run || run.state !== 'yes') return 'state'
  if (!me || me.agent || !pays(box, box.me)) return 'role'
  const bal = runBalance(run), person = bal.byPerson.get(who)
  if (!person) return 'fixed'
  if (more.seen !== undefined && !checkSeen(more.seen, person.left).ok) return 'moved'
  if (!Number.isSafeInteger(cents) || cents <= 0) return 'amount'
  if (cents > person.left) return 'over'
  const line: PayRunPayment = { id: newId(), who, kind: more.kind ?? 'part', cents, on, by: box.me, at: now, ...(more.note?.trim() ? { note: more.note.trim() } : {}) }
  const wrong = wrongRunPayment(run, line); if (wrong) return wrong
  const payments = [...paidLines(run), line], nextBal = runBalance({ ...run, payments })
  box.together(() => {
    box.patch('payrun', id, { payments, ...(nextBal.left === 0 ? { paid: { on, by: box.me, at: now } } : {}) })
    if (who !== box.me && more.words) box.put('notice', { id: newId(), to: who, by: box.me, at: now, words: more.words, on: { of: 'payrun', id } })
  })
}
/** Pay whatever remains for one person in an agreed month's pay run, in one tap. */
export function payRunRest(box: Box, id: string, who: string, on: string, more: { seen?: number; words?: string; now?: number } = {}): Wrong | 'fixed' | undefined {
  const run = box.one('payrun', id); if (!run || run.state !== 'yes') return 'state'
  const person = runBalance(run).byPerson.get(who); if (!person) return 'fixed'
  if (more.seen !== undefined && !checkSeen(more.seen, person.left).ok) return 'moved'
  if (person.left <= 0) return 'amount'
  return payRunPart(box, id, who, person.left, on, { kind: 'part', ...more })
}
/** Append a correction or refund line against a person in an agreed month's pay run. Existing paid lines are never changed or removed. */
export function correctRunPayment(
  box: Box,
  id: string,
  who: string,
  cents: number,
  on: string,
  note: string,
  more: { kind?: 'correction' | 'refund'; forId?: string; words?: string; now?: number } = {},
): Wrong | 'fixed' | undefined {
  const now = more.now ?? Date.now(), run = box.one('payrun', id), me = box.one('person', box.me)
  if (!run || run.state !== 'yes') return 'state'
  if (!me || me.agent || !pays(box, box.me)) return 'role'
  if (!note.trim()) return 'why'
  const kind = more.kind ?? (cents < 0 ? 'refund' : 'correction')
  const line: PayRunPayment = { id: newId(), who, kind, cents, on, by: box.me, at: now, note: note.trim(), ...(more.forId ? { for: more.forId } : {}) }
  const wrong = wrongRunPayment(run, line); if (wrong) return wrong
  const payments = [...paidLines(run), line], nextBal = runBalance({ ...run, payments })
  box.together(() => {
    box.patch('payrun', id, { payments, paid: nextBal.left === 0 ? (run.paid ?? { on, by: box.me, at: now }) : undefined })
    if (who !== box.me && more.words) box.put('notice', { id: newId(), to: who, by: box.me, at: now, words: more.words, on: { of: 'payrun', id } })
  })
}
/** All that is agreed and waits for its money, in one press: one moment stands on every one of them, so that it can be taken back as one. */
export function payAll(box: Box, ids: readonly string[], on: string, now = Date.now()): Wrong | 'fixed' | undefined {
  const me = box.one('person', box.me), all = ids.flatMap((id) => box.one('payrun', id) ?? []).filter((one) => !one.paid)
  if (all.some((one) => one.state !== 'yes')) return 'state'
  if (!me || me.agent || !pays(box, box.me)) return 'role'
  box.together(() => { for (const one of all) setPaid(box, one.id, on, now) })
  return undefined
}
/** Takes that press back, the whole of it (`paidLast`). What was written down as a payment is never removed: a line against it takes it back, with `why`. */
export function unpayAll(box: Box, ids: readonly string[], on: string, why: string, now = Date.now()): Wrong | 'fixed' | undefined {
  const me = box.one('person', box.me), all = ids.flatMap((id) => box.one('payrun', id) ?? []), last = paidLast(all)
  if (!last.length || last.length < all.length) return 'fixed'
  if (!me || me.agent || !pays(box, box.me)) return 'role'
  box.together(() => { for (const run of last) {
    const back = run.payments?.length ? paidAt(run).map((one): PayRunPayment => ({ id: newId(), who: one.who, kind: 'refund', cents: -one.cents, on, by: box.me, at: now, note: why, for: one.id })) : undefined
    box.patch('payrun', run.id, { ...(back ? { payments: [...run.payments!, ...back] } : {}), paid: undefined })
  } })
  return undefined
}
/** Mark a month's pay run as paid whole (or pay every remaining balance if part payments were already recorded). */
export function setPaid(box: Box, id: string, on: string | undefined, now = Date.now()): Wrong | 'fixed' | undefined {
  const run = box.one('payrun', id), me = box.one('person', box.me)
  if (!run || run.state !== 'yes') return 'state'
  if (!me || me.agent || !pays(box, box.me)) return 'role'
  if (!on) {
    if (run.payments?.length && runBalance(run).left === 0) return 'fixed'
    box.patch('payrun', id, { paid: undefined })
    return undefined
  }
  if (run.payments?.length) {
    const bal = runBalance(run)
    const extra: PayRunPayment[] = [...bal.byPerson.entries()]
      .filter(([, one]) => one.left > 0)
      .map(([who, one]) => ({ id: newId(), who, kind: 'part', cents: one.left, on, by: box.me, at: now }))
    box.patch('payrun', id, { payments: [...run.payments, ...extra], paid: { on, by: box.me, at: now } })
    return undefined
  }
  box.patch('payrun', id, { paid: { on, by: box.me, at: now } })
  return undefined
}
