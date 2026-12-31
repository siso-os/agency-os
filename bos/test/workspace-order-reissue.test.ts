// Real-server end-to-end test for cancelled-order re-issue with customer lock, binned-product block, single re-issue, and explicit payment mode.
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Order } from '../workspace/src/base/model.ts'
import { newId } from '../workspace/src/base/model.ts'
import { planReissueOrder } from '../workspace/src/orders/reissue.ts'
import { came, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

describe('cancelled order re-issue through the server', () => {
  it('re-issues only from cancelled, locks original customer, refuses binned items, requires payment mode, never copies payments, and allows only once', async () => {
    const os = await open()
    const bob = await came(os, 'bob')
    const tableId = os.box.all('table')[0]!.id

    os.box.put('row', { id: 'cust1', table: tableId, order: 1, by: 'ann', at: 1, made: 1, values: { name: 'Linh Pham' } })
    os.box.put('row', { id: 'prodGood', table: tableId, order: 2, by: 'ann', at: 1, made: 1, values: { name: 'Good unit' } })
    os.box.put('row', { id: 'prodDead', table: tableId, order: 3, by: 'ann', at: 1, made: 1, bin: 2, values: { name: 'Retired unit' } })

    const activeOrder: Order = {
      id: 'ordActive',
      number: 'O000010',
      who: 'Linh Pham',
      row: 'cust1',
      lines: [{ id: 'l1', words: 'Good unit', count: 1, price: 12_000, tax: '0', stock: 'prodGood' }],
      currency: 'GBP',
      state: 'confirmed',
      steps: [{ id: 's1', to: 'confirmed', by: 'bob', at: 1 }],
      by: 'bob',
      at: 1,
    }
    const cancelledWithBinned: Order = {
      ...activeOrder,
      id: 'ordDead',
      number: 'O000011',
      lines: [{ id: 'l2', words: 'Retired unit', count: 1, price: 12_000, tax: '0', stock: 'prodDead' }],
      state: 'cancelled',
      steps: [{ id: 's2', to: 'cancelled', by: 'ann', at: 2 }],
    }
    const cancelledOk: Order = {
      ...activeOrder,
      id: 'ordCancel',
      number: 'O000012',
      state: 'cancelled',
      steps: [{ id: 's3', to: 'cancelled', by: 'ann', at: 2 }],
    }
    os.box.put('order', activeOrder)
    os.box.put('order', cancelledWithBinned)
    os.box.put('order', cancelledOk)
    os.box.put('payment', { id: 'payOld', order: 'ordCancel', dir: 'in', way: 'cash', for: 'rest', amount: 12_000, currency: 'GBP', on: '2026-12-20', by: 'bob', at: 1 })
    await os.box.settled()

    // Active (non-cancelled) order cannot be re-issued.
    expect((await bob.say('POST', '/api/modules/orders/reissue', { source: 'ordActive', payMode: 'cod', reason: 'Fix address' })).status).toBe(409)
    // Binned/discontinued product is refused.
    expect((await bob.say('POST', '/api/modules/orders/reissue', { source: 'ordDead', payMode: 'cod', reason: 'Retry' })).status).toBe(422)
    // Missing payment mode or missing reason is refused.
    expect((await bob.say('POST', '/api/modules/orders/reissue', { source: 'ordCancel', payMode: '', reason: 'Fix' })).status).toBe(400)
    expect((await bob.say('POST', '/api/modules/orders/reissue', { source: 'ordCancel', payMode: 'cod', reason: '  ' })).status).toBe(400)
    // Swapping customer is refused.
    expect((await bob.say('POST', '/api/modules/orders/reissue', { source: 'ordCancel', payMode: 'cod', reason: 'Fix', who: 'Other Buyer' })).status).toBe(422)

    // Valid re-issue creates replacement order with explicit payment mode, locked customer, bidirectional link, and zero copied payments.
    const freshId = newId()
    expect((await bob.say('POST', '/api/modules/orders/reissue', {
      id: freshId, source: 'ordCancel', payMode: 'cod', reason: 'Wrong delivery address on cancelled bill',
    })).status).toBe(200)

    const fresh = os.box.one('order', freshId)!
    expect(fresh).toMatchObject({
      who: 'Linh Pham',
      row: 'cust1',
      reissuedFrom: 'ordCancel',
      reissuePayMode: 'cod',
      state: 'draft',
      by: 'bob',
    })
    expect(os.box.one('order', 'ordCancel')!.reissuedTo).toBe(freshId)
    expect(os.box.all('payment').filter((p) => p.order === freshId)).toHaveLength(0)

    // Second re-issue of the same cancelled order is refused (409).
    expect((await bob.say('POST', '/api/modules/orders/reissue', { source: 'ordCancel', payMode: 'cash', reason: 'Again' })).status).toBe(409)
  })
})

describe('the note on a re-issued order', () => {
  const source: Order = { id: 'old', number: 'O000012', who: 'Buyer', lines: [{ id: 'l', words: 'Unit', count: 1, price: 100, tax: '0' }], currency: 'VND', state: 'cancelled', steps: [], by: 'ann', at: 1 }
  it.each([
    ['vi', 'Gọi trước\nLập lại từ đơn O000012 · Wrong address / Sai địa chỉ'],
    ['en', 'Gọi trước\nRe-issued from O000012: Wrong address / Sai địa chỉ'],
  ] as const)('says where it came from in %s and keeps the typed words', (lang, note) => {
    const held = bare({ name: 'Shop', currency: 'VND', lang }, { id: 'ann', name: 'Ann' }), box = new Box(memorySource(), { ...held, order: [source] })
    const plan = planReissueOrder(box, box.one('person', 'ann')!, { source: 'old', payMode: 'cod', reason: ' Wrong address / Sai địa chỉ ', note: 'Gọi trước' })
    expect(plan.ok && plan.order.note).toBe(note)
  })
})
