// origin: siso build. Do the balances of the customers add up? Each paper of theirs, and what each of them owes in all, is held against the payments as they
// were written down (`buying/uneven.ts` counts, by the debt rule). What does not come to the same is named, and nothing is written on it. Pure.
import type { World } from '../base/line.ts'
import type { Bill, Order } from '../base/model.ts'
import { unevenOf, type Entry, type Paper, type Uneven } from '../buying/api.ts'
import { customerKeyOf, orderThread, tillOf, type Pot, type Till } from '../order-rules/pay.ts'
import type { OpeningDebt } from './kinds.ts'
import type { Debtor } from './owed.ts'
import { openingBalance, type Way } from './way.ts'

type Here = Pick<World, 'all' | 'one'>
/** `to`: whose it is, as `Debtor.to`. */
export interface UnevenDebt { id: string; to: string; number: string; uneven: Uneven }

/** Every payment once, under the paper it is for: the order, or an invoice that has none. */
function paidOn(world: Here): Map<string, Entry[]> {
  const out = new Map<string, Entry[]>()
  for (const { id, order, bill, dir, amount, currency, turns } of world.all('payment')) {
    const paper = world.one('order', order) ? order! : bill === undefined ? undefined : world.one('order', world.one('bill', bill)?.order)?.id ?? bill; if (!paper) continue
    // Money given back is owed again. Taking back a payment names it; taking back money that was given is money here once more.
    const one: Entry = { id, kind: dir === 'in' ? 'payment' : turns ? 'reversal' : 'invoice', cents: amount, currency, ...(dir === 'back' && turns ? { turns } : {}) }
    const all = out.get(paper); if (all) all.push(one); else out.set(paper, [one])
  }
  return out
}
const openingEntries = (one: OpeningDebt): Entry[] => [{ id: 'opening', kind: 'invoice', cents: one.cents, currency: one.currency }, ...(one.paid ?? []).map((pay): Entry => ({ id: `pay.${pay.id}`, kind: pay.turns ? 'reversal' : 'payment', cents: pay.amount, currency: one.currency, ...(pay.turns ? { turns: `pay.${pay.turns}` } : {}) }))]
/** One opening balance by itself: nothing where it adds up, or was called off. */
export const unevenOpening = (one: OpeningDebt): Uneven | undefined => (one.off ? undefined : unevenOf('AR', [{ id: one.id, currency: one.currency, shown: openingBalance(one), entries: openingEntries(one) }]).get(one.id))

interface Kept { paper: Paper; to: string; number: string; /** What stands on the pages as open on it. */ open: number; opening?: true }
/** `only`: these papers and no others. `closing`: each customer's own balance as well, which is their papers together less what is on its way. */
export function unevenDebts(world: Here, { till = tillOf(world), only, closing }: { till?: Till; only?: ReadonlySet<string>; closing?: { all: readonly Debtor[]; ways: readonly Way[] } } = {}): UnevenDebt[] {
  const kept = new Map<string, Kept>(), paid = paidOn(world)
  const put = (pot: Pot, on: Order | Bill) => {
    const id = pot.order?.id ?? on.id; if (kept.has(id) || (only && !only.has(id) && !only.has(on.id))) return
    const entries: Entry[] = [{ id: 'paper', kind: 'invoice', cents: pot.worth, currency: pot.currency }, ...(paid.get(id) ?? [])]
    // An invoice was marked as paid, and nobody wrote down how.
    if (pot.unsaid) entries.push({ id: 'unsaid', kind: 'payment', cents: pot.unsaid, currency: pot.currency })
    const over = !!pot.bills.length || pot.order?.state === 'over', first = pot.order ?? pot.bills[0] ?? on
    kept.set(id, { paper: { id, currency: pot.currency, shown: pot.owes - pot.spare, entries }, to: customerKeyOf(first, orderThread(pot.order)).key, number: on.number || pot.order?.number || '', open: over ? pot.owes : 0 })
  }
  for (const bill of world.all('bill')) if (bill.way === 'in' && !bill.amountHidden && (bill.state === 'sent' || bill.state === 'paid') && !(bill.heap && !bill.order)) put(till.bill(bill), bill)
  for (const order of world.all('order')) if (order.state === 'over' || order.state === 'cancelled') put(till.order(order), order)
  for (const one of world.all('openingDebt')) if (!one.off && (!only || only.has(one.id))) kept.set(one.id, { paper: { id: one.id, currency: one.currency, shown: openingBalance(one), entries: openingEntries(one) }, to: customerKeyOf(one, undefined).key, number: one.number, open: openingBalance(one), opening: true })
  const all = [...kept.values()], out: UnevenDebt[] = [], odd = unevenOf('AR', all.map((one) => one.paper)), whose = new Set<string>()
  for (const { paper, to, number } of all) { const uneven = odd.get(paper.id); if (uneven) { out.push({ id: paper.id, to, number, uneven }); whose.add(`${to}|${paper.currency}`) } }
  if (closing) {
    const away = new Map<string, number>(), by = new Map<string, Kept[]>()
    for (const { transit, left } of closing.ways) { const key = transit.order ?? world.one('bill', transit.bill)?.order ?? transit.bill ?? transit.opening!; away.set(key, (away.get(key) ?? 0) + left) }
    for (const one of all) { const key = `${one.to}|${one.paper.currency}`, some = by.get(key); if (some) some.push(one); else by.set(key, [one]) }
    // Whose papers are wrong is told already.
    const papers = closing.all.filter((one) => !whose.has(one.id)).map((one): Paper => {
      const entries: Entry[] = [], { currency } = one; let net = 0
      for (const { paper, open, opening } of by.get(one.id) ?? []) {
        if (!open && paper.shown > 0) continue
        const coming = Math.min(away.get(paper.id) ?? 0, open)
        for (const each of paper.entries) entries.push({ ...each, id: `${paper.id}/${each.id}`, ...(each.turns ? { turns: `${paper.id}/${each.turns}` } : {}) })
        entries.push({ id: `${paper.id}/coming`, kind: 'payment', cents: coming, currency })
        if (!opening) net += Math.min(paper.shown, open) - coming
      }
      // More than they owe on their papers is kept for them, and is not set against a balance from before this book.
      if (net < 0) entries.push({ id: 'kept', kind: 'invoice', cents: -net, currency })
      return { id: one.id, currency, shown: one.owes, entries }
    })
    const names = new Map(closing.all.map((one) => [one.id, one]))
    for (const [id, uneven] of unevenOf('AR', papers)) { const one = names.get(id)!; out.push({ id, to: one.to, number: one.name, uneven }) }
  }
  return out
}
