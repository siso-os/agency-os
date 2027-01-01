// A role's allowance and the common self-approval band are in basis points. Only the book sees costs.
import { exceptions, principals } from '../roles/api.ts'
import { isOwner, type World } from '../base/line.ts'
import { same } from '../base/merge.ts'
import type { Box } from '../base/box.ts'
import type { Change, House, Order, Row, Table, Trip } from '../base/model.ts'
import { unitCostOf } from '../making/cost.ts'
import { isGift } from '../customers/points.ts'
import { marginBps } from '../prices/guard.ts'
import { enforceMarginFloor, MarginRefusal, minAllowedPrice, requireAvailable, StockShortage, type StockPosition } from '../shop-rules/index.ts'
import { keptFor } from '../stock/goods.ts'
import { homeOf, lotsOf, standOf, stockOf } from '../stock/stock.ts'
import { themFor } from '../supply/theirs.ts'
import { pick, worth } from '../stock/lots.ts'
import { priceFor } from '../trade/terms.ts'
import { lowYes } from '../orders/door.ts'
import { sumOf, type Sum } from './order.ts'
import { canSellAhead, lineParts } from './shelf.ts'
import { soldDelta } from './sold.ts'

type Sale = Pick<Order, 'lines' | 'off' | 'taxIn' | 'promo' | 'gift' | 'row' | 'discountReason'>
type Rules = NonNullable<NonNullable<House['till']>['selling']>
export const defaults: Rules = { caps: {}, band: 1000, sellZero: true }
export function basisPoints(input: string) {
  const value = input.trim().replace(/%$/, '').trim().replace(',', '.')
  if (!input.trim()) return 0
  if (!/^\d+(\.\d{1,2})?$/.test(value) || Number(value) > 100) return undefined
  return Math.round(Number(value) * 100)
}
export function allowance(here: World, by: string) {
  const rules = here.one('house', 'house')?.till?.selling ?? defaults
  const person = here.one('person', by)
  const blocked = exceptions(here.all('person'))
  const denied = (id: string) => blocked.get(id)?.rights?.includes('cuts')
  if (person && principals(here, person).some(p => denied(p.id))) return { delegated: 0, limit: 0, owner: false }
  const delegated = Math.max(0, ...(person?.roles ?? []).map(id => here.one('role', id)?.cuts ? rules.caps[id] ?? 0 : 0))
  return { delegated, limit: Math.max(delegated, rules.band), owner: isOwner(person) }
}
const exceeds = (amount: number, full: number, cap: number) => BigInt(amount) * 10000n > BigInt(full) * BigInt(cap)
export type AgreedMode = 'countTowardCap' | 'downToCost'
/** Per-role agreed-price mode: if any role of the caller grants `downToCost` (e.g. wholesale or deputy), it applies; else `countTowardCap`; else the house default. */
export function agreedModeOf(here: World, by: string | undefined): AgreedMode | undefined {
  const till = here.one('house', 'house')?.till, map = till?.agreedByRole
  if (map && by) {
    const roles = here.one('person', by)?.roles ?? []
    if (roles.some(id => map[id] === 'downToCost')) return 'downToCost'
    if (roles.some(id => map[id] === 'countTowardCap')) return 'countTowardCap'
  }
  return till?.agreedPrices
}
const counted = (here: PricingBook, by?: string) => agreedModeOf(here, by) === 'countTowardCap'
const allowsUnknownCost = (here: World) => here.one('house', 'house')?.sellingPolicy?.allowUnknownCost === true
export const UNKNOWN_COST_NOTE = 'bán khi chưa có giá vốn'
function listed(here: World, order: Sale, line: Order['lines'][number]) {
  if (!line.stock) return
  const id = homeOf(here, line.stock), piece = here.one('piece', line.pieces?.[0])
  return (piece?.row === id ? piece.own?.cents : undefined) ?? priceFor(here, order.row, id)
}
export function manual(here: PricingBook, sale: Sale, by?: string) {
  const programme = (!!sale.promo && !!sale.off && 'cents' in sale.off && sale.off.cents === sale.promo.cents) || isGift(here, sale)
  const bill = sumOf(programme ? { ...sale, off: undefined } : sale)
  // Use the same precision and rounding as a sale. Only add reductions:
  // an above-list line must not erase a reduction on a different one.
  // Buy-for-sale orders (`withPurchaseCosts`) sell at the agreed customer price vs supplier cost, not the list cap.
  const full = counted(here, by) && !here[purchaseCosts] ? sumOf({ lines: sale.lines.map(line => ({ ...line, price: Math.max(line.price, listed(here, sale, line) ?? line.price) })) }).full : bill.full
  return { cents: bill.off + (full - bill.full), full, lines: bill.lines }
}
const messages = {
  refused: ['This price is not allowed. Ask the owner.', 'Giá này không được phép. Hãy hỏi chủ.'],
  price: ['Only the owner can change a listed price.', 'Chỉ chủ mới được đổi giá niêm yết.'],
  reason: ['Give a reason for the discount.', 'Ghi lý do giảm giá.'],
  limit: ['Discount above the allowed percentage.', 'Mức giảm vượt giới hạn cho phép.'],
  loss: ['Below cost. Ask the owner.', 'Dưới giá vốn. Hãy hỏi chủ.'],
  unknown: ['No cost on file. Ask the owner.', 'Chưa có giá vốn. Hãy hỏi chủ.'],
  floor: ['Below the lowest price for this product. Ask the owner.', 'Dưới giá thấp nhất của sản phẩm này. Hãy hỏi chủ.'],
  waive: ['This is below cost or the lowest price. Write the reason (3 letters or more) on the sale first.', 'Giá này dưới giá vốn hoặc giá thấp nhất. Hãy ghi lý do (từ 3 ký tự) vào đơn trước.'],
  costless: ['This product has a lowest margin but no cost. Record its cost first.', 'Sản phẩm này có mức lời tối thiểu nhưng chưa có giá vốn. Hãy ghi giá vốn trước.'],
  stock: ['Not enough stock for this sale.', 'Không đủ hàng để bán.'],
  settings: ['Only the owner can set limits from 0 to 100%.', 'Chỉ chủ mới được đặt giới hạn từ 0 đến 100%.'],
}
export type PriceStop = keyof typeof messages
export const priceMessage = (here: World, why: PriceStop, by?: string) => messages[counted(here, by) && (why === 'limit' || why === 'loss' || why === 'unknown' || why === 'floor') ? 'refused' : why][here.one('house', 'house')?.lang === 'vi' ? 1 : 0]!

export interface RefusedSale { by: string; order: string; currency: string; lines: { item: string; price: number; count: number; net: number }[] }
export type PriceAudit = (sale: RefusedSale) => void

// Only read-only previews opt out. Writes collect the attempted prices here,
// before the rejected transaction is discarded. Never include the floor.
export function priceStop(here: World, order: Order, by: string, audit?: PriceAudit | 'preview'): PriceStop | undefined {
  const why = checkPrice(here, order, by)
  const mode = agreedModeOf(here, by)
  if (why && audit !== 'preview' && (mode === 'downToCost' || mode === 'countTowardCap')) {
    if (!audit && mode === 'downToCost') throw new Error('Price audit is required when refusing an agreed price.')
    if (audit) {
      const sum = sumOf(order)
      audit({ by, order: order.id, currency: order.currency, lines: order.lines.map((line, i) => ({
        item: line.stock ?? line.id, price: line.price, count: line.count, net: sum.lines[i]!.net,
      })) })
    }
  }
  return why
}
// Only the server's transaction can supply these prices. They are never
// accepted from an order or sent back with a quote.
const purchaseCosts = Symbol('purchaseCosts')
type PricingBook = World & { [purchaseCosts]?: ReadonlyMap<string, number> }
export function withPurchaseCosts<T extends World>(here: T, prices: ReadonlyMap<string, number>): T & PricingBook {
  // Keep every lookup on the original book, including class methods that read private indexes.
  return new Proxy(here, {
    get(book, field) {
      if (field === purchaseCosts) return prices
      const value = Reflect.get(book, field)
      return typeof value === 'function' ? value.bind(book) : value
    },
  })
}
/** What a line has to bring in at least, and does not. `loss`: not even its cost. `floor`: not the margin or the lowest price an owner set. */
interface Under { at: number; price: number; floor?: number; why: 'loss' | 'floor' | 'costless'; /** Only an owner may let it go. */ hard?: boolean }
interface Known { row: Row; table: Table; total?: number; /** The same for each of them. */ unit?: number }
/** What each line cost us, in the order its goods would leave. Nothing for a line that names no product, or one that is not here. */
function costsOf(here: PricingBook, order: Order): (Known | undefined)[] {
  const used = new Map<string, number>()
  return order.lines.map((line) => {
    const id = line.stock ? homeOf(here, line.stock) : undefined, row = here.one('row', id), table = here.one('table', row?.table)
    if (!id || !row || !table) return
    const prior = used.get(id) ?? 0, purchase = here[purchaseCosts]?.get(line.id), each = (unit: number): Known => ({ row, table, total: worth(line.count, unit), unit })
    used.set(id, prior + line.count)
    if (purchase !== undefined) return each(purchase)
    const shelf = row.lots && lotsOf(here, table, row)
    // Use the same lot order as handover. Repeated lines continue where the previous line ended.
    const parts = shelf && pick(shelf, row.lots!.by, { n: prior + line.count, order: order.id, any: !!order.drawer })
    if (parts) {
      let skip = prior, total: number | undefined = 0
      const units = new Set<number>()
      for (const part of parts) {
        const n = part.n - Math.min(skip, part.n)
        skip = Math.max(0, skip - part.n)
        if (!n) continue
        const unit = shelf.lots.find(one => one.batch.id === part.batch.id)?.cents
        if (unit === undefined) { total = undefined; break }
        total += worth(n, unit)
        units.add(unit)
      }
      if (total !== undefined) return { row, table, total, ...(units.size === 1 ? { unit: [...units][0]! } : {}) }
    }
    const unit = unitCostOf(here, row)
    return unit.known ? each(unit.total) : { row, table }
  })
}
/** Every line that brings in too little, after its own discount and its part of the one on everything. */
function undersOf(here: PricingBook, order: Order, sum: Sum, costs: (Known | undefined)[]): Under[] {
  // A sale that is only being tried out may not say its money: it is the house's, as what things cost is.
  const currency = (order as Partial<Order>).currency ?? here.one('house', 'house')?.currency ?? ''
  return order.lines.flatMap((line, at): Under[] => {
    if (!(line.count > 0)) return []
    const { net, full, cut, share } = sum.lines[at]!, known = costs[at], purchase = here[purchaseCosts]?.get(line.id)
    const total = known?.total ?? (known || purchase === undefined ? undefined : worth(line.count, purchase)), whole = Number.isSafeInteger(line.count), out: Under[] = []
    const bps = known && marginBps(here, known.table, known.row)
    // A margin that was asked for cannot be judged without a cost, so nobody sells under it unseen. Without one, a list price still stands.
    if (total !== undefined || (bps !== undefined && stockOf(known?.table) && !costHidden(known!.table))) {
      const unit = known?.unit ?? (known ? undefined : purchase), many = whole && Number.isSafeInteger(unit)
      try {
        enforceMarginFloor('sale', [{ lineId: 'line', sku: 'sku', currency, quantity: many ? BigInt(line.count) : 1n, netPriceMinor: BigInt(net),
          landedUnitMinor: total === undefined ? null : BigInt(many ? unit! : total) }], bps ?? 0n)
      } catch (error) {
        if (!(error instanceof MarginRefusal)) throw error
        const { minAllowedPriceMinor: least } = error.lines[0]!
        out.push({ at, price: net, ...(least === null ? { why: 'costless' } : { floor: Number(least), why: net < total! ? 'loss' : 'floor' }) })
      }
    }
    // The lowest price an owner set by hand is a price like the one on the list, so it is held against what the line is sold for, tax as it is listed.
    const rule = known?.row.priceRule, least = rule && Number(whole ? minAllowedPrice(BigInt(rule.floor), 0n, BigInt(line.count)) : worth(line.count, rule.floor)), price = full - cut - share
    if (rule && price < least! && out[0]?.why !== 'loss' && out[0]?.why !== 'costless') out.splice(0, 1, { at, price, floor: Math.max(least!, out[0]?.floor ?? 0), why: 'floor', ...(rule.soft ? {} : { hard: true }) })
    return out
  })
}
/** A page of somebody who may not see what things cost has the name of that column and not the column. The server decides there. */
const costHidden = (table: Table) => !!table.stock?.cost && !table.fields.some(field => field.id === table.stock!.cost)
/** What each line of an order brings in, the least it may, and what it cost us: for whoever may see costs and has to say yes to it. */
export function figuresOf(here: World, order: Order): { price: number; net: number; list?: number; least?: number; short?: number; cost?: number }[] {
  const sum = sumOf(order), costs = costsOf(here, order), unders = undersOf(here, order, sum, costs)
  return order.lines.map((line, at) => {
    const { net, full, cut, share } = sum.lines[at]!, list = listed(here, order, line), under = unders.find(one => one.at === at), least = under?.floor, cost = costs[at]?.total
    return { price: full - cut - share, net, ...(list === undefined ? {} : { list: worth(line.count, list) }), ...(least === undefined ? {} : { least, short: Math.max(0, least - under!.price) }), ...(cost === undefined ? {} : { cost }) }
  })
}
const saidWhy = (order: Pick<Order, 'discountReason'>) => { const why = order.discountReason?.trim() ?? ''; return why.length >= 3 && why.length <= 500 }
/** Whom an owner lets give something away may go under the margin with a reason. Under the cost, or a lowest price that is fixed, goes only an owner, with a reason too. */
function lowStop(low: Under, order: Order, owner: boolean, delegated: number, unknownOk: boolean): PriceStop | undefined {
  if (low.why === 'costless') return unknownOk ? undefined : 'costless'
  if (!owner && (low.why === 'loss' || low.hard || !delegated)) return low.why
  return saidWhy(order) ? undefined : 'waive'
}
function checkPrice(here: PricingBook, order: Order, by: string): PriceStop | undefined {
  // An owner said yes to these very prices: the order is judged as if that owner sold it, with the reason it was asked for.
  const low = lowYes(here, order)
  if (low) { by = low.by; if (!saidWhy(order)) order = { ...order, discountReason: low.why } }
  const { owner, limit, delegated } = allowance(here, by), unknownOk = allowsUnknownCost(here), mode = agreedModeOf(here, by), freeAgree = mode === 'downToCost', countCap = mode === 'countTowardCap', bill = manual(here, order, by), sum = sumOf(order), costs = costsOf(here, order), unders = undersOf(here, order, sum, costs)
  if (!owner && !here[purchaseCosts] && countCap && exceeds(bill.cents, bill.full, limit)) return 'limit'
  if (!owner && !freeAgree && bill.lines.some(l => l.cut || l.share) && !order.discountReason?.trim()) return 'reason'
  const used = new Map<string, number>()
  for (const [i, line] of order.lines.entries()) {
    const amount = bill.lines[i]!, reduction = amount.cut + amount.share
    const purchase = here[purchaseCosts]?.get(line.id), low = unders.find(one => one.at === i), lowly = low && lowStop(low, order, owner, delegated, unknownOk)
    if (!line.stock) {
      if (purchase !== undefined) {
        if (lowly) return lowly
        continue
      }
      // Something without a code is sold over the counter, unless this shop has set who may give what away.
      if (!owner && order.drawer && here.one('house', 'house')?.till?.selling) return 'price'
      if (!owner && reduction && !unknownOk) return 'unknown'
      continue // a service may be quoted without a stock code
    }
    const id = homeOf(here, line.stock), row = here.one('row', id), table = here.one('table', row?.table)
    if (!row || !table) { if (owner) continue; return 'price' }
    const list = listed(here, order, line)
    const fixedList = here.one('house', 'house')?.sellingPolicy?.fixedPriceList === true
    if (!owner && fixedList && list !== undefined && line.price !== list && !order.saw) return 'price'
    const total = (used.get(id) ?? 0) + line.count
    used.set(id, total)
    if (order.drawer && here.one('house', 'house')?.till?.selling?.sellZero === false && stockOf(table) && tooFew([freeOf(here, id, [order.id], true)!], new Map([[id, total]]))) return 'stock'
    if (lowly) return lowly
    if (owner || purchase !== undefined) continue
    if (costs[i]?.total === undefined && !unknownOk && (reduction || (list !== undefined && line.price < list))) return 'unknown'
  }
  if (!owner && !freeAgree && (here[purchaseCosts] || !countCap) && exceeds(bill.cents, bill.full, limit)) return 'limit'
}

// ---- how many may be sold

const thousandths = (n: number) => BigInt(Math.round(n * 1000))
/** What lies there of one thing, less what is kept for others. What is kept for `own` is theirs to take. Nothing for what nobody counts, unless `counts`. */
function freeOf(here: World, id: string, own: Iterable<string>, counts = false): StockPosition | undefined {
  const row = here.one('row', id), table = here.one('table', row?.table)
  if (!row || !table || !stockOf(table)) return
  const mine = [...own].reduce((n, order) => n + keptFor(here as Box, id, order), 0), shelf = lotsOf(here, table, row)
  let level: number | undefined, reserved: number, damaged = 0
  if (shelf) {
    // What is held back or past its day lies there, and is nobody's to sell. A place that is short of what went owes that first.
    for (const lot of shelf.lots) if (lot.stopped || lot.past) damaged += lot.left - lot.kept
    level = shelf.level
    reserved = shelf.kept - mine
  } else {
    const stand = standOf(here, table, row)
    level = stand.level
    reserved = stand.held - mine
  }
  // Nobody ever counted it and no batch of it ever came: how many there are is not kept, so nobody can say that there are too few.
  if (!counts && (shelf ? !shelf.lots.length : level === undefined)) return
  const there = thousandths(level ?? 0)
  return { sku: id, warehouse: 'shop', onHand: there > 0n ? there : 0n, reserved: thousandths(Math.max(0, reserved)) + (there < 0n ? -there : 0n), damagedHold: thousandths(Math.max(0, damaged)) }
}
/** The names of our rows are not those of the rules, so each goes by its place in the list. */
function tooFew(positions: readonly StockPosition[], wanted: ReadonlyMap<string, number>): boolean {
  const at = new Map(positions.map((one, n) => [one.sku, 'row/' + n])), asks = [...wanted].flatMap(([id, n]) => { const sku = at.get(id), qty = thousandths(n); return sku && qty > 0n ? [{ sku, warehouse: 'shop', qty }] : [] })
  if (!asks.length) return false
  try { requireAvailable(positions.map(one => ({ ...one, sku: at.get(one.sku)! })), asks); return false } catch (error) {
    if (error instanceof StockShortage) return true
    throw error
  }
}
const TAKES: Order['state'][] = ['confirmed', 'ready', 'over']
/** Sold before it is here on purpose: for a purchase that covers it, by the shop's own rule, or at a counter, where the customer
 *  holds it already and the count is what is wrong, until an owner says that it may not (`sellZero`). What a marketplace took,
 *  and what the shop on the web let somebody order, was judged there by what it had and has coming. */
function aheadOn(here: World, order: Order, changes: readonly Edited[], by: string | undefined): boolean {
  // The mark on an order alone counts when an owner takes the step: whoever sells does not lift the rule for themselves.
  const { sellAhead, ...bare } = order
  return (!!sellAhead && (by === undefined || isOwner(here.one('person', by)))) || canSellAhead(here, bare) || !!order.market || !!order.placed || !!order.supplierBuys?.length || !!order.supplierPicks?.length ||
    (!!order.drawer && (here.one('house', 'house')?.till?.selling ?? defaults).sellZero !== false) || changes.some(one => one.of === 'buy' && (one.now as { order?: string } | null)?.order === order.id)
}
type Edited = Pick<Change, 'of' | 'item' | 'was' | 'now'> & Partial<Pick<Change, 'by'>>
/** More is promised or handed over in this step than lies there free. All of its orders are counted together, with what the step itself brings back. */
export function stockStop(here: World, changes: readonly Edited[]): 'few' | undefined {
  const wanted = new Map<string, number>(), own = new Set<string>(), started = new Map<string, Order | null>(), ends = new Map<string, Order | null>()
  for (const { of, item, was, now } of changes) if (of === 'order') { if (!started.has(item)) started.set(item, was as Order | null); ends.set(item, now as Order | null) }
  const by = changes.find(one => one.of === 'order')?.by
  for (const [id, now] of ends) {
    const was = started.get(id), add = (row: string, n: number) => { if (n > 0) wanted.set(row, (wanted.get(row) ?? 0) + n) }
    // It lets go of what was kept for it.
    if (!now || !TAKES.includes(now.state)) { own.add(id); continue }
    if (aheadOn(here, now, changes, by)) continue
    // What was handed over is off the shelf already: only more of it counts.
    if (was?.state === 'over') { if (!same(was.lines, now.lines)) for (const [row, n] of soldDelta(here, was, now)) add(row, n) }
    // What was kept for it before is its own to take.
    else if (!was || !TAKES.includes(was.state) || !same(was.lines, now.lines)) { own.add(id); for (const line of now.lines) for (const part of lineParts(here, line)) add(part.row, part.n) }
  }
  if (!wanted.size) return
  // What came back or came in with the same step may be sold in it: an exchange for the same thing.
  for (const { of, item, was, now } of changes) {
    if (of === 'trip' && !was && now) { const trip = now as Trip; if (trip.do === 'in' && wanted.has(trip.row)) wanted.set(trip.row, wanted.get(trip.row)! - trip.n) }
    if (of === 'row' && now && wanted.has(item)) { const had = new Set((was as Row | null)?.slips?.map(slip => slip.id)); for (const slip of (now as Row).slips ?? []) if (slip.n > 0 && !had.has(slip.id)) wanted.set(item, wanted.get(item)! - slip.n) }
  }
  const there = [...wanted.keys()].flatMap(id => freeOf(here, id, own) ?? [])
  if (!tooFew(there, wanted)) return
  // A shop that sells what its suppliers have today sells that as well: the purchase for it is written once the order stands (`supply/sells.ts`).
  const them = themFor(here as Box)
  for (const [id, n] of wanted) { const theirs = them(here.one('row', id)!); if (theirs) wanted.set(id, theirs.n === undefined ? 0 : n - theirs.n) }
  return tooFew(there, wanted) ? 'few' : undefined
}
// Recheck the same price and discount limits on a post-sale edit as at confirmation.
function revising(was: Order | null, now: Order) {
  return was?.state === 'over' && now.state === 'over' &&
    (!same(was.lines, now.lines) || !same(was.off, now.off) || was.taxIn !== now.taxIn)
}
export function signDiscount(here: World, by: string, was: Order | null, order: Order): Order {
  let log = was?.discountLog
  if ((order.state === 'confirmed' && (!was || was.state === 'draft')) || revising(was, order)) {
    const { owner, delegated, limit } = allowance(here, by)
    let cents = 0, full = 0
    try { ({ cents, full } = manual(here, order, by)) } catch { return order }
    if (!owner && cents && exceeds(cents, full, delegated) && !exceeds(cents, full, limit)) {
      log = { by, at: Date.now(), cents, basisPoints: Math.round(cents * 10000 / full), reason: order.discountReason?.trim() ?? '' }
    }
  }
  const waived = waivedIn(here, by, was, order)
  const unknown = unknownCostIn(here, by, was, order)
  if (same(log, order.discountLog) && same(waived, order.marginLog) && same(unknown, order.unknownCostLog)) return order
  const { discountLog: _, marginLog: _m, unknownCostLog: _u, ...rest } = order
  return { ...rest, ...(log ? { discountLog: log } : {}), ...(waived ? { marginLog: waived } : {}), ...(unknown ? { unknownCostLog: unknown } : {}) }
}
/** Append-only owner-visible mark when a sale goes through with any stocked line lacking a known cost. */
function unknownCostIn(here: World, by: string, was: Order | null, order: Order): Order['unknownCostLog'] {
  const had = was?.unknownCostLog
  if (!allowsUnknownCost(here)) return had
  if (!((order.state === 'confirmed' && (!was || was.state === 'draft')) || revising(was, order))) return had
  let costs: (Known | undefined)[]
  try { costs = costsOf(here, order) } catch { return had }
  const lines = order.lines.flatMap((line, i) => line.stock && line.count > 0 && costs[i]?.total === undefined ? [{ line: line.id, words: line.words, price: line.price }] : [])
  if (!lines.length) return had
  return [...(had ?? []), { by, at: Date.now(), note: UNKNOWN_COST_NOTE, lines }]
}
/** Who let this sale go under its lowest price, why, what that was and what it went for: one entry each time, and none is ever taken out. */
function waivedIn(here: World, by: string, was: Order | null, order: Order): Order['marginLog'] {
  const had = was?.marginLog
  if (!((order.state === 'confirmed' && (!was || was.state === 'draft')) || revising(was, order))) return had
  let unders: Under[]
  try { unders = undersOf(here, order, sumOf(order), costsOf(here, order)) } catch { return had }
  if (!unders.length) return had
  // A quote went out as somebody wrote it, and somebody else may have said yes to it: that is who let it go.
  const low = lowYes(here, order), last = order.quote?.versions?.at(-1), yes = last && order.quote?.reviews?.findLast(one => one.n === last.n && one.approved)
  return [...(had ?? []), { by: yes?.by ?? last?.by ?? low?.by ?? by, at: Date.now(), reason: (yes?.why ?? last?.discountReason ?? low?.why ?? order.discountReason)?.trim() ?? '',
    lines: unders.map(({ at, price, floor }) => ({ line: order.lines[at]!.id, price, ...(floor === undefined ? {} : { floor }) })) }]
}
const valid = (n: number) => Number.isInteger(n) && n >= 0 && n <= 10000
export function sellingStop(here: World, of: Change['of'], before: Change['was'], after: Change['now'], by: string, audit?: PriceAudit) {
  if (of === 'house') {
    const mode = (after as House | null)?.creditLimitMode
    if (mode !== (before as House | null)?.creditLimitMode && (!isOwner(here.one('person', by)) || (mode !== undefined && mode !== 'block' && mode !== 'warn'))) return priceMessage(here, 'settings')
    const was = (before as House | null)?.till?.selling, next = (after as House | null)?.till?.selling
    if (!same(was, next) && (!isOwner(here.one('person', by)) || (next && (!valid(next.band) || typeof next.sellZero !== 'boolean' || !next.caps || !Object.values(next.caps).every(valid))))) return priceMessage(here, 'settings')
    const over = (after as House | null)?.till?.backOver
    if (over !== (before as House | null)?.till?.backOver && (!isOwner(here.one('person', by)) || (over !== undefined && (!Number.isSafeInteger(over) || over < 0)))) return priceMessage(here, 'settings')
    const agreed = (after as House | null)?.till?.agreedPrices
    if (agreed !== (before as House | null)?.till?.agreedPrices && (!isOwner(here.one('person', by)) || !agreed || !['countTowardCap','downToCost'].includes(agreed))) return priceMessage(here, 'settings')
    const wasByRole = (before as House | null)?.till?.agreedByRole, nextByRole = (after as House | null)?.till?.agreedByRole
    if (!same(wasByRole, nextByRole) && (!isOwner(here.one('person', by)) || (nextByRole && (typeof nextByRole !== 'object' || Array.isArray(nextByRole) || !Object.values(nextByRole).every(v => v === 'countTowardCap' || v === 'downToCost'))))) return priceMessage(here, 'settings')
    const wasPol = (before as House | null)?.sellingPolicy, nextPol = (after as House | null)?.sellingPolicy
    if (!same(wasPol, nextPol) && (!isOwner(here.one('person', by)) || (nextPol?.alone !== undefined && !(Array.isArray(nextPol.alone) && nextPol.alone.every((one) => typeof one === 'string'))))) return priceMessage(here, 'settings')
  }
  if (of !== 'order' || !after) return
  const was = before as Order | null, now = after as Order
  const edited = revising(was, now)
  if (!edited && (now.state !== 'confirmed' || (was && was.state !== 'draft'))) return
  // Sent prices and their approver are checked against the frozen version by quoteStop.
  if (!edited && now.quote?.versions?.length) return
  const why = priceStop(here, now, by, audit)
  if (why) return priceMessage(here, why, by)
}
