// Multi-purchase import shipment landed cost: FX rate, shared freight/duty/port spread by value/weight/count to the exact
// last minor unit, close & reopen lifecycle, and late-cost adjustment proposals for received purchases — through the real server.
import { afterEach, describe, expect, it } from 'vitest'
import type { BuyLine, Row, Table } from '../workspace/src/base/model.ts'
import { receive, writeBuy } from '../workspace/src/buying/acts.ts'
import { writes } from '../workspace/src/buying/server.ts'
import { costs } from '../workspace/src/buying/sums.ts'
import { lotsOf } from '../workspace/src/stock/stock.ts'
import { AT, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

const base = { by: 'ann', at: 1, views: [], icon: 'Table2' }
const GOODS = {
  ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1,
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }, { id: 'from', name: 'From', type: 'link', to: 'sellers' }],
  stock: { field: 'here', from: 'from', moves: [] }, sell: { price: 'price' },
} as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'ann', at: 1, made: 1 })
const line = (id: string, stock: string, count: number, price: number): BuyLine => ({ id, stock, words: stock, count, price })

async function setup() {
  const os = await open(undefined, { who: (req) => req.headers.get('user') })
  os.box.patch('house', 'house', { currency: 'EUR' })
  os.box.put('table', GOODS)
  os.box.put('table', SELLERS)
  os.box.put('row', row('mug', 'goods', { name: 'Mug', from: ['kiln'] }))
  os.box.put('row', row('pan', 'goods', { name: 'Pan', from: ['kiln'] }))
  os.box.put('row', row('kiln', 'sellers', { name: 'Kiln Export' }))

  // Two draft purchases in the same container:
  // b1: 10 Mugs @ 100 = 1000
  // b2: 20 Pans @ 150 = 3000 (total goods value = 4000, total count = 30)
  const b1 = writeBuy(os.box, { from: 'kiln', who: 'Kiln Export', day: '2026-11-10', lines: [line('l1', 'mug', 10, 100)] })
  const b2 = writeBuy(os.box, { from: 'kiln', who: 'Kiln Export', day: '2026-11-10', lines: [line('l2', 'pan', 20, 150)] })
  await os.box.settled()

  const post = (who: string, body: object) => os.fetch(new Request(AT + '/api/modules/buying/shipments', {
    method: 'POST',
    headers: { user: who, origin: AT, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }))
  return { os, post, b1, b2 }
}

describe('multi-purchase import shipment landed cost through the real server', () => {
  it('allocates FX-converted freight, duty and port costs across multiple purchases by value, weight and count with zero rounding loss', async () => {
    const { os, post, b1, b2 } = await setup()
    // Permissions: ordinary staff (bob) refused 403, guest/agent 404; server-only writes
    expect((await post('bob', { action: 'list' })).status).toBe(403)
    expect((await post('gus', { action: 'list' })).status).toBe(404)
    expect((await post('scout', { action: 'list' })).status).toBe(404)
    expect(writes.shipment!({} as never)).toBe('server')

    // Open a shipment in USD with explicit FX rate (1 EUR = 1.25 USD -> 1000 USD cents = 800 EUR cents)
    const created = await (await post('ann', { action: 'create', name: 'Container Nov-1', day: '2026-11-10', currency: 'USD', rate: '1.25', per: 'ours' })).json()
    const shId = created.shipment.id as string
    expect(created.shipment).toMatchObject({ number: 'SH000001', state: 'open', currency: 'USD' })

    // Attach both purchases; attaching b1 to a second shipment is refused with 409
    expect((await post('ann', { action: 'attach', shipmentId: shId, buyId: b1.id })).status).toBe(200)
    expect((await post('ann', { action: 'attach', shipmentId: shId, buyId: b2.id })).status).toBe(200)
    const sh2 = await (await post('ann', { action: 'create', name: 'Other', day: '2026-11-10' })).json()
    expect((await post('ann', { action: 'attach', shipmentId: sh2.shipment.id, buyId: b1.id })).status).toBe(409)

    // Add 3 shared costs:
    // 1. Ocean freight: 1000 USD cents @ 1.25 USD/EUR = 800 EUR cents, split by weight
    // 2. Duty: 400 EUR cents, split by value (1000 vs 3000 => 100 vs 300)
    // 3. Port handling: 301 EUR cents, split by count (10 vs 20 => 100 vs 201, exact sum 301!)
    const cFreight = await (await post('ann', { action: 'add_cost', shipmentId: shId, kind: 'freight', words: 'Ocean freight', amount: 1000, currency: 'USD', by: 'weight' })).json()
    expect(cFreight.cost.cents).toBe(800)
    expect((await post('ann', { action: 'add_cost', shipmentId: shId, kind: 'duty', words: 'Import duty', amount: 400, currency: 'EUR', by: 'value' })).status).toBe(200)
    expect((await post('ann', { action: 'add_cost', shipmentId: shId, kind: 'port', words: 'Port fee', amount: 301, currency: 'EUR', by: 'count' })).status).toBe(200)

    // Preview fails when weight is missing for weight-based freight!
    expect((await post('ann', { action: 'preview', shipmentId: shId })).status).toBe(400)

    // Provide per-unit weights: mug 1 kg (total 10 kg), pan 1.5 kg (total 30 kg) -> 10:30 = 200 vs 600 of 800
    expect((await post('ann', { action: 'set_weights', shipmentId: shId, weights: { [`${b1.id}:l1`]: 1, [`${b2.id}:l2`]: 1.5 } })).status).toBe(200)

    // Preview sums exactly to 800 + 400 + 301 = 1501 (b1 = 200 + 100 + 100 = 400, b2 = 600 + 300 + 201 = 1101)
    const preview = await (await post('ann', { action: 'preview', shipmentId: shId })).json()
    expect(preview.total).toBe(1501)
    expect(preview.directTotal).toBe(1501)
    expect(preview.proposalTotal).toBe(0)
    expect(preview.buys.reduce((s: number, b: { share: number }) => s + b.share, 0)).toBe(1501)

    // Post allocation directly onto both draft purchases
    const posted = await (await post('ann', { action: 'post', shipmentId: shId })).json()
    expect(posted.postedCosts).toBe(3)
    expect(posted.directTotal).toBe(1501)
    const afterB1 = os.box.one('buy', b1.id)!
    const afterB2 = os.box.one('buy', b2.id)!
    expect(afterB1.extra! + afterB2.extra!).toBe(1501)
    expect(afterB1.extra).toBe(400)
    expect(afterB2.extra).toBe(1101)
    // Unit landed costs reflect shared freight + duty + port!
    expect(costs(afterB1)).toEqual([140]) // (1000 + 400) / 10
    expect(costs(afterB2)).toEqual([205]) // round((3000 + 1101) / 20)

    // Cannot detach a purchase or cancel the shipment once costs are posted
    expect((await post('ann', { action: 'detach', shipmentId: shId, buyId: b1.id })).status).toBe(409)
    expect((await post('ann', { action: 'cancel', shipmentId: shId })).status).toBe(409)
  })

  it('closes, reopens, proposes a late-cost adjustment for received purchases, and updates batch cost on owner approval', async () => {
    const { os, post, b1, b2 } = await setup()
    // Receive b1 and b2 into stock first
    expect(receive(os.box, b1.id)).toBeUndefined()
    expect(receive(os.box, b2.id)).toBeUndefined()
    await os.box.settled()

    const { shipment } = await (await post('ann', { action: 'create', name: 'Container Late', day: '2026-11-10', currency: 'EUR' })).json()
    const shId = shipment.id as string
    await post('ann', { action: 'attach', shipmentId: shId, buyId: b1.id })
    await post('ann', { action: 'attach', shipmentId: shId, buyId: b2.id })

    // Close the shipment -> adding costs while closed is refused (409)
    expect((await post('ann', { action: 'close', shipmentId: shId })).status).toBe(200)
    expect((await post('ann', { action: 'add_cost', shipmentId: shId, kind: 'port', words: 'Demurrage', amount: 400, currency: 'EUR', by: 'value' })).status).toBe(409)

    // Reopen the shipment -> add late port demurrage (400 EUR cents by value => 100 on b1, 300 on b2)
    expect((await post('ann', { action: 'reopen', shipmentId: shId, why: 'Late port bill arrived' })).status).toBe(200)
    expect((await post('ann', { action: 'add_cost', shipmentId: shId, kind: 'port', words: 'Demurrage', amount: 400, currency: 'EUR', by: 'value' })).status).toBe(200)

    // Posting creates adjustment proposals instead of mutating already-received purchases!
    const posted = await (await post('ann', { action: 'post', shipmentId: shId })).json()
    expect(posted.directTotal).toBe(0)
    expect(posted.proposalTotal).toBe(400)
    expect(posted.adjustments).toHaveLength(2)
    expect(os.box.one('buy', b1.id)!.extra ?? 0).toBe(0)
    expect(os.box.one('buy', b2.id)!.extra ?? 0).toBe(0)

    const adj1 = posted.adjustments.find((a: { buy: string }) => a.buy === b1.id)!
    const adj2 = posted.adjustments.find((a: { buy: string }) => a.buy === b2.id)!

    // Approve adj1 (+100 on b1 = 10 mugs -> unit cost rises from 100 to 110, recorded with BuyFix + stock cost Trip!)
    expect((await post('ann', { action: 'decide_adjustment', shipmentId: shId, adjustmentId: adj1.id, approve: true, why: 'Verified port invoice' })).status).toBe(200)
    expect(os.box.one('buy', b1.id)!.extra).toBe(100)
    expect(os.box.one('buy', b1.id)!.fixes).toHaveLength(1)
    const mugBatch = os.box.one('buy', b1.id)!.lines[0]!.batch!
    expect(lotsOf(os.box, GOODS, os.box.one('row', 'mug')!)!.lots.find((l) => l.batch.id === mugBatch)!.cents).toBe(110)

    // Deciding adj1 again is refused (409)
    expect((await post('ann', { action: 'decide_adjustment', shipmentId: shId, adjustmentId: adj1.id, approve: true })).status).toBe(409)

    // Reject adj2 (requires reason -> 422 without reason, 200 with reason, leaves b2 untouched)
    expect((await post('ann', { action: 'decide_adjustment', shipmentId: shId, adjustmentId: adj2.id, approve: false })).status).toBe(422)
    expect((await post('ann', { action: 'decide_adjustment', shipmentId: shId, adjustmentId: adj2.id, approve: false, why: 'Disputed with carrier' })).status).toBe(200)
    expect(os.box.one('buy', b2.id)!.extra ?? 0).toBe(0)
  })
})
