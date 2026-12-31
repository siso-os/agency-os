// Real-server end-to-end test for per-order price-list/tier exception requests, dual-control approval, and single-use consumption.
import { afterEach, describe, expect, it } from 'vitest'
import type { Order } from '../workspace/src/base/model.ts'
import { newId } from '../workspace/src/base/model.ts'
import { came, open, shutAll } from './workspace-ways-kit.ts'
import { lowYes } from '../workspace/src/orders/price-exception.ts'

afterEach(async () => { await shutAll() })

describe('price-list tier exception through the server', () => {
  it('enforces dual-control approval, seller/customer/item binding, single-use consumption, and sight isolation', async () => {
    const os = await open()
    const ann = await came(os, 'ann')
    const olga = await came(os, 'olga')
    const bob = await came(os, 'bob')
    const cy = await came(os, 'cy')

    // OFF by default: endpoint is disabled until an owner explicitly enables sellingPolicy.priceExceptionApproval.
    expect((await bob.say('GET', '/api/modules/orders/price-exception')).status).toBe(404)
    expect((await bob.say('POST', '/api/modules/orders/price-exception', {
      action: 'request', tier: 'wholesale', items: ['sku-1'], reason: 'Off by default',
    })).status).toBe(404)

    // Owner enables optional price-exception approval setting for this test.
    const house = os.box.one('house', 'house')!
    os.box.put('house', { ...house, sellingPolicy: { priceExceptionApproval: true } })
    await os.box.settled()

    // Seed customer rows and orders on real store.
    const tableId = os.box.all('table')[0]!.id
    os.box.put('row', { id: 'custA', table: tableId, order: 1, by: 'ann', at: 1, made: 1, values: { name: 'Customer A' } })
    os.box.put('row', { id: 'custB', table: tableId, order: 2, by: 'ann', at: 1, made: 1, values: { name: 'Customer B' } })
    const makeOrder = (id: string, row: string, stock: string): Order => ({
      id,
      number: `O-${id}`,
      who: row,
      row,
      lines: [{ id: 'l1', words: 'Unit', count: 1, price: 10_000, tax: '0', stock }],
      currency: 'GBP',
      state: 'draft',
      steps: [],
      by: 'bob',
      at: 1,
    })
    os.box.put('order', makeOrder('ordA', 'custA', 'sku-1'))
    os.box.put('order', makeOrder('ordB', 'custB', 'sku-1'))
    os.box.put('order', makeOrder('ordUncovered', 'custA', 'sku-99'))
    await os.box.settled()

    // Bob files a request without reason -> 400.
    expect((await bob.say('POST', '/api/modules/orders/price-exception', {
      action: 'request', row: 'custA', tier: 'wholesale', items: ['sku-1'], reason: '   ',
    })).status).toBe(400)

    // Bob files a valid request.
    const peId = newId()
    expect((await bob.say('POST', '/api/modules/orders/price-exception', {
      action: 'request', id: peId, row: 'custA', who: 'Customer A', tier: 'wholesale', items: ['sku-1'], reason: 'Bulk repeat buyer',
    })).status).toBe(200)

    // Sight isolation: Cy cannot see Bob's request; Ann (owner) sees it.
    const cyList = await cy.say<{ items: { id: string }[] }>('GET', '/api/modules/orders/price-exception')
    expect(cyList.items.some((one) => one.id === peId)).toBe(false)
    const annList = await ann.say<{ items: { id: string }[] }>('GET', '/api/modules/orders/price-exception')
    expect(annList.items.some((one) => one.id === peId)).toBe(true)

    // Non-owner Cy cannot approve.
    expect((await cy.say('POST', '/api/modules/orders/price-exception', { action: 'decide', id: peId, approved: true })).status).toBe(403)
    // Cannot consume before approval.
    expect((await bob.say('POST', '/api/modules/orders/price-exception', { action: 'consume', id: peId, order: 'ordA' })).status).toBe(409)

    // Owner self-approval guard: Ann files her own request, cannot approve her own, Olga (second owner) approves it.
    const selfId = newId()
    expect((await ann.say('POST', '/api/modules/orders/price-exception', {
      action: 'request', id: selfId, tier: 'dealer', items: ['sku-1'], reason: 'Trial',
    })).status).toBe(200)
    expect((await ann.say('POST', '/api/modules/orders/price-exception', { action: 'decide', id: selfId, approved: true })).status).toBe(403)
    // Her other login is she herself: the same email or phone, and the yes stays somebody else's.
    const olgas = os.box.one('person', 'olga')!.email!; os.box.patch('person', 'ann', { email: 'ann@team.test' }); os.box.patch('person', 'olga', { email: 'Ann+till@team.test' }); await os.box.settled()
    expect((await olga.say('POST', '/api/modules/orders/price-exception', { action: 'decide', id: selfId, approved: true, note: 'Checked' })).status).toBe(403)
    os.box.patch('person', 'olga', { email: olgas }); await os.box.settled()
    expect((await olga.say('POST', '/api/modules/orders/price-exception', { action: 'decide', id: selfId, approved: true, note: 'Checked' })).status).toBe(200)

    // Ann approves Bob's request.
    expect((await ann.say('POST', '/api/modules/orders/price-exception', { action: 'decide', id: peId, approved: true, note: 'OK once' })).status).toBe(200)
    expect(os.box.one('priceException', peId)).toMatchObject({ state: 'approved', decidedBy: 'ann' })

    // Another seller (Cy) cannot even see Bob's exception (404); owner (Ann) sees it but cannot consume Bob's exception (403);
    // wrong customer (ordB) or uncovered item (ordUncovered) are refused (422).
    expect((await cy.say('POST', '/api/modules/orders/price-exception', { action: 'consume', id: peId, order: 'ordA' })).status).toBe(404)
    expect((await ann.say('POST', '/api/modules/orders/price-exception', { action: 'consume', id: peId, order: 'ordA' })).status).toBe(403)
    expect((await bob.say('POST', '/api/modules/orders/price-exception', { action: 'consume', id: peId, order: 'ordB' })).status).toBe(422)
    expect((await bob.say('POST', '/api/modules/orders/price-exception', { action: 'consume', id: peId, order: 'ordUncovered' })).status).toBe(422)

    // Bob consumes it once on ordA: both exception and order are stamped atomically.
    expect((await bob.say('POST', '/api/modules/orders/price-exception', { action: 'consume', id: peId, order: 'ordA' })).status).toBe(200)
    expect(os.box.one('priceException', peId)).toMatchObject({ state: 'used', order: 'ordA' })
    // Nobody was asked about a price line by line, so this yes lets none through under the lowest.
    expect(lowYes(os.box, os.box.one('order', 'ordA')!)).toBeUndefined()
    expect(os.box.one('order', 'ordA')!.priceException).toBe(peId)

    // Second consume is refused (409).
    expect((await bob.say('POST', '/api/modules/orders/price-exception', { action: 'consume', id: peId, order: 'ordA' })).status).toBe(409)
  })
})
