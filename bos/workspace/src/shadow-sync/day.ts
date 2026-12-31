// origin: siso build. One finished day of the business's own books, as the daily ledger the comparison reads. It only reads.
// Everything counts on the day it happened: a sale when it was sold, a return when it came back, money when it came in. An older order that was paid
// today is therefore in today's ledger too, with nothing sold.
import type { Box } from '../base/box.ts'
import type { Bill, Order, Payment, Row, Table } from '../base/model.ts'
import { ShadowSyncError, type DailyLedgerSnapshot, type SnapshotOrderEntry, type SnapshotStockEntry } from './model.ts'
import { buildDailyLedgerSnapshot } from './parity.ts'
import { assertValidLocalDay } from './schedule.ts'

/** The rules of the house that this unit does not own. The host hands them over, so there is one sum for an order and not two. */
export interface DayRules {
  dayKey(at: number): string
  /** It was really sold: no draft, and not cancelled. */ isBought(order: Order): boolean
  /** What is to be paid, tax in it, and what came off before that. */ sumOf(order: Order): { all: number; off: number }
  billSum(bill: Bill): { all: number; off: number }
  returned(order: Order): { all: number }
  /** Without the payments that were taken back, and without what took them back. */ standing(payments: Payment[]): Payment[]
  /** It is off a debt, and no money moved for it. */ instead(payment: Payment): boolean
  /** How many there were when that day closed. Undefined: nobody had counted it yet. */ levelAt(table: Table, row: Row, day: string): number | undefined
}

type Money = { -readonly [Field in keyof Omit<SnapshotOrderEntry, 'orderId' | 'netRevenueVnd'>]: bigint }
const nothing = (): Money => ({ grossSalesVnd: 0n, discountVnd: 0n, returnsVnd: 0n, cashCollectedVnd: 0n, bankCollectedVnd: 0n, codCollectedVnd: 0n })

export function dayOfBooks(box: Pick<Box, 'all' | 'one'>, rules: DayRules, asked: string): DailyLedgerSnapshot {
  const localDay = assertValidLocalDay(asked), house = box.one('house', 'house'), books = new Map<string, Money>()
  if (house?.currency !== 'VND') throw new ShadowSyncError('INVALID_MONEY', 'Only books kept in VND can be compared to the đồng.')
  const on = (number: string) => { const had = books.get(number) ?? nothing(); books.set(number, had); return had }
  const ours = (one: { currency: string }, number: string) => { if (one.currency !== 'VND') throw new ShadowSyncError('INVALID_MONEY', `${number} is in ${one.currency}, and only VND can be compared.`) }
  const sold = (number: string, { all, off }: { all: number; off: number }) => { const line = on(number); line.grossSalesVnd += BigInt(all) + BigInt(off); line.discountVnd += BigInt(off) }

  const numbers = new Set<string>()
  const named = (number: string) => { if (numbers.has(number)) throw new ShadowSyncError('DUPLICATE_ORDER_ID', `Two sales have the number ${number}.`); numbers.add(number); return number }
  for (const order of box.all('order')) {
    if (!rules.isBought(order)) continue
    const number = named(order.number), back = order.back ?? []
    if (rules.dayKey(order.at) === localDay) { ours(order, number); sold(number, rules.sumOf(order)) }
    if (!back.some((one) => rules.dayKey(one.at) === localDay)) continue
    ours(order, number)
    const until = (some: typeof back) => BigInt(rules.returned({ ...order, back: some }).all)
    on(number).returnsVnd += until(back.filter((one) => rules.dayKey(one.at) <= localDay)) - until(back.filter((one) => rules.dayKey(one.at) < localDay))
  }
  // A bill nobody made from an order is a sale by itself.
  for (const bill of box.all('bill')) {
    if (bill.way !== 'in' || (bill.state !== 'sent' && bill.state !== 'paid') || (bill.order && box.one('order', bill.order))) continue
    const number = named(bill.number)
    if (bill.sent === localDay) { ours(bill, number); sold(number, rules.billSum(bill)) }
  }

  const carried = box.all('transit').filter((one) => one.how === 'carrier' && !one.off)
  for (const pay of rules.standing(box.all('payment'))) {
    if (rules.instead(pay) || (pay.on ?? rules.dayKey(pay.at)) !== localDay) continue
    const bill = box.one('bill', pay.bill), order = box.one('order', pay.order ?? bill?.order), number = order?.number ?? bill?.number
    if (bill?.way === 'out' && !order) continue
    if (!number) throw new ShadowSyncError('INVALID_INPUT', `Payment ${pay.id} belongs to no sale.`)
    ours(pay, number)
    const byDriver = carried.some((one) => ((order && one.order === order.id) || (bill && one.bill === bill.id)) && pay.at >= one.at && !one.before?.includes(pay.id))
    on(number)[byDriver ? 'codCollectedVnd' : pay.way === 'cash' ? 'cashCollectedVnd' : 'bankCollectedVnd'] += BigInt(pay.dir === 'in' ? pay.amount : -pay.amount)
  }

  const stockBySku: SnapshotStockEntry[] = []
  for (const table of box.all('table')) {
    if (!table.stock || !table.sell) continue
    for (const row of box.all('row')) {
      if (row.table !== table.id) continue
      const level = rules.levelAt(table, row, localDay)
      if (level === undefined) continue
      // One without a code stays in, under its own id: left out, a hole in the books would look like a match.
      const code = table.sell.code ? String(row.values[table.sell.code] ?? '').trim() : '', sku = code || `row:${row.id}`
      if (!Number.isSafeInteger(level)) throw new ShadowSyncError('INVALID_QUANTITY', `${sku} has ${level} on the shelf, and only whole pieces can be compared.`)
      stockBySku.push({ sku, onHandQty: BigInt(level) })
    }
  }

  return buildDailyLedgerSnapshot({
    source: 'agency_os', businessId: house.name, localDay, stockBySku,
    orders: [...books].map(([orderId, one]) => ({ orderId, ...one, netRevenueVnd: one.grossSalesVnd - one.discountVnd - one.returnsVnd })),
  })
}
