// origin: siso build. Seller-run buy-for-one-sale: pick the supplier line per item, write the price agreed with the
// customer, optionally propose a new product on the spot, and create linked supplier purchase drafts by hand from the
// sale (never waiting for a night job). Non-owners never see or enter supplier buying costs and cannot sell below cost.
import { vietQrPayload, vnBankBin } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { fold, stripDiacritics } from '../base/fold.ts'
import { rowName } from '../base/links.ts'
import { same } from '../base/merge.ts'
import type { Bill, Buy, BuyLine, Change, Field, House, Order, OrderLine, Pair, PayWay, Payment, Person, Row, Table } from '../base/model.ts'
import { newId } from '../base/model.ts'
import { typedCents } from '../base/money-say.ts'
import { nextNumber as nextBuyNumber } from '../buying/acts.ts'
import { peopleTables } from '../customers/door.ts'
import { unitCostOf } from '../making/cost.ts'
import { nextNumber as nextOrderNumber, sumOf } from '../order-rules/api.ts'
import { billFor, potNow } from '../order-rules/door.ts'
import { offersToPick, type TheirOffer } from '../supply/theirs.ts'
import { pairId, standsAt } from '../supply/pairs.ts'
import { isDeputyOrOwner, isOwner, samePerson } from '../base/line.ts'
import { limitsOf, hiddenSupplier, noSupplierPrices } from '../roles/api.ts'
import type { ProductProposal } from './kinds.ts'

export type Here = Pick<Box, 'one' | 'all'> & Partial<Pick<Box, 'numbers' | 'begins'>>
export type BuyForSaleStop =
  | 'customer'
  | 'lines'
  | 'supplier'
  | 'product'
  | 'binned'
  | 'price'
  | 'count'
  | 'cost_owner'
  | 'loss'
  | 'order'
  | 'cancelled'
  | 'already_ordered'
  | 'owner'
  | 'state'
  | 'gone'
  | 'table'
  | 'denied'
  | 'amount'
  | 'pay_way'
  | 'duplicate'

const clean = (value: unknown) => (typeof value === 'string' ? value.normalize('NFC').trim() : '')
const todayIso = (now: number) => new Date(now).toISOString().slice(0, 10)
const PAY_WAYS: readonly PayWay[] = ['cash', 'card', 'transfer', 'other']
const REQUEST_KEY = /^[A-Za-z0-9:_-]{6,100}$/
const TAX_FIELD = /\b(tax|vat|mst|ma so thue)\b/
const ADDRESS_FIELD = /\b(address|dia chi)\b/

/** Same rights as the server for buy-for-sale: `orders.add`, active non-agent staff, and (when configured) a `buyToSell` role or owner. */
export function mayBuyForSale(here: Pick<Box, 'one' | 'all'>, me: Person | undefined): boolean {
  if (!me || me.left || me.agent || me.access === 'guest') return false
  const allowed = here.one('house', 'house')?.settings?.rules?.buyToSell
  if (allowed && !isOwner(me) && !me.roles?.some((id) => allowed.includes(id))) return false
  const limits = limitsOf(here, me)
  return !limits.some((limit) => limit.withheld?.includes('orders.add') || !limit.roles.some((role) => role.parts.orders?.add))
}

/** Names of the roles allowed to sell from a supplier (always in addition to the owner). */
export function buyForSaleRoles(here: Pick<Box, 'one' | 'all'>): string[] {
  const allowed = here.one('house', 'house')?.settings?.rules?.buyToSell
  const roles = here.all('role')
  const matched = allowed
    ? roles.filter((role) => allowed.includes(role.id))
    : roles.filter((role) => role.parts.orders?.add)
  return matched.map((role) => role.name).filter(Boolean)
}

/** Whether the caller can create a customer invoice (`bills.add`) alongside a buy-for-sale order. */
export function mayMakeBill(here: Pick<Box, 'one' | 'all'>, me: Person | undefined): boolean {
  if (!me || me.left || me.agent || me.access === 'guest') return false
  if (isOwner(me)) return true
  const limits = limitsOf(here, me)
  return limits.every((limit) => !limit.withheld?.includes('bills.add') && limit.roles.some((role) => role.parts.bills?.sees !== 'none' && !!role.parts.bills?.add))
}

export interface BuyForSalePaymentInput { way: PayWay; amount: number }
export interface BuyForSalePayDraft { way: PayWay; amount: string }

export function parseBuyForSaleDrafts(rows: readonly BuyForSalePayDraft[], currency: string): { payments: BuyForSalePaymentInput[]; sum: number; bad: boolean; transferSum: number } {
  const payments: BuyForSalePaymentInput[] = []
  let sum = 0
  let transferSum = 0
  let bad = false
  for (const row of rows) {
    if (!row.amount.trim()) continue
    const cents = typedCents(row.amount, currency)
    if (cents === undefined || cents <= 0 || !Number.isSafeInteger(cents)) { bad = true; continue }
    payments.push({ way: row.way, amount: cents })
    sum += cents
    if (row.way === 'transfer') transferSum += cents
  }
  return { payments, sum, bad, transferSum }
}

export function formatPayDraftAmount(cents: number, currency: string): string {
  if (currency === 'VND' || currency === 'JPY' || currency === 'KRW') return String(Math.round(cents))
  return (cents / 100).toFixed(2)
}

export function transferQrPreview(here: Pick<Box, 'all'>, house: House, customer: string, amount: number, currency: string): { payload: string; holder: string } | null {
  if (currency !== 'VND' || amount <= 0) return null
  const payto = house.payto === 'cash' ? undefined : house.payto
  const scan = here.all('site').find((s) => s.kind === 'shop' && s.on && s.shop?.scan)?.shop?.scan
  const bankBin = vnBankBin(payto?.bank) ?? vnBankBin(scan?.bin)
  const account = (payto?.number ?? scan?.account ?? '').replace(/\D/g, '')
  if (!bankBin || !/^\d{1,19}$/.test(account)) return null
  const holder = payto?.holder?.trim() || scan?.name?.trim() || house.name
  const note = stripDiacritics(`MUA ${customer || 'DON'}`).replace(/[^A-Za-z0-9 ]+/g, ' ').trim().slice(0, 40)
  const payload = vietQrPayload({ bankBin, account, amount, purpose: note })
  return payload ? { payload, holder } : null
}

export function parseBuyForSalePayments(raw: unknown): { ok: true; payments: BuyForSalePaymentInput[] } | { ok: false; stop: BuyForSaleStop } {
  if (raw === undefined || raw === null) return { ok: true, payments: [] }
  if (!Array.isArray(raw) || raw.length > 3) return { ok: false, stop: 'amount' }
  const out: BuyForSalePaymentInput[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') return { ok: false, stop: 'amount' }
    const rec = item as { way?: unknown; amount?: unknown }
    if (typeof rec.way !== 'string' || !PAY_WAYS.includes(rec.way as PayWay)) return { ok: false, stop: 'pay_way' }
    if (typeof rec.amount !== 'number' || !Number.isSafeInteger(rec.amount) || rec.amount <= 0) return { ok: false, stop: 'amount' }
    out.push({ way: rec.way as PayWay, amount: rec.amount })
  }
  return { ok: true, payments: out }
}

const cleanRequestKey = (raw: unknown): string | undefined => {
  const s = clean(raw)
  return s && REQUEST_KEY.test(s) ? s : undefined
}

const rowFieldValue = (here: Here, rowId: string | undefined, match: (field: Field) => boolean): string | undefined => {
  if (!rowId) return undefined
  const row = here.one('row', rowId), table = row && here.one('table', row.table), field = table?.fields.find(match)
  const val = row && field ? row.values[field.id] : undefined
  return typeof val === 'string' && val.trim() ? val.trim() : typeof val === 'number' ? String(val) : undefined
}

function billSnapshot(here: Here, me: Person, order: Order, now: number, requestKey?: string): Bill {
  const reader = {
    one: here.one.bind(here),
    all: here.all.bind(here),
    ...(here.begins ? { begins: here.begins.bind(here) } : {}),
    me: me.id,
  } as Box
  const base = billFor(reader, order)
  const firm = order.row ? here.one('buyer', order.row)?.firm : undefined
  const phone = base.phone ?? order.to?.phone ?? order.placed?.phone ?? rowFieldValue(here, order.row, (f) => f.type === 'phone')
  const address = base.address ?? order.place ?? firm?.place ?? rowFieldValue(here, order.row, (f) => (f.type === 'text' || f.type === 'long') && ADDRESS_FIELD.test(fold(f.name)))
  const company = base.company ?? firm?.name
  const taxCode = base.taxCode ?? firm?.tax ?? rowFieldValue(here, order.row, (f) => (f.type === 'text' || f.type === 'number') && TAX_FIELD.test(fold(f.name)))
  const lines = base.lines.map((line, i) => {
    const ol = order.lines.find((each) => each.id === line.id) ?? order.lines[i]
    const row = ol?.stock ? here.one('row', ol.stock) : undefined
    const table = row ? here.one('table', row.table) : undefined
    const codeField = table?.sell?.code
    const skuVal = codeField && row ? row.values[codeField] : undefined
    const sku = line.sku ?? (typeof skuVal === 'string' && skuVal.trim() ? skuVal.trim() : undefined)
    return { ...line, ...(ol?.stock ? { stock: ol.stock } : {}), ...(sku ? { sku } : {}) }
  })
  return {
    ...base,
    lines,
    ...(phone ? { phone } : {}),
    ...(address ? { address } : {}),
    ...(company ? { company } : {}),
    ...(taxCode ? { taxCode } : {}),
    ...(requestKey ? { key: `${requestKey}:bill` } : {}),
    at: now,
  }
}

/** Find a previously committed buy-for-sale bill/payment set for an idempotency key. */
export function findBuyForSaleByKey(here: Here, requestKey: string | undefined): { order?: Order; bill?: Bill; payments: Payment[] } | undefined {
  if (!requestKey) return undefined
  const bill = here.all('bill').find((one) => one.key === `${requestKey}:bill`)
  const payments = here.all('payment').filter((one) => one.key?.startsWith(`${requestKey}:pay:`)).sort((a, b) => (a.key ?? '').localeCompare(b.key ?? ''))
  if (!bill && !payments.length) return undefined
  const orderId = bill?.order ?? payments[0]?.order
  return { ...(orderId ? { order: here.one('order', orderId) } : {}), ...(bill ? { bill } : {}), payments }
}

/** Plan customer bill + deposit/full payment writes for a buy-for-sale order, enforcing idempotency via requestKey. */
export function planSaleBillAndPayments(
  here: Here,
  me: Person,
  order: Order,
  opts: { makeBill?: boolean; payments?: readonly BuyForSalePaymentInput[]; requestKey?: string; orderIsNew?: boolean },
  now = Date.now(),
): { ok: true; bill?: Bill; payments: Payment[]; changes: Change[]; duplicate?: true } | { ok: false; stop: BuyForSaleStop } {
  const key = cleanRequestKey(opts.requestKey)
  if (opts.requestKey && !key) return { ok: false, stop: 'amount' }
  const payParsed = parseBuyForSalePayments(opts.payments)
  if (!payParsed.ok) return payParsed
  const want = payParsed.payments
  const makeBill = Boolean(opts.makeBill)
  if (!makeBill && !want.length) return { ok: true, payments: [], changes: [] }

  const prior = findBuyForSaleByKey(here, key)
  if (prior) {
    const sameOrder = !prior.order || prior.order.id === order.id
    const sameBill = Boolean(prior.bill) === makeBill || (!makeBill && !prior.bill)
    const samePays = prior.payments.length === want.length && prior.payments.every((p, i) => p.way === want[i]!.way && p.amount === want[i]!.amount)
    if (!sameOrder || !sameBill || !samePays) return { ok: false, stop: 'duplicate' }
    return { ok: true, ...(prior.bill ? { bill: prior.bill } : {}), payments: prior.payments, changes: [], duplicate: true }
  }

  const orderWorth = sumOf(order).all
  const existingPot = opts.orderIsNew ? undefined : potNow(here, order)
  const paidBefore = existingPot?.paid ?? 0
  const owes = existingPot ? existingPot.owes : orderWorth
  const paidTotal = want.reduce((s, p) => s + p.amount, 0)
  if (!Number.isSafeInteger(paidTotal) || paidTotal > owes) return { ok: false, stop: 'amount' }

  const existingBill = existingPot?.bills.find((one) => one.way === 'in' && one.state !== 'void')
  const settled = paidBefore + paidTotal >= orderWorth && (orderWorth > 0 || want.length > 0)
  const changes: Change[] = []
  let bill = existingBill
  if (makeBill && !existingBill) {
    const draft = billSnapshot(here, me, order, now, key)
    bill = { ...draft, state: settled ? 'paid' : 'sent', ...(settled ? { paid: todayIso(now) } : {}) }
    changes.push({ id: newId(), of: 'bill', item: bill.id, was: null, now: bill, by: me.id, at: now })
  } else if (existingBill && settled && existingBill.state !== 'paid') {
    const nextBill: Bill = { ...existingBill, state: 'paid', paid: todayIso(now) }
    bill = nextBill
    changes.push({ id: newId(), of: 'bill', item: existingBill.id, was: existingBill, now: nextBill, by: me.id, at: now })
  }

  const made: Payment[] = []
  let running = paidBefore
  for (const [i, item] of want.entries()) {
    running += item.amount
    const purpose: Payment['for'] = running >= orderWorth ? 'rest' : (order.state !== 'over' ? 'deposit' : 'part')
    const payment: Payment = {
      id: newId(),
      dir: 'in',
      way: item.way,
      for: purpose,
      amount: item.amount,
      currency: order.currency,
      order: order.id,
      ...(bill ? { bill: bill.id } : {}),
      ...(key ? { key: `${key}:pay:${i}` } : {}),
      by: me.id,
      at: now,
    }
    made.push(payment)
    changes.push({ id: newId(), of: 'payment', item: payment.id, was: null, now: payment, by: me.id, at: now })
  }
  return { ok: true, ...(bill ? { bill } : {}), payments: made, changes }
}

export interface PublicOffer {
  colour?: string
  row: string
  supplierRow: string
  supplierName: string
  code: string
  left?: number
  /** They have it in one of its colours: ask whether it is this one. */
  ask?: true
  /** Only populated for owners; never leaked to non-owners. */
  costCents?: number
}

/** Supplier offers visible for buy-for-sale: hides supplier names for hidden-supplier roles and strips buying cost unless allowed to see supplier prices. */
export function visibleSupplierOffers(here: Here, me: Person, rowFilter?: string, now = Date.now()): PublicOffer[] {
  const limits = limitsOf(here, me)
  const hideNames = !isOwner(me) && hiddenSupplier(limits)
  const showCost = isOwner(me) || (!hideNames && !noSupplierPrices(here, limits))
  const offers = offersToPick(here, now)
  const out: PublicOffer[] = []
  for (const [row, list] of offers) {
    if (rowFilter && row !== rowFilter) continue
    for (const one of list) {
      out.push({
        row,
        supplierRow: hideNames ? '' : one.seller,
        supplierName: hideNames ? '' : one.who,
        code: one.code,
        ...(one.colour ? { colour: one.colour } : {}),
        ...(one.left !== undefined ? { left: one.left } : {}),
        ...(one.ask ? { ask: one.ask } : {}),
        ...(showCost && one.cents !== undefined ? { costCents: one.cents } : {}),
      })
    }
  }
  return out
}

export interface BuyForSaleLineInput {
  /** Existing catalogue row ID (omit when proposing a brand-new product on the spot). */
  stock?: string
  /** Propose a brand-new product inline if not yet in catalogue. */
  newProduct?: { name: string; code?: string; supplierCode?: string }
  /** Chosen supplier row ID for this line. */
  supplierRow: string
  supplierCode?: string
  supplierName?: string
  count: number
  /** Agreed selling price per unit in whole minor units. */
  sellPrice: number
  /** Optional supplier buying cost per unit (owner-only). */
  costPrice?: number
  tax?: string
  note?: string
}

export interface BuyForSaleInput {
  /** Attach linked purchases to an existing order/pre-order, OR omit to create a new sale + purchases together. */
  orderId?: string
  newOrderId?: string
  who?: string
  row?: string
  currency?: string
  channel?: string
  subSource?: string
  seller?: string
  note?: string
  makeBill?: boolean
  payments?: BuyForSalePaymentInput[]
  requestKey?: string
  lines: BuyForSaleLineInput[]
}

function knownUnitCost(here: Here, row: Row | undefined, offer: TheirOffer | undefined): number | undefined {
  if (offer?.cents !== undefined) return offer.cents
  if (!row) return undefined
  const unit = unitCostOf(here, row)
  return unit.known ? unit.total : undefined
}

type Asked = Pick<BuyForSaleLineInput, 'stock' | 'supplierRow' | 'supplierCode' | 'sellPrice'>
/** Is it sold for less than it costs? Asked of all there is, also for somebody who may not see a cost: they hear yes or no, never the number. */
export function underCost(here: Here, line: Asked, now = Date.now()): boolean {
  const row = here.one('row', clean(line.stock)), all = (offersToPick(here, now).get(clean(line.stock)) ?? []).filter((one) => one.seller === clean(line.supplierRow) && (!line.supplierCode || one.code === line.supplierCode))
  const cost = knownUnitCost(here, row, all[0])
  return cost !== undefined && line.sellPrice < cost
}

/**
 * Seller-driven buy-for-sale: validates every line's supplier pick, agreed customer price, below-cost block for non-owners,
 * optional on-the-spot new-product proposals, and generates the customer order + one linked draft purchase per supplier.
 */
export function planBuyForSale(
  here: Here,
  me: Person,
  input: BuyForSaleInput,
  now = Date.now(),
  selected?: readonly (TheirOffer | undefined)[],
  loses: (line: Asked) => boolean = (line) => underCost(here, line, now),
): {
  ok: true
  order: Order
  buys: Buy[]
  proposals: ProductProposal[]
  bill?: Bill
  payments: Payment[]
  duplicate?: true
  changes: Change[]
} | { ok: false; stop: BuyForSaleStop } {
  if (!selected && !mayBuyForSale(here, me)) return { ok: false, stop: 'denied' }
  const owner = isOwner(me)
  const requestKey = cleanRequestKey(input.requestKey)
  if (input.requestKey && !requestKey) return { ok: false, stop: 'amount' }
  const payParsed = parseBuyForSalePayments(input.payments)
  if (!payParsed.ok) return payParsed

  // Idempotent double-tap replay: return the previously created order/bill/payments with zero new writes.
  if (!selected && requestKey) {
    const prior = findBuyForSaleByKey(here, requestKey)
    if (prior?.order) {
      const sameBill = !input.makeBill || Boolean(prior.bill)
      const samePays = prior.payments.length === payParsed.payments.length && prior.payments.every((p, i) => p.way === payParsed.payments[i]!.way && p.amount === payParsed.payments[i]!.amount)
      if (!sameBill || !samePays) return { ok: false, stop: 'duplicate' }
      return { ok: true, order: prior.order, buys: [], proposals: [], ...(prior.bill ? { bill: prior.bill } : {}), payments: prior.payments, duplicate: true, changes: [] }
    }
    const existingById = input.newOrderId ? here.one('order', clean(input.newOrderId)) : undefined
    if (existingById && existingById.by === me.id && !input.orderId && !input.makeBill && !payParsed.payments.length) {
      return { ok: true, order: existingById, buys: [], proposals: [], payments: [], duplicate: true, changes: [] }
    }
  }

  if (!Array.isArray(input.lines) || !input.lines.length) return { ok: false, stop: 'lines' }
  if (!owner && input.lines.some((line) => line.costPrice !== undefined)) return { ok: false, stop: 'cost_owner' }

  const existingOrder = input.orderId ? here.one('order', clean(input.orderId)) : undefined
  if (input.orderId && !existingOrder) return { ok: false, stop: 'order' }
  if (existingOrder?.state === 'cancelled') return { ok: false, stop: 'cancelled' }

  const who = existingOrder ? existingOrder.who : clean(input.who)
  if (!who) return { ok: false, stop: 'customer' }
  const customerRow = existingOrder ? existingOrder.row : clean(input.row) || undefined
  // Whoever is picked is one of the customers: not a product, not a supplier, and not somebody who was taken out.
  if (!existingOrder && customerRow) {
    const picked = here.one('row', customerRow)
    if (!picked || picked.bin || !peopleTables(here).some((one) => one.id === picked.table)) return { ok: false, stop: 'customer' }
  }
  const currency = existingOrder?.currency ?? (clean(input.currency) || here.one('house', 'house')?.currency || 'USD')
  const orderId = existingOrder?.id ?? (clean(input.newOrderId) || newId())

  const offers = selected ? undefined : offersToPick(here, now)
  const existingBuys = selected
    ? (existingOrder?.supplierBuys ?? []).flatMap(id => { const buy = here.one('buy', id); return buy && buy.state !== 'off' ? [buy] : [] })
    : here.all('buy').filter((one) => one.order === orderId && one.state !== 'off')

  const orderLines: OrderLine[] = []
  const bySupplier = new Map<string, { supplierRow: string; supplierName: string; lines: BuyLine[] }>()
  const proposals: ProductProposal[] = []

  for (const [index, raw] of input.lines.entries()) {
    const picked = selected?.[index]
    const supplierRow = clean(raw.supplierRow)
    if (!supplierRow) return { ok: false, stop: 'supplier' }
    if (!Number.isFinite(raw.count) || raw.count <= 0) return { ok: false, stop: 'count' }
    if (!Number.isInteger(raw.sellPrice) || raw.sellPrice < 0) return { ok: false, stop: 'price' }
    if (raw.costPrice !== undefined && (!Number.isInteger(raw.costPrice) || raw.costPrice < 0)) return { ok: false, stop: 'price' }

    const supplierRec = here.one('row', supplierRow)
    const supplierName = clean(raw.supplierName) || (supplierRec ? rowName(here as Box, supplierRow) : '') || supplierRow
    const stockId = clean(raw.stock)

    if (stockId) {
      const product = here.one('row', stockId)
      if (!product) return { ok: false, stop: 'product' }
      if (product.bin) return { ok: false, stop: 'binned' }

      // Prevent duplicate manual purchase for the same SKU on the same order.
      if (existingOrder && existingBuys.some((b) => b.lines.some((l) => l.stock === stockId))) {
        return { ok: false, stop: 'already_ordered' }
      }

      const matches = (offers?.get(stockId) ?? []).filter(o => o.seller === supplierRow && (!raw.supplierCode || o.code === raw.supplierCode))
      if (!selected && (matches.length > 1 || (raw.supplierCode && !matches.length))) return { ok: false, stop: 'supplier' }
      const offer = picked ?? matches[0]
      const cost = raw.costPrice ?? knownUnitCost(here, product, offer)
      if (!selected && !owner && loses(raw)) return { ok: false, stop: 'loss' }

      const words = rowName(here as Box, stockId) || stockId
      orderLines.push({
        id: newId(),
        stock: stockId,
        ...(offer?.colour ? { colour: offer.colour } : {}),
        words,
        count: raw.count,
        price: raw.sellPrice,
        tax: clean(raw.tax) || '0',
        ...(clean(raw.note) ? { note: clean(raw.note) } : {}),
      })
      const buyPrice = picked?.cents ?? (owner ? (raw.costPrice ?? offer?.cents) : undefined)
      const group = bySupplier.get(supplierRow) ?? { supplierRow, supplierName, lines: [] }
      group.lines.push({
        id: newId(),
        stock: stockId,
        ...(offer?.colour ? { colour: offer.colour } : {}),
        words,
        count: raw.count,
        ...(offer ? { supplierCode: offer.code } : {}),
        ...(buyPrice !== undefined ? { price: buyPrice } : {}),
      })
      bySupplier.set(supplierRow, group)
    } else if (raw.newProduct) {
      const name = clean(raw.newProduct.name)
      if (!name || name.length > 160) return { ok: false, stop: 'product' }
      if (!owner && raw.costPrice !== undefined) return { ok: false, stop: 'cost_owner' }
      const propId = newId()
      const proposal: ProductProposal = {
        id: propId,
        name,
        ...(clean(raw.newProduct.code) ? { code: clean(raw.newProduct.code) } : {}),
        supplierRow,
        supplierName,
        ...(clean(raw.newProduct.supplierCode) ? { supplierCode: clean(raw.newProduct.supplierCode) } : {}),
        sellPrice: raw.sellPrice,
        currency,
        order: orderId,
        state: 'pending',
        by: me.id,
        at: now,
      }
      proposals.push(proposal)
      orderLines.push({
        id: propId,
        words: name,
        ...(picked?.colour ? { colour: picked.colour } : {}),
        count: raw.count,
        price: raw.sellPrice,
        tax: clean(raw.tax) || '0',
        ...(clean(raw.note) ? { note: clean(raw.note) } : {}),
      })
      const group = bySupplier.get(supplierRow) ?? { supplierRow, supplierName, lines: [] }
      group.lines.push({
        id: newId(),
        stock: `proposal:${propId}`,
        words: name,
        ...(picked?.colour ? { colour: picked.colour } : {}),
        count: raw.count,
        ...(picked ? { price: picked.cents, supplierCode: picked.code } : owner && raw.costPrice !== undefined ? { price: raw.costPrice } : {}),
      })
      bySupplier.set(supplierRow, group)
    } else {
      return { ok: false, stop: 'product' }
    }
  }

  const changes: Change[] = []
  let order: Order
  if (existingOrder) {
    order = existingOrder
  } else {
    const series = selected && here.numbers?.('order')
    order = {
      id: orderId,
      number: series ? String(Math.max(1000, series.highest('') ?? 0) + 1) : nextOrderNumber(here.all('order')),
      who,
      ...(customerRow ? { row: customerRow } : {}),
      lines: orderLines,
      currency,
      state: 'confirmed',
      steps: [{ id: newId(), to: 'confirmed', by: me.id, at: now }],
      ...(clean(input.channel) ? { channel: clean(input.channel) } : {}),
      ...(clean(input.subSource) ? { subSource: clean(input.subSource) } : {}),
      seller: clean(input.seller) || me.id,
      ...(clean(input.note) ? { note: clean(input.note) } : {}),
      ...(!selected ? { sellAhead: true } : {}),
      by: me.id,
      at: now,
    }
    changes.push({ id: newId(), of: 'order', item: order.id, was: null, now: order, by: me.id, at: now })
  }

  for (const proposal of proposals) {
    changes.push({ id: newId(), of: 'productProposal', item: proposal.id, was: null, now: proposal, by: me.id, at: now })
  }

  const buys: Buy[] = []
  const allBuys = selected ? [] : here.all('buy')
  const day = todayIso(now)
  const supplierCount = bySupplier.size
  for (const group of bySupplier.values()) {
    const number = selected ? 'P-' + order.number + '-' + ((order.supplierBuys?.length ?? 0) + buys.length + 1) : nextBuyNumber([...allBuys, ...buys])
    const buy: Buy = {
      id: newId(),
      number,
      from: group.supplierRow,
      who: group.supplierName,
      state: 'draft',
      day,
      currency,
      lines: group.lines,
      order: order.id,
      ...(selected ? { placed: { by: me.id, at: now } } : { sells: { by: 'list' as const, of: supplierCount } }),
      steps: [{ to: 'draft', by: me.id, at: now }],
      by: me.id,
      at: now,
    }
    buys.push(buy)
    changes.push({ id: newId(), of: 'buy', item: buy.id, was: null, now: buy, by: me.id, at: now })
  }

  const billPay = selected
    ? { ok: true as const, payments: [] as Payment[], changes: [] as Change[] }
    : planSaleBillAndPayments(here, me, order, { makeBill: input.makeBill, payments: payParsed.payments, requestKey, orderIsNew: !existingOrder }, now)
  if (!billPay.ok) return billPay
  if ('duplicate' in billPay && billPay.duplicate) {
    return { ok: true, order, buys: [], proposals: [], ...(billPay.bill ? { bill: billPay.bill } : {}), payments: billPay.payments, duplicate: true, changes: [] }
  }
  return {
    ok: true,
    order,
    buys,
    proposals,
    ...('bill' in billPay && billPay.bill ? { bill: billPay.bill } : {}),
    payments: billPay.payments,
    changes: [...changes, ...billPay.changes],
  }
}

function findGoodsTable(here: Here): Table | undefined {
  return here.all('table').find((t) => Boolean(t.sell)) ?? here.all('table')[0]
}

/** Owner approves or refuses an on-the-spot new product proposal; approval creates the catalogue Row atomically. */
export function planDecideProductProposal(
  here: Here,
  me: Person,
  input: { id: string; approved: boolean; note?: string; table?: string },
  now = Date.now(),
): { ok: true; proposal: ProductProposal; changes: Change[] } | { ok: false; stop: BuyForSaleStop } {
  if (!isDeputyOrOwner(here, me)) return { ok: false, stop: 'owner' }
  const was = here.one('productProposal', clean(input.id))
  if (!was) return { ok: false, stop: 'gone' }
  if (!isOwner(me) && samePerson(here.one('person', was.by), me)) return { ok: false, stop: 'owner' }
  if (was.state !== 'pending') return { ok: false, stop: 'state' }
  const note = clean(input.note).slice(0, 500) || undefined

  if (!input.approved) {
    const next: ProductProposal = { ...was, state: 'refused', decidedBy: me.id, decidedAt: now, ...(note ? { note } : {}) }
    return {
      ok: true,
      proposal: next,
      changes: [{ id: newId(), of: 'productProposal', item: was.id, was, now: next, by: me.id, at: now }],
    }
  }

  // A different proposal or a manual pairing may have won while this one waited.
  const pair = was.supplierCode ? here.one('pair', pairId(was.supplierRow, was.supplierCode))
    ?? here.all('pair').find(one => one.seller === was.supplierRow && one.code === was.supplierCode) : undefined
  const held = standsAt(pair).held, rowId = held?.row ?? newId()
  const changes: Change[] = []
  if (held) {
    const product = here.one('row', rowId)
    if (!product || product.bin) return { ok: false, stop: 'product' }
  } else {
    const table = input.table ? here.one('table', clean(input.table)) : findGoodsTable(here)
    if (!table) return { ok: false, stop: 'table' }
    const nameField = table.fields.find((f) => f.type === 'text')?.id ?? table.fields[0]?.id ?? 'name'
    const values: Record<string, unknown> = { [nameField]: was.name }
    if (table.sell?.price) values[table.sell.price] = was.sellPrice
    if (table.sell?.code && was.code) values[table.sell.code] = was.code

    const maxOrder = here.all('row').filter((r) => r.table === table.id).reduce((n, r) => Math.max(n, r.order), 0)
    const row: Row = { id: rowId, table: table.id, order: maxOrder + 1, values, by: me.id, at: now, made: now }
    changes.push({ id: newId(), of: 'row', item: rowId, was: null, now: row, by: me.id, at: now })
    if (was.supplierCode) {
      const step = { id: newId(), to: 'held' as const, row: rowId, by: me.id, at: now, how: 'hand' as const }
      const next: Pair = pair ? { ...pair, steps: [...pair.steps, step] } :
        { id: pairId(was.supplierRow, was.supplierCode), seller: was.supplierRow, code: was.supplierCode, steps: [step], by: me.id, at: now }
      changes.push({ id: newId(), of: 'pair', item: next.id, was: pair ?? null, now: next, by: me.id, at: now })
    }
  }
  const next: ProductProposal = {
    ...was,
    state: 'approved',
    createdRow: rowId,
    decidedBy: me.id,
    decidedAt: now,
    ...(note ? { note } : {}),
  }
  return {
    ok: true,
    proposal: next,
    changes: [
      ...changes,
      { id: newId(), of: 'productProposal', item: was.id, was, now: next, by: me.id, at: now },
      ...leadTo(here, me, was, rowId, now),
    ],
  }
}

/** The sale and the purchases still under way are for the product itself from now on, so what comes in lands on its stock. */
function leadTo(here: Here, me: Person, asked: ProductProposal, row: string, now: number): Change[] {
  const out: Change[] = [], order = asked.order ? here.one('order', asked.order) : undefined
  // New proposals use the proposal id on the sale line. Only older records need a name match.
  const exact = order?.lines.findIndex(line => line.id === asked.id && !line.stock) ?? -1
  const at = order?.state === 'cancelled' ? -1 : exact >= 0 ? exact :
    order?.lines.findIndex(line => !line.stock && line.words === asked.name && line.price === asked.sellPrice) ?? -1
  if (order && at >= 0) out.push({ id: newId(), of: 'order', item: order.id, was: order, now: { ...order, lines: order.lines.map((line, n) => (n === at ? { ...line, stock: row } : line)) }, by: me.id, at: now })
  for (const buy of here.all('buy')) {
    if (buy.state === 'in' || buy.state === 'off' || !buy.lines.some((line) => line.stock === `proposal:${asked.id}`)) continue
    out.push({ id: newId(), of: 'buy', item: buy.id, was: buy, now: { ...buy, lines: buy.lines.map((line) => (line.stock === `proposal:${asked.id}` ? { ...line, stock: row } : line)) }, by: me.id, at: now })
  }
  return out
}

export function wrongProductProposal(
  here: Here,
  me: Person,
  was: ProductProposal | null,
  now: ProductProposal | null,
): 'fixed' | 'name' | 'owner' | undefined {
  if (!now) return 'fixed'
  if (!was) {
    if (now.by !== me.id) return 'name'
    if (now.state !== 'pending' || !clean(now.name) || !clean(now.supplierRow) || !Number.isInteger(now.sellPrice) || now.sellPrice < 0) return 'fixed'
    if (now.decidedBy || now.decidedAt || now.createdRow) return 'fixed'
    return undefined
  }
  if (
    was.by !== now.by ||
    was.at !== now.at ||
    was.name !== now.name ||
    was.supplierRow !== now.supplierRow ||
    was.sellPrice !== now.sellPrice ||
    was.currency !== now.currency ||
    was.order !== now.order
  ) {
    return 'fixed'
  }
  if (was.state === 'pending' && (now.state === 'approved' || now.state === 'refused')) {
    if (!isDeputyOrOwner(here, me)) return 'owner'
    if (!isOwner(me) && samePerson(here.one('person', was.by), me)) return 'owner'
    if (now.decidedBy !== me.id || typeof now.decidedAt !== 'number') return 'name'
    return undefined
  }
  return 'fixed'
}
