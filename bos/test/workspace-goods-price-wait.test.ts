// Supplier retail prices never become our live selling price by themselves: they wait for an owner/approver yes,
// checked against per-category minimum margin floors, with one-batch undo — tested through the real HTTP server.
import { afterEach, describe, expect, it } from 'vitest'
import type { Row, Supply, Table } from '../workspace/src/base/model.ts'
import { marginCheck, provisionalPrice } from '../workspace/src/goods/margin.ts'
import { planMake, runMake } from '../workspace/src/supply/make.ts'
import { take } from '../workspace/src/supply/pairs.ts'
import { workOf } from '../workspace/src/supply/work.ts'
import { AT, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

const base = { by: 'ann', at: 1, views: [], icon: 'Table2' }
const GOODS = {
  ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1,
  fields: [
    { id: 'name', name: 'Name', type: 'text' },
    { id: 'group', name: 'Category', type: 'choice', options: [{ id: 'major', label: 'Large items' }, { id: 'small', label: 'Small items' }] },
    { id: 'here', name: 'In stock', type: 'number' },
    { id: 'price', name: 'Price', type: 'money', currency: 'EUR' },
    { id: 'cost', name: 'Cost', type: 'money', currency: 'EUR' },
    { id: 'code', name: 'Code', type: 'text' },
    { id: 'model', name: 'Model', type: 'text' },
    { id: 'from', name: 'From', type: 'link', to: 'sellers' },
  ],
  stock: { field: 'here', from: 'from', cost: 'cost', moves: [] },
  sell: { price: 'price', code: 'code', group: 'group' },
} as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'ann', at: 1, made: 1 })

async function setup() {
  const os = await open(undefined, { who: (req) => req.headers.get('user') })
  os.box.patch('house', 'house', { currency: 'EUR' })
  os.box.put('table', GOODS)
  os.box.put('table', SELLERS)
  os.box.put('row', row('sup1', 'sellers', { name: 'North Works' }))
  os.box.put('row', row('existing1', 'goods', { name: 'Steel Pot', group: 'small', price: 20, cost: 10, code: 'POT1', model: 'SP-24' }))
  os.box.put('row', row('existing2', 'goods', { name: 'Induction Unit', group: 'major', price: 100, cost: 80, code: 'IND1', model: 'IN-900' }))

  const sup: Supply = {
    id: 'list1', name: 'North sheet', seller: 'sup1', way: 'file', currency: 'EUR',
    lines: [
      { code: 'N1', name: 'New Kettle', group: 'Small items', price: 1000, sell: 1120, left: 5 },
      { code: 'E1', name: 'Steel Pot', group: 'Small items', model: 'SP-99', price: 1000, sell: 2400, left: 3 },
      { code: 'E2', name: 'Induction Unit', group: 'Large items', model: 'IN-900', price: 8000, sell: 9000, left: 2 },
    ],
    read: Date.now() - 5 * 86_400_000,
    reads: [],
    changes: [],
    by: 'ann',
    at: 1,
  }
  os.box.put('supply', sup)
  take(os.box, [
    { seller: 'sup1', code: 'E1', row: 'existing1', how: 'code' },
    { seller: 'sup1', code: 'E2', row: 'existing2', how: 'code' },
  ])
  await os.box.settled()

  const post = (who: string, body: object) => os.fetch(new Request(AT + '/api/modules/goods/price-wait', {
    method: 'POST',
    headers: { user: who, origin: AT, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }))
  return { os, post }
}

describe('supplier retail price approval & per-category margin floors', () => {
  it('computes provisional prices without float drift and checks margins cleanly', () => {
    expect(provisionalPrice(100_000, 10, 'VND')).toBe(110_000)
    expect(provisionalPrice(100_100, 10, 'VND')).toBe(111_000)
    expect(provisionalPrice(1000, 15, 'EUR')).toBe(1200)
    expect(provisionalPrice(undefined, 15, 'EUR')).toBeUndefined()
    expect(marginCheck(990, 1000, 15).kind).toBe('below_cost')
    expect(marginCheck(1140, 1000, 15).kind).toBe('low_margin')
    expect(marginCheck(1150, 1000, 15).kind).toBe('ok')
    expect(marginCheck(1150, undefined, 15).kind).toBe('no_cost')
  })

  it('never writes a supplier retail price directly on product creation; holds it in priceWait until approved', async () => {
    const { os, post } = await setup()
    // Configure per-category floors: Large items 10%, Small items 20%, default 15%
    expect((await post('bob', { action: 'save_settings', defaultPct: 15, byCategory: { major: 10, small: 20 } })).status).toBe(403)
    expect((await post('gus', { action: 'settings' })).status).toBe(404)
    expect((await post('scout', { action: 'settings' })).status).toBe(404)
    expect((await post('ann', { action: 'save_settings', defaultPct: 600, byCategory: {} })).status).toBe(422)

    const saved = await post('ann', { action: 'save_settings', defaultPct: 15, byCategory: { major: 10, small: 20 }, overdueDays: 3 })
    expect(saved.status).toBe(200)

    // Create product from supplier line N1 (which has supplier retail 1120 = 11.20 EUR, cost 1000 = 10.00 EUR, no markup rule)
    const work = workOf(os.box, Date.now())
    const n1 = work.byKey.get('sup1/N1')!
    const plan = planMake(os.box, [n1], work.theirs, () => undefined)
    const [newId] = runMake(os.box, plan, work.theirs, { colour: 'Colour', family: 'Family' })
    await os.box.settled()

    // Live selling price MUST NOT be set automatically!
    const madeRow = os.box.one('row', newId!)!
    expect(madeRow.values.price).toBeUndefined()
    expect(madeRow.priceWait).toMatchObject({ supplierRetail: 1120, cost: 1000, provisional: 1200, currency: 'EUR' })

    // Queue shows all 3 waiting items: overdue matched sheet items first, model mismatch flagged on E1, margin floors resolved per category
    const q = await (await post('ann', { action: 'queue' })).json()
    expect(q.total).toBe(3)
    expect(q.overdueCount).toBe(2)
    const byRow = new Map<string, Record<string, unknown>>(q.items.map((i: Record<string, unknown>) => [i.row as string, i]))
    expect(byRow.get('existing1')).toMatchObject({ floorPct: 20, floorSource: 'category', modelMismatch: true, overdue: true })
    expect(byRow.get('existing2')).toMatchObject({ floorPct: 10, floorSource: 'category', modelMismatch: false, warning: { kind: 'ok' } }) // 9000 vs 8000 = 12.5% >= 10%
    expect(byRow.get(newId!)).toMatchObject({ floorPct: 20, floorSource: 'category', supplierRetail: 1120, provisional: 1200, warning: { kind: 'low_margin' } }) // 12% < 20%

    // Approving below category floor without allowLowMargin is refused; approving below cost without reason is refused
    const blocked = await (await post('ann', {
      action: 'approve',
      items: [
        { row: newId!, price: 1120 }, // 12% < 20% small floor
        { row: 'existing2', price: 7500, allowLowMargin: true }, // below cost 8000 without reason
      ],
    })).json()
    expect(blocked.applied).toBe(0)
    expect(blocked.items.map((i: { why?: string }) => i.why)).toEqual(['low_margin', 'below_cost'])
    expect(os.box.one('row', newId!)!.values.price).toBeUndefined()

    // Approving with compliant prices (1200 for newId = 20% floor, 9000 for existing2 = 12.5% >= 10% major floor) writes one batch
    const approved = await (await post('ann', {
      action: 'approve',
      reason: 'Weekly review',
      items: [
        { row: newId!, price: 1200 },
        { row: 'existing2', price: 9000 },
      ],
    })).json()
    expect(approved.applied).toBe(2)
    expect(approved.runId).toMatch(/^PB-/)
    expect(os.box.one('row', newId!)!.values.price).toBe(12)
    expect(os.box.one('row', newId!)!.priceWait).toBeUndefined()
    expect(os.box.one('row', 'existing2')!.values.price).toBe(90)

    // Undo restores BOTH previous prices (unset for newId, 100 for existing2) AND restores priceWait on newId!
    const undone = await (await post('ann', { action: 'undo', runId: approved.runId })).json()
    expect(undone.ok).toBe(true)
    expect(undone.restored).toBe(2)
    expect(os.box.one('row', newId!)!.values.price).toBeUndefined()
    expect(os.box.one('row', newId!)!.priceWait).toMatchObject({ supplierRetail: 1120 })
    expect(os.box.one('row', 'existing2')!.values.price).toBe(100)
    // Second undo refused with 409
    expect((await post('ann', { action: 'undo', runId: approved.runId })).status).toBe(409)

    // Dismissing E1 keeps our current price and removes it from the queue until the supplier changes their retail price
    const dis = await (await post('ann', { action: 'dismiss', items: [{ row: 'existing1' }] })).json()
    expect(dis.dismissed).toBe(1)
    const qAfter = await (await post('ann', { action: 'queue' })).json()
    expect(qAfter.items.some((i: { row: string }) => i.row === 'existing1')).toBe(false)
    expect(os.box.one('row', 'existing1')!.values.price).toBe(20)
  })
})
