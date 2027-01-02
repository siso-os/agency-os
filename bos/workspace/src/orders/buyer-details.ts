// origin: siso build. Post-issue correction of buyer details (name, address, recipient, note, email) on a standing
// order and/or issued sales invoice, with mandatory reason, closed-month guard, and append-only audit history.
// Never alters lines, prices, totals, or payments.
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import type { Bill, Change, Order, Person } from '../base/model.ts'
import { newId } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import type { OrderBuyerFix } from './kinds.ts'

type BillBuyerFix = NonNullable<Bill['buyerFixes']>[number]

export type Here = Pick<Box, 'one' | 'all'>
export type BuyerFixStop = 'gone' | 'state' | 'cancelled' | 'closed' | 'reason' | 'who' | 'unchanged'

const clean = (v: unknown) => (typeof v === 'string' ? v.normalize('NFC').trim() : '')

const lastClosedMonth = (here: Here): string | undefined =>
  here.all('closing').reduce<string | undefined>((last, one) => (one.state === 'closed' && (!last || one.id > last) ? one.id : last), undefined)

/** True when the timestamp falls inside a closed accounting month. */
export const isClosedAt = (here: Here, at: number): boolean => {
  const closed = lastClosedMonth(here)
  return !!closed && dayKey(at).slice(0, 7) <= closed
}

export interface BuyerDetailsInput {
  orderId?: string
  billId?: string
  why: string
  who?: string
  place?: string
  to?: { name?: string; phone?: string }
  note?: string
  email?: string
}

function patchBillBuyer(
  bill: Bill,
  me: Person,
  why: string,
  now: number,
  next: { who: string; place?: string; placeGiven: boolean; email?: string; emailGiven: boolean },
): Bill | undefined {
  const nextAddress = next.placeGiven ? next.place : bill.address
  const nextEmail = next.emailGiven ? next.email : bill.email
  if (next.who === bill.who && nextAddress === bill.address && nextEmail === bill.email) return undefined
  const fix: BillBuyerFix = {
    id: newId(),
    by: me.id,
    at: now,
    why,
    was: {
      who: bill.who,
      ...(bill.address !== undefined ? { address: bill.address } : {}),
      ...(bill.email !== undefined ? { email: bill.email } : {}),
    },
  }
  const updated: Bill = {
    ...bill,
    who: next.who,
    ...(nextAddress !== undefined ? { address: nextAddress } : {}),
    ...(nextEmail !== undefined ? { email: nextEmail } : {}),
    buyerFixes: [...(bill.buyerFixes ?? []), fix],
  }
  if (nextAddress === undefined) delete updated.address
  if (nextEmail === undefined) delete updated.email
  return updated
}

/** Plan atomic buyer-detail correction on a standing order and/or issued sales invoice. */
export function planBuyerDetailsFix(
  here: Here,
  me: Person,
  input: BuyerDetailsInput,
  now = Date.now(),
): { ok: true; order?: Order; bills: Bill[]; changes: Change[] } | { ok: false; stop: BuyerFixStop } {
  const why = clean(input.why)
  if (!why || why.length > 500) return { ok: false, stop: 'reason' }

  const rawBill = clean(input.billId) ? here.one('bill', clean(input.billId)) : undefined
  if (clean(input.billId) && !rawBill) return { ok: false, stop: 'gone' }
  const orderId = clean(input.orderId) || rawBill?.order || ''
  const order = orderId ? here.one('order', orderId) : undefined
  if (clean(input.orderId) && !order) return { ok: false, stop: 'gone' }
  if (!order && !rawBill) return { ok: false, stop: 'gone' }

  const closed = lastClosedMonth(here)

  // Standalone issued sales invoice (no order).
  if (!order && rawBill) {
    if (rawBill.way !== 'in') return { ok: false, stop: 'state' }
    if (rawBill.state === 'void') return { ok: false, stop: 'cancelled' }
    if (rawBill.state === 'draft') return { ok: false, stop: 'state' }
    if (closed && rawBill.sent.slice(0, 7) <= closed) return { ok: false, stop: 'closed' }

    const nextWho = input.who !== undefined ? clean(input.who) : rawBill.who
    if (!nextWho) return { ok: false, stop: 'who' }
    const updated = patchBillBuyer(rawBill, me, why, now, {
      who: nextWho,
      place: input.place !== undefined ? clean(input.place) || undefined : undefined,
      placeGiven: input.place !== undefined,
      email: input.email !== undefined ? clean(input.email) || undefined : undefined,
      emailGiven: input.email !== undefined,
    })
    if (!updated) return { ok: false, stop: 'unchanged' }
    return {
      ok: true,
      bills: [updated],
      changes: [{ id: newId(), of: 'bill', item: rawBill.id, was: rawBill, now: updated, by: me.id, at: now }],
    }
  }

  // Order + linked non-void sales invoices.
  const target = order!
  if (target.state === 'cancelled') return { ok: false, stop: 'cancelled' }
  if (target.state === 'draft') return { ok: false, stop: 'state' }
  if (closed && dayKey(target.at).slice(0, 7) <= closed) return { ok: false, stop: 'closed' }

  const nextWho = input.who !== undefined ? clean(input.who) : target.who
  if (!nextWho) return { ok: false, stop: 'who' }
  const nextPlace = input.place !== undefined ? clean(input.place) || undefined : target.place
  const nextNote = input.note !== undefined ? clean(input.note) || undefined : target.note
  const nextTo =
    input.to !== undefined
      ? (() => {
          const name = clean(input.to.name) || undefined
          const phone = clean(input.to.phone) || undefined
          return name || phone ? { ...(name ? { name } : {}), ...(phone ? { phone } : {}) } : undefined
        })()
      : target.to
  const nextEmail = input.email !== undefined ? clean(input.email) || undefined : undefined

  const linkedBills = here.all('bill').filter((b) => b.way === 'in' && b.order === target.id && b.state !== 'void')
  for (const b of linkedBills) {
    if (closed && b.sent.slice(0, 7) <= closed) return { ok: false, stop: 'closed' }
  }

  const orderChanged =
    nextWho !== target.who ||
    nextPlace !== target.place ||
    nextNote !== target.note ||
    !same(nextTo, target.to)

  const updatedBills: Bill[] = []
  for (const bill of linkedBills) {
    const nextBill = patchBillBuyer(bill, me, why, now, {
      who: nextWho,
      place: nextPlace,
      placeGiven: input.place !== undefined,
      email: nextEmail,
      emailGiven: input.email !== undefined,
    })
    if (nextBill) updatedBills.push(nextBill)
  }

  if (!orderChanged && !updatedBills.length) return { ok: false, stop: 'unchanged' }

  const fix: OrderBuyerFix = {
    id: newId(),
    by: me.id,
    at: now,
    why,
    was: {
      who: target.who,
      ...(target.place !== undefined ? { place: target.place } : {}),
      ...(target.to !== undefined ? { to: target.to } : {}),
      ...(target.note !== undefined ? { note: target.note } : {}),
    },
  }

  const nextOrder: Order = {
    ...target,
    who: nextWho,
    ...(nextPlace !== undefined ? { place: nextPlace } : {}),
    ...(nextTo !== undefined ? { to: nextTo } : {}),
    ...(nextNote !== undefined ? { note: nextNote } : {}),
    buyerFixes: [...(target.buyerFixes ?? []), fix],
  }
  if (nextPlace === undefined) delete nextOrder.place
  if (nextTo === undefined) delete nextOrder.to
  if (nextNote === undefined) delete nextOrder.note

  const changes: Change[] = [{ id: newId(), of: 'order', item: target.id, was: target, now: nextOrder, by: me.id, at: now }]
  for (const nextBill of updatedBills) {
    const wasBill = linkedBills.find((b) => b.id === nextBill.id)!
    changes.push({ id: newId(), of: 'bill', item: nextBill.id, was: wasBill, now: nextBill, by: me.id, at: now })
  }

  return { ok: true, order: nextOrder, bills: updatedBills, changes }
}

/** Server-side immutability guard: existing buyerFixes entries cannot be erased or altered, and new ones must name the caller + reason. */
export function wrongBuyerFixes(was: Order | null, now: Order, meId: string): 'fixed' | 'name' | undefined {
  const before = was?.buyerFixes ?? []
  const after = now.buyerFixes ?? []
  if (same(before, after)) return undefined
  if (!was && after.length) return 'fixed'
  if (after.length < before.length || !same(after.slice(0, before.length), before)) return 'fixed'
  for (const entry of after.slice(before.length)) {
    if (entry.by !== meId) return 'name'
    if (!clean(entry.why) || typeof entry.at !== 'number') return 'fixed'
  }
  return undefined
}
