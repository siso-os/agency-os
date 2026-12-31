// origin: a partner's rules, taken over and set on the box. What a marketplace pays out, held against its orders: what it is worth, less what they keep, has to be
// what came. A difference is said and never put into some other line. Their fees are one bill beside it, for they are no part of the sale.
import type { Box } from '../base/box.ts'
import { newId, type Order, type Report, type ReportLine } from '../base/model.ts'
import { newBill } from '../money/sums.ts'
import { mayPay, pay } from '../order-rules/acts.ts'
import { tillOf } from '../order-rules/pay.ts'
import type { World } from '../base/line.ts'
import type { Sheet } from '../sheets-in/study.ts'
import { dayKey } from '../fields/values.ts'
import { daysIn, headingsOf, headsIn, moneyIn, nameIn, plain } from './cells.ts'
import { feesOf } from './market.ts'
import { MARKET_NAMES, type Market } from './market-words.ts'
import { wasRead } from './settle.ts'
import { tally } from './report.ts'

type Column = 'id' | 'net' | 'gross' | 'fees' | 'on' | 'kind'
const NAMES: Record<Column, string[]> = {
  id: ['ma don hang', 'order id', 'order adjustment id', 'order number', 'order no', 'ordernumber', 'related order id'],
  net: ['tong tien da thanh toan', 'so tien thanh toan', 'tong so tien da thanh toan', 'total released amount', 'total settlement amount', 'settlement amount', 'payout amount', 'net amount', 'so tien quyet toan', 'tong so tien quyet toan', 'amount', 'so tien'],
  gross: ['gia san pham', 'tong tien hang', 'original product price', 'subtotal after seller discounts', 'total revenue', 'doanh thu', 'tong doanh thu'],
  fees: ['tong phi', 'total fees', 'tong phi giao dich', 'tong cac khoan phi'],
  on: ['ngay hoan thanh thanh toan', 'ngay thanh toan', 'payout completed date', 'order settled time', 'settled time', 'statement date', 'transaction date', 'ngay quyet toan'],
  kind: ['fee name', 'transaction type', 'ten phi', 'loai giao dich'],
}
const isFee = (name: string) => /^phi( |$)/.test(name) || /( |^)(fee|commission)$/.test(name)
export interface Paid { row: number; id: string; broken?: boolean; net: number; fees?: number; on?: string }
export function readPayout(sheets: readonly Sheet[], currency: string, today: string): { rows: Paid[]; on?: string } | { headings: string[] } {
  const found = headsIn(sheets, NAMES, (at) => at.id !== undefined && at.net !== undefined); if (!found) return { headings: headingsOf(sheets) }
  const { sheet, row, at } = found, body = sheet.cells.slice(row + 1), names = sheet.cells[row]!.map(plain), figures = (n: number | undefined) => moneyIn(body.map((line) => (n === undefined ? '' : line[n] ?? '')), currency, sheet.exact)
  const net = figures(at.net), each = (at.fees !== undefined ? [at.fees] : at.kind !== undefined ? [] : names.flatMap((name, n) => (isFee(name) && n !== at.net ? [n] : []))).map(figures), days = daysIn(body.map((line) => line[at.on ?? -1] ?? ''), currency, today), all = new Map<string, Paid>()
  for (const [n, line] of body.entries()) {
    const id = nameIn(line[at.id!]), cents = net[n]; if (!id || cents === undefined || /\s/.test(id)) continue
    // One of them writes a row for the sale and one for each fee of it: together they are the payout.
    const key = id === 'broken' ? `${n}` : id, had = all.get(key), fee = at.kind !== undefined ? Math.max(0, -cents) : each.length ? each.reduce((sum, one) => sum + Math.abs(one[n] ?? 0), 0) : undefined
    all.set(key, { row: had?.row ?? row + n + 2, id: id === 'broken' ? line[at.id!]!.trim() : id, ...(id === 'broken' ? { broken: true } : {}), net: (had?.net ?? 0) + cents, ...(fee === undefined ? {} : { fees: (had?.fees ?? 0) + fee }), ...(days[n] ? { on: days[n] } : had?.on ? { on: had.on } : {}) })
  }
  const on = [...all.values()].flatMap((one) => one.on ?? []).sort().at(-1)
  return { rows: [...all.values()], ...(on ? { on } : {}) }
}
/** Line by line against what is still to come for that order. `fee`: what they say they kept, else what the order file said. */
export function hold(here: World, rows: readonly Paid[], today: string): ReportLine[] {
  const orders = new Map(here.all('order').flatMap((one) => (one.market ? [[one.market.id, one] as const] : []))), till = tillOf(here)
  return rows.map((row): ReportLine => {
    const order: Order | undefined = row.broken ? undefined : orders.get(row.id), line = { row: row.row, name: row.id, cents: row.net }
    if (row.broken) return { ...line, is: 'refused', why: 'broken' }
    if (!order) return { ...line, is: 'unknown' }
    const on = row.on, base = { ...line, order: order.id }; if (on && on > today) return { ...base, is: 'refused', why: 'ahead' }
    if (on && on < order.market!.bought) return { ...base, is: 'refused', why: 'before' }
    const pot = till.order(order), fee = row.fees ?? feesOf(order.market?.fees), should = pot.owes - fee
    if (!pot.owes && pot.paid === row.net + fee) return { ...base, fee, should: 0, is: 'known', why: 'paid' }
    return { ...base, fee, should, is: row.net === should && pot.owes > 0 ? 'right' : 'differs' }
  })
}
export function savePayout(box: Box, market: Market, { rows, on: last }: { rows: readonly Paid[]; on?: string }, { file, mark, words }: { file: string; mark: string; words: string }): Report | undefined {
  if (wasRead(box, mark)) return undefined
  const today = dayKey(Date.now()), on = last && last <= today ? last : today, { currency } = box.one('house', 'house')!, lines: ReportLine[] = []; let report: Report | undefined
  box.quietly(() => {
    for (const line of hold(box, rows, today)) {
      const gross = (line.cents ?? 0) + (line.fee ?? 0), paid = { order: line.order!, way: 'transfer' as const, amount: gross, on }
      if (line.is !== 'right') { lines.push(line); continue }
      lines.push(mayPay(box, paid) || typeof pay(box, paid) === 'string' ? { ...line, is: 'refused', why: 'pay' } : line)
    }
    const { fees } = tally(lines), kept = fees ? newBill(box.all('bill'), 'out', currency, box.me, { who: MARKET_NAMES[market], lines: [{ id: newId(), words, count: 1, price: fees }], tax: '0', sent: on, due: on, state: 'sent', note: file }) : undefined
    if (kept) box.put('bill', kept)
    report = box.put('report', { id: newId(), of: 'payout', from: market, file, mark, on, currency, lines, ...(fees ? { fees } : {}), ...(kept ? { bill: kept.id } : {}), by: box.me, at: Date.now() })
  })
  return report
}
