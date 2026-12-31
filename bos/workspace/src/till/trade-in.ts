// origin: siso build. Trade-in rules for counter sales and quotes: owner-approved catalog, non-cash credit that preserves full
// taxable sale price, pickup tracking, refusal to collect for cancelled orders, and return-to-customer if cancelled after pickup.
import type { Box } from '../base/box.ts'
import type { Change, House, Order, Person } from '../base/model.ts'
import { newId } from '../base/model.ts'
import type { Payment } from '../base/model.ts'
import { inDays } from '../money/sums.ts'
import { billsAfter, kindOf, potNow } from '../order-rules/pay.ts'
import type { TradeIn, TradeInKind } from './kinds.ts'

export type Here = Pick<Box, 'one' | 'all'>
export type TradeInStop =
  | 'owner'
  | 'name'
  | 'duplicate'
  | 'amount'
  | 'order'
  | 'customer'
  | 'kind'
  | 'custom'
  | 'exceeds'
  | 'cancelled'
  | 'state'
  | 'not_cancelled'
  | 'gone'
  | 'fixed'
  | 'why'
  | 'late'
  | 'paid_out'

const clean = (value: unknown) => (typeof value === 'string' ? value.normalize('NFC').trim() : '')
const whole = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2_147_483_647 ? value : undefined

/** Active and inactive trade-in kinds configured by the owner. */
export function tradeInCatalogOf(here: Here): TradeInKind[] {
  return here.one('house', 'house')?.tradeInCatalog ?? []
}

/** It still counts: neither given back nor undone. */
export const isTaken = (one: Pick<TradeIn, 'state'>): boolean => one.state === 'waiting' || one.state === 'received'
export const takenIn = (here: Here, order: string): TradeIn[] => here.all('tradeIn').filter((one) => one.order === order).sort((a, z) => a.at - z.at)
/** What was handed in for a payment, for whoever reads the receipt: they did not pay another way, they gave an old chair. */
export const handedIn = (here: Here, order: string | undefined): Handed => { const all = order ? takenIn(here, order) : []; return (payment) => all.find((one) => one.payment === payment.id)?.description }
export type Handed = (payment: Pick<Payment, 'id'>) => string | undefined

/** Total non-cash trade-in credit already recorded against an order (excluding returned and undone units). */
export function tradeInCreditForOrder(here: Here, orderId: string, exceptId?: string): number {
  return here
    .all('tradeIn')
    .filter((one) => one.order === orderId && one.id !== exceptId && isTaken(one))
    .reduce((sum, one) => sum + one.cents, 0)
}

/** What is left to pay on an order once everything promised for it is here. What was received is one of its payments; what still has to be fetched is taken off here. */
export function remainingOrderBalance(here: Here, order: Order, exceptTradeInId?: string): number {
  const unpaid = here.all('tradeIn').filter((one) => one.order === order.id && one.id !== exceptTradeInId && isTaken(one) && !one.payment).reduce((sum, one) => sum + one.cents, 0)
  return Math.max(0, potNow(here, order).owes - unpaid)
}
/** What is owed on it this moment, as the order's own page says it. */
export const owesNow = (here: Here, order: Order): number => potNow(here, order).owes
/** The payment, and what it means for the invoice: paid when nothing is missing, sent again when what had settled it is gone. */
export function booked(here: Here, me: Person, order: Order, payment: Payment, now: number): Change[] {
  const before = potNow(here, order), after = potNow({ all: ((of) => (of === 'payment' ? [...here.all('payment'), payment] : here.all(of))) as Here['all'], one: ((of, id) => here.one(of, id)) as Here['one'] }, order)
  return [
    { id: newId(), of: 'payment', item: payment.id, was: null, now: payment, by: me.id, at: now },
    ...billsAfter(before, after).map(({ bill, state }): Change => { const { paid: _, ...rest } = bill; return { id: newId(), of: 'bill', item: bill.id, was: bill, now: { ...rest, state, ...(state === 'paid' ? { paid: inDays(0) } : {}) }, by: me.id, at: now } }),
  ]
}
/** Takes its payment back. Nothing when somebody did so already, and no when they were given money for it: then the thing and the money would both be theirs. */
function unbooked(here: Here, me: Person, one: TradeIn, order: Order | undefined, why: string, now: number): Change[] | 'paid_out' {
  const was = here.one('payment', one.payment)
  if (!was || !order || here.all('payment').some((each) => each.turns === was.id)) return []
  if (potNow(here, order).paid < was.amount) return 'paid_out'
  const { key: _key, why: _why, over: _over, drawer, ...rest } = was, open = !!drawer && !here.one('drawer', drawer)?.closed
  return booked(here, me, order, { ...rest, ...(open ? { drawer } : {}), id: newId(), dir: 'back', instead: 'thing', turns: was.id, reason: 'other', why, by: me.id, at: now }, now)
}

export interface UpsertCatalogInput {
  id?: string
  name: string
  cents: number
  active?: boolean
}

/** Owner adds or updates a trade-in catalog kind. Names are case-insensitively unique. */
export function planCatalogKind(
  here: Here,
  me: Person,
  input: UpsertCatalogInput,
  now = Date.now(),
): { ok: true; kind: TradeInKind; change: Change } | { ok: false; stop: TradeInStop } {
  if (me.access !== 'owner' || me.agent) return { ok: false, stop: 'owner' }
  const name = clean(input.name)
  if (!name || name.length > 120) return { ok: false, stop: 'name' }
  const cents = whole(input.cents)
  if (cents === undefined) return { ok: false, stop: 'amount' }
  const house = here.one('house', 'house')
  if (!house) return { ok: false, stop: 'gone' }
  const list = [...(house.tradeInCatalog ?? [])]
  const key = name.toLowerCase()
  const existing = input.id ? list.find((one) => one.id === input.id) : undefined
  if (input.id && !existing) return { ok: false, stop: 'gone' }
  if (list.some((one) => one.id !== existing?.id && one.name.trim().toLowerCase() === key)) {
    return { ok: false, stop: 'duplicate' }
  }
  const nextKind: TradeInKind = {
    id: existing?.id ?? newId(),
    name,
    cents,
    active: input.active ?? existing?.active ?? true,
    by: me.id,
    at: now,
  }
  const nextList = existing ? list.map((one) => (one.id === existing.id ? nextKind : one)) : [...list, nextKind]
  const nextHouse: House = { ...house, tradeInCatalog: nextList }
  return {
    ok: true,
    kind: nextKind,
    change: { id: newId(), of: 'house', item: house.id, was: house, now: nextHouse, by: me.id, at: now },
  }
}

export interface RecordTradeInInput {
  id?: string
  order: string
  kindId?: string
  cents?: number
  description?: string
  pickupAddress?: string
  atCounter?: boolean
}

/** What is taken in: received beside the payment it stands as, or, until it is fetched, only a promise that takes nothing off yet. The till lays the first down with the sale. */
export const heldIn = (id: string, by: string, order: Order, cents: number, kind: TradeInKind | undefined, description: string, { payment, pickupAddress }: { payment?: string; pickupAddress?: string }, now = Date.now()): TradeIn => ({
  id, order: order.id, ...(order.row ? { row: order.row } : {}), who: clean(order.who), ...(kind ? { kindId: kind.id } : {}), kindName: kind?.name ?? 'Custom', description, cents, currency: order.currency,
  ...(pickupAddress ? { pickupAddress } : {}), ...(payment ? { state: 'received', receivedBy: by, receivedAt: now, payment } : { state: 'waiting' }), by, at: now,
})
/** The payment a thing stands as once it is here. Over an open till it says which one, as every sale there does: what goes back over that counter needs no second person. */
function paidWith(here: Here, me: Person, order: Order, id: string, cents: number, description: string, now: number): Payment {
  const pot = potNow(here, order), paper = pot.bills.at(-1)?.id, drawer = here.all('drawer').find((one) => !one.closed && one.by === me.id && one.currency === order.currency)?.id
  return {
    id: newId(), key: `trade/${id}`, dir: 'in', way: 'other', instead: 'thing', for: kindOf(pot, cents), amount: cents, currency: order.currency, order: order.id, ...(paper ? { bill: paper } : {}), ...(drawer ? { drawer } : {}),
    why: `${here.one('house', 'house')?.lang === 'vi' ? 'Thu đồ cũ' : 'Handed in'}: ${description}`, by: me.id, at: now,
  }
}

/** Plan a trade-in on an order or quote, with the payment it stands as. Non-owners must pick an active catalog kind at its exact price. The same id twice is one. */
export function planTradeIn(
  here: Here,
  me: Person,
  input: RecordTradeInInput,
  now = Date.now(),
): { ok: true; tradeIn: TradeIn; changes: Change[] } | { ok: false; stop: TradeInStop } {
  const there = here.one('tradeIn', clean(input.id))
  if (there) return there.by === me.id && there.order === clean(input.order) ? { ok: true, tradeIn: there, changes: [] } : { ok: false, stop: 'state' }
  const order = here.one('order', clean(input.order))
  if (!order) return { ok: false, stop: 'order' }
  if (order.state === 'cancelled') return { ok: false, stop: 'cancelled' }
  const who = clean(order.who), atCounter = Boolean(input.atCounter)
  // What is fetched later is somebody's. What lies on the counter needs no name.
  if (!who && !atCounter) return { ok: false, stop: 'customer' }

  const isOwner = me.access === 'owner' && !me.agent
  const catalog = tradeInCatalogOf(here)
  if (!isOwner && !input.kindId) return { ok: false, stop: 'custom' }
  const kind = input.kindId ? catalog.find((one) => one.id === input.kindId) : undefined
  if (input.kindId && !kind) return { ok: false, stop: 'kind' }
  // The list is in the money of the house: its sums mean nothing on an order in another.
  if (kind && order.currency !== here.one('house', 'house')?.currency) return { ok: false, stop: 'kind' }
  if (!isOwner && (!kind || !kind.active)) return { ok: false, stop: 'kind' }

  const customCents = input.cents !== undefined ? whole(input.cents) : undefined
  if (input.cents !== undefined && customCents === undefined) return { ok: false, stop: 'amount' }
  if (!isOwner && customCents !== undefined && kind && customCents !== kind.cents) {
    return { ok: false, stop: 'custom' }
  }
  const cents = customCents ?? kind?.cents
  if (!cents || cents <= 0) return { ok: false, stop: 'amount' }

  const balance = remainingOrderBalance(here, order)
  if (cents > balance) return { ok: false, stop: 'exceeds' }

  const description = clean(input.description) || kind?.name || ''
  if (!description) return { ok: false, stop: 'name' }
  const pickupAddress = clean(input.pickupAddress) || undefined

  const id = clean(input.id) || newId(), payment = atCounter ? paidWith(here, me, order, id, cents, description, now) : undefined
  const tradeIn = heldIn(id, me.id, order, cents, kind, description, { payment: payment?.id, pickupAddress }, now)
  return {
    ok: true,
    tradeIn,
    // The money first: what is received is only written beside a payment that stands.
    changes: [...(payment ? booked(here, me, order, payment, now) : []), { id: newId(), of: 'tradeIn', item: id, was: null, now: tradeIn, by: me.id, at: now }],
  }
}

/** It was fetched, or brought: from now on it is off what is left to pay. Refused if the order was already cancelled. */
export function planReceiveTradeIn(
  here: Here,
  me: Person,
  id: string,
  now = Date.now(),
): { ok: true; tradeIn: TradeIn; changes: Change[] } | { ok: false; stop: TradeInStop } {
  const was = here.one('tradeIn', clean(id))
  if (!was) return { ok: false, stop: 'gone' }
  const order = here.one('order', was.order)
  if (order?.state === 'cancelled') return { ok: false, stop: 'cancelled' }
  if (was.state !== 'waiting') return { ok: false, stop: 'state' }
  if (!order) return { ok: false, stop: 'order' }
  // They paid all of it in the meantime: what it was to take off is not owed any more.
  if (was.cents > potNow(here, order).owes) return { ok: false, stop: 'exceeds' }
  const payment = paidWith(here, me, order, was.id, was.cents, was.description, now), next: TradeIn = { ...was, state: 'received', receivedBy: me.id, receivedAt: now, payment: payment.id }
  return { ok: true, tradeIn: next, changes: [...booked(here, me, order, payment, now), { id: newId(), of: 'tradeIn', item: was.id, was, now: next, by: me.id, at: now }] }
}

/** The sale is off and they have their old one back. Its payment goes with it, so nobody hands out money for an old unit. */
export function planReturnTradeIn(
  here: Here,
  me: Person,
  id: string,
  now = Date.now(),
): { ok: true; tradeIn: TradeIn; changes: Change[] } | { ok: false; stop: TradeInStop } {
  const was = here.one('tradeIn', clean(id))
  if (!was) return { ok: false, stop: 'gone' }
  const order = here.one('order', was.order)
  if (!order || order.state !== 'cancelled') return { ok: false, stop: 'not_cancelled' }
  if (was.state !== 'received') return { ok: false, stop: 'state' }
  const money = unbooked(here, me, was, order, here.one('house', 'house')?.lang === 'vi' ? `Trả lại đồ cũ: ${was.description}` : `Gave back what they handed in: ${was.description}`, now)
  if (money === 'paid_out') return { ok: false, stop: money }
  const next: TradeIn = { ...was, state: 'returned', returnedBy: me.id, returnedAt: now }
  return { ok: true, tradeIn: next, changes: [...money, { id: newId(), of: 'tradeIn', item: was.id, was, now: next, by: me.id, at: now }] }
}

/** Once the goods are theirs the sale is closed: only whoever wrote it down, or an owner, takes the trade-in off again. */
export const mayUndo = (here: Here, me: Person, one: TradeIn): boolean => here.one('order', one.order)?.state !== 'over' || one.by === me.id || (me.access === 'owner' && !me.agent)
/** It was a mistake, or what should be fetched never came: it counts no more and what is left to pay goes up again. What was received and
 *  then called off with the sale is given back instead. */
export function planUndoTradeIn(
  here: Here,
  me: Person,
  input: { id: string; why: string },
  now = Date.now(),
): { ok: true; tradeIn: TradeIn; changes: Change[] } | { ok: false; stop: TradeInStop } {
  const was = here.one('tradeIn', clean(input.id))
  if (!was) return { ok: false, stop: 'gone' }
  if (was.state === 'undone' && was.undone?.by === me.id) return { ok: true, tradeIn: was, changes: [] }
  const order = here.one('order', was.order)
  if (!isTaken(was) || (was.state === 'received' && order?.state === 'cancelled')) return { ok: false, stop: 'state' }
  if (!mayUndo(here, me, was)) return { ok: false, stop: 'late' }
  const why = clean(input.why)
  if (why.length < 3 || why.length > 500) return { ok: false, stop: 'why' }
  const money = unbooked(here, me, was, order, why, now)
  if (money === 'paid_out') return { ok: false, stop: money }
  const next: TradeIn = { ...was, state: 'undone', undone: { by: me.id, at: now, why } }
  return { ok: true, tradeIn: next, changes: [...money, { id: newId(), of: 'tradeIn', item: was.id, was, now: next, by: me.id, at: now }] }
}

/** Server-side write guard enforced on every `tradeIn` mutation (both via module request and direct `/changes`). */
export function wrongTradeIn(
  here: Here,
  me: Person,
  was: TradeIn | null,
  now: TradeIn | null,
): 'fixed' | 'name' | 'owner' | undefined {
  if (!now) return 'fixed'
  const isOwner = me.access === 'owner' && !me.agent
  if (!was) {
    if (now.by !== me.id) return 'name'
    if (now.state !== 'waiting' && now.state !== 'received') return 'fixed'
    if (now.state === 'received' && now.receivedBy !== me.id) return 'name'
    if (now.returnedBy || now.returnedAt || now.undone) return 'fixed'
    if ((!clean(now.who) && now.state !== 'received') || !clean(now.description) || !Number.isInteger(now.cents) || now.cents <= 0) return 'fixed'
    const order = here.one('order', now.order)
    if (!order || order.state === 'cancelled' || order.currency !== now.currency) return 'fixed'
    if (now.state === 'received' ? !paidFor(here, now) : !!now.payment || now.cents > remainingOrderBalance(here, order, now.id)) return 'fixed'
    if (!isOwner) {
      const kind = now.kindId ? tradeInCatalogOf(here).find((one) => one.id === now.kindId && one.active) : undefined
      if (!kind || kind.cents !== now.cents || now.currency !== here.one('house', 'house')?.currency) return 'owner'
    }
    return undefined
  }
  // Immutable core fields after creation.
  if (
    was.by !== now.by ||
    was.at !== now.at ||
    was.order !== now.order ||
    was.row !== now.row ||
    was.who !== now.who ||
    was.kindId !== now.kindId ||
    was.kindName !== now.kindName ||
    was.description !== now.description ||
    was.cents !== now.cents ||
    was.currency !== now.currency ||
    was.pickupAddress !== now.pickupAddress ||
    (was.payment !== now.payment && !(was.state === 'waiting' && now.state === 'received'))
  ) {
    return 'fixed'
  }
  const order = here.one('order', was.order)
  if (was.state === 'waiting' && now.state === 'received') {
    if (order?.state === 'cancelled') return 'fixed'
    if (now.receivedBy !== me.id || typeof now.receivedAt !== 'number') return 'name'
    if (now.returnedBy || now.returnedAt || now.undone) return 'fixed'
    return paidFor(here, now) ? undefined : 'fixed'
  }
  if (was.state === 'received' && now.state === 'returned') {
    if (!order || order.state !== 'cancelled') return 'fixed'
    if (was.receivedBy !== now.receivedBy || was.receivedAt !== now.receivedAt) return 'fixed'
    if (now.returnedBy !== me.id || typeof now.returnedAt !== 'number' || now.undone) return 'name'
    return settledUp(here, was) ? undefined : 'fixed'
  }
  if (isTaken(was) && now.state === 'undone') {
    if (was.state === 'received' && order?.state === 'cancelled') return 'fixed'
    if (!mayUndo(here, me, was)) return 'owner'
    if (now.undone?.by !== me.id || typeof now.undone.at !== 'number') return 'name'
    if (clean(now.undone.why).length < 3 || now.receivedBy !== was.receivedBy || now.receivedAt !== was.receivedAt || now.returnedBy || now.returnedAt) return 'fixed'
    return settledUp(here, was) ? undefined : 'fixed'
  }
  return 'fixed'
}
/** Its payment is off the order again, so the thing and its money are never both theirs. */
const settledUp = (here: Here, one: TradeIn): boolean => !here.one('payment', one.payment) || here.all('payment').some((each) => each.turns === one.payment)
/** Received, it is off what is left to pay: its payment stands on that order, for that sum, and for nothing else that was handed in. It judged itself against what was owed. */
function paidFor(here: Here, one: TradeIn): boolean {
  const paid = here.one('payment', one.payment)
  return !!paid && paid.dir === 'in' && !paid.turns && !paid.over && paid.way === 'other' && paid.order === one.order && paid.amount === one.cents && paid.currency === one.currency
    && !here.all('payment').some((each) => each.turns === paid.id) && !here.all('tradeIn').some((each) => each.id !== one.id && each.payment === paid.id)
}
