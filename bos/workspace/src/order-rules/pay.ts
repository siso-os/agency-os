// origin: siso build. What was paid, what is still owed, and what may be written into the cash book. An order and the invoice made from it
// are one pot: a payment for either is there once and counts for both. Pure: the server and a page ask the same here.
import { toTheEnd, type Bites } from '../base/bites.ts'
import { fold } from '../base/fold.ts'
import { same } from '../base/merge.ts'
import type { Box } from '../base/box.ts'
import type { Bill, Kind, Order, Payment } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { billKnown } from '../proof/known.ts'
import type { World } from '../base/line.ts'
import type { Ledger } from '../server/foundation.ts'
import { standOf } from '../trade/parts.ts'
import { currency as isoCurrency, minor, settlement } from '../shop-rules/index.ts'
import { balance, readableBook } from './book.ts'
import { returned, worthOf, type Stop } from './order.ts'

export const TERM_FIELD = /\b(days to pay|payment days|payment term|so ngay tra tien|so ngay no|han no)\b/
export interface Pot { order?: Order; /** Its invoices that stand: not the cancelled ones. */ bills: Bill[]; currency: string
  /** Oldest first. */ entries: Payment[]; book: Ledger
  /** What it has to come to, what of that is here, what is missing, and what is too much. */ worth: number; paid: number; owes: number; spare: number
  /** Of `paid`: an invoice was marked as paid, and nobody wrote down how. */ unsaid: number }

const turnedIn = (entries: Payment[]) => new Set(entries.flatMap((one) => one.turns ?? []))
/** Those that stand: neither turned back nor turning one back. */
export const standingIn = (entries: Payment[]) => { const turned = turnedIn(entries); return entries.filter((one) => !one.turns && !turned.has(one.id)) }
/** What an order comes to hangs on nothing but the order itself, and an edit makes another one of it. */
const worths = new WeakMap<Order, number>()
const worthOnce = (order: Order): number => { let is = worths.get(order); if (is === undefined) worths.set(order, (is = worthOf(order))); return is }
/** Worked out once for the same papers: the order or invoice itself, and exactly those invoices and payments that count for it. */
const known = new WeakMap<object, { bills: Bill[]; all: Payment[]; pot: Pot }>()
const alike = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((one, n) => one === b[n])
function potOf(order: Order | undefined, bill: Bill | undefined, bills: Bill[], all: Payment[]): Pot {
  const on = (order ?? bill)!, had = known.get(on)
  if (had && alike(had.bills, bills) && alike(had.all, all)) return had.pot
  const pot = addUp(order, bill, bills, all)
  known.set(on, { bills, all, pot })
  return pot
}
function addUp(order: Order | undefined, bill: Bill | undefined, bills: Bill[], all: Payment[]): Pot {
  const currency = (order ?? bill)!.currency, entries = [...new Map(all.filter((one) => one.currency === currency).map((one) => [one.id, one])).values()].sort((a, z) => a.at - z.at), book = readableBook(entries, currency)
  const came = standingIn(entries).reduce((n, one) => (one.dir === 'in' ? n + one.amount : n), 0), said = bills.filter((one) => one.state === 'paid').reduce((n, one) => n + billKnown(one).cents, 0)
  const unsaid = Math.max(0, said - came), worth = order ? worthOnce(order) : bill!.state === 'void' ? 0 : billKnown(bill!).cents, paid = unsaid - balance(book, 'customers')
  return { ...(order ? { order } : {}), bills, currency, entries, book, worth, paid, owes: Math.max(0, worth - paid), spare: Math.max(0, paid - worth), unsaid }
}
export interface Till { order: (one: Order) => Pot; bill: (one: Bill) => Pot }
/** Every pot, looked up at once: a page of a thousand orders reads the payments one time. */
export const tillOf = (world: Pick<World, 'all' | 'one'>): Till => toTheEnd(tillInBites(world))
/** The same for whoever works in bites themselves (`base/bites.ts`). */
export function* tillInBites(world: Pick<World, 'all' | 'one'>): Bites<Till> {
  const heap = function* <T,>(list: T[], key: (one: T) => string | undefined): Bites<Map<string, T[]>> { const out = new Map<string, T[]>(); let n = 0; for (const one of list) { if (++n % 2000 === 0) yield; const at = key(one); if (at) { const had = out.get(at); if (had) had.push(one); else out.set(at, [one]) } } return out }
  const paid = world.all('payment'), byOrder = yield* heap(paid, (one) => one.order), byBill = yield* heap(paid, (one) => one.bill), made = yield* heap(world.all('bill').filter((one) => one.way === 'in'), (one) => one.order)
  const order = (one: Order): Pot => { const mine = made.get(one.id) ?? []; return potOf(one, undefined, mine.filter((each) => each.state !== 'void'), [...(byOrder.get(one.id) ?? []), ...mine.flatMap((each) => byBill.get(each.id) ?? [])]) }
  // Asked for a few they are looked up one by one. Asked for many, all of them are laid out by name once.
  let asked = 0, ones: Map<string, Order> | undefined
  const orderOf = (id: string) => { if (ones) return ones.get(id); if (++asked > 300) ones = new Map(world.all('order').map((one) => [one.id, one])); return world.one('order', id) }
  return { order, bill: (one) => { const of = one.order ? orderOf(one.order) : undefined; return of && one.state !== 'void' ? order(of) : potOf(undefined, one, one.state === 'void' ? [] : [one], byBill.get(one.id) ?? []) } }
}
// Only read-only views share these results. The writer and its rule checks still
// use tillOf directly. Box replaces the relevant lists as soon as an edit lands,
// even in a transaction that has not yet notified its subscribers.
const views = new WeakMap<object, { payments: Payment[]; bills: Bill[]; orders: Order[]; till: Till }>()
export function viewTill(world: Pick<World, 'all' | 'one'>): Till {
  if (!('projection' in world) || !world.projection || typeof world.projection !== 'object') return tillOf(world)
  const payments = world.all('payment'), bills = world.all('bill'), orders = world.all('order')
  const previous = views.get(world.projection)
  if (previous && previous.payments === payments && previous.bills === bills && previous.orders === orders) return previous.till
  const index = tillOf(world)
  const once = <T extends object>(calculate: (one: T) => Pot) => {
    const results = new WeakMap<T, Pot>()
    return (one: T) => {
      let found = results.get(one)
      if (!found) results.set(one, found = calculate(one))
      return found
    }
  }
  const order = once(index.order)
  const bill = once((one: Bill) => {
    const sale = one.order && one.state !== 'void' && world.one('order', one.order)
    return sale ? order(sale) : index.bill(one)
  })
  const till = { order, bill }
  views.set(world.projection, { payments, bills, orders, till })
  return till
}
/** The pot a payment goes to, by what it names. */
/** Where one order or invoice is asked for and the long lists are looked up: its own papers, and no others. Otherwise all there is. */
function papersOf(world: Pick<World, 'all' | 'one'>, order: string | undefined, bill: string | undefined): Pick<World, 'all' | 'one'> {
  const at = world as Pick<World, 'all' | 'one'> & Partial<Pick<Box, 'linked'>>, own = bill ? world.one('bill', bill) : undefined
  const bills = order ? at.linked?.('bill', 'order', order) : own ? [own] : [], paid = order ? at.linked?.('payment', 'order', order) : []
  if (!at.linked || !bills || !paid) return world
  const all = new Map(paid.map((one) => [one.id, one]))
  for (const each of bills) { const more = at.linked('payment', 'bill', each.id); if (!more) return world; for (const one of more) all.set(one.id, one) }
  const lists: Partial<Record<Kind, unknown[]>> = { bill: bills, payment: [...all.values()] }
  return { all: ((of: Kind) => lists[of] ?? world.all(of)) as World['all'], one: ((of: Kind, id: string) => world.one(of, id)) as World['one'] }
}
/** What stands on one order now. */
export const potNow = (world: Pick<World, 'all' | 'one'>, order: Order): Pot => tillOf(papersOf(world, order.id, undefined)).order(order)
export function potFor(world: Pick<World, 'all' | 'one'>, on: { order?: string; bill?: string }): Pot | undefined {
  const order = world.one('order', on.order), bill = world.one('bill', on.bill), till = tillOf(order || bill ? papersOf(world, (order ?? world.one('order', bill!.order))?.id, bill?.id) : world)
  return order ? till.order(order) : bill?.way === 'in' ? till.bill(bill) : undefined
}
/** What a payment is for, as it stands: all that was missing, some of it before the thing is theirs, or some of it after. */
export const kindOf = (pot: Pick<Pot, 'owes' | 'order'>, amount: number): Payment['for'] => (amount >= pot.owes ? 'rest' : pot.order && pot.order.state !== 'over' ? 'deposit' : 'part')

/** A drawer that is counted takes nothing more. Cash is rounded to the nearest coin and no further, and nobody is given change of less than they gave. */
function wrongCash(world: Pick<World, 'one'>, one: Payment): Stop | undefined {
  if (one.drawer !== undefined) { const drawer = world.one('drawer', one.drawer); if (!drawer) return 'gone'; if (drawer.closed) return 'drawer'; if (drawer.currency !== one.currency) return 'money' }
  if (one.round === undefined && one.given === undefined) return
  const { round = 0, given, amount } = one, step = world.one('house', 'house')?.till?.round ?? 1
  if (one.way !== 'cash' || !Number.isSafeInteger(round) || amount + round < 0 || (!one.turns && Math.abs(round) * 2 > step) || (given !== undefined && (!Number.isSafeInteger(given) || one.dir !== 'in' || given < amount + round))) return 'cash'
  if (given !== undefined && one.dir === 'in') {
    try {
      const dueMinor = minor(BigInt(amount + round)), givenMinor = minor(BigInt(given)), changeMinor = givenMinor - dueMinor
      const settled = settlement(dueMinor, [{
        source: 'till', source_id: one.id || 'cash', method: 'cash',
        capturedAt: new Date(one.at || 0).toISOString(), currency: one.currency,
        amountMinor: givenMinor, changeMinor, appliedMinor: dueMinor,
      }])
      if (settled.balanceMinor !== 0n || settled.changeMinor !== changeMinor) return 'cash'
    } catch { return 'cash' }
  }
}

/** Why a payment may not be written down; nothing when it may. `world` is everything as it stood before it. */
export function wrongPay(world: Pick<World, 'all' | 'one'>, one: Payment): Stop | undefined {
  if (!Number.isSafeInteger(one.amount)) return 'amount'
  try { minor(BigInt(one.amount), 1n) } catch { return 'amount' }
  try { isoCurrency(one.currency) } catch { return 'money' }
  if (world.one('payment', one.id)) return 'entry'
  const pot = potFor(world, one), bill = one.bill ? world.one('bill', one.bill) : undefined
  if (!pot || (one.bill && (!bill || (one.order && bill.order !== one.order)))) return 'gone'
  if (one.currency !== pot.currency) return 'money'
  const stop = wrongCash(world, one)
  if (stop) return stop
  if (one.turns) {
    const was = pot.entries.find((each) => each.id === one.turns)
    if (!was || was.turns || pot.entries.some((each) => each.turns === was.id)) return 'turned'
    if (was.dir === one.dir || !(['amount', 'way', 'order', 'bill', 'round'] as const).every((key) => same(was[key], one[key]))) return 'turned'
    if (!one.why?.trim()) return 'why'
  } else if (one.dir === 'in' && (pot.order?.state === 'cancelled' || (!pot.order && bill?.state !== 'sent' && bill?.state !== 'paid'))) return 'closed'
  // What is made to order is paid once and no further, whoever takes it.
  if (one.dir === 'in' && !one.turns && one.amount > pot.owes && pot.order && world.all('commission').some((each) => each.order === pot.order!.id)) return 'over'
  // Whoever takes more than is owed says that they know: else somebody was faster, and it would be there twice.
  if (one.dir === 'in' && !one.turns && !one.over && one.amount > pot.owes) return 'over'
  // Money that never came in cannot go back out.
  return one.dir === 'back' && one.amount > pot.paid - pot.unsaid * Number(!!one.turns) ? (pot.paid > 0 ? 'more' : 'nothing') : undefined
}
/** What has to be written on the invoices of a pot once it stands like this: `paid` when nothing is missing, `sent` again when a payment
 *  that had settled it was turned back. */
export const billsAfter = (before: Pot, after: Pot): { bill: Bill; state: 'paid' | 'sent' }[] => after.bills.flatMap((bill): { bill: Bill; state: 'paid' | 'sent' }[] => (bill.state === 'sent' && !after.owes && after.paid > 0 ? [{ bill, state: 'paid' }] : bill.state === 'paid' && !before.unsaid && standingIn(after.entries).reduce((n, one) => (one.dir === 'in' ? n + one.amount : n), 0) < Math.min(billKnown(bill).cents, after.worth) ? [{ bill, state: 'sent' }] : []))

/** Its sent invoices, the earliest due first, with what came in for each and what is left of it: money that names an invoice is for that one, the rest is for
 *  whichever is due first of those that were out when it came, so one that is paid stays paid when another goes out. Money that was here before is a deposit: it is
 *  first for what stands on no invoice, or one for the rest would have it taken off a second time. One that nobody can add up (a price is missing, or it is not for these eyes) is never called covered. */
function spreadOn(pot: Pick<Pot, 'bills' | 'entries' | 'paid' | 'worth'>, draft?: string): { bill: Bill; had: number; left: number }[] {
  const named = new Map<string, number>(), known = (one: Bill) => { const is = billKnown(one); return is.missing ? Infinity : is.cents }
  const free: { day: string; at: number; cents: number }[] = []; let back = 0
  for (const one of standingIn(pot.entries)) if (one.bill) named.set(one.bill, (named.get(one.bill) ?? 0) + (one.dir === 'in' ? one.amount : -one.amount)); else if (one.dir === 'in') free.push({ day: one.on ?? dayKey(one.at), at: one.at, cents: one.amount }); else back += one.amount
  const all = pot.bills.filter((one) => one.state === 'sent' || (one.state === 'draft' && one.id === draft)).map((bill) => { const cents = known(bill), had = Math.min(cents, Math.max(0, named.get(bill.id) ?? 0)); return { bill, had, left: cents - had } }).sort((a, z) => a.bill.due.localeCompare(z.bill.due))
  const closed = pot.bills.reduce((n, one) => (one.state === 'paid' ? n + billKnown(one).cents : n), 0)
  let loose = pot.paid - closed - all.reduce((n, one) => n + one.had, 0), bare = Math.max(0, pot.worth - closed - all.reduce((n, one) => n + one.had + one.left, 0))
  const pays = (to: typeof all, cents: number) => { for (const one of to) { const some = Math.min(cents, one.left); one.had += some; one.left -= some; cents -= some } return cents }
  if (loose > 0) {
    // What was given back is of the newest, and what an invoice that is paid took is of the oldest.
    for (const one of [...free].reverse()) { const some = Math.min(back, one.cents); one.cents -= some; back -= some }
    let gone = Math.max(0, free.reduce((n, one) => n + one.cents, 0) - loose)
    for (const one of free) {
      const took = Math.min(gone, one.cents), left = pays(all.filter(({ bill }) => bill.sent < one.day || (bill.sent === one.day && bill.at <= one.at)), one.cents - took), beside = Math.min(bare, left)
      gone -= took; bare -= beside; loose -= one.cents - took - left + beside
    }
  }
  pays(all, Math.max(0, loose))
  // More was given back than came without a name: the one that is due last waits for it again.
  for (const one of [...all].reverse()) { const some = Math.min(Math.max(0, -loose), one.had); one.had -= some; one.left += some; loose += some }
  return all
}
/** Its sent invoices that still wait for money, the earliest due first. An invoice is written `paid` only once the whole order is, so what is
 *  covered already is worked out here. Where they are all covered and the order still owes, that rest is on no invoice, and they are given as they stand. */
export function openBills(pot: Pick<Pot, 'bills' | 'entries' | 'paid' | 'worth'>): Bill[] {
  const sent = pot.bills.filter((one) => one.state === 'sent'); if (sent.length < 2) return sent
  const open = spreadOn(pot).flatMap((one) => (one.left > 0 ? [one.bill] : []))
  return open.length ? open : sent
}
/** What a customer is asked for on one invoice. Each asks for its own, the earliest due first, and together they never ask for more than the order owes.
 *  `had`: what came in for it. `paid`: all of it is here, whether or not the rest of the order is. A draft is counted as if it went out now. */
export function onBill(till: Pick<Till, 'bill'>, bill: Bill): { left: number; had: number; paid: boolean } {
  if (bill.state === 'paid' || bill.state === 'void') return { left: 0, had: bill.state === 'paid' ? billKnown(bill).cents : 0, paid: bill.state === 'paid' }
  const pot = till.bill(bill); let rest = pot.owes
  for (const one of spreadOn(pot, bill.id)) { const left = Math.min(rest, one.left); if (one.bill.id === bill.id) return { left, had: one.had, paid: !one.left && one.had > 0 }; rest -= left }
  return { left: 0, had: 0, paid: false }
}
/** The invoice whose day counts for what is still owed: the earliest one that waits for money, or the one that was paid. */
export const dueBill = (pot: Pick<Pot, 'bills' | 'entries' | 'paid' | 'worth'>): Bill | undefined => openBills(pot)[0] ?? pot.bills.find((one) => one.state === 'paid')

/** One open customer debt item (an invoice, a handed-over order, or one installment of it), after credit notes and overpayments. */
export interface OwedPiece {
  id: string; of: 'bill' | 'order'; number: string; who: string; row?: string; key: string
  on: string; due: string; late: boolean; owes: number; pot: Pot; part?: number
}
export interface CustomerOwed {
  /** Customer key (`row.id` when linked, `~name` when named, or unique per anonymous walk-in). */
  key: string; row?: string; who: string
  owes: number; late: number; soon: number; since?: string
  pieces: OwedPiece[]; pots: Pot[]
}
export interface OwedSummary {
  total: number; late: number; soon: number
  /** Distinct customers who still owe (> 0). */ who: number
  pieces: OwedPiece[]
  customers: CustomerOwed[]
  byRow: Map<string, CustomerOwed>
}

const addDays = (on: string, days: number): string => { const d = new Date(`${on}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10) }
const handedDay = (order: Order): string => dayKey(order.steps.findLast((one) => one.to === 'over')?.at ?? order.at)

/** Keep the conversation id on the paper even when the conversation itself is gone. */
export const orderThread = (order?: Order) => order?.thread || order?.placed?.thread
/** Use the page, then the conversation, then the name. Anonymous papers stand alone. */
export function customerKeyOf(one: { row?: string; who?: string; id: string }, thread: string | undefined): { key: string; row?: string; named: boolean } {
  if (one.row) return { key: one.row, row: one.row, named: true }
  if (thread) return { key: 'thread/' + thread, named: true }
  const clean = fold(one.who ?? '').trim()
  return clean ? { key: `~${clean}`, named: true } : { key: `\0${one.id}`, named: false }
}

/** One shared source of truth for what customers owe in `currency` as of `today`.
 *  Deduplicates each order with its invoices, counts handed-over orders and sent/paid sales invoices,
 *  excludes drafts and cancelled worth, respects part payments and refunds via `tillOf`,
 *  and nets per-customer credit notes and overpayments (`pot.spare`) floored at zero. */
export const owedOf = (...of: Parameters<typeof owedInBites>): OwedSummary => toTheEnd(owedInBites(...of))
/** The same for whoever works in bites themselves (`base/bites.ts`). */
export function* owedInBites(
  world: Pick<World, 'all' | 'one'>,
  currency: string,
  today = dayKey(Date.now()),
  { away, till }: { away?: ReadonlyMap<string, number>; till?: Till } = {},
): Bites<OwedSummary> {
  let n = 0
  const resolved = till ?? tillOf(world)
  const seen = new Set<string>()
  const groups = new Map<string, { key: string; row?: string; who: string; named: boolean; pots: Pot[] }>()
  const put = (pot: Pot) => {
    if (pot.currency !== currency) return
    const one = pot.order ?? pot.bills[0]
    if (!one) return
    const potKey = pot.order?.id ?? one.id
    if (seen.has(potKey)) return
    seen.add(potKey)
    const who = one.who ?? ''
    const { key, row, named } = customerKeyOf(one, orderThread(pot.order))
    const had = groups.get(key)
    if (had) { had.pots.push(pot); if (!had.who && who) had.who = who }
    else groups.set(key, { key, ...(row ? { row } : {}), who, named, pots: [pot] })
  }
  for (const bill of world.all('bill')) { if (++n % 200 === 0) yield; if (bill.way === 'in' && (bill.state === 'sent' || bill.state === 'paid') && !(bill.heap && !bill.order)) put(resolved.bill(bill)) }
  for (const order of world.all('order')) { if (++n % 200 === 0) yield; if (order.state === 'over' || order.state === 'cancelled') put(resolved.order(order)) }

  const customers: CustomerOwed[] = []
  const byRow = new Map<string, CustomerOwed>()
  const allPieces: OwedPiece[] = []
  let total = 0, late = 0, soon = 0

function termDays(world: Pick<World, 'all' | 'one'>, rowId: string | undefined, today: string): number {
  const accord = rowId ? world.all('accord').filter((one) => one.row === rowId && one.share === undefined && one.state === 'signed' && one.from <= today && today <= one.until).sort((a, z) => z.signed!.at - a.signed!.at)[0] : undefined
  if (accord?.days !== undefined) return accord.days
  const row = rowId ? world.one('row', rowId) : undefined, table = row ? world.one('table', row.table) : undefined
  const field = table?.fields.find((one) => one.type === 'number' && TERM_FIELD.test(fold(one.name)))
  const own = field && row ? row.values[field.id] : undefined
  if (typeof own === 'number' && own >= 0) return own
  const groupId = accord?.group ?? (rowId ? world.one('buyer', rowId)?.group : undefined)
  const groupDays = groupId ? world.one('house', 'house')?.groups?.find((one) => one.id === groupId)?.days : undefined
  if (groupDays !== undefined) return groupDays
  return world.one('house', 'house')?.days ?? 0
}

  for (const group of groups.values()) {
    if (++n % 200 === 0) yield
    const term = termDays(world, group.row, today)
    const pieces = group.pots.flatMap((pot): OwedPiece[] => {
      const bill = dueBill(pot)
      const potId = pot.order?.id ?? bill?.id ?? ''
      const owes = Math.max(0, pot.owes - (away?.get(potId) ?? 0))
      if (!owes || (!bill && pot.order?.state !== 'over')) return []
      const on = bill?.sent ?? handedDay(pot.order!)
      const due = bill?.due ?? addDays(on, term)
      const base: OwedPiece = { id: bill?.id ?? pot.order!.id, of: bill ? 'bill' : 'order', number: bill?.number || pot.order?.number || '', who: group.who, ...(group.row ? { row: group.row } : {}), key: group.key, on, due, late: due < today, owes, pot }
      return pot.order?.parts
        ? standOf(pot.order.parts, owes).flatMap((each, n) => (each.left ? [{ ...base, due: each.on, late: each.on < today, owes: each.left, part: n + 1 }] : []))
        : [base]
    }).sort((a, z) => a.on.localeCompare(z.on) || a.number.localeCompare(z.number) || (a.part ?? 0) - (z.part ?? 0))

    // Credit notes and overpayments lower that customer's open balances: returns newest-first, overpayments oldest-first.
    if (group.named) for (const pot of group.pots) {
      let spare = pot.spare
      if (!spare) continue
      for (const piece of pot.order && returned(pot.order).all ? [...pieces].reverse() : pieces) {
        const some = Math.min(spare, piece.owes)
        piece.owes -= some
        spare -= some
      }
    }

    const left = pieces.filter((one) => one.owes > 0)
    if (!left.length) continue
    let cOwes = 0, cLate = 0, since: string | undefined
    for (const one of left) {
      cOwes += one.owes
      if (one.late) { cLate += one.owes; if (!since || one.due < since) since = one.due }
      allPieces.push(one)
    }
    const cSoon = cOwes - cLate
    const customer: CustomerOwed = { key: group.key, ...(group.row ? { row: group.row } : {}), who: group.who, owes: cOwes, late: cLate, soon: cSoon, ...(since ? { since } : {}), pieces: left, pots: group.pots }
    customers.push(customer)
    if (group.row) byRow.set(group.row, customer)
    total += cOwes
    late += cLate
    soon += cSoon
  }
  customers.sort((a, z) => z.owes - a.owes || a.key.localeCompare(z.key))
  return { total, late, soon, who: customers.length, pieces: allPieces, customers, byRow }
}
/** What a transfer asks for, and the number it carries: for one invoice its own, else all that is open on the order. */
export const transferOn = (pot: Pot, bill?: Bill): { owes: number; number?: string } => (bill ? { owes: onBill({ bill: () => pot }, bill).left, number: bill.number || pot.order?.number } : { owes: pot.owes, number: pot.order?.number ?? pot.bills[0]?.number })
