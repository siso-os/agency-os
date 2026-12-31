// Real-server end-to-end test for seller-run buy-for-one-sale: supplier pick per line, agreed customer price,
// cost hiding & below-cost block for non-owners, on-the-spot new product proposal + approval, and manual purchase drafts.
import { afterEach, describe, expect, it } from 'vitest'
import { newId } from '../workspace/src/base/model.ts'
import { buyTheirs } from '../workspace/src/supply/sells.ts'
import { came, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

describe('seller-run buy-for-one-sale through the server', () => {
  it('hides supplier cost from sellers, blocks below-cost sales, raises per-supplier purchase drafts by hand, and supports inline new-product proposals', async () => {
    const os = await open()
    const ann = await came(os, 'ann')
    const bob = await came(os, 'bob')

    const tableId = os.box.all('table')[0]!.id
    const currency = os.box.one('house', 'house')!.currency
    const now = Date.now()
    // Seed goods table metadata so product proposal approval creates a real product row.
    const table = os.box.one('table', tableId)!
    os.box.put('table', {
      ...table,
      fields: [
        { id: 'name', name: 'Name', type: 'text' },
        { id: 'price', name: 'Price', type: 'money' },
        { id: 'code', name: 'Code', type: 'text' },
      ],
      sell: { price: 'price', code: 'code' },
    })
    os.box.put('row', { id: 'sku1', table: tableId, order: 1, by: 'ann', at: 1, made: 1, values: { name: 'Induction Hob', code: 'IH-1' } })
    os.box.put('row', { id: 'sup1', table: tableId, order: 2, by: 'ann', at: 1, made: 1, values: { name: 'North Appliances' } })
    os.box.put('row', { id: 'sup2', table: tableId, order: 3, by: 'ann', at: 1, made: 1, values: { name: 'West Wholesale' } })

    // Seed supplier stock offer with cost 10,000 for sku1 at sup1.
    os.box.put('supply', {
      id: 'list1', seller: 'sup1', name: 'North Daily', way: 'file', currency, read: now, reads: [], changes: [],
      lines: [{ code: 'N-IH1', name: 'Induction Hob', left: 5, price: 10_000, seenAt: now }],
      by: 'ann', at: 1,
    })
    os.box.put('pair', {
      id: 'pair1', seller: 'sup1', code: 'N-IH1',
      steps: [{ id: 'ps1', to: 'held', row: 'sku1', by: 'ann', at: 1 }],
      by: 'ann', at: 1,
    })
    await os.box.settled()

    // Non-owner seller sees the supplier offer WITHOUT buying cost; owner sees costCents.
    const bobOffers = await bob.say<{ offers: { row: string; supplierRow: string; costCents?: number }[] }>('GET', '/api/modules/orders/buy-for-sale?row=sku1')
    expect(bobOffers.status).toBe(200)
    expect(bobOffers.offers).toHaveLength(1)
    expect(bobOffers.offers[0]!.costCents).toBeUndefined()

    const annOffers = await ann.say<{ offers: { row: string; supplierRow: string; costCents?: number }[] }>('GET', '/api/modules/orders/buy-for-sale?row=sku1')
    expect(annOffers.offers[0]!.costCents).toBe(10_000)

    // Non-owner cannot pass a buying cost (403) and cannot sell below supplier cost (422).
    expect((await bob.say('POST', '/api/modules/orders/buy-for-sale', {
      action: 'place', who: 'Minh Le',
      lines: [{ stock: 'sku1', supplierRow: 'sup1', count: 1, sellPrice: 12_000, costPrice: 9000 }],
    })).status).toBe(403)
    expect((await bob.say('POST', '/api/modules/orders/buy-for-sale', {
      action: 'place', who: 'Minh Le',
      lines: [{ stock: 'sku1', supplierRow: 'sup1', count: 1, sellPrice: 9500 }],
    })).status).toBe(422)

    // Seller places a buy-for-sale order with 1 catalog item from sup1 (at agreed customer price 13,500)
    // AND 1 brand-new product proposed on the spot from sup2 -> creates order + 2 draft buys + 1 proposal atomically!
    const orderId = newId()
    expect((await bob.say('POST', '/api/modules/orders/buy-for-sale', {
      action: 'place',
      newOrderId: orderId,
      who: 'Minh Le',
      currency,
      lines: [
        { stock: 'sku1', supplierRow: 'sup1', count: 2, sellPrice: 13_500 },
        { newProduct: { name: 'Built-in Range Hood 90cm', code: 'RH-90' }, supplierRow: 'sup2', count: 1, sellPrice: 18_000 },
      ],
    })).status).toBe(200)

    const order = os.box.one('order', orderId)!
    expect(order).toMatchObject({ who: 'Minh Le', state: 'confirmed', by: 'bob' })
    expect(order.lines.map((l) => l.price)).toEqual([13_500, 18_000])

    const linkedBuys = os.box.all('buy').filter((b) => b.order === orderId)
    expect(linkedBuys).toHaveLength(2)
    expect(linkedBuys.map((b) => b.from).sort()).toEqual(['sup1', 'sup2'])
    // Non-owner's linked draft purchase never leaks or writes cost price.
    expect(linkedBuys.every((b) => b.state === 'draft' && b.lines.every((l) => l.price === undefined))).toBe(true)

    // Re-attaching the same SKU to the same order is refused (409 no duplicate buy).
    expect((await bob.say('POST', '/api/modules/orders/buy-for-sale', {
      action: 'place', orderId, lines: [{ stock: 'sku1', supplierRow: 'sup1', count: 1, sellPrice: 13_500 }],
    })).status).toBe(409)

    // Product proposal was created; non-owner cannot approve it (403); owner approves and real catalogue row is created!
    const proposals = os.box.all('productProposal')
    expect(proposals).toHaveLength(1)
    const propId = proposals[0]!.id
    expect((await bob.say('POST', '/api/modules/orders/buy-for-sale', { action: 'decide_product', id: propId, approved: true })).status).toBe(403)
    // The server tidies its drafts every minute. One for a product that still waits for a yes stays: nobody has said it is not wanted.
    const drafts = () => os.box.all('buy').filter((b) => b.order === orderId && b.state === 'draft').flatMap((b) => b.lines.map((l) => l.words)).sort(), both = ['Built-in Range Hood 90cm', linkedBuys.find((b) => b.from === 'sup1')!.lines[0]!.words].sort()
    buyTheirs(os.box); expect(drafts()).toEqual(both)
    os.box.patch('house', 'house', { sellsTheirs: true }); buyTheirs(os.box); expect(drafts()).toEqual(both)
    expect((await ann.say('POST', '/api/modules/orders/buy-for-sale', { action: 'decide_product', id: propId, approved: true, table: tableId })).status).toBe(200)
    const approved = os.box.one('productProposal', propId)!
    expect(approved.state).toBe('approved')
    expect(approved.createdRow).toBeTruthy()
    expect(os.box.one('row', approved.createdRow!)!.values).toMatchObject({ name: 'Built-in Range Hood 90cm', price: 18_000, code: 'RH-90' })
    // The sale and the draft purchase are for that product from now on, so what comes in lands on its stock.
    expect(os.box.one('order', orderId)!.lines[1]).toMatchObject({ words: 'Built-in Range Hood 90cm', stock: approved.createdRow })
    expect(os.box.one('order', orderId)!.lines[1]!.note).toBeUndefined()
    expect(os.box.all('buy').filter((b) => b.order === orderId).flatMap((b) => b.lines.map((l) => l.stock)).sort()).toEqual(['sku1', approved.createdRow].sort())
    buyTheirs(os.box); expect(drafts()).toEqual(both)
    // It goes with its sale, as before.
    os.box.patch('order', orderId, { state: 'cancelled' }); buyTheirs(os.box); expect(drafts()).toEqual([])
  })

  it('puts the sale on the customer who was picked, and refuses anything that is no customer', async () => {
    const os = await open(), bob = await came(os, 'bob'), goods = os.box.all('table')[0]!, now = Date.now(), url = '/api/modules/orders/buy-for-sale'
    const row = (id: string, table: string, name: string, more: object = {}) => os.box.put('row', { id, table, order: 1, by: 'ann', at: 1, made: 1, values: { name, ...more } })
    os.box.put('table', { ...goods, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }], sell: { price: 'price' } })
    os.box.put('table', { ...goods, id: 'people', name: 'Customers', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }], sell: undefined })
    row('sku1', goods.id, 'Induction Hob'); row('sup1', goods.id, 'North Appliances'); row('lan', 'people', 'Lan Vo', { phone: '0901 000 001' })
    os.box.put('row', { ...row('left', 'people', 'Gone Away'), bin: now })
    os.box.put('supply', { id: 'list1', seller: 'sup1', name: 'North', way: 'file', currency: os.box.one('house', 'house')!.currency, read: now, reads: [], changes: [], lines: [{ code: 'N-1', name: 'Hob', left: 5, price: 10_000, seenAt: now }], by: 'ann', at: 1 })
    os.box.put('pair', { id: 'pair1', seller: 'sup1', code: 'N-1', steps: [{ id: 'ps1', to: 'held', row: 'sku1', by: 'ann', at: 1 }], by: 'ann', at: 1 })
    await os.box.settled()
    const sell = (more: object) => bob.say('POST', url, { action: 'place', lines: [{ stock: 'sku1', supplierRow: 'sup1', count: 1, sellPrice: 13_500 }], ...more })
    for (const wrong of ['sku1', 'left', 'nobody']) expect((await sell({ who: 'Lan Vo', row: wrong })).status, wrong).toBeGreaterThanOrEqual(400)
    expect(os.box.all('order')).toEqual([])
    expect((await sell({ who: 'Lan Vo', row: 'lan' })).status).toBe(200)
    expect((await sell({ who: 'Somebody passing by' })).status).toBe(200)
    expect(os.box.all('order').map((one) => [one.who, one.row])).toEqual([['Lan Vo', 'lan'], ['Somebody passing by', undefined]])
  })
})
