// Real-server test for sales channel, sub-source, and seller attribution across orders and invoices,
// plus reading and filtering reports by channel, sub-source, and seller without double-counting or cost leaks.
import { afterEach, describe, expect, it } from 'vitest'
import type { Bill, Order } from '../workspace/src/base/model.ts'
import { billFor } from '../workspace/src/order-rules/acts.ts'
import { salesOf } from '../workspace/src/order-rules/sales.ts'
import type { SalesReport } from '../workspace/src/orders/channel-report.ts'
import { secondYes } from './second-yes.ts'
import { came, open, shutAll } from './workspace-ways-kit.ts'

afterEach(() => shutAll())

const at = (day: string) => new Date(`${day}T10:00:00Z`).getTime()

describe('sales channel, sub-source, and seller on orders, invoices, and reports', () => {
  it('stamps channel, subSource, and seller on orders & invoices and reads reports by each dimension', async () => {
    const os = await open()
    const ann = await came(os, 'ann')
    const bob = await came(os, 'bob')
    const cy = await came(os, 'cy')
    const house = os.box.one('house', 'house')!
    const currency = house.currency
    expect((await ann.put({ id: 'c_h', of: 'house', item: 'house', was: house, now: { ...house, payto: { number: '001', bank: 'Bank' } }, by: 'ann', at: at('2026-12-01') })).status).toBe(200)

    // 1) Bob places a chat order with explicit channel + subSource + seller (stamped automatically if omitted).
    const chatOrder: Order = {
      id: 'ord_chat_1', number: '2001', who: 'Lan Tran', currency, state: 'confirmed',
      from: 'chat', channel: 'chat', subSource: 'zalo-oa-north',
      lines: [{ id: 'l1', words: 'Kettle', count: 2, price: 3000, tax: '0' }],
      steps: [{ id: 's1', to: 'confirmed', by: 'bob', at: at('2026-12-10') }],
      by: 'bob', at: at('2026-12-10'),
    }
    expect((await bob.put({ id: 'c_o1', of: 'order', item: chatOrder.id, was: null, now: chatOrder, by: 'bob', at: at('2026-12-10') })).status).toBe(200)
    const savedChat = os.box.one('order', 'ord_chat_1')!
    expect(savedChat).toMatchObject({ channel: 'chat', subSource: 'zalo-oa-north', seller: 'bob' })

    // 2) Generating an invoice from that order carries channel, subSource, and seller onto the Bill.
    const linkedBill = billFor(os.box, savedChat)
    expect(linkedBill).toMatchObject({ order: 'ord_chat_1', channel: 'chat', subSource: 'zalo-oa-north', seller: 'bob' })
    const sentLinkedBill: Bill = { ...linkedBill, state: 'sent', sent: '2026-12-10', by: 'ann' }
    const b1Res = await ann.put({ id: 'c_b1', of: 'bill', item: sentLinkedBill.id, was: null, now: sentLinkedBill, by: 'ann', at: at('2026-12-10') })
    expect(b1Res).toMatchObject({ status: 200 })

    // 3) Cy places a counter/shop order with subSource 'branch-hcm', advances it to 'over', and records a partial return.
    const shopOrder: Order = {
      id: 'ord_shop_1', number: '2002', who: 'Minh Nguyen', currency, state: 'confirmed',
      drawer: 'd1', subSource: 'branch-hcm',
      lines: [{ id: 'l2', words: 'Blender', count: 3, price: 4000, tax: '0' }],
      steps: [{ id: 's2a', to: 'confirmed', by: 'cy', at: at('2026-12-11') }],
      by: 'cy', at: at('2026-12-11'),
    }
    expect((await cy.put({ id: 'c_o2', of: 'order', item: shopOrder.id, was: null, now: shopOrder, by: 'cy', at: at('2026-12-11') })).status).toBe(200)
    const s2 = os.box.one('order', 'ord_shop_1')!
    const s2Ready: Order = { ...s2, state: 'ready', steps: [...s2.steps, { id: 's2b', to: 'ready', by: 'cy', at: at('2026-12-11') + 1 }] }
    expect((await cy.put({ id: 'c_o2b', of: 'order', item: s2.id, was: s2, now: s2Ready, by: 'cy', at: at('2026-12-11') + 1 })).status).toBe(200)
    const s2Over: Order = { ...s2Ready, state: 'over', steps: [...s2Ready.steps, { id: 's2c', to: 'over', by: 'cy', at: at('2026-12-11') + 2 }] }
    expect((await cy.put({ id: 'c_o2c', of: 'order', item: s2.id, was: s2Ready, now: s2Over, by: 'cy', at: at('2026-12-11') + 2 })).status).toBe(200)
    const s2Back: Order = { ...s2Over, back: [{ id: 'r1', by: 'cy', at: at('2026-12-12'), lines: [{ line: 'l2', count: 1 }], why: 'box damaged' }] }
    expect((await cy.put({ id: 'c_o2d', of: 'order', item: s2.id, was: s2Over, now: s2Back, by: 'cy', at: at('2026-12-12') })).status).toBe(202)
    // What goes back waits for somebody who did not write the sale.
    expect(os.box.one('order', 'ord_shop_1')!.back).toBeUndefined()
    await expect(secondYes(os, 'cy')).rejects.toThrow()
    await secondYes(os, 'ann')
    expect(os.box.one('order', 'ord_shop_1')!.back).toMatchObject([{ id: 'r1', lines: [{ line: 'l2', count: 1 }] }])
    // Server defaulted channel to 'shop' (from drawer) and seller to 'cy'!
    expect(os.box.one('order', 'ord_shop_1')!).toMatchObject({ channel: 'shop', subSource: 'branch-hcm', seller: 'cy' })

    // 4) Ann creates a standalone wholesale sales invoice (no linked order) with explicit channel, subSource, seller.
    const standaloneBill: Bill = {
      id: 'bill_ws_1', way: 'in', number: 'INV-9001', who: 'Dealer Co', currency,
      sent: '2026-12-12', due: '2026-12-26', state: 'sent', tax: '0',
      channel: 'wholesale', subSource: 'dealer-b2b', seller: 'bob',
      lines: [{ id: 'bl1', words: 'Bulk Pack', count: 1, price: 10_000 }],
      by: 'ann', at: at('2026-12-12'),
    }
    expect((await ann.put({ id: 'c_b2', of: 'bill', item: standaloneBill.id, was: null, now: standaloneBill, by: 'ann', at: at('2026-12-12') })).status).toBe(200)

    // 5) salesOf carries salesChannel, subSource, and seller on every entry (no double-count of linkedBill).
    const list = salesOf(os.box)
    expect(list.map((s) => [s.id, s.salesChannel, s.subSource, s.whose])).toEqual(
      expect.arrayContaining([
        ['ord_chat_1', 'chat', 'zalo-oa-north', 'bob'],
        ['ord_shop_1', 'shop', 'branch-hcm', 'cy'],
        ['bill_ws_1', 'wholesale', 'dealer-b2b', 'bob'],
      ]),
    )
    expect(list.some((s) => s.id === sentLinkedBill.id)).toBe(false)

    // 6) Read full sales report through the real server HTTP endpoint.
    expect((await bob.say('GET', '/api/modules/orders/sales-report')).status).toBe(403)
    const full = await ann.say<SalesReport>('GET', '/api/modules/orders/sales-report')
    expect(full.status).toBe(200)
    // Totals: chat 6000 + shop (12000 - 4000 = 8000) + wholesale invoice 10000 = 24000 net; 2 orders + 1 standalone invoice (no double-count!).
    expect(full.totals).toEqual({ orders: 2, invoices: 1, gross: 28_000, returns: 4000, net: 24_000 })
    expect(full.byChannel.map((b) => [b.key, b.net])).toEqual([
      ['wholesale', 10_000],
      ['shop', 8000],
      ['chat', 6000],
    ])
    expect(full.bySubSource.map((b) => [b.channel, b.subSource, b.net])).toEqual([
      ['wholesale', 'dealer-b2b', 10_000],
      ['shop', 'branch-hcm', 8000],
      ['chat', 'zalo-oa-north', 6000],
    ])
    expect(full.bySeller.map((b) => [b.key, b.net, b.orders, b.invoices])).toEqual([
      ['bob', 16_000, 1, 1],
      ['cy', 8000, 1, 0],
    ])

    // 7) Filter report by channel, subSource, seller, and date range.
    const byBob = await ann.say<SalesReport>('GET', '/api/modules/orders/sales-report?seller=bob')
    expect(byBob.status).toBe(200)
    expect(byBob.totals).toEqual({ orders: 1, invoices: 1, gross: 16_000, returns: 0, net: 16_000 })

    const bySub = await ann.say<SalesReport>('GET', '/api/modules/orders/sales-report?channel=chat&subSource=zalo-oa-north')
    expect(bySub.status).toBe(200)
    expect(bySub.totals).toEqual({ orders: 1, invoices: 0, gross: 6000, returns: 0, net: 6000 })

    const byDate = await ann.say<SalesReport>('GET', '/api/modules/orders/sales-report?from=2026-12-11&until=2026-12-11')
    expect(byDate.status).toBe(200)
    expect(byDate.totals).toEqual({ orders: 1, invoices: 0, gross: 12_000, returns: 4000, net: 8000 })
  })
})
