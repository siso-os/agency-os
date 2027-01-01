// @vitest-environment jsdom
// The figures at the head of Home: what stands behind each is counted from real rows, and with too little behind it nothing is drawn and no percentage is said.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { KpiRow, KpiSpark, softPath } from '../src/analytics/index.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Held, Order, Role } from '../workspace/src/base/model.ts'
import { bookOf } from '../workspace/src/cash/book.ts'
import { glance, saysOf, useShopWords } from '../workspace/src/home/shop-says.tsx'
import { daysOf, eveningsOf, shopMoneyOf } from '../workspace/src/home/today.ts'
import { closedTo } from '../workspace/src/roles/sees.ts'
import { salesOf } from '../workspace/src/today/sales.ts'

const DAY = 86_400_000, NOW = new Date(2026, 11, 29, 12, 0).getTime()
/** So many days before, at that hour. */
const on = (days: number, hour: number) => new Date(2026, 11, 29 - days, hour, 0).getTime()
let n = 0
const order = (price: number, at: number, more: Partial<Order> = {}): Order => { const id = `o${++n}`; return { id, number: id, state: 'over', currency: 'VND', who: 'Khách', by: 'owner', at, lines: [{ id: 'l1', words: 'Ghế', count: 1, price, tax: '0' }], steps: [{ id: `s${id}`, to: 'over', by: 'owner', at }], ...more } }
const bill = (price: number, due: string): Bill => { const id = `b${++n}`; return { id, way: 'in', number: id, who: id, currency: 'VND', sent: '2026-10-01', due, state: 'sent', by: 'owner', at: NOW - 60 * DAY, tax: '0', lines: [{ id: 'l1', words: 'Hàng', count: 1, price }] } }
const boxOf = (held: Partial<Held>, book?: { on: string; cash: number; bank: number }) => new Box(memorySource(), {
  house: [{ id: 'house', name: 'Tiệm', mark: 'Store', look: 'moss', mode: 'light', currency: 'VND', zone: 'UTC', lang: 'vi', ground: '', places: [], me: 'owner', ...(book ? { book } : {}) }],
  person: [{ id: 'owner', name: 'Trần Minh Đức', role: 'Chủ', team: '', email: '', access: 'owner', presence: 'here' }], ...held })
const soldOn = (order: Order[]) => daysOf(salesOf(boxOf({ order })), 'VND', NOW)
const tile = (box: Box, id: string) => shopMoneyOf(box, NOW).find((one) => one.id === id)!

describe('what stands behind a figure', () => {
  it('draws whole days, keeps beside them what was there by this hour, and ends on the figure itself', () => {
    const orders = [...Array.from({ length: 20 }, (_, d) => order(1_000, on(d, 9))), order(9_000, on(7, 18)), order(500, on(0, 11)), order(700, on(0, 15))]
    const { days } = soldOn(orders)
    expect(days).toHaveLength(14)
    expect(days.at(-1)).toMatchObject({ cents: 1_500, many: 2 })
    expect(days.at(-8)).toMatchObject({ cents: 10_000, many: 2, byNow: { cents: 1_000, many: 1 } })
    const today = tile(boxOf({ order: orders }), 'today')
    expect(today.line!.at(-1)!.cents).toBe(today.cents)
    expect(today.was!.cents).toBe(1_000)
  })
  it('begins on the day of the first sale', () => {
    expect(soldOn([order(1_000, on(5, 18)), order(1_000, on(3, 9))]).days).toHaveLength(6)
    expect(soldOn([])).toMatchObject({ days: [], first: undefined })
  })
  it('leaves out other money, what was cancelled and what is still to come', () => {
    const { days } = soldOn([order(1_000, on(13, 9)), order(5_000, on(0, 9), { currency: 'USD' }), order(5_000, on(0, 9), { state: 'cancelled' }), order(5_000, NOW + DAY)])
    expect(days.at(-1)).toMatchObject({ cents: 0, many: 0 })
  })
  it('lets the month grow day by day to its figure, over the whole of the one before', () => {
    const month = tile(boxOf({ order: [order(300, on(0, 9)), order(200, on(20, 9)), order(1_000, on(40, 9)), order(2_000, on(31, 9))] }), 'month')
    expect(month.line).toHaveLength(29)
    expect(month.line!.at(-1)!.cents).toBe(month.cents); expect(month.cents).toBe(500)
    expect(month.under!.at(-1)).toBe(3_000); expect(month.under![0]).toBe(0)
    expect(tile(boxOf({ order: [order(300, on(0, 9))] }), 'month').under).toBeUndefined()
  })
})
describe('how a figure compares', () => {
  it('says a percentage against the same day last week, once enough was sold then', () => {
    const then = [1, 2, 3].map((hour) => order(1_000, on(7, 8 + hour))), before = [order(1_000, on(10, 9))]
    expect(tile(boxOf({ order: [...before, ...then, order(6_000, on(0, 9))] }), 'today').was).toMatchObject({ cents: 3_000, percent: 100 })
    const few = tile(boxOf({ order: [...before, then[0]!, order(6_000, on(0, 9))] }), 'today').was!
    expect(few.cents).toBe(1_000); expect(few.percent).toBeUndefined()
  })
  it('never says −100% to a morning on which nothing is sold yet', () => {
    const was = tile(boxOf({ order: [order(1_000, on(10, 9)), ...[9, 10, 11].map((hour) => order(1_000, on(7, hour)))] }), 'today').was!
    expect(was.cents).toBe(3_000); expect(was.percent).toBeUndefined()
  })
  it('says what yesterday brought while nothing is sold yet, and nothing of it once something is', () => {
    const before = [order(1_000, on(10, 9)), order(4_000, on(1, 15))]
    expect(tile(boxOf({ order: before }), 'today')).toMatchObject({ cents: 0, eve: { cents: 4_000, at: on(1, 12), ago: 1 } })
    expect(tile(boxOf({ order: [...before, order(500, on(0, 9))] }), 'today').eve).toBeUndefined()
    // Last week had sold by this hour: then that is the measure.
    expect(tile(boxOf({ order: [...before, order(500, on(7, 9))] }), 'today')).toMatchObject({ was: { cents: 500 } }); expect(tile(boxOf({ order: [...before, order(500, on(7, 9))] }), 'today').eve).toBeUndefined()
    // Closed yesterday: the last day that sold, by its name.
    const shut = tile(boxOf({ order: [order(1_000, on(10, 9)), order(4_000, on(3, 15))] }), 'today')
    expect(shut.eve).toMatchObject({ at: on(3, 12), ago: 3 })
    const said = (one: typeof shut) => {
      const at = document.createElement('div'), root = createRoot(at), Says = () => h('p', null, saysOf(one, useShopWords(), 'VND').secondary as string)
      act(() => root.render(h(BoxContext, { value: boxOf({}) }, h(Says)))); const words = at.textContent!; act(() => root.unmount()); return words
    }
    expect(said(tile(boxOf({ order: before }), 'today'))).toMatch(/Yesterday: |Hôm qua: /); expect(said(shut)).not.toMatch(/Yesterday|Hôm qua/)
    expect(tile(boxOf({ order: [] }), 'today').eve).toBeUndefined()
  })
  it('measures no month against one they were open for only a part of', () => {
    const some = (from: number) => Array.from({ length: from }, (_, d) => order(1_000, on(d, 9)))
    expect(tile(boxOf({ order: some(40) }), 'month').was).toBeUndefined()
    expect(tile(boxOf({ order: some(70) }), 'month').was!.percent).toBe(0)
  })
  it('draws nothing for a new business: a figure, and how many sales it is made of', () => {
    const today = tile(boxOf({ order: [order(1_000, on(0, 9))] }), 'today')
    expect(today).toMatchObject({ cents: 1_000, many: 1 }); expect(today.line).toBeUndefined(); expect(today.was).toBeUndefined()
  })
})
it('says how old the money is that is late, and the ages come to the sum', () => {
  const owed = tile(boxOf({ bill: [bill(300, '2026-12-27'), bill(200, '2026-12-09'), bill(100, '2026-09-01'), bill(999, '2027-01-20')] }), 'owed')
  expect(owed.late).toMatchObject({ papers: 3, days: 119 })
  expect(owed.late!.ages.map((one) => one.cents)).toEqual([300, 200, 0, 100])
  expect(owed.late!.ages.reduce((sum, one) => sum + one.cents, 0)).toBe(owed.cents)
  expect(tile(boxOf({}), 'owed').late).toBeUndefined()
})
it('follows the cash book evening by evening from the day it was opened, and ends on what there is now', () => {
  const box = boxOf({ transfer: [], bill: [{ ...bill(500, '2026-12-20'), state: 'paid', paid: '2026-12-20' }] }, { on: '2026-12-15', cash: 1_000, bank: 2_000 }), book = bookOf(box), line = eveningsOf(book, NOW)
  expect(line).toHaveLength(15)
  expect(line[0]!.cents).toBe(3_000); expect(line.at(-1)!.cents).toBe(3_500)
  expect(line.map((one) => one.cents)).toEqual([3_000, 3_000, 3_000, 3_000, 3_000, ...Array.from({ length: 10 }, () => 3_500)])
  expect(eveningsOf(bookOf(boxOf({})), NOW)).toEqual([])
})
it('writes a sum whole while it is one glance long', () => {
  expect(glance(7_895_045, 'USD')).toMatch(/78[.,]950/); expect(glance(8_500_000, 'VND').replace(/\s/g, ' ')).toMatch(/8[.,]500[.,]000/)
  expect(glance(1_926_000_000, 'VND').length).toBeLessThan(12)
})
it('draws no peak that was not there', () => {
  const heights = [...softPath([0, 0, 10, 10, 0, 3]).matchAll(/-?\d+(?:\.\d+)? (-?\d+(?:\.\d+)?)/g)].map((one) => Number(one[1]))
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(2); expect(Math.max(...heights)).toBeLessThanOrEqual(30)
})
it('is one link to the page behind each figure, and says the whole sum to whoever hears it', () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const host = document.createElement('div'), root = createRoot(host)
  act(() => root.render(h(KpiRow, { label: 'Money', children: [1, 2, 3, 4, 5].map((id) => h(KpiSpark, { key: id, label: `Sum ${id}`, value: id * 1_000, full: `${id}.000 ₫`, href: `#/orders/${id}`, secondary: '3 sales', parts: [{ words: 'Mon: 1', value: 1 }, { words: 'Now: 2', value: 2, now: true }] })) })))
  expect(host.querySelector('[role=list]')!.getAttribute('data-many')).toBe('5')
  const links = [...host.querySelectorAll('a')]
  expect(links.map((one) => one.getAttribute('href'))).toEqual([1, 2, 3, 4, 5].map((id) => `#/orders/${id}`))
  expect(links[2]!.querySelector('.sr-only')!.textContent).toBe('Sum 3: 3.000 ₫.')
  act(() => root.render(h(KpiRow, { label: 'Money', children: [] })))
  expect(host.innerHTML).toBe('')
  act(() => root.unmount())
})

// A sale is an order or an invoice, so a role that reads only one of the two is told no sum of sales. Before, reading the orders was enough.
describe('who is told the sales tiles', () => {
  const all = { sees: 'all', add: true, change: false } as const
  const seatOf = (parts: Role['parts']) => {
    const box = boxOf({ order: [order(300_000, on(0, 9))], role: [{ id: 'r', name: 'R', icon: 'Users', order: 1, opens: [], parts, tables: {}, by: 'owner', at: NOW }] })
    box.put('person', { ...box.one('person', 'owner')!, id: 'staff', access: 'member', roles: ['r'] })
    return new Box(memorySource(), Object.assign(Object.fromEntries(['house', 'person', 'order', 'role'].map((kind) => [kind, box.all(kind as 'house')])), { house: [{ ...box.one('house', 'house')!, me: 'staff' }] }) as Partial<Held>)
  }
  const sales = (box: Box) => shopMoneyOf(box, NOW).map((one) => one.id).filter((id) => id === 'today' || id === 'month')
  it('a role that reads orders and invoices has both tiles', () => {
    const box = seatOf({ orders: all, bills: all })
    expect(closedTo(box, 'staff', ['order'], 'money')).toBeNull()
    expect(sales(box)).toEqual(['today', 'month'])
  })
  it('a role that reads orders only read the orders whole, and has neither', () => {
    const box = seatOf({ orders: all })
    expect(closedTo(box, 'staff', ['order'], 'money')).toBeNull()
    expect(sales(box)).toEqual([])
  })
})
