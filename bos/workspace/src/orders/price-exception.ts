// origin: siso build. Per-order price-list/tier exception workflow: seller requests with reason, a different owner decides,
// and the approved exception is consumed once on a matching order for that seller, customer and covered items.
import type { Box } from '../base/box.ts'
import type { Change, Order, Person } from '../base/model.ts'
import { newId } from '../base/model.ts'
import { isDeputy, isOwner, samePerson, type World } from '../base/line.ts'
import { same } from '../base/merge.ts'
import { figuresOf, sumOf } from '../order-rules/api.ts'
import type { AskedPrice, PriceException } from './kinds.ts'

export type Here = Pick<Box, 'one' | 'all'>
/** True when a price exception would sell below a KNOWN cost (or cannot be verified against a draft order). Owner-only. */
export function isBelowKnownCost(here: Here, one: PriceException): boolean {
  if (!one.forOrder) return true
  const order = here.one('order', one.forOrder)
  if (!order) return true
  return figuresOf(here as World, order).some((part) => part.cost !== undefined && part.net < part.cost)
}
/** They asked for it, or it is theirs to sell, with this login or with their other one: then the yes is somebody else's. */
export const hers = (here: Pick<Here, 'one'>, one: PriceException, me: Person): boolean => [one.by, one.seller].some((id) => id === me.id || samePerson(here.one('person', id), me))
export type ExceptionStop =
  | 'disabled'
  | 'tier'
  | 'items'
  | 'reason'
  | 'owner'
  | 'self'
  | 'state'
  | 'gone'
  | 'order'
  | 'cancelled'
  | 'seller'
  | 'customer'
  | 'uncovered'
  | 'asked'
  | 'moved'
  | 'fixed'

const clean = (value: unknown) => (typeof value === 'string' ? value.normalize('NFC').trim() : '')

/** Price-list exception approval is OFF by default; an owner may opt in via `house.sellingPolicy.priceExceptionApproval`. */
export const priceExceptionEnabled = (here: Here): boolean =>
  here.one('house', 'house')?.sellingPolicy?.priceExceptionApproval === true

/** What each line of an order brings in now, as whoever says yes to it has to see it. */
export function askedOf(order: Order): AskedPrice[] {
  const { lines } = sumOf(order)
  return order.lines.map((line, n) => ({
    line: line.id, ...(line.stock ? { stock: line.stock } : {}), words: line.words, count: line.count,
    price: lines[n]!.full - lines[n]!.cut - lines[n]!.share, net: lines[n]!.net,
  }))
}
const thousandths = (n: number) => BigInt(Math.round(n * 1000))
/** Whether an order still stands as it was asked, or better for the house: no other line, no more pieces of one, and none for less. */
export function covers(one: Pick<PriceException, 'asked' | 'currency' | 'row'>, order: Order): boolean {
  if (!one.asked?.length || !order.lines.length || one.currency !== order.currency || (one.row ?? '') !== (order.row ?? '')) return false
  return askedOf(order).every((now) => {
    const was = one.asked!.find((each) => each.line === now.line && each.stock === now.stock)
    return !!was && now.count > 0 && now.count <= was.count && BigInt(now.net) * thousandths(was.count) >= BigInt(was.net) * thousandths(now.count)
  })
}
/** The yes an order was given to go under its lowest price: who said it and why. Nothing once the order asks for more than was agreed. */
export function lowYes(here: Here, order: Order): { by: string; why: string } | undefined {
  const one = order.priceException ? here.one('priceException', order.priceException) : undefined
  return one?.state === 'used' && one.order === order.id && one.decidedBy && covers(one, order) ? { by: one.decidedBy, why: one.reason } : undefined
}
/** Waits for an owner: asked on a draft that still stands as it was asked. */
export const stillAsked = (here: Here, one: PriceException): boolean => {
  if (one.state !== 'pending' || !one.forOrder) return false
  const order = here.one('order', one.forOrder)
  return order?.state === 'draft' && covers(one, order)
}

export interface RequestExceptionInput {
  id?: string
  /** The draft it is about. Who it is for, what is on it and at which prices is then read from the order itself. */
  order?: string
  row?: string
  who?: string
  tier?: string
  items?: string[]
  reason: string
}

/** Seller files a one-time exception request to use a different price tier for specific items and one customer. */
export function planPriceException(
  here: Here,
  me: Person,
  input: RequestExceptionInput,
  now = Date.now(),
): { ok: true; exception: PriceException; change?: Change } | { ok: false; stop: ExceptionStop } {
  if (!priceExceptionEnabled(here)) return { ok: false, stop: 'disabled' }
  if (clean(input.order)) return askOnOrder(here, me, input, now)
  const tier = clean(input.tier)
  if (!tier || tier.length > 80) return { ok: false, stop: 'tier' }
  const items = [...new Set((Array.isArray(input.items) ? input.items : []).map(clean).filter(Boolean))]
  if (!items.length || items.length > 200) return { ok: false, stop: 'items' }
  const reason = clean(input.reason)
  if (!reason || reason.length > 500) return { ok: false, stop: 'reason' }
  const row = clean(input.row) || undefined
  if (row && !here.one('row', row)) return { ok: false, stop: 'customer' }
  const who = clean(input.who) || undefined
  const id = clean(input.id) || newId()
  const exception: PriceException = {
    id,
    seller: me.id,
    ...(row ? { row } : {}),
    ...(who ? { who } : {}),
    tier,
    items,
    reason,
    state: 'pending',
    by: me.id,
    at: now,
  }
  return {
    ok: true,
    exception,
    change: { id: newId(), of: 'priceException', item: exception.id, was: null, now: exception, by: me.id, at: now },
  }
}

/** The same, asked on a draft. Everything but the reason is what the order says, so nobody is asked about another price than the one it goes for. */
function askOnOrder(here: Here, me: Person, input: RequestExceptionInput, now: number): { ok: true; exception: PriceException; change?: Change } | { ok: false; stop: ExceptionStop } {
  const id = clean(input.id) || newId(), there = here.one('priceException', id)
  // Pressed twice, or the answer got lost: it is there once.
  if (there) return there.by === me.id && there.forOrder === clean(input.order) ? { ok: true, exception: there } : { ok: false, stop: 'state' }
  const order = here.one('order', clean(input.order))
  if (!order) return { ok: false, stop: 'order' }
  if (order.state === 'cancelled') return { ok: false, stop: 'cancelled' }
  if (order.state !== 'draft') return { ok: false, stop: 'state' }
  const reason = clean(input.reason)
  if (reason.length < 3 || reason.length > 500) return { ok: false, stop: 'reason' }
  const items = [...new Set(order.lines.flatMap((line) => line.stock ?? []))]
  if (!items.length || items.length > 200 || order.lines.some((line) => !(line.count > 0))) return { ok: false, stop: 'items' }
  if (here.all('priceException').some((one) => one.forOrder === order.id && stillAsked(here, one))) return { ok: false, stop: 'asked' }
  const exception: PriceException = {
    id, seller: me.id, ...(order.row ? { row: order.row } : {}), ...(clean(order.who) ? { who: clean(order.who) } : {}),
    tier: clean(order.number).slice(0, 80) || 'order', items, forOrder: order.id, asked: askedOf(order), currency: order.currency,
    reason, state: 'pending', by: me.id, at: now,
  }
  return { ok: true, exception, change: { id: newId(), of: 'priceException', item: id, was: null, now: exception, by: me.id, at: now } }
}

/** Owner approves or refuses a pending price-tier exception. Creator can never approve their own request. */
export function planDecidePriceException(
  here: Here,
  me: Person,
  input: { id: string; approved: boolean; note?: string },
  now = Date.now(),
): { ok: true; exception: PriceException; changes: Change[] } | { ok: false; stop: ExceptionStop } {
  // Reject callers without decision rights before reading the row so sight-filtered records return 403, not 404.
  if (!isOwner(me) && !isDeputy(here, me)) return { ok: false, stop: 'owner' }
  const was = here.one('priceException', clean(input.id))
  if (!was) return { ok: false, stop: 'gone' }
  if (!isOwner(me) && isBelowKnownCost(here, was)) return { ok: false, stop: 'owner' }
  if (hers(here, was, me)) return { ok: false, stop: 'self' }
  if (was.state !== 'pending') return { ok: false, stop: 'state' }
  // A yes to prices that no longer stand on the order would be a yes to something nobody asked.
  if (input.approved && was.forOrder && !stillAsked(here, was)) return { ok: false, stop: 'moved' }
  const note = clean(input.note).slice(0, 500) || undefined
  const next: PriceException = {
    ...was,
    state: input.approved ? 'approved' : 'refused',
    decidedBy: me.id,
    decidedAt: now,
    ...(note ? { note } : {}),
  }
  return {
    ok: true,
    exception: next,
    changes: [
      { id: newId(), of: 'priceException', item: was.id, was, now: next, by: me.id, at: now },
      ...(was.forOrder && here.one('person', was.seller) ? [toldOf(here, next, me, now)] : []),
    ],
  }
}
/** Whoever asked hears of it, with the way back to their order. */
function toldOf(here: Here, one: PriceException, me: Person, now: number): Change {
  const vi = here.one('house', 'house')?.lang === 'vi', number = here.one('order', one.forOrder)?.number ?? one.tier, yes = one.state === 'approved'
  const words = (vi ? (yes ? `đồng ý giá bạn xin cho đơn ${number}` : `không đồng ý giá bạn xin cho đơn ${number}`) : yes ? `said yes to your price on order ${number}` : `said no to your price on order ${number}`) + (one.note ? `. ${one.note}` : '')
  const notice = { id: newId(), to: one.seller, by: me.id, at: now, words, on: { of: 'order' as const, id: one.forOrder! } }
  return { id: newId(), of: 'notice', item: notice.id, was: null, now: notice, by: me.id, at: now }
}

/** Consume an approved exception ONCE against a matching order. */
export function planConsumePriceException(
  here: Here,
  me: Person,
  input: { id: string; order: string },
  now = Date.now(),
): { ok: true; exception: PriceException; order: Order; changes: Change[] } | { ok: false; stop: ExceptionStop } {
  const was = here.one('priceException', clean(input.id))
  if (!was) return { ok: false, stop: 'gone' }
  if (was.state !== 'approved') return { ok: false, stop: 'state' }
  if (was.seller !== me.id) return { ok: false, stop: 'seller' }
  const order = here.one('order', clean(input.order))
  if (!order) return { ok: false, stop: 'order' }
  if (order.state === 'cancelled') return { ok: false, stop: 'cancelled' }
  // A draft that was changed after its first yes may take a newer one.
  if (order.priceException && order.priceException !== was.id && !(was.forOrder && order.state === 'draft')) return { ok: false, stop: 'state' }
  if (was.forOrder && (was.forOrder !== order.id || !covers(was, order))) return { ok: false, stop: 'uncovered' }
  if (was.row && order.row !== was.row) return { ok: false, stop: 'customer' }
  const allowed = new Set(was.items)
  const stockLines = order.lines.map((line) => line.stock).filter((one): one is string => Boolean(one))
  if (!stockLines.length || stockLines.some((stock) => !allowed.has(stock))) return { ok: false, stop: 'uncovered' }

  const nextException: PriceException = { ...was, state: 'used', order: order.id, usedAt: now }
  const nextOrder: Order = { ...order, priceException: was.id }
  return {
    ok: true,
    exception: nextException,
    order: nextOrder,
    changes: [
      { id: newId(), of: 'priceException', item: was.id, was, now: nextException, by: me.id, at: now },
      { id: newId(), of: 'order', item: order.id, was: order, now: nextOrder, by: me.id, at: now },
    ],
  }
}

/** Server-side write guard enforced on every `priceException` mutation. */
export function wrongPriceException(
  here: Here,
  me: Person,
  was: PriceException | null,
  now: PriceException | null,
): 'fixed' | 'name' | 'owner' | undefined {
  if (!now) return 'fixed'
  if (!was) {
    if (!priceExceptionEnabled(here)) return 'owner'
    if (now.by !== me.id || now.seller !== me.id) return 'name'
    if (now.state !== 'pending' || now.decidedBy || now.decidedAt || now.order || now.usedAt) return 'fixed'
    if (!clean(now.tier) || !clean(now.reason) || !Array.isArray(now.items) || !now.items.length || now.items.length > 200) return 'fixed'
    if (now.forOrder || now.asked) {
      const order = here.one('order', now.forOrder)
      if (order?.state !== 'draft' || !same(now.asked, askedOf(order)) || now.currency !== order.currency || now.row !== order.row) return 'fixed'
    }
    return undefined
  }
  if (
    was.by !== now.by ||
    was.at !== now.at ||
    was.seller !== now.seller ||
    was.row !== now.row ||
    was.who !== now.who ||
    was.tier !== now.tier ||
    was.reason !== now.reason ||
    was.forOrder !== now.forOrder ||
    was.currency !== now.currency ||
    !same(was.asked, now.asked) ||
    JSON.stringify(was.items) !== JSON.stringify(now.items)
  ) {
    return 'fixed'
  }
  if (was.state === 'pending' && (now.state === 'approved' || now.state === 'refused')) {
    if (!isOwner(me) && !(isDeputy(here, me) && !isBelowKnownCost(here, was))) return 'owner'
    if (hers(here, was, me)) return 'owner'
    if (now.decidedBy !== me.id || typeof now.decidedAt !== 'number') return 'name'
    if (now.order || now.usedAt) return 'fixed'
    if (now.state === 'approved' && was.forOrder && !stillAsked(here, was)) return 'fixed'
    return undefined
  }
  if (was.state === 'approved' && now.state === 'used') {
    if (was.decidedBy !== now.decidedBy || was.decidedAt !== now.decidedAt || was.note !== now.note) return 'fixed'
    if (was.seller !== me.id) return 'name'
    if (!now.order || typeof now.usedAt !== 'number') return 'fixed'
    const order = here.one('order', now.order)
    if (!order || order.state === 'cancelled') return 'fixed'
    if (was.row && order.row !== was.row) return 'fixed'
    if (was.forOrder && (was.forOrder !== order.id || !covers(was, order))) return 'fixed'
    return undefined
  }
  return 'fixed'
}

/** What was asked about an order last, whatever became of it. */
export const lastAsked = (here: Here, order: string): PriceException | undefined =>
  here.all('priceException').filter((one) => one.forOrder === order).sort((a, z) => z.at - a.at)[0]
/** Right before a draft is confirmed: the yes its seller was given goes onto it, so the book judges it by that yes. */
export function takeLowYes(box: Box, order: Order): void {
  const me = box.one('person', box.me), one = lastAsked(box, order.id)
  if (!me || one?.state !== 'approved') return
  const done = planConsumePriceException(box, me, { id: one.id, order: order.id })
  if (done.ok) box.quietly(() => { box.put('priceException', done.exception); box.put('order', done.order) })
}
/** An owner's answer, from where they answer everything else. Gives why not. */
export function sayLow(box: Box, id: string, approved: boolean, note?: string): ExceptionStop | undefined {
  const me = box.one('person', box.me)
  if (!me) return 'gone'
  const done = planDecidePriceException(box, me, { id, approved, note })
  if (!done.ok) return done.stop
  box.together(() => { for (const { of, now } of done.changes) box.put(of, now as never) })
}
