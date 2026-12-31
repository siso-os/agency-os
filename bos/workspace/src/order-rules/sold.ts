// A linked sales bill is the shop's tax paper. A draft can follow the sale.
// Voiding an issued paper must never reopen the original for rewriting.
import type { Bill, Change, House, Order, Row, Trip } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import type { World } from '../base/line.ts'
import { same } from '../base/merge.ts'
import { rateOf } from '../base/order-sum.ts'
import { lineParts } from './shelf.ts'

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
