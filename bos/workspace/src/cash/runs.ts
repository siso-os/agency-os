// origin: a partner's rules, taken over and set on the box. The requests to pay somebody, and what becomes of one. A request is a bill to pay, so whoever
// says yes to bills says yes here, and it is agreed on the same way from the inbox (`money/agree.ts`). Nothing here sends money.
import type { Box } from '../base/box.ts'
import { newId, type Bill } from '../base/model.ts'
import { staleIn } from '../buying/owed.ts'
import { agreeBill, agreed, askedSum } from '../money/agree.ts'
import { mayAnswerFor, payOf, type World } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'

export type RunState = 'waits' | 'agreed' | 'paid' | 'refused'
/** One request: a bill, or those of several suppliers that were asked for in one go. `bill` is the one of them to pay first, `asks` those a yes is still for, `sum` what is asked for while it waits, and else what all of it comes to. */
export interface Run { id: string; bill: Bill; bills: Bill[]; asks: Bill[]; state: RunState; sum: number }
/** How many that are over with stay in the list. */
const OVER = 20
/** What waits stands first, the one to pay soonest on top; then what was agreed; then the last ones that are over with. */
export function runsOf(world: World): Run[] {
  const heaps = new Map<string, Bill[]>()
  for (const bill of world.all('bill')) if (bill.way === 'out' && bill.state !== 'draft' && !bill.cash && !bill.turns) { const id = bill.run ?? bill.id; heaps.set(id, [...(heaps.get(id) ?? []), bill]) }
  const all = [...heaps].flatMap(([id, some]): Run[] => {
    if (some.some(one => one.amountHidden)) return []
    const bills = [...some].sort((a, z) => a.due.localeCompare(z.due) || (a.who ?? '').localeCompare(z.who ?? '') || a.id.localeCompare(z.id)), live = bills.filter((one) => one.state !== 'void'), is = (state: Bill['state']) => live.some((one) => one.state === state), // What was paid or agreed to before is no part of what is asked for now.
      asks = live.filter((one) => one.state === 'sent' && !agreed(world, one)), bill = asks[0] ?? live[0] ?? bills[0]!
    const state: RunState = !live.length ? 'refused' : is('sent') ? (asks.length ? 'waits' : 'agreed') : 'paid'
    // Rent and postage come from the bank by themselves: over with, they are rows of the book and no request.
    return (state === 'paid' || state === 'refused') && !bills.some((one) => one.lines.some((line) => line.buy)) ? [] : [{ id, bill, bills, asks, state, sum: askedSum(asks.length ? asks : live.length ? live : bills) }]
  })
  const soon = (state: RunState) => all.filter((one) => one.state === state).sort((a, z) => (a.bill.due < z.bill.due ? -1 : a.bill.due > z.bill.due ? 1 : a.id < z.id ? -1 : 1)), when = ({ bill }: Run) => bill.paid ?? dayKey(bill.yes?.at ?? bill.at)
  return [...soon('waits'), ...soon('agreed'), ...all.filter((one) => one.state === 'paid' || one.state === 'refused').sort((a, z) => when(z).localeCompare(when(a)) || z.bill.at - a.bill.at).slice(0, OVER)]
}
/** Whether I am the one who says yes or no to it. */
export const maySay = (world: World, me: string, { bill, state }: Run) => state === 'waits' && mayAnswerFor(world, me, bill.by, payOf(bill, world))
/** A purchase in it that is not owed as it was asked: paid since, cancelled, put right. Nobody agrees to that; it is turned down and asked for again. */
export const staleOf = (world: World, run: Run): string | undefined => { for (const bill of run.bills) { const id = bill.state === 'sent' && !bill.yes ? staleIn(world, bill) : undefined; if (id) return id } }
/** It may be paid. Somebody else may have answered while the page stood open: then nothing is written. */
export function sayYes(box: Box, id: string, words: string): boolean {
  const run = runsOf(box).find((one) => one.id === id); if (!run || !maySay(box, box.me, run)) return false
  if (staleOf(box, run)) return false
  agreeBill(box, run.bills.find((one) => one.state === 'sent')!, words); return true
}
/** It is not paid, and the one who asked reads why. The purchase is owed as before and can be asked for again. */
export function sayNo(box: Box, id: string, why: string, words: string): boolean {
  const run = runsOf(box).find((one) => one.id === id); if (!run || !why.trim() || !maySay(box, box.me, run)) return false
  box.together(() => { for (const one of run.bills) if (one.state === 'sent') box.patch('bill', one.id, { state: 'void', no: { by: box.me, at: Date.now(), why: why.trim() } }); if (run.bill.by !== box.me && !box.one('person', run.bill.by)?.agent) box.put('notice', { id: newId(), to: run.bill.by, by: box.me, at: Date.now(), words }) })
  return true
}
/** The money left. Only what was agreed can be. `bill`: only this one of it, as each supplier is paid by a transfer of their own. */
export function sayPaid(box: Box, id: string, bill?: string): boolean {
  const run = runsOf(box).find((one) => one.id === id), some = run?.state === 'agreed' ? run.bills.filter((one) => one.state === 'sent' && (!bill || one.id === bill)) : []; if (!some.length) return false
  box.quietly(() => { for (const one of some) box.patch('bill', one.id, { state: 'paid', paid: dayKey(Date.now()) }) }); return true
}
