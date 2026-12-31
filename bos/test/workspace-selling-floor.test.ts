// Real-server end-to-end test for negotiated per-order pricing down to cost with no price list and no approval step,
// strict below-cost block for all non-owners (even inside a role's discount cap), and role discount caps kept intact.
import { afterEach, describe, expect, it } from 'vitest'
import type { Order } from '../workspace/src/base/model.ts'
import { newId } from '../workspace/src/base/model.ts'
import { came, edit, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

describe('negotiated per-order pricing and owner-only below-cost block through the server', () => {
  it('lets sellers agree prices down to cost with no price list or approval, blocks below-cost even inside role caps, and keeps role discount caps', async () => {
    const os = await open()
    const ann = await came(os, 'ann')
    const bob = await came(os, 'bob')

    const tableId = os.box.all('table')[0]!.id
    const currency = os.box.one('house', 'house')!.currency
    const table = os.box.one('table', tableId)!
    os.box.put('table', {
      ...table,
      fields: [
        { id: 'name', name: 'Name', type: 'text' },
        { id: 'left', name: 'Left', type: 'number' },
        { id: 'price', name: 'Price', type: 'money' },
        { id: 'cost', name: 'Cost', type: 'money' },
      ],
      sell: { price: 'price' },
      stock: { field: 'left', cost: 'cost', moves: [] },
    })
    // Seed a FIFO batch with explicit whole-cent cost = 7,000 so lotsOf/pick uses exact 7,000 cents regardless of currency decimals!
    os.box.put('row', { id: 'item1', table: tableId, order: 1, by: 'ann', at: 1, made: 1, lots: { by: 'first', at: 0, on: '2026-12-01' }, values: { name: 'Mixer', left: 10, price: 100, cost: 70 } })
    os.box.put('batch', { id: 'lot1', row: 'item1', code: 'L1', came: '2026-12-01', cents: 7000, by: 'ann', at: 1 })
    os.box.put('trip', { id: 't1', row: 'item1', batch: 'lot1', do: 'in', n: 10, on: '2026-12-01', cents: 7000, by: 'ann', at: 1 })

    // Give Bob a role with a generous 50% discount cap (5000 bps) — proving a role's discount cap is NEVER enough to sell below cost!
    os.box.put('role', {
      id: 'senior', name: 'Senior Seller', icon: 'Tag', order: 1, opens: ['orders'],
      parts: { orders: { sees: 'all', add: true, change: true } },
      tables: { [tableId]: { sees: 'all', add: true, change: true } },
      cuts: true, by: 'ann', at: 1,
    })
    const bobRec = os.box.one('person', 'bob')!
    os.box.put('person', { ...bobRec, roles: ['senior'] })
    const house = os.box.one('house', 'house')!
    os.box.put('house', { ...house, till: { ...house.till, selling: { caps: { senior: 5000 }, band: 1000, sellZero: true } } })
    await os.box.settled()

    const confirmOrder = (id: string, by: string, price: number, offCents?: number): Order => ({
      id,
      number: `O-${id}`,
      who: 'Walk-in',
      lines: [{ id: newId(), stock: 'item1', words: 'Mixer', count: 1, price, tax: '0' }],
      ...(offCents ? { off: { cents: offCents }, discountReason: 'Agreed with buyer' } : {}),
      currency,
      state: 'confirmed',
      steps: [{ id: newId(), to: 'confirmed', by, at: Date.now() }],
      by,
      at: Date.now(),
    })

    // 1. Seller negotiates a custom agreed price (7,500, and even exact cost 7,000) directly on the order with NO price list and NO approval -> 200!
    const okMid = await bob.put(edit('order', null, confirmOrder('ok-mid', 'bob', 7500)))
    expect(okMid.why).toBeUndefined()
    expect(okMid.status).toBe(200)
    expect((await bob.put(edit('order', null, confirmOrder('ok-floor', 'bob', 7000)))).status).toBe(200)

    // 2. Seller tries to sell 1 cent below cost (6,999 directly OR 10,000 minus 3,001 discount inside their 50% cap) -> BLOCKED (403)!
    const directLoss = await bob.put(edit('order', null, confirmOrder('bad-direct', 'bob', 6999)))
    expect(directLoss.status).toBe(403)
    expect(directLoss.why).not.toContain('7000')

    const discountLoss = await bob.put(edit('order', null, confirmOrder('bad-disc', 'bob', 10_000, 3001)))
    expect(discountLoss.status).toBe(403)

    // 3. Owner CAN sell below cost, and says why: without a reason it is refused, with one it is written down who, why, the cost and the price.
    expect((await ann.put(edit('order', null, confirmOrder('owner-mute', 'ann', 6000)))).status).toBe(403)
    expect((await ann.put(edit('order', null, { ...confirmOrder('owner-loss', 'ann', 6000), discountReason: 'End of line' }))).status).toBe(200)
    expect(os.box.one('order', 'owner-loss')!.marginLog).toMatchObject([{ by: 'ann', reason: 'End of line', lines: [{ price: 6000, floor: 7000 }] }])

    // 4. Role discount cap still holds even when net stays above cost: 20,000 with 60% off (12,000 off -> net 8,000 > 7,000 cost) exceeds senior's 50% cap -> 403!
    expect((await bob.put(edit('order', null, confirmOrder('over-cap', 'bob', 20_000, 12_000)))).status).toBe(403)

    // 5. Price-list exception approval stays OFF by default (404).
    expect((await bob.say('GET', '/api/modules/orders/price-exception')).status).toBe(404)
  })
})
