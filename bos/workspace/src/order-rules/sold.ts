// A linked sales bill is the shop's tax paper. A draft can follow the sale.
// Voiding an issued paper must never reopen the original for rewriting.
import type { Bill, Change, House, Lang, Off, Order, Row, Trip } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import type { World } from '../base/line.ts'
import { same } from '../base/merge.ts'
import { rateOf, sumOf } from '../base/order-sum.ts'
import { sellerOf } from './sales.ts'
import { lineParts } from './shelf.ts'

type OrderEdit = NonNullable<Order['edits']>[number]
type OrderEditShot = OrderEdit['was']

export const editsSales = (house?: House) => house?.sellingPolicy?.editSoldInvoice ?? !!house?.sellingPolicy?.manualBuying
export const issued = (bill: Bill) => bill.way === 'in' && bill.state !== 'draft'
export function papersOf(here: World & Partial<Pick<Box, 'linked'>>, id: string) {
  return here.linked?.('bill', 'order', id) ?? here.all('bill').filter(bill => bill.order === id)
}
// Buying for an existing order must preserve its signed quote. Resolve the selection by line, even for repeated SKUs.
export function lineColour(order: Order, line: { id: string; stock?: string; colour?: string }) {
  return order.supplierPicks?.findLast(p => p.colour && p.line === line.id && p.stock === line.stock)?.colour ?? line.colour
}
export function invoiceLines(order: Order) {
  const rates = new Set(order.lines.map(line => rateOf(line.tax)))
  const single = rates.size === 1 ? [...rates][0] : undefined
  return {
    tax: single ?? '0',
    lines: order.lines.map(line => {
      const { id, words, count, price, off, tax } = line, colour = lineColour(order, line)
      return { id, words: colour ? words + ' · ' + colour : words, count, price,
        ...(off ? { off } : {}), ...(single === undefined ? { tax: rateOf(tax) } : {}) }
    }),
  }
}
export function draftFigures(order: Order) {
  return { ...invoiceLines(order), off: order.off, taxIn: order.taxIn, currency: order.currency,
    promo: order.promo && { code: order.promo.code, cents: order.promo.cents } }
}

// A positive difference leaves the shelf. Aggregate repeated lines and set components before moving anything.
export function soldDelta(here: World, was: Order, now: Order) {
  const delta = new Map<string, number>()
  for (const order of [was, now]) for (const line of order.lines) {
    for (const part of lineParts(here, line)) {
      delta.set(part.row, (delta.get(part.row) ?? 0) + (order === was ? -part.n : part.n))
    }
  }
  for (const [id, n] of delta) {
    const count = Math.round(n * 1000) / 1000
    if (count) delta.set(id, count)
    else delta.delete(id)
  }
  return delta
}

type Edit = Pick<Change, 'of' | 'item' | 'was' | 'now'>
export function balancedSale(here: World, was: Order, now: Order, bills: Bill[], edits: Edit[]) {
  const figures = draftFigures(now)
  for (const bill of bills) {
    if (bill.way !== 'in') continue
    const edit = edits.findLast(e => e.of === 'bill' && e.item === bill.id)
    const end = (edit ? edit.now : bill) as Bill | null
    if (!end || end.order !== now.id || !same(end, { ...end, ...figures })) return false
  }
  const delta = soldDelta(here, was, now)
  // Counted stock uses signed slips, batch stock uses trips. Direct writes must include the same movement.
  const slips = (item: Row | null) => (item?.slips ?? []).reduce((n, slip) => n + (slip.order === was.id ? slip.n : 0), 0)
  for (const edit of edits) {
    if (edit.of === 'row' && delta.has(edit.item)) {
      delta.set(edit.item, delta.get(edit.item)! + slips(edit.now as Row) - slips(edit.was as Row))
    }
    if (edit.of === 'trip' && !edit.was && edit.now) {
      const trip = edit.now as Trip
      if (trip.order === was.id && delta.has(trip.row) && (trip.do === 'in' || trip.do === 'out')) {
        delta.set(trip.row, delta.get(trip.row)! + (trip.do === 'in' ? trip.n : -trip.n))
      }
    }
  }
  return [...delta.values()].every(n => Math.abs(n) < 0.000001)
}

const cleanWhy = (v: unknown) => (typeof v === 'string' ? v.normalize('NFC').trim() : '')
const offLabel = (off: Off | undefined, sum: (n: number) => string) => (!off ? '—' : 'percent' in off ? `${off.percent}%` : sum(off.cents))

/** Canonical snapshot of editable fields on a finished sale for before/after edit history. */
export function editShot(order: Order): OrderEditShot {
  const seller = sellerOf(order)
  return {
    who: order.who,
    ...(order.row !== undefined ? { row: order.row } : {}),
    ...(seller ? { seller } : {}),
    ...(order.note !== undefined ? { note: order.note } : {}),
    ...(order.off !== undefined ? { off: order.off } : {}),
    ...(order.taxIn !== undefined ? { taxIn: order.taxIn } : {}),
    total: sumOf(order).all,
    lines: order.lines.map((line) => ({
      id: line.id,
      words: line.words,
      count: line.count,
      price: line.price,
      ...(line.off !== undefined ? { off: line.off } : {}),
      tax: rateOf(line.tax),
      ...(line.stock !== undefined ? { stock: line.stock } : {}),
    })),
  }
}

/** True when any editable finished-sale field (lines, discount, taxIn, currency, or seller) changed. */
export function hasSoldEdit(was: Order, now: Order): boolean {
  return (['lines', 'off', 'taxIn', 'currency'] as const).some((k) => !same(was[k], now[k])) || sellerOf(was) !== sellerOf(now)
}

/** Server-side immutability and completeness check for `order.edits`. */
export function wrongOrderEdits(was: Order | null, now: Order, meId: string, sold: boolean): 'fixed' | 'name' | undefined {
  const before = was?.edits ?? [], after = now.edits ?? []
  const mustAppend = !!was && was.state === 'over' && sold && hasSoldEdit(was, now)
  if (same(before, after)) return mustAppend ? 'fixed' : undefined
  if (!was || was.state !== 'over' || !sold) return 'fixed'
  if (after.length < before.length || !same(after.slice(0, before.length), before)) return 'fixed'
  if (mustAppend && after.length !== before.length + 1) return 'fixed'
  for (const entry of after.slice(before.length)) {
    if (entry.by !== meId) return 'name'
    const why = cleanWhy(entry.why)
    if (!why || why.length > 500 || typeof entry.at !== 'number' || !Number.isFinite(entry.at) || !entry.id?.trim()) return 'fixed'
  }
  const latest = after.at(-1)!
  if (!same(latest.was, editShot(was)) || !same(latest.now, editShot(now))) return 'fixed'
  return undefined
}

/** Short localized before→after lines summarizing what changed in one `OrderEdit`. */
export function diffOrderEdit(entry: Pick<OrderEdit, 'was' | 'now'>, personName: (id: string) => string, sum: (n: number) => string, lang: Lang): string[] {
  const vi = lang === 'vi', out: string[] = []
  const { was, now } = entry
  if (was.who !== now.who) out.push(`${vi ? 'Khách' : 'Customer'}: ${was.who || '—'} → ${now.who || '—'}`)
  if ((was.seller ?? '') !== (now.seller ?? '')) out.push(`${vi ? 'Người bán' : 'Seller'}: ${was.seller ? personName(was.seller) : '—'} → ${now.seller ? personName(now.seller) : '—'}`)
  if ((was.note ?? '') !== (now.note ?? '')) out.push(`${vi ? 'Ghi chú' : 'Note'}: ${was.note || '—'} → ${now.note || '—'}`)
  if (!same(was.off, now.off)) out.push(`${vi ? 'Giảm giá cả đơn' : 'Order discount'}: ${offLabel(was.off, sum)} → ${offLabel(now.off, sum)}`)
  if (!!was.taxIn !== !!now.taxIn) out.push(vi ? `Giá gồm thuế: ${was.taxIn ? 'Có' : 'Không'} → ${now.taxIn ? 'Có' : 'Không'}` : `Tax included: ${was.taxIn ? 'Yes' : 'No'} → ${now.taxIn ? 'Yes' : 'No'}`)
  const oldById = new Map(was.lines.map((l) => [l.id, l])), newById = new Map(now.lines.map((l) => [l.id, l]))
  for (const prev of was.lines) {
    const cur = newById.get(prev.id)
    if (!cur) { out.push(`${vi ? 'Bỏ dòng' : 'Removed'}: ${prev.words} (${prev.count} × ${sum(prev.price)})`); continue }
    if (!same(prev, cur)) {
      const bit = (l: OrderEditShot['lines'][number]) => `${l.count} × ${sum(l.price)}${l.off ? ` (-${offLabel(l.off, sum)})` : ''}${l.tax !== '0' ? ` (${l.tax}%)` : ''}`
      out.push(`${cur.words}: ${bit(prev)} → ${bit(cur)}`)
    }
  }
  for (const cur of now.lines) if (!oldById.has(cur.id)) out.push(`${vi ? 'Thêm dòng' : 'Added'}: ${cur.words} (${cur.count} × ${sum(cur.price)})`)
  if (was.total !== now.total) out.push(`${vi ? 'Tổng' : 'Total'}: ${sum(was.total)} → ${sum(now.total)}`)
  return out
}
