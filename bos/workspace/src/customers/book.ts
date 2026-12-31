// origin: siso build. What we know of every customer from what is kept anyway: what they owe, what they bought, how they come to us. Nothing of it is
// written down a second time.
import type { Box } from '../base/box.ts'
import type { Order, Payment, Row, Thread } from '../base/model.ts'
import { mayPay, pay } from '../order-rules/acts.ts'
import { tillOf } from '../order-rules/pay.ts'
import { salesOf, type Sale } from '../order-rules/sales.ts'
import { NONE, oldDebtsOf, standsOf, type OldDebt, type Stand, type Stop } from '../order-rules/index.ts'
import { dayKey, list } from '../fields/values.ts'

type Here = Pick<Box, 'all' | 'one'>
export interface Known {
  /** The newest first. */ deals: Sale[]
  /** Still to pay, by currency, in cents, with orders that are still being made ready. Nothing to pay: no entry. */ owes: Map<string, number>
  /** Of that, what they owe today: it was handed over, or an invoice for it is out. The same rule as the page of who owes. */ due: Map<string, number>
  /** The two facts every page shows, by currency: owed now, and ordered but not paid yet (`order-rules/stands.ts`). */ stands: ReadonlyMap<string, Stand>
  /** What is left of what they owed before this book began, the oldest first. It is in `stands` already. */ old: OldDebt[]
  /** What they bought, by currency, less what came back. */ spent: Map<string, number>
  /** How often, and when last. */ times: number; last?: number
}
const nothing = (): Known => ({ deals: [], owes: new Map(), due: new Map(), stands: NONE, old: [], spent: new Map(), times: 0 })
const more = (all: Map<string, number>, currency: string, n: number) => { if (n) all.set(currency, (all.get(currency) ?? 0) + n) }
/** Theirs to pay by now, and no longer only promised. */
export const isDue = (one: Sale) => !!one.due || one.pot.order?.state === 'over'
const isBought = (one: Order) => one.state !== 'draft' && one.state !== 'cancelled'
/** Everybody at once: a list of a thousand reads the orders one time. */
export function knownOf(box: Here): Map<string, Known> {
  const all = new Map<string, Known>(), till = tillOf(box)
  for (const one of salesOf(box)) {
    if (!one.row) continue
    const was = all.get(one.row) ?? nothing(), { currency, owes, worth } = one.pot
    was.deals.push(one); more(was.owes, currency, owes); more(was.spent, currency, worth); was.times += 1; was.last = Math.max(was.last ?? 0, one.at); all.set(one.row, was)
  }
  for (const [row, stands] of standsOf(box, dayKey(Date.now()), till)) {
    const was = all.get(row) ?? nothing()
    was.stands = stands; for (const [currency, one] of stands) more(was.due, currency, one.now)
    all.set(row, was)
  }
  for (const one of oldDebtsOf(box)) all.get(one.row)?.old.push(one)
  return all
}
export const NOBODY: Known = nothing()

/** What one sum settles: everything that is open, the oldest first, and what stays open of each. Read before it is written, and written as it was read. */
export interface Settles { on: Sale; /** Nothing: the sum did not reach it. */ amount: number; left: number }
export function settles(box: Here, row: string, amount: number, currency: string): Settles[] {
  let rest = Math.max(0, amount)
  return (knownOf(box).get(row)?.deals ?? []).filter((one) => one.pot.currency === currency && one.pot.owes > 0).reverse().map((on) => { const some = Math.min(rest, on.pot.owes); rest -= some; return { on, amount: some, left: on.pot.owes - some } })
}
/** Money from somebody who owes for several things. Nothing is written when it is more than they owe, or when one part of it could not be. */
export function collect(box: Box, row: string, { amount, way, currency, drawer }: { amount: number; way: Payment['way']; currency: string; /** The cash lies in this one. */ drawer?: string }): Stop | Payment[] {
  if (!Number.isSafeInteger(amount) || amount <= 0) return 'amount'
  const all = settles(box, row, amount, currency)
  if (amount > all.reduce((n, one) => n + one.amount, 0)) return 'more'
  const parts = all.filter((one) => one.amount).map((one) => ({ [one.on.of]: one.on.id, way, amount: one.amount, ...(drawer && way === 'cash' ? { drawer } : {}) })), stop = parts.map((one) => mayPay(box, one)).find(Boolean)
  return stop ?? box.together(() => parts.map((one) => pay(box, one) as Payment))
}

/** What they take most often, the most first. */
export function likes(orders: Order[], row: string, most = 6): { words: string; count: number; stock?: string }[] {
  const all = new Map<string, { words: string; count: number; stock?: string }>()
  for (const one of orders) if (one.row === row && isBought(one)) { const back = new Map<string, number>(); for (const { lines } of one.back ?? []) for (const { line, count } of lines) back.set(line, (back.get(line) ?? 0) + count); for (const line of one.lines) { const n = line.count - (back.get(line.id) ?? 0), key = line.stock ?? line.words.trim().toLowerCase(); if (!key || n <= 0) continue; const had = all.get(key); if (had) had.count += n; else all.set(key, { words: line.words, count: n, ...(line.stock ? { stock: line.stock } : {}) }) } }
  return [...all.values()].sort((a, z) => z.count - a.count || a.words.localeCompare(z.words)).slice(0, most)
}
/** Where their orders went, the last first, each place once. `but`: the address that stands on their page. */
export function placesOf(orders: Order[], row: string, but = ''): string[] {
  const seen = new Set([but.trim().toLowerCase()]), out: string[] = []
  for (const one of [...orders].sort((a, z) => z.at - a.at)) { const place = one.row === row ? one.place?.trim() : ''; if (place && !seen.has(place.toLowerCase())) { seen.add(place.toLowerCase()); out.push(place) } }
  return out
}
/** People of theirs: rows of other tables that point at this one. */
export function nearOf(box: Here, row: Row): Row[] {
  const fields = box.all('table').flatMap((table) => table.fields.filter((field) => field.type === 'link' && field.to === row.table && table.id !== row.table && table.fields.some((one) => one.type === 'phone' || one.type === 'email')).map((field) => ({ table: table.id, field: field.id })))
  return fields.length ? box.all('row').filter((one) => !one.bin && fields.some(({ table, field }) => one.table === table && list(one.values[field]).includes(row.id))) : []
}
/** When somebody was last here: they bought, they wrote, or somebody spoke with them. */
export function seenOf(box: Here, known: Map<string, Known>): Map<string, number> {
  const all = new Map<string, number>(), put = (row: string | undefined, at: number | undefined) => { if (row && at) all.set(row, Math.max(all.get(row) ?? 0, at)) }
  for (const [row, { last }] of known) put(row, last)
  for (const one of box.all('thread')) put(one.row, one.at)
  for (const one of box.all('call')) if (one.how === 'spoke') put(one.to, one.at)
  return all
}
export const talksOf = (threads: Thread[], row: string) => threads.filter((one) => one.row === row).sort((a, z) => z.at - a.at)
