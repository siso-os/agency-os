// Whoever rings a customer about money that is late names the right sum: every order once, however many invoices it has, less what they have too much
// elsewhere, in one currency, and never another sum than "Who owes" has. Worked out by hand beside each.
import { describe, expect, it } from 'vitest'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Person, Row, Table } from '../workspace/src/base/model.ts'
import { everyDue } from '../workspace/src/calls/who.ts'
import { debtors } from '../workspace/src/debts/owed.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { openBills, owedOf, potNow } from '../workspace/src/order-rules/pay.ts'
import { salesOf, takeBack } from '../workspace/src/order-rules/sales.ts'

const TODAY = '2026-06-16', at = (day: string, hour = 12) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`), NOW = at(TODAY), base = { by: 'ann', at: at('2026-05-01') }
const ANN: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Shop', email: 'ann@shop.test', access: 'owner', presence: 'here' }
const TABLE: Table = { ...base, id: 'customers', name: 'Customers', one: 'Customer', icon: 'Users', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }] }
const KAY: Row = { ...base, id: 'kay', table: 'customers', order: 1, made: 1, values: { name: 'Kay', phone: '+44 20 7946 0110' } }

function shopOf() {
  const box = new Box(memorySource(), { house: [{ ...HOUSE, currency: 'USD', me: 'ann', book: { on: '2026-05-01', cash: 0, bank: 0 } }], person: [ANN], table: [TABLE], row: [KAY] }); box.me = 'ann'
  return {
    box,
    order: (id: string, count: number, price: number, currency = 'USD') => box.put('order', newOrder(box, { id, number: id.toUpperCase(), who: 'Kay', row: 'kay', currency, state: 'over', at: at('2026-05-10', 10), steps: [{ id: `${id}-1`, to: 'confirmed', by: 'ann', at: at('2026-05-10', 10) }, { id: `${id}-2`, to: 'over', by: 'ann', at: at('2026-05-10', 11) }], lines: [newLine({ id: `${id}-l`, words: 'Chair', count, price })] })),
    bill: (number: string, cents: number, due: string, more: Partial<Bill> = {}) => box.put('bill', { id: number, way: 'in', number, who: 'Kay', row: 'kay', lines: [{ id: `${number}-l`, words: 'Chair', count: 1, price: cents }], tax: '0', currency: 'USD', sent: '2026-05-10', due, state: 'sent', by: 'ann', at: at('2026-05-10', 12), ...more }),
    paid: (id: string, amount: number, on: { order?: string; bill?: string }) => box.put('payment', { id, dir: 'in', way: 'transfer', for: 'part', amount, currency: 'USD', ...on, on: '2026-05-20', by: 'ann', at: at('2026-05-20', 14) }),
  }
}
const ring = (box: Box) => everyDue(box, NOW).find((one) => one.id === 'kay' && one.why === 'late')
/** What "Who owes" has of them, what whoever rings reads, and the day on the row of their page: `[late, not late, invoice]`, `[late, invoices]`, day. */
const three = (box: Box) => { const own = owedOf(box, 'USD', TODAY).customers.find((one) => one.row === 'kay'), one = ring(box); return { owes: [own?.late ?? 0, own?.soon ?? 0, own?.pieces[0]?.number], rings: [one?.amount ?? 0, one?.thing], day: salesOf(box)[0]?.due } }
const over = (box: Box, currency = 'USD') => debtors(box, TODAY).find((one) => one.to === 'kay' && one.currency === currency)?.over ?? 0

describe('what is late, as whoever rings reads it', () => {
  it('counts an order once when two of its invoices are late', () => {
    const { box, order, bill, paid } = shopOf()
    order('o1', 3, 10_000); bill('INV-1', 15_000, '2026-05-24', { order: 'o1' }); bill('INV-2', 15_000, '2026-06-01', { order: 'o1' }); paid('p1', 5_000, { order: 'o1' })
    const one = ring(box) // 300.00 - 50.00, and not twice that
    expect([one?.amount, one?.currency, one?.thing, over(box)]).toEqual([25_000, 'USD', 'INV-1, INV-2', 25_000])
  })
  it('takes off what came back as a credit, and rings nobody whose credit covers it', () => {
    const { box, order, bill, paid } = shopOf()
    bill('INV-3', 20_000, '2026-05-24'); order('o2', 2, 8_000); paid('p2', 16_000, { order: 'o2' })
    expect(ring(box)?.amount).toBe(20_000)
    expect(takeBack(box, 'o2', [{ line: 'o2-l', count: 1 }], { why: 'Damaged', way: 'credit', shelf: false })).toBeUndefined()
    expect([ring(box)?.amount, over(box)]).toEqual([12_000, 12_000]) // 200.00 - 80.00
    bill('INV-3', 8_000, '2026-05-24'); expect([ring(box), over(box)]).toEqual([undefined, 0])
  })
  it('names the invoices of the one currency it adds up, the longest late first', () => {
    const { box, bill } = shopOf()
    bill('INV-4', 9_000, '2026-05-20'); bill('INV-5', 7_000, '2026-06-01', { currency: 'EUR' }); bill('INV-6', 1_000, '2026-06-02')
    const one = ring(box); expect([one?.amount, one?.currency, one?.thing]).toEqual([10_000, 'USD', 'INV-4, INV-6'])
  })
  it('asks of an order that is paid in parts only for the parts whose day has gone by, and of nobody whose invoice is not due', () => {
    const { box, order, bill } = shopOf()
    order('o3', 1, 30_000); box.patch('order', 'o3', { parts: [{ on: '2026-06-01', cents: 10_000 }, { on: '2026-07-01', cents: 20_000 }] }); bill('INV-7', 30_000, '2026-06-01', { order: 'o3' })
    expect([ring(box)?.amount, over(box)]).toEqual([10_000, 10_000])
    const other = shopOf(); other.bill('INV-8', 5_000, '2026-06-30'); expect(ring(other.box)).toBeUndefined()
  })
})

describe('an order with two invoices', () => {
  const two = (first: [due: string, cents: number], second: [due: string, cents: number]) => { const all = shopOf(); all.order('o1', 3, 10_000); all.bill('INV-1', first[1], first[0], { order: 'o1' }); all.bill('INV-2', second[1], second[0], { order: 'o1' }); return all }
  it('is late from the day of the earliest one that is not paid, wherever that one stands', () => {
    const { box } = two(['2026-07-01', 15_000], ['2026-06-01', 15_000])
    expect(three(box)).toEqual({ owes: [30_000, 0, 'INV-2'], rings: [30_000, 'INV-2'], day: '2026-06-01' })
  })
  it('is not late any more once the late one is paid: the day of the other counts, and nobody rings', () => {
    const { box, paid } = two(['2026-06-01', 15_000], ['2026-07-01', 15_000]); expect(three(box)).toEqual({ owes: [30_000, 0, 'INV-1'], rings: [30_000, 'INV-1'], day: '2026-06-01' })
    paid('p1', 15_000, { order: 'o1', bill: 'INV-1' }); expect(three(box)).toEqual({ owes: [0, 15_000, 'INV-2'], rings: [0, undefined], day: '2026-07-01' })
  })
  it('is late when what was paid is the one that is not due yet', () => {
    const { box, paid } = two(['2026-07-01', 15_000], ['2026-06-01', 15_000]); paid('p1', 15_000, { order: 'o1', bill: 'INV-1' })
    expect(three(box)).toEqual({ owes: [15_000, 0, 'INV-2'], rings: [15_000, 'INV-2'], day: '2026-06-01' })
  })
  it('money that names no invoice covers the one that is due first', () => {
    const { box, paid } = two(['2026-07-01', 15_000], ['2026-06-01', 15_000]); paid('p1', 14_000, { order: 'o1' }); expect(three(box).owes).toEqual([16_000, 0, 'INV-2'])
    paid('p2', 1_000, { order: 'o1' }); expect(three(box)).toEqual({ owes: [0, 15_000, 'INV-1'], rings: [0, undefined], day: '2026-07-01' })
  })
  it('money that was taken back again covers nothing', () => {
    const { box, paid } = two(['2026-06-01', 15_000], ['2026-07-01', 15_000]); paid('p1', 15_000, { order: 'o1', bill: 'INV-1' })
    box.put('payment', { id: 'p2', dir: 'back', way: 'transfer', for: 'part', amount: 15_000, currency: 'USD', order: 'o1', bill: 'INV-1', turns: 'p1', why: 'It bounced', on: '2026-05-22', by: 'ann', at: at('2026-05-22', 9) })
    expect(three(box)).toEqual({ owes: [30_000, 0, 'INV-1'], rings: [30_000, 'INV-1'], day: '2026-06-01' })
  })
  it('gives them as they stand where they are all paid and the order still owes the rest', () => {
    const { box, paid } = two(['2026-07-01', 10_000], ['2026-06-01', 10_000]); paid('p1', 20_000, { order: 'o1' })
    expect([openBills(potNow(box, box.one('order', 'o1')!)).map((one) => one.number), owedOf(box, 'USD', TODAY).total]).toEqual([['INV-1', 'INV-2'], 10_000])
  })
})
