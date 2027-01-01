// origin: local:packages/ui/ours/* (cash-up, tax-doc-series, age-check, stock-in, stock-count, category-picker, loyverse-sync, bank-qr, product-grid, pos-cart, payment-picker, expiry-fefo, low-stock-list, supplier-picker) + siso build (loyalty & cod-gate).
// Every pure business rule of the shop lane: integer minor units, country-neutral, zero fetch/storage/DOM side effects.
import { decimalToRational, divHalfUp } from '../docs/money-math.ts'
import { addTax, lineMinor, roundHalfUp, splitTax, sumMinor } from './money.ts'
import { vnBankBin } from './vn-banks.ts'

export type ISODate = string
export type ISODateTime = string

/** Fold accents and Vietnamese đ for case/accent-insensitive search. */
export function foldText(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
}

export function isDay(s: string | undefined): s is ISODate {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(Date.UTC(y!, m! - 1, d!))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m! - 1 && dt.getUTCDate() === d
}

export function localDay(d: Date = new Date()): ISODate {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function localTime(utc: string, tz = '+07:00'): string {
  const m = /^([+-])(\d{2}):(\d{2})$/.exec(tz)
  if (!m) throw new RangeError(`time zone offset must look like +07:00, got ${tz}`)
  const minutes = (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]))
  return new Date(Date.parse(utc) + minutes * 60_000).toISOString().slice(0, 19) + tz
}

// ---- 1. Cart & payment (pos-cart, payment-picker) --------------------------------------------------------------------

export interface ShopCartLine {
  id: string
  sku?: string
  name: string
  unit: string
  qty: number
  /** Minor units per unit. */
  price: number
  /** Minor units off the whole line. */
  discount?: number
}

export type NewCartLine = Omit<ShopCartLine, 'qty'> & { qty?: number }

export interface CartTotalsOpts {
  discount?: number
  delivery?: number
  /** Host-supplied tax rate in percent (0 or absent = no tax line). */
  taxRatePct?: number
  /** True when shelf prices include tax (default); false when added on top. */
  pricesIncludeTax?: boolean
}

export interface CartTotals {
  subtotal: number
  discount: number
  delivery: number
  net: number
  tax: number
  total: number
  count: number
}

export function cartLineTotal(line: ShopCartLine): number {
  return lineMinor(line.qty, line.price, line.discount ?? 0)
}

export function addCartLine(lines: readonly ShopCartLine[], line: NewCartLine): ShopCartLine[] {
  const qty = line.qty ?? 1
  if (!Number.isFinite(qty) || qty <= 0) return [...lines]
  if (!lines.some((l) => l.id === line.id)) return [...lines, { ...line, qty }]
  return lines.map((l) => (l.id === line.id ? { ...l, qty: Math.round((l.qty + qty) * 1000) / 1000 } : l))
}

export function setCartQty(lines: readonly ShopCartLine[], id: string, qty: number, min = 1): ShopCartLine[] {
  if (!Number.isFinite(qty) || qty < min) return [...lines]
  return lines.map((l) => (l.id === id ? { ...l, qty } : l))
}

export function removeCartLine(lines: readonly ShopCartLine[], id: string): ShopCartLine[] {
  return lines.filter((l) => l.id !== id)
}

export function cartTotals(lines: readonly ShopCartLine[], opts: CartTotalsOpts = {}): CartTotals {
  const rate = opts.taxRatePct ?? 0
  const includes = opts.pricesIncludeTax ?? true
  const subtotal = sumMinor(lines.map(cartLineTotal))
  const discount = Math.min(Math.max(roundHalfUp(opts.discount ?? 0), 0), subtotal)
  const delivery = Math.max(roundHalfUp(opts.delivery ?? 0), 0)
  const base = sumMinor([subtotal, -discount, delivery])
  let net = base
  let tax = 0
  let total = base
  if (rate > 0) {
    if (includes) {
      const sp = splitTax(base, rate)
      net = sp.net; tax = sp.tax
    } else {
      const ad = addTax(base, rate)
      net = ad.net; tax = ad.tax; total = ad.total
    }
  }
  const count = lines.reduce((s, l) => s + (Number.isFinite(l.qty) ? l.qty : 0), 0)
  return { subtotal, discount, delivery, net, tax, total, count }
}

export type PayMethod = 'cash' | 'card' | 'transfer' | 'account'

export function changeDue(tenderedMinor: number, dueMinor: number): number {
  return roundHalfUp(tenderedMinor) - roundHalfUp(dueMinor)
}

export function quickTenders(dueMinor: number, notes: readonly number[], limit = 4): number[] {
  const due = roundHalfUp(dueMinor)
  if (due <= 0 || limit <= 0) return []
  const asc = [...new Set(notes)].filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b)
  if (!asc.length) return []
  const single = asc.filter((n) => n >= due)
  if (single.length) return single.slice(0, limit)
  const top = asc[asc.length - 1]!
  const first = Math.ceil(due / top)
  return Array.from({ length: limit }, (_, i) => (first + i) * top)
}

export interface SplitPart { method: PayMethod; amount: number; reference?: string }
export function splitRemaining(dueMinor: number, parts: readonly SplitPart[]): number {
  return roundHalfUp(dueMinor) - sumMinor(parts.map((p) => p.amount))
}

// ---- 2. Product grid & exclusion reasons (product-grid) --------------------------------------------------------------

export type StockBand = 'plenty' | 'low'
export type HiddenWhy = 'hidden' | 'sold_out'

export interface GridProduct {
  id: string
  name: string
  sku?: string
  barcode?: string
  category?: string
  /** Selling price in minor units. */
  price: number
  /** Cost in minor units, or null if unknown / masked. */
  cost?: number | null
  unit: string
  onHand: number
  image?: string
  hidden?: boolean
}

export interface GridCatalogueItem extends GridProduct { band: StockBand }
export interface GridCatalogueHidden { id: string; name: string; sku?: string; why: HiddenWhy[] }

export function gridBandOf(onHand: number, lowAt: number): StockBand {
  return onHand < lowAt ? 'low' : 'plenty'
}

/** Tracks every applicable exclusion reason simultaneously (e.g. both 'hidden' and 'sold_out'). */
export function hiddenWhy(p: Pick<GridProduct, 'hidden' | 'onHand'>): HiddenWhy[] {
  const why: HiddenWhy[] = []
  if (p.hidden) why.push('hidden')
  if (p.onHand <= 0) why.push('sold_out')
  return why
}

export function buildCatalogue<T extends GridProduct>(products: readonly T[], opts: { lowAt: number }): {
  items: (T & { band: StockBand })[]
  hidden: GridCatalogueHidden[]
} {
  const items: (T & { band: StockBand })[] = []
  const hidden: GridCatalogueHidden[] = []
  for (const p of products) {
    const why = hiddenWhy(p)
    if (why.length) { hidden.push({ id: p.id, name: p.name, sku: p.sku, why }); continue }
    items.push({ ...p, band: gridBandOf(p.onHand, opts.lowAt) })
  }
  const byName = (a: { name: string; id: string }, b: { name: string; id: string }) =>
    a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id)
  items.sort(byName)
  hidden.sort(byName)
  return { items, hidden }
}

export function filterCatalogue<T extends GridProduct>(items: readonly T[], opts: { category?: string; query?: string }): T[] {
  const cat = opts.category ?? ''
  const q = foldText((opts.query ?? '').trim())
  return items.filter((p) => {
    if (cat && p.category !== cat) return false
    if (!q) return true
    return foldText([p.name, p.sku ?? '', p.barcode ?? '', p.category ?? ''].join(' ')).includes(q)
  })
}

export function categoriesOf(items: readonly GridProduct[]): string[] {
  return [...new Set(items.map((i) => i.category ?? '').filter(Boolean))].sort((a, b) => a.localeCompare(b))
}

// ---- 3. Cash-up & frozen Z-report (cash-up, z-report) ----------------------------------------------------------------

export const CASH_TENDER = 'cash'
export const DEFAULT_TENDERS: readonly string[] = ['cash', 'transfer', 'qr', 'card']

export interface LedgerSale { id: string; at: ISODateTime; total: number; tender: string; voided?: boolean; imported?: boolean }
export interface LedgerRefund { id: string; at: ISODateTime; amount: number; tender: string }
export interface LedgerRefusal { at: ISODateTime }
export interface TenderLine { count: number; amount: number }

export interface ZTotals {
  sales: number
  gross: number
  byTender: Record<string, TenderLine>
  voids: number
  voidAmount: number
  refunds: number
  refundAmount: number
  refundByTender: Record<string, number>
  lateVoids: number
  lateVoidAmount: number
  lateVoidByTender: Record<string, number>
  refused: number
  imported: number
  net: number
}

export interface CloseRecord {
  id: string
  z: number
  day: ISODate
  from?: ISODateTime
  at: ISODateTime
  staffId: string
  approvedBy: string
  floatAmount: number
  expectedCash: number
  countedCash: number
  diff: number
  reason?: string
  note?: string
  notes?: Record<string, number>
  totals: ZTotals
  saleIds: string[]
  lateVoidIds: string[]
}

export interface CashLedger {
  sales: readonly LedgerSale[]
  refunds?: readonly LedgerRefund[]
  refusals?: readonly LedgerRefusal[]
  closes?: readonly CloseRecord[]
}

export interface CashReasonRule { id: string; noteRequired?: boolean }
export interface CashUpConfig {
  tenders: readonly string[]
  denominations: readonly number[]
  /** Minor units: difference up to this (either way) needs no reason. */
  tolerance: number
  tzOffset: string
  reasons: readonly CashReasonRule[]
}

export const DEFAULT_CASH_REASONS: readonly CashReasonRule[] = [
  { id: 'miscount' },
  { id: 'wrong_change' },
  { id: 'float_wrong' },
  { id: 'unrecorded_refund' },
  { id: 'unrecorded_sale' },
  { id: 'theft_suspected', noteRequired: true },
  { id: 'other', noteRequired: true },
]

export type CloseProblem = 'counted_invalid' | 'float_invalid' | 'reason_required' | 'note_required' | 'cannot_approve' | 'not_after_last_close'
export const zLabel = (z: number): string => `Z ${String(z).padStart(4, '0')}`

export interface OpenDay {
  at: ISODateTime
  z: number
  day: ISODate
  from?: ISODateTime
  totals: ZTotals
  cashIn: number
  saleIds: string[]
  lateVoidIds: string[]
}

export function closesOf(closes: readonly CloseRecord[]): CloseRecord[] {
  return [...closes].sort((a, b) => a.z - b.z)
}

export function openDay(ledger: CashLedger, at: ISODateTime, cfg: CashUpConfig): OpenDay {
  const prior = closesOf(ledger.closes ?? [])
  const last = prior[prior.length - 1]
  const day = at.slice(0, 10)
  const end = Date.parse(at)
  const start = last ? Date.parse(last.at) : Date.parse(`${day}T00:00:00${cfg.tzOffset}`)
  const inWin = (t: string) => {
    const x = Date.parse(t)
    return (last ? x > start : x >= start) && x <= end
  }

  const mine = ledger.sales.filter((s) => inWin(s.at))
  const imported = mine.filter((s) => s.imported && !s.voided).length
  const own = mine.filter((s) => !s.imported)
  const kept = own.filter((s) => !s.voided)
  const voided = own.filter((s) => s.voided)

  const byTender: Record<string, TenderLine> = Object.fromEntries(cfg.tenders.map((t) => [t, { count: 0, amount: 0 }]))
  for (const s of kept) {
    const line = (byTender[s.tender] ??= { count: 0, amount: 0 })
    line.count += 1
    line.amount += roundHalfUp(s.total)
  }

  const counted = new Set(prior.flatMap((c) => c.saleIds))
  const settled = new Set(prior.flatMap((c) => c.lateVoidIds))
  const late = ledger.sales.filter((s) => s.voided && counted.has(s.id) && !settled.has(s.id))
  const lateVoidByTender: Record<string, number> = Object.fromEntries(cfg.tenders.map((t) => [t, 0]))
  for (const s of late) lateVoidByTender[s.tender] = (lateVoidByTender[s.tender] ?? 0) + roundHalfUp(s.total)

  const refunds = (ledger.refunds ?? []).filter((r) => inWin(r.at))
  const refundByTender: Record<string, number> = Object.fromEntries(cfg.tenders.map((t) => [t, 0]))
  for (const r of refunds) refundByTender[r.tender] = (refundByTender[r.tender] ?? 0) + roundHalfUp(r.amount)

  const gross = sumMinor(kept.map((s) => s.total))
  const refundAmount = sumMinor(refunds.map((r) => r.amount))
  const lateVoidAmount = sumMinor(late.map((s) => s.total))

  return {
    at,
    z: (last?.z ?? 0) + 1,
    day,
    ...(last ? { from: last.at } : {}),
    totals: {
      sales: kept.length,
      gross,
      byTender,
      voids: voided.length,
      voidAmount: sumMinor(voided.map((s) => s.total)),
      refunds: refunds.length,
      refundAmount,
      refundByTender,
      lateVoids: late.length,
      lateVoidAmount,
      lateVoidByTender,
      refused: (ledger.refusals ?? []).filter((r) => inWin(r.at)).length,
      imported,
      net: gross - refundAmount - lateVoidAmount,
    },
    cashIn: (byTender[CASH_TENDER]?.amount ?? 0) - (refundByTender[CASH_TENDER] ?? 0) - (lateVoidByTender[CASH_TENDER] ?? 0),
    saleIds: kept.map((s) => s.id),
    lateVoidIds: late.map((s) => s.id),
  }
}

export function countNotesTotal(notes: Record<string, number>, denominations: readonly number[]): number {
  return denominations.reduce((sum, v) => {
    const n = notes[String(v)]
    return sum + (Number.isFinite(n) && n! > 0 ? Math.floor(n!) * roundHalfUp(v) : 0)
  }, 0)
}

export const needsCashReason = (diff: number, tolerance: number): boolean => Math.abs(roundHalfUp(diff)) > roundHalfUp(tolerance)

export interface CloseCheckInput {
  at: ISODateTime
  floatAmount: number
  countedCash: number
  reason?: string
  note?: string
  notes?: Record<string, number>
  canApprove: boolean
}

export interface CloseDayInput extends CloseCheckInput { id: string; staffId: string; approvedBy: string }

export function checkClose(open: OpenDay, input: CloseCheckInput, cfg: CashUpConfig): CloseProblem[] {
  const out: CloseProblem[] = []
  if (!Number.isFinite(input.countedCash) || input.countedCash < 0) out.push('counted_invalid')
  if (!Number.isFinite(input.floatAmount) || input.floatAmount < 0) out.push('float_invalid')
  if (open.from && !(Date.parse(input.at) > Date.parse(open.from))) out.push('not_after_last_close')
  if (!input.canApprove) out.push('cannot_approve')
  if (!out.includes('counted_invalid') && !out.includes('float_invalid')) {
    const diff = roundHalfUp(input.countedCash) - (roundHalfUp(input.floatAmount) + open.cashIn)
    if (needsCashReason(diff, cfg.tolerance) && !input.reason) out.push('reason_required')
  }
  const rule = input.reason ? cfg.reasons.find((r) => r.id === input.reason) : undefined
  if (rule?.noteRequired && !input.note?.trim()) out.push('note_required')
  return out
}

/** Freeze a day's totals as an immutable Z record; prior closes are never mutated. */
export function closeDay(ledger: CashLedger, input: CloseDayInput, cfg: CashUpConfig):
  { closes: CloseRecord[]; close: CloseRecord } | { problems: CloseProblem[] } {
  const open = openDay(ledger, input.at, cfg)
  const problems = checkClose(open, input, cfg)
  if (problems.length) return { problems }
  const floatAmount = roundHalfUp(input.floatAmount)
  const countedCash = roundHalfUp(input.countedCash)
  const expectedCash = floatAmount + open.cashIn
  const diff = countedCash - expectedCash
  const note = input.note?.trim()
  const close: CloseRecord = {
    id: input.id,
    z: open.z,
    day: open.day,
    ...(open.from ? { from: open.from } : {}),
    at: input.at,
    staffId: input.staffId,
    approvedBy: input.approvedBy,
    floatAmount,
    expectedCash,
    countedCash,
    diff,
    ...(diff !== 0 && input.reason ? { reason: input.reason } : {}),
    ...(note ? { note } : {}),
    ...(input.notes && Object.keys(input.notes).length ? { notes: { ...input.notes } } : {}),
    totals: open.totals,
    saleIds: [...open.saleIds],
    lateVoidIds: [...open.lateVoidIds],
  }
  return { closes: [...(ledger.closes ?? []), close], close }
}

// ---- 4. Tax document series (FIXED: max+1 & exact gap/duplicate reporting) -------------------------------------------

export const DEFAULT_KIND_CODES: Readonly<Record<string, string>> = { receipt: 'RC', invoice: 'INV', credit: 'CN' }
export const VOID_WINDOW_MINUTES = 15
export interface SeriesDoc { branchId: string; series: string; kind: string; seq: number; number: string }

export function docNumber(branch: string, series: string, kind: string, seq: number, codes: Readonly<Record<string, string>> = DEFAULT_KIND_CODES): string {
  if (!Object.hasOwn(codes, kind)) throw new Error(`no kind code for "${kind}"`)
  return `${branch}-${series}-${codes[kind]}-${String(seq).padStart(6, '0')}`
}

/** Fixed: next sequence number is max(seq) + 1 (not length + 1), so a gap never causes a duplicate number. */
export function nextSeq(docs: readonly SeriesDoc[], branchId: string, series: string, kind: string): number {
  let max = 0
  for (const d of docs) {
    if (d.branchId === branchId && d.series === series && d.kind === kind && d.seq > max) max = d.seq
  }
  return max + 1
}

export interface SeriesProblem { run: string; kind: 'gap' | 'duplicate' | 'number_repeat'; seq?: number }

/** Report every missing run number (gap) and every duplicate seq or repeated document number. */
export function verifySeries(docs: readonly SeriesDoc[]): SeriesProblem[] {
  const groups = new Map<string, SeriesDoc[]>()
  for (const d of docs) {
    const k = `${d.branchId}|${d.series}|${d.kind}`
    groups.set(k, [...(groups.get(k) ?? []), d])
  }
  const out: SeriesProblem[] = []
  for (const [run, list] of groups) {
    const counts = new Map<number, number>()
    let max = 0
    for (const d of list) {
      counts.set(d.seq, (counts.get(d.seq) ?? 0) + 1)
      if (d.seq > max) max = d.seq
    }
    for (let s = 1; s <= max; s++) {
      const c = counts.get(s) ?? 0
      if (c === 0) out.push({ run, kind: 'gap', seq: s })
      else if (c > 1) out.push({ run, kind: 'duplicate', seq: s })
    }
    const nums = new Set(list.map((d) => d.number))
    if (nums.size !== list.length) out.push({ run, kind: 'number_repeat' })
  }
  return out
}

export function canVoid(issuedAt: string, now: string, windowMinutes = VOID_WINDOW_MINUTES): boolean {
  const age = Date.parse(now) - Date.parse(issuedAt)
  return age >= -60_000 && age <= windowMinutes * 60_000
}

// ---- 5. Age check (leap-day birthday turns minAge on 1 March in non-leap years) --------------------------------------

export type AgeCode = 'OK' | 'UNDER_AGE' | 'NO_DOB'
export interface AgeVerdict { ok: boolean; age: number | null; code: AgeCode }

export function ageOn(dob: ISODate, day: ISODate): number {
  const [by, bm, bd] = dob.split('-').map(Number)
  const [y, m, d] = day.split('-').map(Number)
  let age = y! - by!
  if (m! < bm! || (m! === bm! && d! < bd!)) age -= 1
  return age
}

export function ageVerdict(dob: ISODate | null | undefined, day: ISODate, minAge: number): AgeVerdict {
  if (!isDay(day)) throw new RangeError('ageVerdict: day must be a real YYYY-MM-DD date')
  if (!dob || !isDay(dob) || dob > day) return { ok: false, age: null, code: 'NO_DOB' }
  const age = ageOn(dob, day)
  return age >= minAge ? { ok: true, age, code: 'OK' } : { ok: false, age, code: 'UNDER_AGE' }
}

// ---- 6. Stock-in receiving (1% tolerance, damaged split, price change) -----------------------------------------------

export const DELIVERY_TOLERANCE_PCT = 1
export type DeliveryReasonId = 'short' | 'over' | 'damaged' | 'wrong_product' | 'expired' | 'other'
export const DELIVERY_REASONS: readonly { id: DeliveryReasonId; noteRequired?: boolean }[] = [
  { id: 'short' }, { id: 'over' }, { id: 'damaged' }, { id: 'wrong_product' }, { id: 'expired' }, { id: 'other', noteRequired: true },
]

export interface DeliveryLine {
  itemId: string
  name: string
  unit: string
  ordered: number
  received: number
  /** Expected PO unit cost in minor units. */
  unitCost: number
  /** Actual invoiced unit cost in minor units if changed from PO. */
  billedUnitCost?: number
  damaged?: number
  expiresOn?: ISODate
}

export interface DeliveryInput {
  id: string
  supplierId: string
  docNo?: string
  branchId: string
  at: ISODateTime
  lines: readonly DeliveryLine[]
  reason?: DeliveryReasonId
  note?: string
  tolerancePct?: number
}

export type DeliveryIssueCode = 'SHORT' | 'OVER' | 'DAMAGED' | 'EXPIRED' | 'PRICE_CHANGED'
export interface DeliveryIssue {
  code: DeliveryIssueCode
  itemId: string
  qty?: number
  oldCost?: number
  newCost?: number
  needsReason: boolean
  blocksAccept: boolean
  suggest: DeliveryReasonId
}

export function deliveryIssues(line: DeliveryLine, day: ISODate, tolerancePct = DELIVERY_TOLERANCE_PCT): DeliveryIssue[] {
  const out: DeliveryIssue[] = []
  if (Number.isFinite(line.ordered) && line.ordered > 0 && Number.isFinite(line.received) && line.received >= 0) {
    const gap = Math.round((line.received - line.ordered) * 100) / 100
    if (Math.abs(gap) > (line.ordered * tolerancePct) / 100 + 1e-9) {
      out.push(gap < 0
        ? { code: 'SHORT', itemId: line.itemId, qty: Math.abs(gap), needsReason: true, blocksAccept: false, suggest: 'short' }
        : { code: 'OVER', itemId: line.itemId, qty: Math.abs(gap), needsReason: true, blocksAccept: false, suggest: 'over' })
    }
  }
  if (line.damaged !== undefined && Number.isFinite(line.damaged) && line.damaged > 0) {
    out.push({ code: 'DAMAGED', itemId: line.itemId, qty: line.damaged, needsReason: true, blocksAccept: false, suggest: 'damaged' })
  }
  if (line.billedUnitCost !== undefined && Number.isFinite(line.billedUnitCost) && roundHalfUp(line.billedUnitCost) !== roundHalfUp(line.unitCost)) {
    out.push({ code: 'PRICE_CHANGED', itemId: line.itemId, oldCost: roundHalfUp(line.unitCost), newCost: roundHalfUp(line.billedUnitCost), needsReason: false, blocksAccept: false, suggest: 'other' })
  }
  if (line.expiresOn && isDay(line.expiresOn) && line.expiresOn < day) {
    out.push({ code: 'EXPIRED', itemId: line.itemId, needsReason: false, blocksAccept: true, suggest: 'expired' })
  }
  return out
}

export type ReceiveProblemCode =
  | 'NO_SUPPLIER' | 'NO_BRANCH' | 'NO_ID' | 'NO_LINES' | 'BAD_QTY' | 'BAD_DAMAGED' | 'BAD_COST' | 'BAD_EXPIRY'
  | 'EXPIRED_ON_ARRIVAL' | 'NO_REASON' | 'WRONG_REASON' | 'NOTE_REQUIRED'

export interface ReceiveMove {
  id: string; itemId: string; branchId: string; at: ISODateTime; qty: number; unitCost: number; kind: 'receive'; ref?: string; note?: string; expiresOn?: ISODate
}

export function acceptDelivery(input: DeliveryInput):
  | { ok: true; moves: ReceiveMove[]; costTotal: number; issues: DeliveryIssue[]; sentBack: { itemId: string; qty: number }[] }
  | { ok: false; problems: { code: ReceiveProblemCode; itemId?: string }[]; issues: DeliveryIssue[] } {
  const day = input.at.slice(0, 10)
  const tol = input.tolerancePct ?? DELIVERY_TOLERANCE_PCT
  const issues = input.lines.flatMap((l) => deliveryIssues(l, day, tol))
  const problems: { code: ReceiveProblemCode; itemId?: string }[] = []
  if (!input.id.trim()) problems.push({ code: 'NO_ID' })
  if (!input.supplierId.trim()) problems.push({ code: 'NO_SUPPLIER' })
  if (!input.branchId.trim()) problems.push({ code: 'NO_BRANCH' })
  if (!input.lines.length) problems.push({ code: 'NO_LINES' })
  for (const l of input.lines) {
    if (!Number.isFinite(l.ordered) || l.ordered <= 0 || !Number.isFinite(l.received) || l.received < 0) problems.push({ code: 'BAD_QTY', itemId: l.itemId })
    const dam = l.damaged ?? 0
    if (!Number.isFinite(dam) || dam < 0 || (Number.isFinite(l.received) && dam > l.received)) problems.push({ code: 'BAD_DAMAGED', itemId: l.itemId })
    const cost = l.billedUnitCost ?? l.unitCost
    if (!Number.isFinite(cost) || cost < 0) problems.push({ code: 'BAD_COST', itemId: l.itemId })
    if (l.expiresOn && !isDay(l.expiresOn)) problems.push({ code: 'BAD_EXPIRY', itemId: l.itemId })
  }
  if (issues.some((i) => i.blocksAccept)) problems.push({ code: 'EXPIRED_ON_ARRIVAL' })
  const needsReason = issues.some((i) => i.needsReason)
  if (!input.reason && needsReason) problems.push({ code: 'NO_REASON' })
  else if (input.reason) {
    const r = DELIVERY_REASONS.find((x) => x.id === input.reason)
    if (!r) problems.push({ code: 'WRONG_REASON' })
    else if (r.noteRequired && !input.note?.trim()) problems.push({ code: 'NOTE_REQUIRED' })
  }
  if (problems.length) return { ok: false, problems, issues }

  const moves: ReceiveMove[] = []
  const sentBack: { itemId: string; qty: number }[] = []
  const costs: number[] = []
  const why = input.reason ? (input.note?.trim() ? `${input.reason}: ${input.note.trim()}` : input.reason) : undefined
  for (const l of input.lines) {
    const dam = l.damaged ?? 0
    const qty = Math.round((l.received - dam) * 100) / 100
    const unitCost = roundHalfUp(l.billedUnitCost ?? l.unitCost)
    if (dam > 0) sentBack.push({ itemId: l.itemId, qty: Math.round(dam * 100) / 100 })
    costs.push(roundHalfUp(qty * unitCost))
    if (qty > 0) {
      moves.push({
        id: `${input.id}-${moves.length + 1}`,
        itemId: l.itemId,
        branchId: input.branchId,
        at: input.at,
        qty,
        unitCost,
        kind: 'receive',
        ref: input.docNo?.trim() || input.id,
        ...(why ? { note: why } : {}),
        ...(l.expiresOn ? { expiresOn: l.expiresOn } : {}),
      })
    }
  }
  return { ok: true, moves, costTotal: sumMinor(costs), issues, sentBack }
}

// ---- 7. Stock count, waste & concurrent count check (stock-count) ----------------------------------------------------

export const COUNT_TOLERANCE_PCT = 5
export type CountReasonId = 'miscount' | 'data_error' | 'supplier_short' | 'theft' | 'damaged' | 'other'
export interface StockReasonRule { id: CountReasonId; use: 'count' | 'waste' | 'both'; noteRequired?: boolean }
export const STOCK_REASONS: readonly StockReasonRule[] = [
  { id: 'miscount', use: 'count' },
  { id: 'data_error', use: 'count' },
  { id: 'supplier_short', use: 'count' },
  { id: 'theft', use: 'count' },
  { id: 'damaged', use: 'waste' },
  { id: 'other', use: 'both', noteRequired: true },
]

export interface Variance { diff: number; pct: number | null; overTolerance: boolean }
export function countVariance(expected: number, counted: number, tolerancePct = COUNT_TOLERANCE_PCT): Variance {
  const diff = Math.round((counted - expected) * 100) / 100
  const pct = expected > 0 ? Math.round((diff / expected) * 10000) / 100 : null
  const overTolerance = diff !== 0 && (pct === null || Math.abs(pct) > tolerancePct)
  return { diff, pct, overTolerance }
}

export type CountProblemCode = 'ID_TAKEN' | 'BAD_QTY' | 'NO_REASON' | 'WRONG_REASON' | 'NOTE_REQUIRED' | 'OVER_ON_HAND' | 'NO_METHOD'
export interface CountMove {
  id: string; itemId: string; branchId: string; at: string; qty: number; kind: 'count' | 'waste'; reason?: string; method?: string; expected?: number; counted?: number; note?: string
}

export function recordCount(input: {
  id: string; itemId: string; branchId: string; at: string; expected: number; counted: number;
  reason?: string; note?: string; taken?: readonly string[]; tolerancePct?: number
}): { ok: true; move: CountMove } | { ok: false; problems: CountProblemCode[] } {
  const problems: CountProblemCode[] = []
  if (input.taken?.includes(input.id)) problems.push('ID_TAKEN')
  if (!Number.isFinite(input.counted) || input.counted < 0) return { ok: false, problems: [...problems, 'BAD_QTY'] }
  const v = countVariance(input.expected, input.counted, input.tolerancePct)
  const r = STOCK_REASONS.find((x) => x.id === input.reason)
  if (v.diff !== 0 && !input.reason) problems.push('NO_REASON')
  if (input.reason && (!r || r.use === 'waste')) problems.push('WRONG_REASON')
  if (!input.note?.trim() && ((v.diff !== 0 && v.overTolerance) || r?.noteRequired)) problems.push('NOTE_REQUIRED')
  if (problems.length) return { ok: false, problems }
  return {
    ok: true,
    move: {
      id: input.id, itemId: input.itemId, branchId: input.branchId, at: input.at, kind: 'count', qty: v.diff,
      expected: input.expected, counted: input.counted,
      ...(input.reason ? { reason: input.reason } : {}),
      ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    },
  }
}

export function recordWaste(input: {
  id: string; itemId: string; branchId: string; at: string; onHand: number; qty: number;
  reason?: string; method?: string; note?: string; taken?: readonly string[]
}): { ok: true; move: CountMove } | { ok: false; problems: CountProblemCode[] } {
  const problems: CountProblemCode[] = []
  if (input.taken?.includes(input.id)) problems.push('ID_TAKEN')
  if (!Number.isFinite(input.qty) || input.qty <= 0) problems.push('BAD_QTY')
  else if (input.qty > input.onHand + 1e-9) problems.push('OVER_ON_HAND')
  const r = STOCK_REASONS.find((x) => x.id === input.reason)
  if (!input.reason) problems.push('NO_REASON')
  else if (!r || r.use === 'count') problems.push('WRONG_REASON')
  if (!input.method) problems.push('NO_METHOD')
  if (!input.note?.trim() && (r?.noteRequired || input.method === 'other')) problems.push('NOTE_REQUIRED')
  if (problems.length) return { ok: false, problems }
  return {
    ok: true,
    move: {
      id: input.id, itemId: input.itemId, branchId: input.branchId, at: input.at, kind: 'waste', qty: -input.qty,
      method: input.method,
      ...(input.reason ? { reason: input.reason } : {}),
      ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    },
  }
}

/** Detect version conflict when two staff count the same item simultaneously. */
export interface CountConflict { itemId: string; baseVersion: number; serverVersion: number; serverCounted: number; serverBy: string }
export function detectCountConflicts(
  local: readonly { itemId: string; baseVersion: number; counted: number | null }[],
  remote: Record<string, { version: number; counted: number; by: string }>,
): CountConflict[] {
  const conflicts: CountConflict[] = []
  for (const row of local) {
    const r = remote[row.itemId]
    if (r && r.version !== row.baseVersion && row.counted !== null && r.counted !== row.counted) {
      conflicts.push({ itemId: row.itemId, baseVersion: row.baseVersion, serverVersion: r.version, serverCounted: r.counted, serverBy: r.by })
    }
  }
  return conflicts
}

// ---- 8. Category tree (orphan parents, self-loops & multi-node cycles promoted to roots) -----------------------------

export interface CategoryNode { id: string; parentId?: string | null; label: string; count?: number }
export interface CategoryTree { byId: Map<string, CategoryNode>; parentOf: Map<string, string | null>; children: Map<string | null, string[]>; roots: string[] }

export function buildCategoryTree(nodes: readonly CategoryNode[]): CategoryTree {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const parentOf = new Map<string, string | null>()
  for (const n of nodes) {
    const p = n.parentId && byId.has(n.parentId) && n.parentId !== n.id ? n.parentId : null
    parentOf.set(n.id, p)
  }
  // Break any multi-node cycle (A -> B -> A) by promoting the cycle entry node to root.
  for (const n of nodes) {
    const seen = new Set<string>()
    let cur: string | null = n.id
    while (cur) {
      if (seen.has(cur)) { parentOf.set(cur, null); break }
      seen.add(cur)
      cur = parentOf.get(cur) ?? null
    }
  }
  const children = new Map<string | null, string[]>()
  for (const n of nodes) {
    const p = parentOf.get(n.id) ?? null
    children.set(p, [...(children.get(p) ?? []), n.id])
  }
  return { byId, parentOf, children, roots: children.get(null) ?? [] }
}

export function treeAncestors(t: CategoryTree, id: string): string[] {
  const out: string[] = []
  const seen = new Set([id])
  let p = t.parentOf.get(id) ?? null
  while (p && t.byId.has(p) && !seen.has(p)) { out.unshift(p); seen.add(p); p = t.parentOf.get(p) ?? null }
  return out
}

export function treeDescendants(t: CategoryTree, id: string): string[] {
  const out: string[] = []
  const stack = [...(t.children.get(id) ?? [])]
  while (stack.length) {
    const x = stack.shift()!
    if (out.includes(x)) continue
    out.push(x)
    stack.push(...(t.children.get(x) ?? []))
  }
  return out
}

export function searchCategoryTree(t: CategoryTree, query: string): { visible: Set<string>; hits: Set<string> } | null {
  const words = foldText(query).split(/\s+/).filter(Boolean)
  if (!words.length) return null
  const hits = new Set<string>(), visible = new Set<string>()
  for (const [id] of t.byId) {
    const path = [...treeAncestors(t, id), id].map((x) => t.byId.get(x)?.label ?? x).join(' ')
    const hay = foldText(path)
    if (words.every((w) => hay.includes(w))) {
      hits.add(id); visible.add(id)
      treeAncestors(t, id).forEach((a) => visible.add(a))
    }
  }
  return { visible, hits }
}

export type TriCheck = 'on' | 'off' | 'some'
export function treeCheckState(t: CategoryTree, selected: ReadonlySet<string>, id: string): TriCheck {
  if (selected.has(id) || treeAncestors(t, id).some((a) => selected.has(a))) return 'on'
  const kids = t.children.get(id) ?? []
  if (!kids.length) return 'off'
  const states = kids.map((k) => treeCheckState(t, selected, k))
  return states.every((s) => s === 'on') ? 'on' : states.some((s) => s !== 'off') ? 'some' : 'off'
}

export function compactCategorySelection(t: CategoryTree, selected: ReadonlySet<string>): Set<string> {
  const next = new Set(selected)
  let changed = true
  while (changed) {
    changed = false
    for (const [p, kids] of t.children) {
      if (p == null || next.has(p) || !kids.length) continue
      if (kids.every((k) => next.has(k))) { kids.forEach((k) => next.delete(k)); next.add(p); changed = true }
    }
  }
  return next
}

// ---- 9. External POS ingestion (strip PII, count malformed, shift UTC to shop day) -----------------------------------

export interface SlimPosLine { item_id: string; variant_id: string; item_name: string; sku?: string; quantity: number; price?: number; total_money?: number }
export interface SlimPosReceipt {
  receipt_number: string; receipt_type: 'SALE' | 'REFUND'; receipt_date: string; store_id: string
  line_items: SlimPosLine[]; payments: { type?: string; name?: string }[]; refund_for?: string; cancelled_at?: string
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const sTrim = (v: unknown, max = 200): string | undefined => (typeof v === 'string' && v.trim() ? v.slice(0, max) : undefined)
const numOk = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

/** Strip customer, staff, card details, notes and unknown fields from an external POS receipt. Returns null if malformed. */
export function slimReceipt(raw: unknown): SlimPosReceipt | null {
  if (!isObj(raw)) return null
  const receipt_number = sTrim(raw.receipt_number, 40)
  const receipt_type = raw.receipt_type === 'SALE' || raw.receipt_type === 'REFUND' ? raw.receipt_type : undefined
  const receipt_date = sTrim(raw.receipt_date, 40) ?? sTrim(raw.created_at, 40)
  const store_id = sTrim(raw.store_id, 60)
  if (!receipt_number || !receipt_type || !receipt_date || Number.isNaN(Date.parse(receipt_date)) || !store_id) return null
  const rawLines = Array.isArray(raw.line_items) ? raw.line_items : []
  const line_items: SlimPosLine[] = []
  for (const l of rawLines) {
    if (!isObj(l)) return null
    const item_id = sTrim(l.item_id, 60), variant_id = sTrim(l.variant_id, 60), item_name = sTrim(l.item_name, 120)
    const quantity = numOk(l.quantity)
    if (!item_id || !variant_id || !item_name || quantity === undefined) return null
    const line: SlimPosLine = { item_id, variant_id, item_name, quantity }
    const sku = sTrim(l.sku, 60), price = numOk(l.price), total_money = numOk(l.total_money)
    if (sku) line.sku = sku
    if (price !== undefined) line.price = price
    if (total_money !== undefined) line.total_money = total_money
    line_items.push(line)
  }
  const payments = (Array.isArray(raw.payments) ? raw.payments : []).filter(isObj).map((p) => {
    const out: { type?: string; name?: string } = {}
    const type = sTrim(p.type, 40), name = sTrim(p.name, 60)
    if (type) out.type = type
    if (name) out.name = name
    return out
  })
  const out: SlimPosReceipt = { receipt_number, receipt_type, receipt_date, store_id, line_items, payments }
  const refund_for = sTrim(raw.refund_for, 40), cancelled_at = sTrim(raw.cancelled_at, 40)
  if (refund_for) out.refund_for = refund_for
  if (cancelled_at) out.cancelled_at = cancelled_at
  return out
}

export function slimReceiptBatch(rows: readonly unknown[]): { receipts: SlimPosReceipt[]; rejected: number } {
  const receipts: SlimPosReceipt[] = []
  let rejected = 0
  for (const r of rows) {
    const slim = slimReceipt(r)
    if (slim) receipts.push(slim)
    else rejected += 1
  }
  return { receipts, rejected }
}

// ---- 10. EMVCo Bank QR & CCITT-FALSE CRC16 ---------------------------------------------------------------------------

export type EmvPart = readonly [tag: string, value: string]
export const tlv = (tag: string, value: string): string => `${tag}${String(value.length).padStart(2, '0')}${value}`

export function crc16(text: string): string {
  let crc = 0xffff
  const bytes = new TextEncoder().encode(text)
  for (const b of bytes) {
    crc ^= b << 8
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function emvPayload(parts: readonly EmvPart[]): string {
  const p = parts.map(([tag, value]) => tlv(tag, value)).join('') + '6304'
  return p + crc16(p)
}

export interface BankQrSpec {
  /** Payment network AID (e.g. Napas 'A000000727' or PromptPay 'A000000677010111'). */
  merchantTag: '29' | '38'
  merchantInfo: string
  /** ISO 4217 numeric currency code (e.g. '704' VND, '764' THB). */
  currencyCode: string
  /** ISO 3166-1 alpha-2 country code. */
  countryCode: string
  /** Positive amount (absent = static QR with initiation '11'; present = dynamic QR with initiation '12'). */
  amount?: number
  /** Minor digits formatted on tag 54 (0 for whole VND, 2 for THB/USD). */
  decimals?: number
  purpose?: string
}

function formatEmvAmount(value: number, dec: number): string | null {
  const { num, den } = decimalToRational(value, 'amount')
  const minor = divHalfUp(num * (10n ** BigInt(dec)), den)
  if (minor <= 0n) return null
  if (dec === 0) return minor.toString()
  const digits = minor.toString().padStart(dec + 1, '0')
  return `${digits.slice(0, -dec)}.${digits.slice(-dec)}`
}

/** Generic EMVCo QR payload builder: rejects invalid/non-positive/NaN amounts and returns null. */
export function bankQrPayload(spec: BankQrSpec): string | null {
  if (!spec.merchantInfo || !/^\d{3}$/.test(spec.currencyCode) || !/^[A-Z]{2}$/.test(spec.countryCode)) return null
  if (spec.amount !== undefined && !(Number.isFinite(spec.amount) && spec.amount > 0 && spec.amount < 1_000_000_000)) return null
  if (spec.purpose !== undefined && (spec.purpose.length < 1 || spec.purpose.length > 95)) return null
  const dec = spec.decimals ?? 0
  if (!Number.isInteger(dec) || dec < 0 || dec > 6) return null
  const formattedAmount = spec.amount !== undefined ? formatEmvAmount(spec.amount, dec) : undefined
  if (formattedAmount === null) return null
  const parts: EmvPart[] = [
    ['00', '01'],
    ['01', formattedAmount !== undefined ? '12' : '11'],
    [spec.merchantTag, spec.merchantInfo],
    ['53', spec.currencyCode],
  ]
  if (formattedAmount !== undefined) parts.push(['54', formattedAmount])
  parts.push(['58', spec.countryCode])
  if (spec.purpose !== undefined) parts.push(['62', tlv('08', spec.purpose)])
  return emvPayload(parts)
}

export function vietQrPayload(opts: { bankBin: string; account: string; amount?: number; purpose?: string }): string | null {
  const acct = opts.account.replace(/\D/g, '')
  const bin = vnBankBin(opts.bankBin)
  if (!bin || !/^\d{1,19}$/.test(acct)) return null
  if (opts.amount !== undefined && !Number.isInteger(opts.amount)) return null
  return bankQrPayload({
    merchantTag: '38',
    merchantInfo: tlv('00', 'A000000727') + tlv('01', tlv('00', bin) + tlv('01', acct)) + tlv('02', 'QRIBFTTA'),
    currencyCode: '704',
    countryCode: 'VN',
    amount: opts.amount,
    decimals: 0,
    purpose: opts.purpose,
  })
}

export function readEmvPayload(payload: string): Record<string, string> {
  const out: Record<string, string> = {}
  let i = 0
  while (i + 4 <= payload.length) {
    const tag = payload.slice(i, i + 2), len = Number(payload.slice(i + 2, i + 4))
    out[tag] = payload.slice(i + 4, i + 4 + len)
    i += 4 + len
  }
  return out
}

// ---- 11. Loyalty points, partial-return reversal & single-use coupons ------------------------------------------------

export interface LoyaltyCoupon {
  id: string
  code: string
  title: string
  /** Snapshot of the reward's value/terms captured when minted (later catalog edits never change issued coupons). */
  termsSnapshot: string
  pointsCost: number
  status: 'available' | 'used' | 'expired'
  expiresOn?: ISODate
}

export interface LoyaltyAccount {
  memberId: string
  name: string
  phone?: string
  tier?: string
  points: number
  /** Optimistic concurrency revision; passed on redeem to prevent double-spend. */
  version: number
  coupons: readonly LoyaltyCoupon[]
}

/**
 * Proportional earn reversal for partial returns, strictly capped at originalEarned minus alreadyReversed.
 * On a full return (cumReturnedMinor >= originalTotalMinor), cancels the exact remaining earned points regardless of rounding.
 */
export function reverseEarnPoints(opts: {
  originalTotalMinor: number
  originalEarned: number
  alreadyReversed: number
  returnedMinor: number
  cumReturnedMinor: number
}): number {
  const remaining = Math.max(0, Math.floor(opts.originalEarned) - Math.floor(opts.alreadyReversed))
  if (remaining === 0 || opts.originalTotalMinor <= 0 || opts.returnedMinor <= 0) return 0
  if (opts.cumReturnedMinor >= opts.originalTotalMinor) return remaining
  const proportional = roundHalfUp((opts.originalEarned * opts.returnedMinor) / opts.originalTotalMinor)
  return Math.max(0, Math.min(remaining, proportional))
}

export type RedeemResult =
  | { ok: true; nextPoints: number; nextVersion: number }
  | { ok: false; code: 'CONFLICT' | 'INSUFFICIENT_POINTS' | 'INVALID_AMOUNT' }

/** Guard concurrent point redemptions (via version check) and prevent negative balances without manager override. */
export function redeemPoints(account: Pick<LoyaltyAccount, 'points' | 'version'>, cost: number, expectedVersion: number, allowOverride = false): RedeemResult {
  if (!Number.isFinite(cost) || cost <= 0) return { ok: false, code: 'INVALID_AMOUNT' }
  if (account.version !== expectedVersion) return { ok: false, code: 'CONFLICT' }
  const spend = Math.floor(cost)
  if (account.points < spend && !allowOverride) return { ok: false, code: 'INSUFFICIENT_POINTS' }
  return { ok: true, nextPoints: account.points - spend, nextVersion: account.version + 1 }
}

/** Enforce single-use coupon status and snapshot integrity. (Host DB must also enforce a unique constraint.) */
export function redeemCoupon(coupons: readonly LoyaltyCoupon[], couponId: string, today: ISODate):
  | { ok: true; coupon: LoyaltyCoupon; coupons: LoyaltyCoupon[] }
  | { ok: false; code: 'NOT_FOUND' | 'ALREADY_USED' | 'EXPIRED' } {
  const idx = coupons.findIndex((c) => c.id === couponId)
  if (idx < 0) return { ok: false, code: 'NOT_FOUND' }
  const c = coupons[idx]!
  if (c.status === 'used') return { ok: false, code: 'ALREADY_USED' }
  if (c.status === 'expired' || (c.expiresOn && c.expiresOn < today)) return { ok: false, code: 'EXPIRED' }
  const updated: LoyaltyCoupon = { ...c, status: 'used' }
  return { ok: true, coupon: updated, coupons: coupons.map((x, i) => (i === idx ? updated : x)) }
}

// ---- 12. COD web order gate ------------------------------------------------------------------------------------------

export interface WebOrderInput {
  id: string
  paymentMethod: 'cod' | 'prepaid'
  autoInvoiceEnabled: boolean
  carrierId?: string | null
  totalMinor: number
}

export interface WebOrderDecision {
  status: 'awaiting_confirmation' | 'invoiced'
  stock: 'held' | 'deducted'
  collectAmountMinor: number
  reason?: 'cod_requires_confirmation' | 'missing_carrier'
}

/** Force COD web orders through human confirmation with stock held (not deducted/invoiced) until a carrier is chosen. */
export function routeWebOrder(order: WebOrderInput): WebOrderDecision {
  if (order.paymentMethod === 'cod') {
    if (!order.carrierId?.trim()) {
      return { status: 'awaiting_confirmation', stock: 'held', collectAmountMinor: roundHalfUp(order.totalMinor), reason: 'missing_carrier' }
    }
    if (order.autoInvoiceEnabled) {
      return { status: 'awaiting_confirmation', stock: 'held', collectAmountMinor: roundHalfUp(order.totalMinor), reason: 'cod_requires_confirmation' }
    }
    return { status: 'awaiting_confirmation', stock: 'held', collectAmountMinor: roundHalfUp(order.totalMinor), reason: 'cod_requires_confirmation' }
  }
  return order.autoInvoiceEnabled
    ? { status: 'invoiced', stock: 'deducted', collectAmountMinor: 0 }
    : { status: 'awaiting_confirmation', stock: 'held', collectAmountMinor: 0 }
}

// ---- 13. Low stock & FEFO expiry -------------------------------------------------------------------------------------

export function lowStockBand(onHand: number, reorderAt: number, outAt = 0): 'out' | 'low' | 'ok' {
  return onHand <= outAt ? 'out' : onHand < reorderAt ? 'low' : 'ok'
}

export interface StockBatch { id: string; receivedAt: string; expiresOn?: ISODate; onHand: number; onHold?: boolean }
export function fefoOrder<T extends StockBatch>(batches: readonly T[], day: ISODate): T[] {
  const canSell = (b: StockBatch) => b.onHand > 0 && !b.onHold && !(b.expiresOn && day > b.expiresOn)
  const isExp = (b: StockBatch) => !!b.expiresOn && day > b.expiresOn
  const exp = (b: StockBatch) => b.expiresOn ?? '9999-12-31'
  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
  return batches.filter((b) => b.onHand > 0).sort((a, b) =>
    Number(!canSell(a)) - Number(!canSell(b))
    || Number(!isExp(a)) - Number(!isExp(b))
    || cmp(exp(a), exp(b))
    || cmp(a.receivedAt, b.receivedAt)
    || cmp(a.id, b.id))
}
