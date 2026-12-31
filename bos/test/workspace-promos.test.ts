// origin: siso build. Promo and discount codes: fixed or percent, date window, total and per-customer caps, min sum, goods scope, till/shop/order/bill/profit integration, and below-cost yes-guard.
import { afterEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import type { Drawer, House, Order, OrderLine, Person, PromoCode, Start } from '../workspace/src/base/model.ts'
import { applyPromo, recut } from '../workspace/src/goods-prices/promos.ts'
import { billFor } from '../workspace/src/order-rules/acts.ts'
import { sumOf } from '../workspace/src/order-rules/order.ts'
import { earnedOf } from '../workspace/src/profit/earned.ts'
import { sell } from '../workspace/src/till/acts.ts'
import { came, edit, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

const HOUSE: House = { id: 'house', name: 'Oak Studio', look: 'slate', mode: 'light', currency: 'USD', zone: 'UTC', lang: 'en', ground: 'plain', places: ['goods', 'orders', 'till', 'money'], me: 'ann' }
const ANN: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Ops', email: 'ann@oak.test', access: 'owner' }
const openBox = async (start: Start) => Box.open({ read: async () => start, write: async () => {} }, () => start)

const TABLE = {
  id: 't-goods', name: 'Goods', one: 'good', icon: 'Package', order: 0, by: 'ann', at: 1,
  stock: { field: 'f-qty', cost: 'f-cost', moves: [] },
  fields: [
    { id: 'f-name', name: 'Name', type: 'text' as const },
    { id: 'f-qty', name: 'Qty', type: 'number' as const },
    { id: 'f-price', name: 'Price', type: 'money' as const },
    { id: 'f-cost', name: 'Cost', type: 'money' as const },
  ],
  views: [{ id: 'v1', name: 'All', kind: 'grid' as const, tests: [], sort: [], hidden: [] }],
}
const ROWS = [
  { id: 'g-coffee', table: 't-goods', order: 0, values: { 'f-name': 'Coffee', 'f-price': 100, 'f-cost': 60 }, by: 'ann', at: 1, made: 1 },
  { id: 'g-mug', table: 't-goods', order: 1, values: { 'f-name': 'Mug', 'f-price': 50, 'f-cost': 20 }, by: 'ann', at: 1, made: 1 },
]

describe('promo and discount codes (goods-07)', () => {
  it('enforces fixed/percent, date window, total and per-customer caps, min sum, and specific goods', async () => {
    const promos: PromoCode[] = [
      { id: 'p1', code: 'SAVE20', off: { percent: '20' }, from: '2026-12-01', until: '2026-12-31', maxAll: 2, maxEach: 1, minSum: 10000, goods: ['g-coffee'], by: 'ann', at: 1 },
      { id: 'p2', code: 'FLAT15', off: { cents: 1500 }, by: 'ann', at: 1 },
    ]
    const prevOrder: Order = {
      id: 'o-prev', number: '1001', who: 'Bao', row: 'c-bao',
      lines: [{ id: 'l1', words: 'Coffee', count: 1, price: 10000, tax: '0', stock: 'g-coffee' }],
      off: { cents: 2000 }, promo: { code: 'SAVE20', cents: 2000 }, currency: 'USD', state: 'over', steps: [], by: 'ann', at: 1,
    }
    const box = await openBox({ house: [{ ...HOUSE, promos }], person: [ANN], table: [TABLE], row: ROWS, order: [prevOrder] })
    const coffeeLine: OrderLine = { id: 'l1', words: 'Coffee', count: 1, price: 10000, tax: '0', stock: 'g-coffee' }
    const mugLine: OrderLine = { id: 'l2', words: 'Mug', count: 1, price: 5000, tax: '0', stock: 'g-mug' }

    // Date window
    expect(applyPromo(box, 'save20', { lines: [coffeeLine], customer: ['c-new'], today: '2026-11-30' })).toMatchObject({ ok: false, why: 'early' })
    expect(applyPromo(box, 'save20', { lines: [coffeeLine], customer: ['c-new'], today: '2027-01-01' })).toMatchObject({ ok: false, why: 'expired' })
    // Goods scope
    expect(applyPromo(box, 'save20', { lines: [mugLine], customer: ['c-new'], today: '2026-12-10' })).toMatchObject({ ok: false, why: 'goods' })
    // Min sum
    expect(applyPromo(box, 'save20', { lines: [{ ...coffeeLine, price: 8000 }], customer: ['c-new'], today: '2026-12-10' })).toMatchObject({ ok: false, why: 'minSum' })
    // Per-customer cap
    expect(applyPromo(box, 'save20', { lines: [coffeeLine], customer: ['c-bao'], today: '2026-12-10' })).toMatchObject({ ok: false, why: 'limitEach' })
    // Valid for a new customer -> 20% of 10000 = 2000c
    expect(applyPromo(box, 'save20', { lines: [coffeeLine, mugLine], customer: ['c-mai'], today: '2026-12-10' })).toMatchObject({ ok: true, code: 'SAVE20', cents: 2000 })
    // Nobody named yet: a code that counts for each customer waits until it knows who
    expect(applyPromo(box, 'save20', { lines: [coffeeLine], today: '2026-12-10' })).toMatchObject({ ok: false, why: 'who' })
    // The basket changed after the code was typed: it takes its share of what lies there now, and goes when nothing of it is left
    const had = { code: 'SAVE20', cents: 2000 }
    expect(recut(box, had, { lines: [{ ...coffeeLine, count: 3 }], customer: ['c-mai'], today: '2026-12-10' })).toEqual({ off: { cents: 6000 }, promo: { code: 'SAVE20', cents: 6000 } })
    expect(recut(box, had, { lines: [mugLine], customer: ['c-mai'], today: '2026-12-10' })).toEqual({ off: undefined, promo: undefined })
    // Fixed amount code works on any goods
    expect(applyPromo(box, 'flat15', { lines: [mugLine], customer: ['c-mai'], today: '2026-12-10' })).toMatchObject({ ok: true, code: 'FLAT15', cents: 1500 })
  })

  it('refuses discounts that go below cost unless a person explicitly says yes', async () => {
    const promos: PromoCode[] = [{ id: 'p-big', code: 'HALF', off: { percent: '50' }, by: 'ann', at: 1 }]
    const box = await openBox({ house: [{ ...HOUSE, promos }], person: [ANN], table: [TABLE], row: ROWS })
    // Coffee price = 10000c, cost = 6000c; 50% off -> 5000c (< 6000c cost!)
    const line: OrderLine = { id: 'l1', words: 'Coffee', count: 1, price: 10000, tax: '0', stock: 'g-coffee' }

    const blocked = applyPromo(box, 'HALF', { lines: [line], today: '2026-12-10' })
    expect(blocked).toMatchObject({ ok: false, why: 'belowCost', cost: 6000, after: 5000 })

    // With explicit owner yes -> allowed!
    const approved = applyPromo(box, 'HALF', { lines: [line], today: '2026-12-10', belowCostYes: { by: 'ann', at: 10 } })
    expect(approved).toMatchObject({ ok: true, code: 'HALF', cents: 5000, belowCost: true })
  })

  it('shows the promo on the bill and counts it in profit after a till sale', async () => {
    const promos: PromoCode[] = [{ id: 'p1', code: 'VIP10', off: { percent: '10' }, by: 'ann', at: 1 }]
    const drawer: Drawer = { id: 'dr1', till: 'Main', currency: 'USD', by: 'ann', at: 1, float: 0, moves: [] }
    const box = await openBox({ house: [{ ...HOUSE, promos }], person: [ANN], table: [TABLE], row: ROWS, drawer: [drawer] })
    const line: OrderLine = { id: 'l1', words: 'Coffee', count: 1, price: 10000, tax: '0', stock: 'g-coffee' }
    const applied = applyPromo(box, 'VIP10', { lines: [line], today: '2026-12-10' })
    expect(applied.ok).toBe(true)
    if (!applied.ok) return

    const basket = { id: 'ord-till', lines: [line], off: applied.off, promo: { code: applied.code, cents: applied.cents }, who: 'Lan' }
    const sold = sell(box, basket, [{ way: 'cash', amount: sumOf(basket).all }], drawer)
    expect(typeof sold).toBe('object')
    if (typeof sold === 'string') return
    expect(sold.promo).toEqual({ code: 'VIP10', cents: 1000 })

    // Bill carries the promo code and discount.
    const bill = billFor(box, sold)
    expect(bill.promo).toEqual({ code: 'VIP10', cents: 1000 })
    expect(bill.off).toEqual({ cents: 1000 })

    // Profit counts the promo discount in Fact.off and net revenue (9000c instead of 10000c).
    const earned = earnedOf(box)
    const fact = earned.facts.find((f) => f.id === sold.id)!
    expect(fact.net).toBe(9000)
    expect(fact.off).toBe(1000)
  })

  it('prevents two concurrent orders from exceeding maxAll or maxEach and enforces below-cost guard on the server', async () => {
    const os = await open()
    const ann = await came(os, 'ann', '10.0.10.1')
    const olga = await came(os, 'olga', '10.0.10.2')
    const house = os.box.one('house', 'house')!
    const promos: PromoCode[] = [
      { id: 'p-once', code: 'ONCE', off: { cents: 1000 }, maxAll: 1, by: 'ann', at: 1 },
      { id: 'p-each', code: 'ONEPER', off: { cents: 1000 }, maxEach: 1, by: 'ann', at: 1 },
      { id: 'p-half', code: 'HALF', off: { percent: '50' }, by: 'ann', at: 1 },
    ]
    await os.write('ann', [
      edit('house', house, { ...house, promos }),
      edit('table', null, TABLE),
      ...ROWS.map((row) => edit('row', null, row)),
    ])
    const makeOrder = (id: string, who: string, code: string, cents: number, extra: Partial<Order> = {}): Order => ({
      id, number: `ORD-${id}`, who,
      lines: [{ id: `l-${id}`, words: 'Coffee', count: 1, price: 10000, tax: '0', stock: 'g-coffee' }],
      off: { cents }, promo: { code, cents }, currency: house.currency, state: 'draft', steps: [], by: 'ann', at: Date.parse('2026-12-10T10:00:00Z'), ...extra,
    })

    // Race two orders at the exact same moment against maxAll=1 -> exactly one succeeds, one is 403!
    const [r1, r2] = await Promise.all([
      ann.put(edit('order', null, makeOrder('race-1', 'Bao', 'ONCE', 1000))),
      olga.put(edit('order', null, makeOrder('race-2', 'Mai', 'ONCE', 1000))),
    ])
    expect([r1.status, r2.status].sort()).toEqual([200, 403])
    expect(os.box.all('order').filter((o) => o.promo?.code === 'ONCE')).toHaveLength(1)

    // Race two orders for the same customer against maxEach=1 -> exactly one succeeds, one is 403!
    const [e1, e2] = await Promise.all([
      ann.put(edit('order', null, makeOrder('each-1', 'Lan', 'ONEPER', 1000, { row: 'c-lan' }))),
      olga.put(edit('order', null, makeOrder('each-2', 'Lan', 'ONEPER', 1000, { row: 'c-lan' }))),
    ])
    expect([e1.status, e2.status].sort()).toEqual([200, 403])
    expect(os.box.all('order').filter((o) => o.promo?.code === 'ONEPER')).toHaveLength(1)

    // Below-cost promo without owner yes is refused on the server; with owner yes it is accepted.
    expect((await ann.put(edit('order', null, makeOrder('low-no', 'Bao', 'HALF', 5000)))).status).toBe(403)
    expect((await ann.put(edit('order', null, makeOrder('low-yes', 'Bao', 'HALF', 5000, { promo: { code: 'HALF', cents: 5000, belowCostYes: { by: 'ann', at: 10 } } })))).status).toBe(200)
  })
})
