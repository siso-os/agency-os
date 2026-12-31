// origin: siso build. What an order comes to, and what may happen to it next. Whole cents from end to end: each line is rounded once, each
// tax rate once, and every split gives out what there is and no cent more, so the lines always add up to the total. Pure: no page, no store.
import { safeInt } from '@siso-blocks/bos'
import { same } from '../base/merge.ts'
import type { Order, OrderBack, OrderLine, OrderState } from '../base/model.ts'
import { add, half, sumOf } from '../base/order-sum.ts'
import { allocateDiscount, currency as isoCurrency, minor } from '../shop-rules/index.ts'

export { cutOf, rateOf, sumOf, type LineSum, type Sum } from '../base/order-sum.ts'

const validCurrency = (code: unknown): boolean => {
  try { isoCurrency(code); return true } catch { return false }
}
const validMinor = (value: unknown, min = 0n): boolean => {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) return false
  try { minor(BigInt(value), min); return true } catch { return false }
}
const validOff = (off: Order['off']): boolean => {
  if (!off) return true
  if ('cents' in off) return validMinor(off.cents)
  if ('percent' in off) {
    const text = (off.percent ?? '').trim()
    return !text.startsWith('-')
  }
  return false
}

/** How many of a line came back so far. A scale weighs in grams. */
const tidy = (n: number) => Math.round(n * 1000) / 1000
export const backOf = (order: Pick<Order, 'back'>, line: string): number => tidy((order.back ?? []).flatMap((one) => one.lines).reduce((n, one) => (one.line === line ? n + one.count : n), 0))
/** How many of it they still have. */
export const leftOf = (order: Pick<Order, 'back'>, line: OrderLine): number => tidy(line.count - backOf(order, line.id))
/** Its part of an amount for so many of all of them. All of them is all of it, so nothing is left over at the end. */
const partOf = (amount: number, some: number, count: number) => (some >= count ? amount : safeInt(half(BigInt(amount) * BigInt(Math.round(some * 1000)), BigInt(Math.max(1, Math.round(count * 1000))))))
/** What everything that came back was worth, tax and discounts and all. */
export function returned(order: Pick<Order, 'lines' | 'off' | 'taxIn' | 'back'>): { all: number; tax: number; net: number } {
  if (!order.back?.length) return { all: 0, tax: 0, net: 0 }
  const sum = sumOf(order), parts = order.lines.map((line, n) => { const some = backOf(order, line.id); return some > 0 ? { all: partOf(sum.lines[n]!.all, some, line.count), tax: partOf(sum.lines[n]!.tax, some, line.count) } : { all: 0, tax: 0 } })
  const all = add(parts.map((one) => one.all)), tax = add(parts.map((one) => one.tax))
  return { all, tax, net: all - tax }
}
/** What one return is worth, after those before it. */
export const worthBack = (order: Order, lines: OrderBack['lines']): number => returned({ ...order, back: [...(order.back ?? []), { id: '', by: '', at: 0, lines }] }).all - returned(order).all
/** What one step brings back: how many of each line, what that is worth, and why. Nothing where the step is about something else. */
export function bringsBack(was: Order | null, now: Order | null): { lines: (OrderLine & { cents: number })[]; all: number; why: string } | undefined {
  const more = was && now ? (now.back ?? []).slice(was.back?.length ?? 0) : []
  if (!was || !more.length) return undefined
  const lines = was.lines.flatMap((line) => { const count = backOf({ back: more }, line.id); return count > 0 ? [{ ...line, count, cents: worthBack(was, [{ line: line.id, count }]) }] : [] })
  return { lines, all: worthBack(was, more.flatMap((one) => one.lines)), why: more.flatMap((one) => one.why ?? []).join('. ') }
}
/** What has to be paid for it in the end: nothing for one that was cancelled, and less for one that came back. */
export const worthOf = (order: Order): number => (order.state === 'cancelled' ? 0 : sumOf(order).all - returned(order).all)

export type Standing = OrderState | 'part' | 'back'
/** Its state, and whether some of it or all of it came back. */
export const standing = (order: Order): Standing => (order.state !== 'over' || !order.back?.length ? order.state : order.lines.every((one) => leftOf(order, one) <= 0) ? 'back' : 'part')
/** The road an order goes. */
export const ROAD: OrderState[] = ['draft', 'confirmed', 'ready', 'over']
export const nextOf = (state: OrderState): OrderState | undefined => (state === 'cancelled' ? undefined : ROAD[ROAD.indexOf(state) + 1])
/** There is something in it: words and how many. */
export const isFilled = (order: Pick<Order, 'lines'>) => order.lines.length > 0 && order.lines.every((one) => !!one.words.trim() && one.count > 0)
/** Lines nobody has put a price at: what it comes to is not known yet. */
export const blankIn = (order: Pick<Order, 'lines'>) => order.lines.filter((one) => !one.price && !one.off).length
/** A customer was told that they get it. */
export const wasPromised = (order: Pick<Order, 'steps'>) => order.steps.some((one) => one.to === 'confirmed')

/** Why something may not be done to an order or to a payment. `orders/say.ts` has the words. */
export type Stop = 'issued' | 'creditLimit' | 'float' | 'pendingTransfer' | 'expired' | 'review' | 'empty' | 'road' | 'twice' | 'kept' | 'closed' | 'billed' | 'count' | 'steps' | 'amount' | 'money' | 'nothing' | 'more' | 'entry' | 'turned' | 'why' | 'gone' | 'nobody' | 'shelf' | 'unseen' | 'open' | 'counted' | 'drawer' | 'cash' | 'over' | 'ahead' | 'few' | 'second'
export const mayBe = (order: Order, to: OrderState): Stop | undefined =>
  order.state === to ? 'twice' : to === 'cancelled' ? (order.state === 'over' ? 'road' : undefined) : to === 'draft' ? (order.state === 'confirmed' ? undefined : 'road') : nextOf(order.state) !== to ? 'road' : isFilled(order) ? undefined : 'empty'
/** May these things come back? */
export function mayReturn(order: Order, lines: OrderBack['lines']): Stop | undefined {
  if (order.state !== 'over') return 'road'
  if (!lines.length || new Set(lines.map((one) => one.line)).size < lines.length) return 'count'
  return lines.every(({ line, count }) => { const one = order.lines.find((each) => each.id === line); return !!one && count > 0 && count <= leftOf(order, one) }) ? undefined : 'count'
}
const PRICED = ['lines', 'off', 'taxIn', 'currency'] as const
/** Why an order may not turn from the one into the other; nothing when it may. `money`: something was paid for it. `billed`: there is an invoice. */
export function wrongOrder(was: Order | null, now: Order | null, { money, billed, sold, locked }: { money: boolean; billed: boolean; sold?: boolean; locked?: boolean }): Stop | undefined {
  if (was && (was.einvoice || locked)) {
    if (!now || was.einvoice !== now.einvoice || was.number !== now.number || was.state !== now.state ||
      !same(was.promo, now.promo) || !same(was.gift, now.gift) ||
      PRICED.some(key => !same(was[key], now[key]))) return 'issued'
    if (was.row !== now.row) return 'issued'
    const buyerChanged = (['who', 'place', 'to', 'note'] as const).some(key => !same(was[key], now[key]))
    if (buyerChanged && (now.buyerFixes?.length ?? 0) !== (was.buyerFixes?.length ?? 0) + 1) return 'issued'
  }
  if (!now) return !was || (was.state === 'draft' && !was.placed && !wasPromised(was) && !money && !billed) ? undefined : 'kept'
  if (!validCurrency(now.currency)) return 'money'
  if (now.lines.some((one) => !validMinor(one.price) || !Number.isFinite(one.count) || one.count < 0 || !validOff(one.off))) return 'amount'
  if (!validOff(now.off)) return 'amount'
  try {
    const sum = sumOf(now)
    if (!validMinor(sum.all)) return 'amount'
    if (now.off && 'cents' in now.off && now.off.cents > 0 && now.lines.length > 0) {
      allocateDiscount(BigInt(now.off.cents), sum.lines.map((line) => minor(BigInt(line.full - line.cut))))
    }
  } catch { return 'amount' }
  if (now.state !== 'draft' && new Set(now.lines.map((one) => one.id)).size !== now.lines.length) return 'entry'
  if (!was) return now.back?.length ? 'road' : now.state === 'draft' ? undefined : now.state === 'confirmed' ? (isFilled(now) ? undefined : 'empty') : 'road'
  // A sale stays with the till that sold it: a counted day would come to something else.
  if (was.state !== 'draft' && was.drawer !== now.drawer) return 'entry'
  if (PRICED.some(key => !same(was[key], now[key]))) {
    if (was.state === 'over' && sold) {
      if (now.state !== 'over' || was.currency !== now.currency || was.back?.length || now.back?.length || now.einvoice) return 'closed'
      if (!isFilled(now) || new Set(now.lines.map(l => l.id)).size !== now.lines.length) return 'empty'
      if (now.lines.some(l => !Number.isSafeInteger(Math.round(l.count * l.price)))) return 'amount'
      for (const old of was.lines) {
        const line = now.lines.find(l => l.id === old.id)
        if (old.pieces?.length && (!line || old.stock !== line.stock || old.count !== line.count || !same(old.pieces, line.pieces))) return 'shelf'
      }
    } else {
      if (was.state !== 'draft') return 'closed'
      if (billed) return 'billed'
    }
  }
  const had = was.steps, has = now.steps, taken = has.length === had.length - 1 && same(has, had.slice(0, -1))
  if (now.state === was.state) { if (!same(had, has)) return 'twice' }
  // Undo takes back the last step, as long as nothing came after it.
  else if (taken) { if (now.state !== (has.at(-1)?.to ?? 'draft') || was.back?.length) return 'steps' }
  else {
    if (has.length !== had.length + 1 || !same(has.slice(0, -1), had) || has.at(-1)!.to !== now.state) return 'steps'
    const stop = mayBe({ ...was, lines: now.lines }, now.state)
    if (stop) return stop
    if (now.state === 'draft' && billed) return 'billed'
  }
  const before = was.back ?? [], after = now.back ?? []
  if (same(before, after)) return undefined
  if (after.length < before.length || !same(after.slice(0, before.length), before)) return 'entry'
  const seenBack = new Set<string>()
  for (const entry of after) {
    if (!entry.id?.trim() || seenBack.has(entry.id)) return 'entry'
    seenBack.add(entry.id)
  }
  for (let n = before.length; n < after.length; n += 1) {
    const prev = { ...now, back: after.slice(0, n) }, entry = after[n]!
    const stop = mayReturn(prev, entry.lines)
    if (stop) return stop
    if (entry.credit !== undefined && (!validMinor(entry.credit) || entry.credit > worthBack(prev, entry.lines))) return 'amount'
  }
  return undefined
}

/** The number after the highest there is: 1041, then 1042. */
export const nextNumber = (orders: Pick<Order, 'number'>[]): string => String(Math.max(1000, ...orders.map((one) => Number(/(\d{1,12})$/.exec(one.number)?.[1] ?? 0))) + 1)
