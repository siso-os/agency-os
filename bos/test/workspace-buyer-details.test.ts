// Real-server test for post-issue buyer-detail correction on orders & linked invoices with immutable audit history,
// mandatory reason, cancelled/draft/closed-month guards, and preservation of lines, prices, and payments.
import { afterEach, describe, expect, it } from 'vitest'
import type { Bill, Closing, Order } from '../workspace/src/base/model.ts'
import { billFor } from '../workspace/src/order-rules/acts.ts'
import { came, open, shutAll } from './workspace-ways-kit.ts'

afterEach(() => shutAll())

const at = (day: string) => new Date(`${day}T10:00:00Z`).getTime()

describe('correcting buyer details on an issued order/invoice with history', () => {
  it('updates buyer details on order and linked invoice with immutable history, blocks cancelled/draft/closed months and tampering', async () => {
    const os = await open()
    const ann = await came(os, 'ann')
    const bob = await came(os, 'bob')
    const house = os.box.one('house', 'house')!
    const currency = house.currency
    expect((await ann.put({ id: 'h1', of: 'house', item: 'house', was: house, now: { ...house, payto: { number: '001', bank: 'Bank' } }, by: 'ann', at: at('2026-12-01') })).status).toBe(200)

    // Confirmed order in open month (2026-12) + linked sent invoice
    const ord: Order = {
      id: 'ord_bd_1', number: '3001', who: 'Old Buyer Name', place: '12 Old St', to: { name: 'Old Recv', phone: '0901111111' },
      currency, state: 'confirmed',
      lines: [{ id: 'l1', words: 'Mixer', count: 2, price: 4500, tax: '0' }],
      steps: [{ id: 's1', to: 'confirmed', by: 'bob', at: at('2026-12-10') }],
      by: 'bob', at: at('2026-12-10'),
    }
    expect((await bob.put({ id: 'c1', of: 'order', item: ord.id, was: null, now: ord, by: 'bob', at: at('2026-12-10') })).status).toBe(200)
    const bill: Bill = { ...billFor(os.box, os.box.one('order', ord.id)!), state: 'sent', sent: '2026-12-10', by: 'ann' }
    expect((await ann.put({ id: 'c2', of: 'bill', item: bill.id, was: null, now: bill, by: 'ann', at: at('2026-12-10') })).status).toBe(200)

    // Missing reason -> 400
    expect((await bob.say('POST', '/api/modules/orders/buyer-details', { orderId: ord.id, who: 'Fixed Buyer', why: '' })).status).toBe(400)

    // Valid correction updates order AND linked bill atomically, leaving lines & prices untouched!
    const fix1 = await bob.say('POST', '/api/modules/orders/buyer-details', {
      orderId: ord.id,
      who: 'Corrected Buyer Co',
      place: '88 New Ave',
      to: { name: 'New Receiver', phone: '0909999999' },
      email: 'billing@corrected.test',
      why: 'Customer typo on tax invoice name',
    })
    expect(fix1.status).toBe(200)

    const updatedOrder = os.box.one('order', ord.id)!
    expect(updatedOrder.who).toBe('Corrected Buyer Co')
    expect(updatedOrder.place).toBe('88 New Ave')
    expect(updatedOrder.to).toEqual({ name: 'New Receiver', phone: '0909999999' })
    expect(updatedOrder.lines).toEqual(ord.lines)
    expect(updatedOrder.buyerFixes).toHaveLength(1)
    expect(updatedOrder.buyerFixes![0]).toMatchObject({
      by: 'bob',
      why: 'Customer typo on tax invoice name',
      was: { who: 'Old Buyer Name', place: '12 Old St', to: { name: 'Old Recv', phone: '0901111111' } },
    })

    const updatedBill = os.box.one('bill', bill.id)!
    expect(updatedBill.who).toBe('Corrected Buyer Co')
    expect(updatedBill.address).toBe('88 New Ave')
    expect(updatedBill.email).toBe('billing@corrected.test')
    expect(updatedBill.lines).toEqual(bill.lines)
    expect(updatedBill.buyerFixes).toHaveLength(1)
    expect(updatedBill.buyerFixes![0]).toMatchObject({ by: 'bob', why: 'Customer typo on tax invoice name', was: { who: 'Old Buyer Name' } })

    // Unaudited direct edit of buyer name on a sent bill is STILL rejected by STANDS (403)!
    expect((await ann.put({ id: 'raw_bill_edit', of: 'bill', item: bill.id, was: updatedBill, now: { ...updatedBill, who: 'Silent Sneak' }, by: 'ann', at: Date.now() })).status).toBe(403)

    // Standalone issued invoice correction via billId works too.
    const soloBill: Bill = {
      id: 'bill_solo_1', way: 'in', number: 'INV-8801', who: 'Solo Co', address: '1 Main', currency,
      sent: '2026-12-12', due: '2026-12-26', state: 'sent', tax: '0',
      lines: [{ id: 'sbl1', words: 'Service', count: 1, price: 2000 }], by: 'ann', at: at('2026-12-12'),
    }
    expect((await ann.put({ id: 'c_solo', of: 'bill', item: soloBill.id, was: null, now: soloBill, by: 'ann', at: at('2026-12-12') })).status).toBe(200)
    const soloFix = await ann.say('POST', '/api/modules/orders/buyer-details', {
      billId: soloBill.id, who: 'Solo Holdings LLC', place: '2 Main', email: 'ap@solo.test', why: 'Legal name update',
    })
    expect(soloFix.status).toBe(200)
    expect(os.box.one('bill', soloBill.id)!).toMatchObject({ who: 'Solo Holdings LLC', address: '2 Main', email: 'ap@solo.test' })
    expect(os.box.one('bill', soloBill.id)!.buyerFixes).toHaveLength(1)

    // Second correction appends to history without overwriting the first entry.
    const fix2 = await ann.say('POST', '/api/modules/orders/buyer-details', {
      orderId: ord.id,
      place: '99 Suite B',
      why: 'Updated delivery floor',
    })
    expect(fix2.status).toBe(200)
    expect(os.box.one('order', ord.id)!.buyerFixes).toHaveLength(2)
    expect(os.box.one('order', ord.id)!.buyerFixes![1]!.was.place).toBe('88 New Ave')

    // Tampering with buyerFixes history directly via /api/changes is rejected (403).
    const current = os.box.one('order', ord.id)!
    expect((await bob.put({ id: 'tamper', of: 'order', item: ord.id, was: current, now: { ...current, buyerFixes: [] }, by: 'bob', at: Date.now() })).status).toBe(403)

    // Draft and cancelled orders are refused with 409.
    const draftOrd: Order = {
      id: 'ord_bd_draft', number: '3002', who: 'Draft Buyer', currency, state: 'draft',
      lines: [{ id: 'ld', words: 'Cup', count: 1, price: 500, tax: '0' }], steps: [], by: 'bob', at: at('2026-12-10'),
    }
    expect((await bob.put({ id: 'c_d', of: 'order', item: draftOrd.id, was: null, now: draftOrd, by: 'bob', at: at('2026-12-10') })).status).toBe(200)
    expect((await bob.say('POST', '/api/modules/orders/buyer-details', { orderId: draftOrd.id, who: 'X', why: 'fix' })).status).toBe(409)

    const cancelOrd: Order = { ...draftOrd, state: 'cancelled', steps: [{ id: 'sc', to: 'cancelled', by: 'bob', at: at('2026-12-11') }] }
    expect((await bob.put({ id: 'c_x', of: 'order', item: draftOrd.id, was: os.box.one('order', draftOrd.id)!, now: cancelOrd, by: 'bob', at: at('2026-12-11') })).status).toBe(200)
    expect((await bob.say('POST', '/api/modules/orders/buyer-details', { orderId: draftOrd.id, who: 'X', why: 'fix' })).status).toBe(409)

    // Order in a closed accounting month (2026-11 closed) is refused with 409.
    const oldOrd: Order = {
      id: 'ord_bd_old', number: '3003', who: 'Nov Buyer', currency, state: 'confirmed',
      lines: [{ id: 'lo', words: 'Pot', count: 1, price: 1000, tax: '0' }],
      steps: [{ id: 'so', to: 'confirmed', by: 'bob', at: at('2026-11-15') }],
      by: 'bob', at: at('2026-11-15'),
    }
    const closing: Closing = { id: '2026-11', state: 'closed', by: 'ann', at: at('2026-12-02'), steps: [{ to: 'closed', by: 'ann', at: at('2026-12-02') }] } as Closing
    expect((await bob.put({ id: 'c_old', of: 'order', item: oldOrd.id, was: null, now: oldOrd, by: 'bob', at: at('2026-11-15') })).status).toBe(200)
    os.box.put('closing', closing)
    await os.box.settled()
    expect((await ann.say('POST', '/api/modules/orders/buyer-details', { orderId: oldOrd.id, who: 'Changed Nov', why: 'late typo' })).status).toBe(409)
  })
})
