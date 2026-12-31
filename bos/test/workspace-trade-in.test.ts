// Real-server end-to-end test for counter & quote trade-in catalog, credit caps, pickup and return-on-cancel.
import { afterEach, describe, expect, it } from 'vitest'
import type { Order } from '../workspace/src/base/model.ts'
import { newId } from '../workspace/src/base/model.ts'
import { tradeInCreditForOrder } from '../workspace/src/till/trade-in.ts'
import { came, edit, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

function sampleOrder(id: string, by: string, totalCents: number, extra: Partial<Order> = {}): Order {
  return {
    id,
    number: `O-${id}`,
    who: 'Mai Tran',
    lines: [{ id: 'l1', words: 'Counter unit', count: 1, price: totalCents, tax: '10' }],
    taxIn: true,
    currency: 'GBP',
    state: 'confirmed',
    steps: [{ id: 's1', to: 'confirmed', by, at: 1 }],
    by,
    at: 1,
    ...extra,
  }
}

describe('counter & quote trade-in through the server', () => {
  it('enforces owner-only catalog edits, exact catalog pricing for sellers, VAT base preservation, and cancel/return lifecycle', async () => {
    const os = await open()
    const ann = await came(os, 'ann')
    const bob = await came(os, 'bob')
    const gus = await came(os, 'gus')

    // Guest cannot access or mutate trade-in endpoint.
    expect((await gus.say('GET', '/api/modules/till/trade-in')).status).toBe(404)
    expect((await gus.say('POST', '/api/modules/till/trade-in', { action: 'catalog', name: 'Old stove', cents: 5000 })).status).toBe(404)

    // Non-owner seller cannot configure catalog; owner can.
    expect((await bob.say('POST', '/api/modules/till/trade-in', { action: 'catalog', name: 'Old stove', cents: 5000 })).status).toBe(403)
    expect((await ann.say('POST', '/api/modules/till/trade-in', { action: 'catalog', name: 'Old stove', cents: 5000 })).status).toBe(200)
    // Duplicate name (case-insensitive) is refused.
    expect((await ann.say('POST', '/api/modules/till/trade-in', { action: 'catalog', name: 'old stove', cents: 6000 })).status).toBe(409)

    const cat = await bob.say<{ catalog: { id: string; name: string; cents: number; active: boolean }[]; items: unknown[] }>('GET', '/api/modules/till/trade-in')
    expect(cat.status).toBe(200)
    expect(cat.catalog).toHaveLength(1)
    const kindId = cat.catalog[0]!.id

    // Seed an order and a quote through real store. The list is in the money of the house, so the orders are too.
    os.box.patch('house', 'house', { currency: 'GBP' })
    // Bob stands at an open till, so what goes back over his counter needs no second person.
    os.box.put('drawer', { id: 'd1', till: 'Till 1', currency: 'GBP', by: 'bob', at: 1, float: 0, moves: [] })
    os.box.put('order', sampleOrder('ord1', 'bob', 20_000))
    os.box.put('order', sampleOrder('q1', 'bob', 15_000, { state: 'draft', steps: [], quote: { step: 'sent', at: 1 } }))
    await os.box.settled()

    // Non-owner cannot set a custom trade-in amount or bypass catalog.
    expect((await bob.say('POST', '/api/modules/till/trade-in', { action: 'record', order: 'ord1', kindId, cents: 8000, description: 'Old unit' })).status).toBe(403)
    expect((await bob.say('POST', '/api/modules/till/trade-in', { action: 'record', order: 'ord1', cents: 4000, description: 'Custom' })).status).toBe(403)

    // Non-owner records at-counter trade-in using catalog price: starts immediately 'received', order line price (VAT base) untouched.
    const ti1Id = newId()
    expect((await bob.say('POST', '/api/modules/till/trade-in', {
      action: 'record', id: ti1Id, order: 'ord1', kindId, description: 'Old induction hob', atCounter: true,
    })).status).toBe(200)
    expect(os.box.one('tradeIn', ti1Id)).toMatchObject({ state: 'received', cents: 5000, receivedBy: 'bob', order: 'ord1' })
    expect(os.box.one('order', 'ord1')!.lines[0]!.price).toBe(20_000)
    expect(tradeInCreditForOrder(os.box, 'ord1')).toBe(5000)

    // Owner records a custom-amount trade-in on a quote for pickup ('waiting'), capped at remaining balance.
    expect((await ann.say('POST', '/api/modules/till/trade-in', {
      action: 'record', order: 'q1', cents: 20_000, description: 'Too high',
    })).status).toBe(422)
    const ti2Id = newId()
    expect((await ann.say('POST', '/api/modules/till/trade-in', {
      action: 'record', id: ti2Id, order: 'q1', cents: 6000, description: 'Old oven for pickup', pickupAddress: '12 Main St',
    })).status).toBe(200)
    expect(os.box.one('tradeIn', ti2Id)).toMatchObject({ state: 'waiting', cents: 6000, pickupAddress: '12 Main St' })

    // Cancelling the quote BEFORE pickup refuses receiving the old unit (409).
    const q1 = os.box.one('order', 'q1')!
    expect((await ann.put(edit('order', q1, { ...q1, state: 'cancelled', steps: [...q1.steps, { id: 'c1', to: 'cancelled', by: 'ann', at: 2, why: 'Customer changed mind' }] }))).status).toBe(200)
    expect((await bob.say('POST', '/api/modules/till/trade-in', { action: 'receive', id: ti2Id })).status).toBe(409)

    // Cannot mark a received unit returned while its order is still active.
    expect((await bob.say('POST', '/api/modules/till/trade-in', { action: 'return', id: ti1Id })).status).toBe(409)

    // Cancel ord1 AFTER unit was collected: staff mark the customer's old unit returned; credit drops to 0; second return refused.
    const ord1 = os.box.one('order', 'ord1')!
    const off: Order = { ...ord1, state: 'cancelled', steps: [...ord1.steps, { id: 'c2', to: 'cancelled', by: 'ann', at: 3, why: 'Cancelled' }] }
    // It counts as paid for in part, so calling it off waits for a second person, like every sale somebody paid something for.
    expect((await ann.put(edit('order', ord1, off))).status).toBe(202)
    os.box.put('order', off); await os.box.settled()
    expect((await bob.say('POST', '/api/modules/till/trade-in', { action: 'return', id: ti1Id })).status).toBe(200)
    expect(os.box.one('tradeIn', ti1Id)).toMatchObject({ state: 'returned', returnedBy: 'bob' })
    expect(tradeInCreditForOrder(os.box, 'ord1')).toBe(0)
    expect((await bob.say('POST', '/api/modules/till/trade-in', { action: 'return', id: ti1Id })).status).toBe(409)
  })
})
