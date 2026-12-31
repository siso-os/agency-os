// origin: siso build. Online self-service returns and exchanges: eligibility window, in-stock exchange holds with expiry,
// exact till-matching money preview (coupons, points, gift-with-purchase, part-paid, carriage), staff review,
// goods inspection before stock/refund, and idempotent settlement.
import type { Box } from '../base/box.ts'
import type { World } from '../base/line.ts'
import { rowName } from '../base/links.ts'
import { same } from '../base/merge.ts'
import { newId, type House, type Order, type OrderLine, type PayWay, type Row } from '../base/model.ts'
import { dayAfter } from '../calendar/times.ts'
import { planOf, pointsOf } from '../customers/points.ts'
import { comeBack, handsOn, maySecond, pay } from '../order-rules/acts.ts'
import { leftOf, mayReturn, nextNumber, returned, sumOf, worthBack } from '../order-rules/api.ts'
import { potFor } from '../order-rules/pay.ts'
import { keep } from '../order-rules/shelf.ts'
import { keepFor, keptFor, release } from '../stock/goods.ts'
import { lotsOf, standOf, stockOf } from '../stock/stock.ts'
import { wayBack, type Part } from '../till/pay.ts'
import { priceFor } from '../trade/terms.ts'
import { handedOn, today as afterToday } from './sold.ts'
import type {
  ReturnExchangeChoice,
  ReturnHold,
  ReturnInspectCondition,
  ReturnInspectItem,
  ReturnLinePick,
  ReturnMoneyPreview,
  ReturnReason,
  ReturnRequest,
  ReturnRequestState,
  ReturnSettled,
  ReturnStep,
} from './kinds.ts'

export type {
  ReturnExchangeChoice,
  ReturnHold,
  ReturnInspectCondition,
  ReturnInspectItem,
  ReturnLinePick,
  ReturnMoneyPreview,
  ReturnReason,
  ReturnRequest,
  ReturnRequestState,
  ReturnSettled,
  ReturnStep,
}

type Here = Pick<World, 'all' | 'one'>

export const DEFAULT_HOLD_HOURS = 48
const HOUR_MS = 3_600_000

export const RETURN_REASONS: readonly ReturnReason[] = ['defect', 'damaged', 'wrong_item', 'size', 'colour', 'changed_mind', 'other']
const SHOP_PAYS_REASONS = new Set<ReturnReason>(['defect', 'damaged', 'wrong_item'])

export function defaultShipping(house: Pick<House, 'returns'> | undefined, reason: ReturnReason): { payer: 'shop' | 'customer'; fee: number } {
  if (SHOP_PAYS_REASONS.has(reason)) return { payer: 'shop', fee: 0 }
  return { payer: 'customer', fee: Math.max(0, house?.returns?.customerShipFee ?? 0) }
}

/** Check whether an order is eligible for customer self-service return/exchange. Off by default when `house.returns.days` is unset/0. */
export function returnWindow(here: Here, order: Order | undefined, now = Date.now()): { open: boolean; days: number; until?: string; why?: 'off' | 'not_delivered' | 'expired' } {
  const days = here.one('house', 'house')?.returns?.days ?? 0
  if (!Number.isInteger(days) || days <= 0) return { open: false, days: 0, why: 'off' }
  if (!order || order.state !== 'over') return { open: false, days, why: 'not_delivered' }
  const delivered = handedOn(here as unknown as World, order)
  if (!delivered) return { open: false, days, why: 'not_delivered' }
  const until = dayAfter(delivered, days)
  const current = afterToday(here as unknown as World, now)
  return current <= until ? { open: true, days, until } : { open: false, days, until, why: 'expired' }
}

/** Quantities currently locked in open (`asked` | `approved`) return requests for one order. */
export function pendingReturnCounts(here: Here, orderId: string, excludeReqId?: string): Map<string, number> {
  const counts = new Map<string, number>()
  for (const req of here.all('returnRequest')) {
    if (req.order !== orderId || req.id === excludeReqId) continue
    if (req.state !== 'asked' && req.state !== 'approved') continue
    for (const item of req.lines) counts.set(item.line, (counts.get(item.line) ?? 0) + item.count)
  }
  return counts
}

export interface ReturnableLine {
  line: OrderLine
  bought: number
  returned: number
  pending: number
  available: number
}

/** Delivered lines on an order with how many can still be requested for return/exchange. */
export function returnableLines(here: Here, order: Order, excludeReqId?: string): ReturnableLine[] {
  if (order.state !== 'over') return []
  const pending = pendingReturnCounts(here, order.id, excludeReqId)
  return order.lines.map((line) => {
    const left = leftOf(order, line)
    const pend = pending.get(line.id) ?? 0
    return {
      line,
      bought: line.count,
      returned: Math.max(0, line.count - left),
      pending: pend,
      available: Math.max(0, left - pend),
    }
  })
}

export function nextReturnNumber(here: Here): string {
  let max = 0
  for (const req of here.all('returnRequest')) {
    const m = /^RT-(\d+)$/.exec(req.number)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `RT-${String(max + 1).padStart(4, '0')}`
}

/** Live free stock count for one product row (batch-tracked or counted), using stock/stock.ts. */
export function availableStock(here: Here, rowId: string, now = Date.now()): number {
  const row = here.one('row', rowId)
  if (!row || row.bin) return 0
  const table = here.one('table', row.table)
  if (!table || !stockOf(table)) return 0
  const shelf = lotsOf(here as unknown as Box, table, row)
  if (shelf) return Math.max(0, shelf.free)
  const stand = standOf(here as unknown as Box, table, row)
  return Math.max(0, (stand.level ?? 0) - stand.held)
}

export interface ExchangeOption {
  row: string
  name: string
  variant?: string
  available: number
  price: number
  currency: string
}

/** In-stock products/variants (size, colour, or other product) a customer may pick for an exchange. */
export function exchangeOptions(here: Here, customerRowId: string | undefined, now = Date.now()): ExchangeOption[] {
  const house = here.one('house', 'house')
  if (!house) return []
  const tables = new Map(here.all('table').map((t) => [t.id, t]))
  const out: ExchangeOption[] = []
  for (const row of here.all('row')) {
    if (row.bin) continue
    const table = tables.get(row.table)
    if (!table || !stockOf(table)) continue
    const free = availableStock(here, row.id, now)
    if (free <= 0) continue
    const price = priceFor(here, customerRowId, row.id, now)
    if (price === undefined || !Number.isSafeInteger(price) || price < 0) continue
    const name = rowName(here as unknown as Box, row.id)
    if (!name) continue
    const variantParts = table.fields
      .filter((f) => /size|colou?r|màu|kích|variant|biến thể/i.test(f.name))
      .map((f) => row.values[f.id])
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    out.push({
      row: row.id,
      name,
      ...(variantParts.length ? { variant: variantParts.join(' · ') } : {}),
      available: free,
      price,
      currency: house.currency,
    })
  }
  return out.sort((a, z) => a.name.localeCompare(z.name))
}

export const holdKeyOf = (reqId: string): string => `exch:${reqId}`

/** Place a time-bounded stock hold on the exchange replacement item via stock/goods.ts `keepFor`. */
export function placeExchangeHold(box: Box, reqId: string, productRowId: string, count: number, now = Date.now()): { ok: true; hold: ReturnHold } | { ok: false; why: 'out_of_stock' } {
  endExchangeHolds(box, now)
  if (!Number.isSafeInteger(count) || count < 1) return { ok: false, why: 'out_of_stock' }
  if (availableStock(box, productRowId, now) < count) return { ok: false, why: 'out_of_stock' }
  const key = holdKeyOf(reqId)
  const done = keepFor(box, productRowId, count, key)
  if (!done.ok) return { ok: false, why: 'out_of_stock' }
  const hours = Math.max(1, box.one('house', 'house')?.returns?.holdHours ?? DEFAULT_HOLD_HOURS)
  return { ok: true, hold: { key, row: productRowId, count, until: now + hours * HOUR_MS } }
}

export function releaseExchangeHold(box: Box, req: Pick<ReturnRequest, 'id' | 'hold'>, now = Date.now()): void {
  if (!req.hold || req.hold.ended) return
  if (keptFor(box, req.hold.row, req.hold.key) > 0) release(box, req.hold.row, req.hold.key)
  if (box.one('returnRequest', req.id)) {
    box.patch('returnRequest', req.id, { hold: { ...req.hold, ended: now } })
  }
}

/** Release expired exchange holds so held stock goes back into free inventory. Safe to call repeatedly. */
export function endExchangeHolds(box: Box, now = Date.now()): number {
  const expired = box.all('returnRequest').filter((req) =>
    (req.state === 'asked' || req.state === 'approved') &&
    !!req.hold && !req.hold.ended && req.hold.until <= now)
  if (!expired.length) return 0
  box.together(() => {
    for (const req of expired) {
      if (keptFor(box, req.hold!.row, req.hold!.key) > 0) release(box, req.hold!.row, req.hold!.key)
      box.patch('returnRequest', req.id, { hold: { ...req.hold!, ended: now } })
    }
  })
  return expired.length
}

/** Exact money preview using the SAME return arithmetic as `till/acts.ts` (`worthBack`, `returned`, `sumOf`, `potFor`, `wayBack`),
 *  extended cleanly for coupons/discounts, loyalty points, gift-with-purchase, part-paid orders, exchanges, and carriage. */
export function previewReturnMoney(
  here: Here,
  order: Order,
  lines: readonly { line: string; count: number }[],
  opts: {
    reason: ReturnReason
    exchange?: Pick<ReturnExchangeChoice, 'price' | 'count'>
    shippingPayer?: 'shop' | 'customer'
    shippingFee?: number
  },
  now = Date.now(),
): ReturnMoneyPreview | null {
  if (!lines.length || mayReturn(order, [...lines])) return null
  const pot = potFor(here, { order: order.id })
  if (!pot) return null
  const house = here.one('house', 'house')
  const roundStep = house?.till?.round

  // EXACT same formula as till/acts.ts `backing()`!
  const backLines = lines.map((l) => ({ line: l.line, count: l.count }))
  const worth = worthBack(order, backLines)
  const remainingOrderWorth = sumOf(order).all - returned(order).all - worth
  const tillRefund = Math.max(0, pot.paid - remainingOrderWorth)
  const parts: Part[] = wayBack(pot.entries, tillRefund, roundStep)
  const debtReduced = Math.max(0, worth - tillRefund)
  const stillOwesOrder = Math.max(0, remainingOrderWorth - pot.paid)

  const shipDef = defaultShipping(house, opts.reason)
  const shippingPayer = opts.shippingPayer ?? shipDef.payer
  const shippingFee = opts.shippingFee !== undefined ? Math.max(0, opts.shippingFee) : (shippingPayer === 'shop' ? 0 : shipDef.fee)
  const customerCarriage = shippingPayer === 'customer' ? shippingFee : 0
  const replacementTotal = opts.exchange ? Math.max(0, opts.exchange.price * opts.exchange.count) : 0

  // Conservation-of-money formula across paid, part-paid, exchange, and carriage:
  const balance = tillRefund - replacementTotal - customerCarriage
  const netRefund = Math.max(0, balance)
  const stillOwes = stillOwesOrder + Math.max(0, -balance)

  // Gift with purchase check: any zero-price bonus lines on the order still held by the customer
  const requestedMap = new Map(backLines.map((l) => [l.line, l.count]))
  const unreturnedGifts: { line: string; name: string; count: number }[] = []
  let paidRemainingAfter = 0
  for (const l of order.lines) {
    const afterLeft = Math.max(0, leftOf(order, l) - (requestedMap.get(l.id) ?? 0))
    if (l.price === 0 && afterLeft > 0) unreturnedGifts.push({ line: l.id, name: l.words, count: afterLeft })
    if (l.price > 0 && afterLeft > 0) paidRemainingAfter += afterLeft
  }
  const hasFreeGift = order.lines.some((l) => l.price === 0)
  const giftWithPurchase = hasFreeGift
    ? { hasFreeGift: true, unreturnedGifts, requiresGiftReturn: unreturnedGifts.length > 0 && paidRemainingAfter === 0 }
    : undefined

  // Loyalty points impact via customers/points.ts (earned points reversed + spent gift points restored on full return)
  let pointsReversed = 0
  let pointsRestored = 0
  const plan = planOf(here)
  if (plan && order.row) {
    const before = pointsOf(here, order.row, plan, now)
    const simulatedOrder: Order = {
      ...order,
      back: [...(order.back ?? []), { id: '__sim__', by: '', at: now, lines: backLines }],
    }
    const simHere: Here = {
      one: ((of: string, id?: string) => (of === 'order' && id === order.id ? simulatedOrder : here.one(of as never, id as never))) as Here['one'],
      all: ((of: string) => (of === 'order' ? here.all('order').map((o) => (o.id === order.id ? simulatedOrder : o)) : here.all(of as never))) as Here['all'],
    }
    const after = pointsOf(simHere, order.row, plan, now)
    const backPts = (pts: ReturnType<typeof pointsOf>) => pts.lines.filter((l) => l.of === order.id && l.why === 'back').reduce((n, l) => n + (-l.points), 0)
    const keptPts = (pts: ReturnType<typeof pointsOf>) => pts.lines.filter((l) => l.of === order.id && l.why === 'kept').reduce((n, l) => n + l.points, 0)
    pointsReversed = Math.max(0, backPts(after) - backPts(before))
    pointsRestored = Math.max(0, keptPts(after) - keptPts(before))
  }

  return {
    worth,
    tillRefund,
    debtReduced,
    parts: parts.map((p) => ({ way: p.way, amount: p.amount })),
    replacementTotal,
    shippingPayer,
    shippingFee,
    netRefund,
    stillOwes,
    pointsReversed,
    pointsRestored,
    ...(giftWithPurchase ? { giftWithPurchase } : {}),
    currency: order.currency,
  }
}

export interface SubmitReturnInput {
  row: string
  order: string
  kind: 'return' | 'exchange'
  lines: { line: string; count: number }[]
  reason: ReturnReason
  words: string
  photos?: string[]
  exchange?: { row: string; count: number }
}

export type ReturnError = 'off' | 'not_delivered' | 'expired' | 'not_found' | 'bad_lines' | 'bad_reason' | 'out_of_stock' | 'bad_state' | 'twice' | 'bad_inspect' | 'self_approval' | 'second_person'

/** Customer submits a self-service return or exchange from `/k`. Places stock hold immediately for exchanges. */
export function submitReturnRequest(
  box: Box,
  input: SubmitReturnInput,
  now = Date.now(),
): { ok: true; request: ReturnRequest; money: ReturnMoneyPreview } | { ok: false; why: ReturnError } {
  endExchangeHolds(box, now)
  const order = box.one('order', input.order)
  if (!order) return { ok: false, why: 'not_found' }
  const win = returnWindow(box, order, now)
  if (!win.open) return { ok: false, why: win.why ?? 'off' }
  if (!RETURN_REASONS.includes(input.reason) || !input.words?.trim() || input.words.trim().length < 3) {
    return { ok: false, why: 'bad_reason' }
  }
  if (!Array.isArray(input.lines) || !input.lines.length) return { ok: false, why: 'bad_lines' }

  const eligible = new Map(returnableLines(box, order).map((e) => [e.line.id, e]))
  const seen = new Set<string>()
  const picked: ReturnLinePick[] = []
  for (const item of input.lines) {
    if (!item || seen.has(item.line)) return { ok: false, why: 'bad_lines' }
    seen.add(item.line)
    const entry = eligible.get(item.line)
    if (!entry || !Number.isSafeInteger(item.count) || item.count < 1 || item.count > entry.available) {
      return { ok: false, why: 'bad_lines' }
    }
    picked.push({ line: entry.line.id, count: item.count, words: entry.line.words, price: entry.line.price })
  }

  let exchangeChoice: ReturnExchangeChoice | undefined
  if (input.kind === 'exchange') {
    if (!input.exchange?.row || !Number.isSafeInteger(input.exchange.count) || input.exchange.count < 1) {
      return { ok: false, why: 'out_of_stock' }
    }
    const opt = exchangeOptions(box, input.row, now).find((o) => o.row === input.exchange!.row)
    if (!opt || opt.available < input.exchange.count) return { ok: false, why: 'out_of_stock' }
    exchangeChoice = { row: opt.row, name: opt.name, count: input.exchange.count, price: opt.price, currency: opt.currency }
  }

  const house = box.one('house', 'house')
  const ship = defaultShipping(house, input.reason)
  const money = previewReturnMoney(box, order, picked, { reason: input.reason, exchange: exchangeChoice, shippingPayer: ship.payer, shippingFee: ship.fee }, now)
  if (!money) return { ok: false, why: 'bad_lines' }

  const id = newId()
  const number = nextReturnNumber(box)
  let hold: ReturnHold | undefined
  if (exchangeChoice) {
    const held = placeExchangeHold(box, id, exchangeChoice.row, exchangeChoice.count, now)
    if (!held.ok) return { ok: false, why: 'out_of_stock' }
    hold = held.hold
  }

  const req: ReturnRequest = {
    id,
    number,
    order: order.id,
    row: input.row,
    who: order.who,
    kind: input.kind,
    lines: picked,
    reason: input.reason,
    words: input.words.trim().slice(0, 1500),
    ...(input.photos?.length ? { photos: input.photos } : {}),
    ...(exchangeChoice ? { exchange: exchangeChoice } : {}),
    ...(hold ? { hold } : {}),
    shippingPayer: ship.payer,
    shippingFee: ship.fee,
    state: 'asked',
    steps: [{ id: newId(), to: 'asked', by: 'customer', at: now }],
    by: 'customer',
    at: now,
  }
  box.put('returnRequest', req)
  return { ok: true, request: req, money }
}

/** Staff edits a waiting/approved return request (quantities, replacement product, shipping payer/fee). Updates exchange stock hold atomically. */
export function editReturnRequest(
  box: Box,
  id: string,
  by: string,
  patch: {
    lines?: { line: string; count: number }[]
    exchange?: { row: string; count: number } | null
    shippingPayer?: 'shop' | 'customer'
    shippingFee?: number
    note?: string
  },
  now = Date.now(),
): { ok: true; request: ReturnRequest } | { ok: false; why: ReturnError } {
  const req = box.one('returnRequest', id)
  if (!req) return { ok: false, why: 'not_found' }
  if (req.state !== 'asked' && req.state !== 'approved') return { ok: false, why: 'bad_state' }
  const order = box.one('order', req.order)
  if (!order) return { ok: false, why: 'not_found' }

  let nextLines = req.lines
  if (patch.lines !== undefined) {
    if (!patch.lines.length) return { ok: false, why: 'bad_lines' }
    const eligible = new Map(returnableLines(box, order, req.id).map((e) => [e.line.id, e]))
    const picked: ReturnLinePick[] = []
    for (const item of patch.lines) {
      const entry = eligible.get(item.line)
      if (!entry || !Number.isSafeInteger(item.count) || item.count < 1 || item.count > entry.available) {
        return { ok: false, why: 'bad_lines' }
      }
      picked.push({ line: entry.line.id, count: item.count, words: entry.line.words, price: entry.line.price })
    }
    nextLines = picked
  }

  let nextKind = req.kind
  let nextExchange = req.exchange
  let nextHold = req.hold

  if (patch.exchange === null) {
    if (req.hold && !req.hold.ended) releaseExchangeHold(box, req, now)
    nextKind = 'return'
    nextExchange = undefined
    nextHold = req.hold ? { ...req.hold, ended: now } : undefined
  } else if (patch.exchange !== undefined) {
    // Release old hold before checking & reserving new replacement
    if (req.hold && !req.hold.ended) releaseExchangeHold(box, req, now)
    const opt = exchangeOptions(box, req.row, now).find((o) => o.row === patch.exchange!.row)
    if (!opt || opt.available < patch.exchange.count) {
      // Restore old hold if new pick failed
      if (req.exchange && req.hold && !req.hold.ended) placeExchangeHold(box, req.id, req.exchange.row, req.exchange.count, now)
      return { ok: false, why: 'out_of_stock' }
    }
    const held = placeExchangeHold(box, req.id, opt.row, patch.exchange.count, now)
    if (!held.ok) return { ok: false, why: 'out_of_stock' }
    nextKind = 'exchange'
    nextExchange = { row: opt.row, name: opt.name, count: patch.exchange.count, price: opt.price, currency: opt.currency }
    nextHold = held.hold
  }

  const nextPayer = patch.shippingPayer ?? req.shippingPayer
  // A yes was to what was read then. Other goods or other money need another.
  const nextFee = patch.shippingFee !== undefined ? Math.max(0, Math.round(patch.shippingFee)) : (nextPayer === 'shop' ? 0 : req.shippingFee)
  const moved = !same([req.kind, req.lines, req.exchange, req.shippingPayer, req.shippingFee], [nextKind, nextLines, nextExchange, nextPayer, nextFee])
  box.patch('returnRequest', req.id, {
    ...(moved && req.state === 'approved' ? { state: 'asked' as const, approveKey: undefined } : {}),
    kind: nextKind,
    lines: nextLines,
    exchange: nextExchange,
    hold: nextHold,
    shippingPayer: nextPayer,
    shippingFee: nextFee,
    steps: [...req.steps, { id: newId(), to: 'changed', by, at: now, ...(patch.note?.trim() ? { why: patch.note.trim() } : {}) }],
  })
  return { ok: true, request: box.one('returnRequest', req.id)! }
}

/** Why this one may not say yes to it: whoever wrote the sale or took money for it. Nobody is let off, an owner neither. */
function notSecond(box: Box, req: ReturnRequest, by: string): 'self_approval' | 'second_person' | undefined {
  const order = box.one('order', req.order); if (!order) return
  const one = { kind: 'return' as const, key: req.id, sale: order.id, amount: worthBack(order, req.lines), currency: order.currency, why: `${req.reason}: ${req.words}`, hands: handsOn(box, order) }
  if (maySecond(box, one, by, req.by)) return
  return box.all('person').some((each) => maySecond(box, one, each.id, req.by)) ? 'self_approval' : 'second_person'
}
/** Who said yes to it last, as it stands. */
const saidYes = (req: ReturnRequest) => req.steps.findLast((one) => one.to === 'approved')?.by ?? ''

/** Staff approves a customer return/exchange request (idempotent on retries / double clicks).
 *  Goods are NOT booked to stock and refund is NOT paid yet — those wait for physical inspection (`inspectAndSettleReturn`). */
export function approveReturnRequest(
  box: Box,
  id: string,
  by: string,
  opts: { key?: string; note?: string } = {},
  now = Date.now(),
): { ok: true; request: ReturnRequest; duplicate: boolean } | { ok: false; why: ReturnError } {
  const req = box.one('returnRequest', id)
  if (!req) return { ok: false, why: 'not_found' }
  // An earlier yes that was not a second person's is no yes: somebody else gives it now.
  const again = req.state === 'approved'
  if (again && !notSecond(box, req, saidYes(req))) {
    return { ok: true, request: req, duplicate: true }
  }
  if (req.state === 'settled' && opts.key && req.approveKey === opts.key) {
    return { ok: true, request: req, duplicate: true }
  }
  if (req.state !== 'asked' && !again) return { ok: false, why: 'bad_state' }
  const alone = notSecond(box, req, by)
  if (alone) return { ok: false, why: alone }

  // If an exchange hold had expired before approval, try to re-hold it cleanly
  let nextHold = req.hold
  if (req.kind === 'exchange' && req.exchange && (!req.hold || req.hold.ended || req.hold.until <= now)) {
    const held = placeExchangeHold(box, req.id, req.exchange.row, req.exchange.count, now)
    if (!held.ok) return { ok: false, why: 'out_of_stock' }
    nextHold = held.hold
  }

  box.patch('returnRequest', req.id, {
    state: 'approved',
    ...(opts.key ? { approveKey: opts.key } : {}),
    ...(nextHold ? { hold: nextHold } : {}),
    steps: [...req.steps, { id: newId(), to: 'approved', by, at: now, ...(opts.note?.trim() ? { why: opts.note.trim() } : {}) }],
  })
  return { ok: true, request: box.one('returnRequest', req.id)!, duplicate: false }
}

/** Staff refuses a return/exchange request with a required reason and releases any exchange stock hold. */
export function refuseReturnRequest(
  box: Box,
  id: string,
  by: string,
  why: string,
  now = Date.now(),
): { ok: true; request: ReturnRequest } | { ok: false; why: ReturnError } {
  const req = box.one('returnRequest', id)
  if (!req) return { ok: false, why: 'not_found' }
  if (!why?.trim()) return { ok: false, why: 'bad_reason' }
  if (req.state !== 'asked' && req.state !== 'approved') return { ok: false, why: 'bad_state' }
  if (req.hold && !req.hold.ended) releaseExchangeHold(box, req, now)
  const fresh = box.one('returnRequest', req.id)!
  box.patch('returnRequest', req.id, {
    state: 'refused',
    refuseWhy: why.trim(),
    steps: [...fresh.steps, { id: newId(), to: 'refused', by, at: now, why: why.trim() }],
  })
  return { ok: true, request: box.one('returnRequest', req.id)! }
}

const VALID_CONDITIONS = new Set<ReturnInspectCondition>(['good', 'damaged', 'not_ours'])

/** Goods inspection + idempotent settlement (Rules 4 & 5):
 *  - `good` items are booked back to sellable stock (`comeBack(..., { shelf: true })`) and refunded/credited.
 *  - `damaged` items are recorded as returned (`comeBack(..., { shelf: false })`) WITHOUT restocking, and refunded/credited.
 *  - `not_ours` items are NOT booked to stock and NOT refunded.
 *  - Idempotent by `key`: pressing twice or retrying after a dropped connection returns the exact same settlement once. */
export function inspectAndSettleReturn(
  box: Box,
  id: string,
  by: string,
  input: { key: string; items: ReturnInspectItem[]; way?: PayWay },
  now = Date.now(),
): { ok: true; request: ReturnRequest; duplicate: boolean } | { ok: false; why: ReturnError } {
  const req = box.one('returnRequest', id)
  if (!req) return { ok: false, why: 'not_found' }
  if (!input.key?.trim()) return { ok: false, why: 'bad_inspect' }

  // Idempotency replay: same key (or identical inspection) returns existing settlement with zero duplicate writes!
  if (req.settled) {
    if (req.settled.key === input.key.trim() && same(req.inspection?.items, input.items)) {
      return { ok: true, request: req, duplicate: true }
    }
    return { ok: false, why: 'twice' }
  }
  if (req.state !== 'approved') return { ok: false, why: 'bad_state' }
  if (!Array.isArray(input.items) || !input.items.length) return { ok: false, why: 'bad_inspect' }

  // Validate inspected counts match requested quantities per line
  const reqByLine = new Map(req.lines.map((l) => [l.line, l.count]))
  const gotByLine = new Map<string, number>()
  for (const item of input.items) {
    if (!item || !VALID_CONDITIONS.has(item.condition) || !Number.isSafeInteger(item.count) || item.count < 1 || !reqByLine.has(item.line)) {
      return { ok: false, why: 'bad_inspect' }
    }
    gotByLine.set(item.line, (gotByLine.get(item.line) ?? 0) + item.count)
  }
  for (const [lineId, wanted] of reqByLine) {
    if ((gotByLine.get(lineId) ?? 0) !== wanted) return { ok: false, why: 'bad_inspect' }
  }

  const order = box.one('order', req.order)
  if (!order || order.state !== 'over') return { ok: false, why: 'bad_state' }
  const alone = notSecond(box, req, saidYes(req))
  if (alone) return { ok: false, why: alone }

  const mergeByLine = (cond: ReturnInspectCondition): { line: string; count: number }[] => {
    const map = new Map<string, number>()
    for (const item of input.items) if (item.condition === cond) map.set(item.line, (map.get(item.line) ?? 0) + item.count)
    return [...map.entries()].map(([line, count]) => ({ line, count }))
  }
  const goodLines = mergeByLine('good')
  const damagedLines = mergeByLine('damaged')
  const refundableMap = new Map<string, number>()
  for (const l of [...goodLines, ...damagedLines]) refundableMap.set(l.line, (refundableMap.get(l.line) ?? 0) + l.count)
  const refundableLines = [...refundableMap.entries()].map(([line, count]) => ({ line, count }))

  // Compute exact refund BEFORE writing order.back using the exact same till money preview
  const finalMoney = refundableLines.length
    ? previewReturnMoney(box, order, refundableLines, {
        reason: req.reason,
        exchange: req.kind === 'exchange' ? req.exchange : undefined,
        shippingPayer: req.shippingPayer,
        shippingFee: req.shippingFee,
      }, now)
    : null

  const prevMe = box.me
  const backIds: string[] = []
  let paymentId: string | undefined
  let exchangeOrderId: string | undefined

  box.me = by
  try {
    box.together(() => {
      const vi = box.one('house', 'house')?.lang === 'vi', whyText = `${req.number}: ${req.words}`
      const customerCarriage = finalMoney && finalMoney.shippingPayer === 'customer' ? finalMoney.shippingFee : 0
      const appliedToExchange = finalMoney && req.kind === 'exchange' && req.exchange && refundableLines.length
        ? Math.min(Math.max(0, finalMoney.tillRefund - customerCarriage), finalMoney.replacementTotal)
        : 0
      const retainedForCarriage = finalMoney ? Math.min(finalMoney.tillRefund, customerCarriage) : 0
      const chosenWay: PayWay = input.way ?? finalMoney?.parts[0]?.way ?? 'transfer'

      if (goodLines.length) {
        const ticketId = `ret:${req.id}`
        if (!box.one('order', order.id)?.back?.some((b) => b.id === ticketId)) {
          const stop = comeBack(box, order.id, goodLines, {
            why: whyText,
            shelf: true,
            ...(retainedForCarriage > 0 ? { credit: retainedForCarriage } : {}),
            ticket: { id: ticketId },
          })
          if (stop) throw new Error(stop)
        }
        backIds.push(ticketId)
      }
      if (damagedLines.length) {
        const ticketId = `ret-dmg:${req.id}`
        if (!box.one('order', order.id)?.back?.some((b) => b.id === ticketId)) {
          const stop = comeBack(box, order.id, damagedLines, {
            why: vi ? `${whyText} (hàng hỏng)` : `${whyText} (damaged)`,
            shelf: false,
            ...(!goodLines.length && retainedForCarriage > 0 ? { credit: retainedForCarriage } : {}),
            ticket: { id: ticketId },
          })
          if (stop) throw new Error(stop)
        }
        backIds.push(ticketId)
      }

      // Release temporary exchange hold; if exchange & refundable goods accepted, create real confirmed exchange order holding the replacement
      if (req.hold && !req.hold.ended) {
        if (keptFor(box, req.hold.row, req.hold.key) > 0) release(box, req.hold.row, req.hold.key)
      }
      if (req.kind === 'exchange' && req.exchange && refundableLines.length) {
        const exId = `exch-ord:${req.id}`
        if (!box.one('order', exId)) {
          const exOrder: Order = {
            id: exId,
            number: nextNumber(box.all('order')),
            who: req.who,
            row: req.row,
            lines: [{ id: newId(), stock: req.exchange.row, words: req.exchange.name, count: req.exchange.count, price: req.exchange.price, tax: '0' }],
            currency: req.exchange.currency,
            state: 'confirmed',
            steps: [{ id: newId(), to: 'confirmed', by, at: now, why: vi ? `Đổi hàng theo phiếu ${req.number}` : `Exchange ${req.number}` }],
            note: vi ? `Đổi hàng cho đơn ${order.number} (phiếu ${req.number})` : `Exchange for ${order.number} (${req.number})`,
            by,
            at: now,
          }
          box.put('order', exOrder)
          keep(box, exOrder)
        }
        exchangeOrderId = exId
        // Transfer applied return value from original order to exchange order so both orders carry exact balances with zero double counting
        if (appliedToExchange > 0) {
          const xfrId = `retxfr:${req.id}`
          const xfrOut = pay(box, {
            id: xfrId,
            key: xfrId,
            order: order.id,
            way: chosenWay,
            amount: appliedToExchange,
            back: true,
            why: vi ? `Chuyển tiền sang đơn đổi hàng theo phiếu ${req.number}` : `Exchange credit -> ${req.number}`,
          })
          if (typeof xfrOut === 'string') throw new Error(xfrOut)
          const exPayId = `exchpay:${req.id}`
          const xfrIn = pay(box, {
            id: exPayId,
            key: exPayId,
            order: exId,
            way: chosenWay,
            amount: appliedToExchange,
            why: vi ? `Nhận tiền chuyển từ đơn ${order.number} (phiếu ${req.number})` : `Exchange credit from ${order.number} (${req.number})`,
          })
          if (typeof xfrIn === 'string') throw new Error(xfrIn)
        }
      }

      // Refund payment follows inspection (only when netRefund > 0)
      if (finalMoney && finalMoney.netRefund > 0) {
        const payId = `retpay:${req.id}`
        const paid = pay(box, {
          id: payId,
          key: payId,
          order: order.id,
          way: chosenWay,
          amount: finalMoney.netRefund,
          back: true,
          why: vi ? `Hoàn tiền theo phiếu ${req.number}` : `Refund ${req.number}`,
        })
        if (typeof paid === 'string') throw new Error(paid)
        paymentId = paid.id
      }

      const settled: ReturnSettled = {
        key: input.key.trim(),
        by,
        at: now,
        backIds,
        ...(paymentId ? { paymentId } : {}),
        refundCents: finalMoney?.netRefund ?? 0,
        debtReduced: finalMoney?.debtReduced ?? 0,
        ...(exchangeOrderId ? { exchangeOrderId } : {}),
      }
      const cur = box.one('returnRequest', req.id)!
      box.patch('returnRequest', req.id, {
        state: 'settled',
        ...(cur.hold && !cur.hold.ended ? { hold: { ...cur.hold, ended: now } } : {}),
        inspection: { by, at: now, items: input.items },
        settled,
        steps: [
          ...cur.steps,
          { id: newId(), to: 'inspected', by, at: now },
          { id: newId(), to: 'settled', by, at: now },
        ],
      })
    })
  } finally {
    box.me = prevMe
  }

  return { ok: true, request: box.one('returnRequest', req.id)!, duplicate: false }
}
