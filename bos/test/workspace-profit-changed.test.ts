// What changed: exact six-part profit bridge (price, number sold, cost, mix, returns, spending) across three periods,
// top channel × brand drivers, and unknown-cost isolation.
import { describe, expect, it } from 'vitest'
import type { Batch, Bill, Held, House, Kind, Order, Row, Table, Trip } from '../workspace/src/base/model.ts'
import type { World } from '../workspace/src/base/line.ts'
import { changedOf } from '../workspace/src/profit/changed.ts'
import { asMuchOf, periodOf, step, yearBefore } from '../workspace/src/profit/period.ts'
import { piecesOf } from '../workspace/src/profit/statement.ts'

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00`).getTime()
const world = (held: Held): World => ({
  all: (of: Kind) => (held[of] ?? []) as never,
  one: (of: Kind, id: string | null | undefined) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never,
})
const by = { by: 'ann', at: 1 }
const house = { id: 'house', currency: 'USD', lang: 'en' } as House
const TABLE = {
  ...by, id: 'goods', name: 'Goods', one: 'thing', icon: 'Box', order: 1, views: [],
  stock: { field: 'left', cost: 'cost', moves: [] },
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'left', name: 'Left', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money' }],
} as unknown as Table
const row = (id: string, lots = true) => ({
  ...by, id, table: 'goods', order: 1, made: 1, values: { name: id },
  ...(lots ? { lots: { by: 'first', at: 0, on: '2025-01-01' } } : {}),
}) as unknown as Row
const batch = (id: string, of: string, cents: number | undefined, came = '2025-01-01'): Batch => ({
  ...by, id, row: of, code: '', came, ...(cents === undefined ? {} : { cents }),
})
const trip = (id: string, of: string, from: string, what: Trip['do'], n: number, day: string, more: Partial<Trip> = {}): Trip => ({
  id, row: of, batch: from, do: what, n, on: day, at: at(day), by: 'ann', ...more,
})
const order = (id: string, lines: [stock: string | undefined, count: number, price: number][], day: string, more: Partial<Order> = {}): Order => ({
  id, number: id.toUpperCase(), who: 'Alder',
  lines: lines.map(([stock, count, price], n) => ({ id: `l${n + 1}`, words: stock ?? 'Work', count, price, tax: '0', ...(stock ? { stock } : {}) })),
  currency: 'USD', state: 'over', steps: [{ id: 's', to: 'over', by: 'ann', at: at(day) }], by: 'ann', at: at(day), ...more,
})
const paid = (id: string, heap: string, cents: number, day: string): Bill => ({
  id, way: 'out', number: id, who: 'Landlord', heap,
  lines: [{ id: 'l', words: heap, count: 1, price: cents }], tax: '0', currency: 'USD',
  sent: day, due: day, paid: day, state: 'paid', by: 'ann', at: at(day),
})

function run(held: Held, month = '2026-11', today = '2026-12-31', brands: Record<string, string> = {}) {
  const one = periodOf(month)!, before = step(one, -1), ago = yearBefore(one)
  const spans = { now: { from: one.from, until: one.until }, before: asMuchOf(before, one, today), ago: asMuchOf(ago, one, today) }
  const w = world({ house: [house], table: [TABLE], ...held })
  return changedOf(piecesOf(w), spans, { brandOf: (f) => (f.row ? brands[f.row] ?? '' : '') })
}

describe('what changed — exact six-part profit bridge', () => {
  it('isolates pure price and pure unit cost changes to the exact cent', () => {
    // Oct: 10 lamps @ $100, cost $60 -> profit $400
    // Nov: 10 lamps @ $110, cost $65 -> profit $450 (+100 price, -50 cost)
    const held: Held = {
      row: [row('lamp')],
      batch: [batch('b1', 'lamp', 60_00, '2026-10-01'), batch('b2', 'lamp', 65_00, '2026-11-01')],
      trip: [
        trip('i1', 'lamp', 'b1', 'in', 10, '2026-10-01'),
        trip('o1', 'lamp', 'b1', 'out', 10, '2026-10-10', { order: 'oct' }),
        trip('i2', 'lamp', 'b2', 'in', 10, '2026-11-01'),
        trip('o2', 'lamp', 'b2', 'out', 10, '2026-11-10', { order: 'nov' }),
      ],
      order: [order('oct', [['lamp', 10, 100_00]], '2026-10-10'), order('nov', [['lamp', 10, 110_00]], '2026-11-10')],
    }
    const res = run(held)
    expect(res.vsBefore.exact).toBe(true)
    expect(res.vsBefore.delta).toBe(50_00)
    expect(res.vsBefore.parts).toEqual({ price: 100_00, number: 0, cost: -50_00, mix: 0, returns: 0, spending: 0 })
  })

  it('isolates pure number sold and pure mix shift', () => {
    // Oct: 5 mugs ($20 margin) + 5 pans ($60 margin) -> 10 units, $400 profit ($40 avg)
    // Nov: 2 mugs ($20 margin) + 8 pans ($60 margin) -> 10 units, $520 profit (+120 mix, 0 number)
    const held: Held = {
      row: [row('mug'), row('pan')],
      batch: [batch('bm', 'mug', 10_00), batch('bp', 'pan', 40_00)],
      trip: [
        trip('im', 'mug', 'bm', 'in', 20, '2026-01-01'),
        trip('ip', 'pan', 'bp', 'in', 20, '2026-01-01'),
        trip('om1', 'mug', 'bm', 'out', 5, '2026-10-05', { order: 'oct' }),
        trip('op1', 'pan', 'bp', 'out', 5, '2026-10-05', { order: 'oct' }),
        trip('om2', 'mug', 'bm', 'out', 2, '2026-11-05', { order: 'nov' }),
        trip('op2', 'pan', 'bp', 'out', 8, '2026-11-05', { order: 'nov' }),
      ],
      order: [
        order('oct', [['mug', 5, 30_00], ['pan', 5, 100_00]], '2026-10-05'),
        order('nov', [['mug', 2, 30_00], ['pan', 8, 100_00]], '2026-11-05'),
      ],
    }
    const res = run(held)
    expect(res.vsBefore.exact).toBe(true)
    expect(res.vsBefore.parts).toEqual({ price: 0, number: 0, cost: 0, mix: 120_00, returns: 0, spending: 0 })
  })

  it('splits combined movements across all three periods (now, before, year ago) with returns, stock loss, and spending', () => {
    const held: Held = {
      row: [row('mug'), row('pan')],
      batch: [batch('bm', 'mug', 10_00), batch('bp', 'pan', 40_00), batch('bp2', 'pan', 45_00, '2026-11-01')],
      trip: [
        trip('im', 'mug', 'bm', 'in', 50, '2025-01-01'),
        trip('ip', 'pan', 'bp', 'in', 20, '2025-01-01'),
        // Year ago (Nov 2025): 4 mugs @ $30 (cost $10) -> +$80 gross, -$30 rent -> +$50 profit
        trip('oa', 'mug', 'bm', 'out', 4, '2025-11-10', { order: 'ago' }),
        // Before (Oct 2026): 6 mugs @ $30, 4 pans @ $100 -> gross $120 + $240 = $360, -$50 rent -> +$310 profit
        trip('ob1', 'mug', 'bm', 'out', 6, '2026-10-10', { order: 'oct' }),
        trip('ob2', 'pan', 'bp', 'out', 4, '2026-10-10', { order: 'oct' }),
        // Now (Nov 2026): 5 mugs @ $32, 10 pans (remaining 16 of bp @ $40, wait: 10 from bp @ $40) + 1 pan returned to shelf + 1 mug lost in count + -$80 rent
        trip('on1', 'mug', 'bm', 'out', 5, '2026-11-10', { order: 'nov' }),
        trip('on2', 'pan', 'bp', 'out', 10, '2026-11-10', { order: 'nov' }),
        trip('onr', 'pan', 'bp', 'in', 1, '2026-11-12', { order: 'nov', undoes: 'on2' }),
        trip('onl', 'mug', 'bm', 'count', -1, '2026-11-15'),
      ],
      order: [
        order('ago', [['mug', 4, 30_00]], '2025-11-10'),
        order('oct', [['mug', 6, 30_00], ['pan', 4, 100_00]], '2026-10-10'),
        order('nov', [['mug', 5, 32_00], ['pan', 10, 100_00]], '2026-11-10', {
          back: [{ id: 'r1', by: 'ann', at: at('2026-11-12', 11), lines: [{ line: 'l2', count: 1 }] }],
        }),
      ],
      bill: [
        paid('r0', 'Rent', 30_00, '2025-11-01'),
        paid('r1', 'Rent', 50_00, '2026-10-01'),
        paid('r2', 'Rent', 80_00, '2026-11-01'),
      ],
    }
    const res = run(held, '2026-11')
    expect(res.any).toEqual([true, true, true])
    expect(res.profit).toEqual({
      ago: 50_00,
      before: 310_00,
      // Nov: 5*(32-10)=110 + 10*(100-40)=600 - return(100-40=60) - count(10) - rent(80) = 560
      now: 560_00,
    })
    expect(res.vsBefore.exact).toBe(true)
    expect(res.vsAgo.exact).toBe(true)
    expect(res.vsBefore.parts.price).toBe(10_00) // 5 mugs * +$2
    expect(res.vsBefore.parts.returns).toBe(-60_00) // -100 rev + 40 cost back
    expect(res.vsBefore.parts.spending).toBe(-30_00) // rent 50 -> 80
    expect(res.vsBefore.costDetail.stockLoss).toBe(-10_00) // 1 mug count loss
    const sumBefore = Object.values(res.vsBefore.parts).reduce((a, b) => a + b, 0)
    const sumAgo = Object.values(res.vsAgo.parts).reduce((a, b) => a + b, 0)
    expect(sumBefore).toBe(560_00 - 310_00)
    expect(sumAgo).toBe(560_00 - 50_00)
  })

  it('keeps unknown-cost sales out of profit and names them explicitly (never zero or full profit)', () => {
    const held: Held = {
      row: [row('lamp'), row('vase', false)],
      batch: [batch('bl', 'lamp', 40_00)],
      trip: [
        trip('i1', 'lamp', 'bl', 'in', 10, '2026-10-01'),
        trip('o1', 'lamp', 'bl', 'out', 2, '2026-10-10', { order: 'oct' }),
        trip('o2', 'lamp', 'bl', 'out', 2, '2026-11-10', { order: 'nov' }),
      ],
      order: [
        order('oct', [['lamp', 2, 100_00]], '2026-10-10'),
        // Vase has no lots -> unknown cost ($500 net revenue). Must NOT enter price/number/mix/cost!
        order('nov', [['lamp', 2, 100_00], ['vase', 1, 500_00]], '2026-11-10'),
      ],
    }
    const res = run(held)
    expect(res.vsBefore.exact).toBe(true)
    expect(res.vsBefore.delta).toBe(0)
    expect(res.vsBefore.parts).toEqual({ price: 0, number: 0, cost: 0, mix: 0, returns: 0, spending: 0 })
    expect(res.unknown.now.count).toBe(1)
    expect(res.unknown.now.cents).toBe(500_00)
    expect(res.unknown.now.items[0]?.words).toBe('vase')
    expect(res.unknown.before.count).toBe(0)
  })

  it('ranks top 5 channel × brand cells with remainder proof and mostly/most product driver', () => {
    // 7 distinct channel × brand cells moving in Nov vs Oct
    const items = [
      { id: 'p1', brand: 'B1', channel: 'web' as const, p0: 100_00, p1: 600_00 }, // +500
      { id: 'p2', brand: 'B2', channel: 'shop' as const, p0: 400_00, p1: 100_00 }, // -300
      { id: 'p3a', brand: 'B3', channel: 'market' as const, p0: 100_00, p1: 220_00 }, // +120 (60% -> mostly)
      { id: 'p3b', brand: 'B3', channel: 'market' as const, p0: 100_00, p1: 180_00 }, // +80  (total B3 = +200)
      { id: 'p4', brand: 'B4', channel: 'chat' as const, p0: 100_00, p1: 200_00 }, // +100
      { id: 'p5', brand: 'B5', channel: 'trade' as const, p0: 150_00, p1: 100_00 }, // -50
      { id: 'p6', brand: 'B6', channel: 'direct' as const, p0: 100_00, p1: 130_00 }, // +30 (rest)
      { id: 'p7', brand: 'B7', channel: 'web' as const, p0: 100_00, p1: 90_00 }, // -10 (rest)
    ]
    const brands: Record<string, string> = {}
    const rows: Row[] = [], batches: Batch[] = [], trips: Trip[] = [], orders: Order[] = []
    for (const item of items) {
      brands[item.id] = item.brand
      rows.push(row(item.id))
      batches.push(batch(`b-${item.id}`, item.id, 0))
      trips.push(
        trip(`i-${item.id}`, item.id, `b-${item.id}`, 'in', 10, '2026-01-01'),
        trip(`o0-${item.id}`, item.id, `b-${item.id}`, 'out', 1, '2026-10-10', { order: `o0-${item.id}` }),
        trip(`o1-${item.id}`, item.id, `b-${item.id}`, 'out', 1, '2026-11-10', { order: `o1-${item.id}` }),
      )
      const ch = item.channel === 'shop' ? { drawer: 'd1' } : item.channel === 'direct' ? {} : { from: item.channel }
      orders.push(
        order(`o0-${item.id}`, [[item.id, 1, item.p0]], '2026-10-10', ch),
        order(`o1-${item.id}`, [[item.id, 1, item.p1]], '2026-11-10', ch),
      )
    }
    const res = run({ row: rows, batch: batches, trip: trips, order: orders }, '2026-11', '2026-12-31', brands)
    const { salesDrivers } = res.vsBefore
    expect(salesDrivers.exact).toBe(true)
    expect(salesDrivers.items).toHaveLength(5)
    expect(salesDrivers.items.map((c) => c.delta)).toEqual([500_00, -300_00, 200_00, 100_00, -50_00])
    expect(salesDrivers.restCount).toBe(2)
    expect(salesDrivers.restDelta).toBe(20_00)
    expect(salesDrivers.totalDelta).toBe(470_00)
    const b3 = salesDrivers.items.find((c) => c.brand === 'B3')!
    expect(b3.top).toMatchObject({ key: 'p3a', delta: 120_00, share: 0.6, mostly: true })
  })

  it('handles zero baseline sales and fractional quantities with exact minor-unit totals', () => {
    const held: Held = {
      row: [row('fabric')],
      batch: [batch('bf', 'fabric', 10_00)],
      trip: [
        trip('if', 'fabric', 'bf', 'in', 20, '2026-01-01'),
        trip('o1', 'fabric', 'bf', 'out', 2.333, '2026-11-05', { order: 'nov' }),
      ],
      order: [order('nov', [['fabric', 2.333, 33_33]], '2026-11-05')],
    }
    const res = run(held, '2026-11')
    expect(res.vsBefore.exact).toBe(true)
    expect(res.vsBefore.parts.number).toBe(res.vsBefore.delta)
    expect(res.vsBefore.parts.mix).toBe(0)
  })
})
