// origin: siso build. Three-party debt offset (Customer A owes us, we owe Supplier C): live balance check at both proposal
// and approval, dual-control approval (proposer never approves), atomic oldest-first settlement with zero cash movement, and reversible undo.
import type { Box } from '../base/box.ts'
import type { Bill, Change, Payment, Person } from '../base/model.ts'
import { newId } from '../base/model.ts'
import { backsBy } from '../buying/back.ts'
import { asksBy, owedOn } from '../buying/owed.ts'
import { tillOf } from '../order-rules/pay.ts'
import { isDeputy, isDeputyOrOwner, isOwner, samePerson, works } from '../base/line.ts'
import { carriesAll } from '../roles/api.ts'
import { rowName } from '../base/links.ts'
import { dayKey } from '../fields/values.ts'
import { billSum } from '../money/sums.ts'
import { booked } from '../till/door.ts'
import type { TriOffset } from './kinds.ts'

export type Here = Pick<Box, 'one' | 'all'>
/** This one asked for it, with this login or with their other one: then the yes is somebody else's. */
export const hers = (here: Pick<Here, 'one'>, one: Pick<TriOffset, 'by'>, me: Person): boolean => one.by === me.id || samePerson(here.one('person', one.by), me)
/** An owner, or a deputy whose role lets them book all of it. Whether they asked for it themselves is `hers`. */
export const mayBook = (here: Here, one: TriOffset, me: Person | undefined): boolean => !!me && works(me) && !me.agent && (isOwner(me) || (one.state === 'asks' && isDeputy(here, me) && carriesAll(here, me, settle(here, me, one, Date.now()).changes)))
/** Who could say yes to this one: never whoever asked. */
export const answerers = (here: Here, one: TriOffset): Person[] => here.all('person').filter((each) => !hers(here, one, each) && mayBook(here, one, each))
export type TriOffsetStop =
  | 'same_party'
  | 'customer'
  | 'supplier'
  | 'amount'
  | 'reason'
  | 'exceeds'
  | 'moved'
  | 'owner'
  | 'self'
  | 'alone'
  | 'state'
  | 'gone'

const clean = (value: unknown) => (typeof value === 'string' ? value.normalize('NFC').trim() : '')

/** Somebody who owes us, or whom we owe, and how much of it stands open in one currency. */
export interface TriParty { row: string; name: string; cents: number }
/** Everybody there is to choose from, the most money first: who owes us, and whom we owe for goods that came in. */
export function triParties(here: Here, currency: string, today = dayKey(Date.now())): { owing: TriParty[]; owed: TriParty[] } {
  const till = tillOf(here), asks = asksBy(here.all('bill')), backs = backsBy(here), owing = new Map<string, number>(), owed = new Map<string, number>()
  for (const one of here.all('order')) if (one.row && one.currency === currency && one.state !== 'draft' && one.state !== 'cancelled') { const { owes } = till.order(one); if (owes > 0) owing.set(one.row, (owing.get(one.row) ?? 0) + owes) }
  for (const one of here.all('buy')) if (one.from && one.currency === currency && one.state === 'in') { const { owes } = owedOn(one, asks.get(one.id), today, backs.get(one.id)); if (owes > 0) owed.set(one.from, (owed.get(one.from) ?? 0) + owes) }
  const list = (all: Map<string, number>) => [...all].flatMap(([row, cents]) => (here.one('row', row) ? [{ row, name: nameOf(here, row), cents }] : [])).sort((a, z) => z.cents - a.cents || a.name.localeCompare(z.name))
  return { owing: list(owing), owed: list(owed) }
}
const nameOf = (here: Here, row: string, said = '') => rowName(here as Box, row) || said || row

export function nextTriOffsetNumber(all: readonly Pick<TriOffset, 'number'>[]): string {
  const max = all.reduce((n, one) => Math.max(n, Number(/^T3-(\d+)$/.exec(one.number)?.[1] ?? 0)), 0)
  return `T3-${String(max + 1).padStart(5, '0')}`
}

/** What stands beside the money it wrote, in the language of the business. */
const noteOf = (here: Here, number: string, undo = false): string => here.one('house', 'house')?.lang === 'vi' ? `${undo ? 'Huỷ cấn trừ' : 'Cấn trừ'} ba bên ${number}` : `${undo ? 'Undo of set-off' : 'Set-off'} ${number}`

/** Open customer receivable orders/bills and open supplier received purchases for a 3-party pair in one currency. */
export function triSidesOf(here: Here, customerRow: string, supplierRow: string, currency: string, today = dayKey(Date.now())) {
  const till = tillOf(here)
  const customerOrders = here
    .all('order')
    .filter((one) => one.row === customerRow && one.currency === currency && one.state !== 'draft' && one.state !== 'cancelled')
    .map((order) => ({ order, owes: till.order(order).owes }))
    .filter((one) => one.owes > 0)
    .sort((a, z) => a.order.at - z.order.at)
  const customerOwes = customerOrders.reduce((sum, one) => sum + one.owes, 0)

  const asks = asksBy(here.all('bill'))
  const backs = backsBy(here)
  const supplierBuys = here
    .all('buy')
    .filter((one) => one.from === supplierRow && one.currency === currency && one.state === 'in')
    .map((buy) => ({ buy, owes: owedOn(buy, asks.get(buy.id), today, backs.get(buy.id)).owes }))
    .filter((one) => one.owes > 0)
    .sort((a, z) => a.buy.day.localeCompare(z.buy.day) || a.buy.at - z.buy.at)
  const supplierOwed = supplierBuys.reduce((sum, one) => sum + one.owes, 0)

  return { customerOwes, supplierOwed, customerOrders, supplierBuys }
}

export function planProposeTriOffset(
  here: Here,
  me: Person,
  input: { id?: string; customerRow: string; customerName?: string; supplierRow: string; supplierName?: string; bridge?: string; cents: number; currency?: string; why: string },
  now = Date.now(),
): { ok: true; offset: TriOffset; change?: Change } | { ok: false; stop: TriOffsetStop } {
  const there = here.one('triOffset', clean(input.id))
  // The same form sent twice is one paper.
  if (there) return there.by === me.id && there.customerRow === clean(input.customerRow) && there.supplierRow === clean(input.supplierRow) && there.cents === input.cents ? { ok: true, offset: there } : { ok: false, stop: 'state' }
  const customerRow = clean(input.customerRow)
  const supplierRow = clean(input.supplierRow)
  if (!customerRow || !here.one('row', customerRow)) return { ok: false, stop: 'customer' }
  if (!supplierRow || !here.one('row', supplierRow)) return { ok: false, stop: 'supplier' }
  if (customerRow === supplierRow) return { ok: false, stop: 'same_party' }
  if (!Number.isInteger(input.cents) || input.cents <= 0 || input.cents > 2_147_483_647) return { ok: false, stop: 'amount' }
  const why = clean(input.why)
  if (!why || why.length > 500) return { ok: false, stop: 'reason' }

  const currency = clean(input.currency) || here.one('house', 'house')?.currency || 'USD'
  const sides = triSidesOf(here, customerRow, supplierRow, currency, dayKey(now))
  if (input.cents > Math.min(sides.customerOwes, sides.supplierOwed)) return { ok: false, stop: 'exceeds' }

  const offset: TriOffset = {
    id: clean(input.id) || newId(),
    number: nextTriOffsetNumber(here.all('triOffset')),
    customerRow,
    customerName: nameOf(here, customerRow, clean(input.customerName)),
    supplierRow,
    supplierName: nameOf(here, supplierRow, clean(input.supplierName)),
    ...(clean(input.bridge) ? { bridge: clean(input.bridge) } : {}),
    cents: input.cents,
    currency,
    was: { customerOwes: sides.customerOwes, supplierOwed: sides.supplierOwed },
    why,
    state: 'asks',
    steps: [{ to: 'asks', by: me.id, at: now, why }],
    by: me.id,
    at: now,
  }
  if (!answerers(here, offset).length) return { ok: false, stop: 'alone' }
  return {
    ok: true,
    offset,
    change: { id: newId(), of: 'triOffset', item: offset.id, was: null, now: offset, by: me.id, at: now },
  }
}

export function planDecideTriOffset(
  here: Here,
  me: Person,
  input: { id: string; approved: boolean; why?: string },
  now = Date.now(),
): { ok: true; offset: TriOffset; changes: Change[] } | { ok: false; stop: TriOffsetStop } {
  const was = here.one('triOffset', clean(input.id)), own = was?.by === me.id && !input.approved
  // Whoever asked may take their question back. The yes is always somebody else's: an owner's or a deputy's.
  if (!was) return { ok: false, stop: isDeputyOrOwner(here, me) ? 'gone' : 'owner' }
  if (!own && (was.state === 'asks' ? !mayBook(here, was, me) : !isDeputyOrOwner(here, me))) return { ok: false, stop: 'owner' }
  if (was.state !== 'asks') return { ok: false, stop: 'state' }
  if (input.approved && hers(here, was, me)) return { ok: false, stop: 'self' }

  const note = clean(input.why).slice(0, 500) || undefined
  if (!input.approved) {
    const refused: TriOffset = {
      ...was,
      state: 'no',
      steps: [...was.steps, { to: 'no', by: me.id, at: now, ...(note ? { why: note } : {}) }],
    }
    return {
      ok: true,
      offset: refused,
      changes: [{ id: newId(), of: 'triOffset', item: was.id, was, now: refused, by: me.id, at: now }],
    }
  }

  // Re-check live balances at approval time: refuse if either side dropped below the offset amount.
  const sides = triSidesOf(here, was.customerRow, was.supplierRow, was.currency, dayKey(now))
  if (was.cents > sides.customerOwes || was.cents > sides.supplierOwed) return { ok: false, stop: 'moved' }

  return { ok: true, ...settle(here, me, was, now, note) }
}

/** What a yes to it writes: what the customer owes, oldest first, and our purchases of that supplier. */
function settle(here: Here, me: Person, was: TriOffset, now: number, note?: string): { offset: TriOffset; changes: Change[] } {
  const day = dayKey(now), sides = triSidesOf(here, was.customerRow, was.supplierRow, was.currency, day)
  const changes: Change[] = []
  const paymentIds: string[] = []
  let leftCust = was.cents
  for (const { order, owes } of sides.customerOrders) {
    if (leftCust <= 0) break
    const take = Math.min(leftCust, owes)
    const payId = newId()
    const payment: Payment = {
      id: payId,
      order: order.id,
      dir: 'in',
      way: 'other',
      instead: 'three',
      for: 'part',
      amount: take,
      currency: was.currency,
      on: day,
      why: noteOf(here, was.number),
      by: me.id,
      at: now,
    }
    paymentIds.push(payId)
    changes.push(...booked(here, me, order, payment, now))
    leftCust -= take
  }

  let leftSup = was.cents
  const billLines: Bill['lines'] = []
  for (const { buy, owes } of sides.supplierBuys) {
    if (leftSup <= 0) break
    const take = Math.min(leftSup, owes)
    billLines.push({ id: newId(), buy: buy.id, words: `${buy.number} (${was.number})`, count: 1, price: take, tax: '0' })
    leftSup -= take
  }
  const billId = newId()
  const bill: Bill = {
    id: billId,
    number: `OFF-${was.number}`,
    way: 'out',
    who: was.supplierName,
    row: was.supplierRow,
    currency: was.currency,
    tax: '0',
    state: 'paid',
    instead: 'three',
    sent: day,
    due: day,
    paid: day,
    lines: billLines,
    // No `yes`: that is for money that leaves, and here two people agreed on a set-off.
    note: `${noteOf(here, was.number)}: ${was.why}`,
    by: me.id,
    at: now,
  }
  changes.push({ id: newId(), of: 'bill', item: billId, was: null, now: bill, by: me.id, at: now })

  const done: TriOffset = {
    ...was,
    state: 'done',
    settled: { payments: paymentIds, bill: billId },
    steps: [...was.steps, { to: 'done', by: me.id, at: now, ...(note ? { why: note } : {}) }],
  }
  changes.push({ id: newId(), of: 'triOffset', item: was.id, was, now: done, by: me.id, at: now })
  return { offset: done, changes }
}

export function planUndoTriOffset(
  here: Here,
  me: Person,
  input: { id: string; why: string },
  now = Date.now(),
): { ok: true; offset: TriOffset; changes: Change[] } | { ok: false; stop: TriOffsetStop } {
  if (me.access !== 'owner' || me.agent) return { ok: false, stop: 'owner' }
  const was = here.one('triOffset', clean(input.id))
  if (!was) return { ok: false, stop: 'gone' }
  if (was.state !== 'done') return { ok: false, stop: 'state' }
  // The yes is another owner's or a deputy's. With nobody to give it, it would wait for ever.
  if (!here.all('person').some((one) => isDeputyOrOwner(here, one) && one.id !== me.id && !samePerson(one, me))) return { ok: false, stop: 'alone' }
  const why = clean(input.why)
  if (!why || why.length > 500) return { ok: false, stop: 'reason' }

  const day = dayKey(now)
  const changes: Change[] = []
  for (const payId of was.settled?.payments ?? []) {
    const orig = here.one('payment', payId)
    // Whoever turned one of them back by hand already did that part of it.
    if (!orig || here.all('payment').some((one) => one.turns === payId)) continue
    const revId = newId()
    const rev: Payment = {
      id: revId,
      ...(orig.order ? { order: orig.order } : {}),
      dir: 'back',
      way: orig.way,
      instead: 'three',
      for: orig.for ?? 'part',
      amount: orig.amount,
      currency: orig.currency,
      on: day,
      turns: orig.id,
      reason: 'other',
      why: `${noteOf(here, was.number, true)}: ${why}`,
      by: me.id,
      at: now,
    }
    const order = here.one('order', orig.order)
    changes.push(...(order ? booked(here, me, order, rev, now) : [{ id: newId(), of: 'payment' as const, item: revId, was: null, now: rev, by: me.id, at: now }]))
  }
  if (was.settled?.bill) {
    const bill = here.one('bill', was.settled.bill)
    if (bill && bill.state !== 'void') {
      const nextBill: Bill = {
        ...bill,
        state: 'void',
        undone: [...(bill.undone ?? []), { id: newId(), paid: bill.paid ?? bill.sent, by: me.id, at: now, why, reason: 'other' }],
      }
      changes.push({ id: newId(), of: 'bill', item: bill.id, was: bill, now: nextBill, by: me.id, at: now })
    }
  }
  const undone: TriOffset = {
    ...was,
    state: 'undone',
    steps: [...was.steps, { to: 'undone', by: me.id, at: now, why }],
  }
  changes.push({ id: newId(), of: 'triOffset', item: was.id, was, now: undone, by: me.id, at: now })
  return { ok: true, offset: undone, changes }
}

export function wrongTriOffset(
  here: Here,
  me: Person,
  was: TriOffset | null,
  now: TriOffset | null,
): 'fixed' | 'name' | 'owner' | undefined {
  if (!now) return 'fixed'
  if (!was) {
    if (now.by !== me.id) return 'name'
    if (now.state !== 'asks' || now.customerRow === now.supplierRow || !Number.isInteger(now.cents) || now.cents <= 0 || !clean(now.why)) return 'fixed'
    if (now.steps.some((one) => one.by !== me.id)) return 'name'
    return undefined
  }
  if (
    was.by !== now.by ||
    was.at !== now.at ||
    was.number !== now.number ||
    was.customerRow !== now.customerRow ||
    was.supplierRow !== now.supplierRow ||
    was.cents !== now.cents ||
    was.currency !== now.currency ||
    was.why !== now.why
  ) {
    return 'fixed'
  }
  if (!mayBook(here, was, me) && !(was.by === me.id && was.state === 'asks' && now.state === 'no')) return 'owner'
  const added = now.steps.slice(was.steps.length)
  if (!added.length || added.some((one) => one.by !== me.id)) return 'name'
  if (was.state === 'asks' && (now.state === 'done' || now.state === 'no')) {
    if (now.state === 'done' && hers(here, was, me)) return 'owner'
    return now.state === 'done' && !isWritten(here, now) ? 'fixed' : undefined
  }
  if (was.state === 'done' && now.state === 'undone') return isTakenBack(here, was) ? undefined : 'fixed'
  return 'fixed'
}

/** Said to be undone, it is: each of its payments is turned round, and its paper does not count any more. */
const isTakenBack = (here: Here, one: TriOffset): boolean => (one.settled?.payments ?? []).every((id) => !here.one('payment', id) || here.all('payment').some((pay) => pay.turns === id)) && (here.one('bill', one.settled?.bill)?.state ?? 'void') === 'void'
/** Said to be done, it is: the payments and the paper beside it come to the whole sum, on their orders and on our purchases. */
function isWritten(here: Here, one: TriOffset): boolean {
  const pays = [...new Set(one.settled?.payments ?? [])].map((id) => here.one('payment', id)), paper = here.one('bill', one.settled?.bill)
  if (!paper || pays.some((pay) => !pay || pay.dir !== 'in' || pay.turns || pay.currency !== one.currency || here.one('order', pay.order)?.row !== one.customerRow)) return false
  if (pays.reduce((n, pay) => n + pay!.amount, 0) !== one.cents || paper.way !== 'out' || paper.state !== 'paid' || paper.row !== one.supplierRow || paper.currency !== one.currency || billSum(paper).all !== one.cents) return false
  // Every line is one of our purchases from that very supplier, each once, and with this paper beside it nothing is paid for more than it came to.
  const today = dayKey(Date.now()), asks = asksBy(here.all('bill')), backs = backsBy(here), till = tillOf(here), named = new Set(paper.lines.map((line) => line.buy))
  if (named.size < paper.lines.length || paper.lines.some((line) => { const buy = here.one('buy', line.buy); return !buy || buy.from !== one.supplierRow || buy.currency !== one.currency || buy.state !== 'in' || !(line.price * line.count > 0) || owedOn(buy, asks.get(buy.id), today, backs.get(buy.id)).spare > 0 })) return false
  return pays.every((pay) => till.order(here.one('order', pay!.order)!).spare === 0)
}
