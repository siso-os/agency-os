// Real-server end-to-end test for three-party debt offset: live balance checks, dual-control approval, atomic settlement and undo.
import { afterEach, describe, expect, it } from 'vitest'
import type { Buy, Order } from '../workspace/src/base/model.ts'
import { newId } from '../workspace/src/base/model.ts'
import { triSidesOf } from '../workspace/src/customers/tri-offset.ts'
import { secondYes } from './second-yes.ts'
import { came, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

describe('three-party debt offset through the server', () => {
  it('enforces distinct parties, live balance cap, dual-control approval, atomic settlement and reversible undo', async () => {
    const os = await open()
    const ann = await came(os, 'ann')
    const olga = await came(os, 'olga')
    const bob = await came(os, 'bob')
    os.box.put('person', { ...os.box.one('person', 'olga')!, id: 'pia', name: 'pia', email: 'pia@team.test' })
    const tableId = os.box.all('table')[0]!.id

    os.box.put('row', { id: 'custA', table: tableId, order: 1, by: 'ann', at: 1, made: 1, values: { name: 'Alpha Dealer' } })
    os.box.put('row', { id: 'supC', table: tableId, order: 2, by: 'ann', at: 1, made: 1, values: { name: 'Gamma Maker' } })

    const ord: Order = {
      id: 'ordA',
      number: 'O000100',
      who: 'Alpha Dealer',
      row: 'custA',
      lines: [{ id: 'l1', words: 'Batch', count: 1, price: 8000, tax: '0' }],
      currency: 'GBP',
      state: 'confirmed',
      steps: [{ id: 's1', to: 'confirmed', by: 'ann', at: 1 }],
      by: 'ann',
      at: 1,
    }
    const buy: Buy = {
      id: 'buyC',
      number: 'P000100',
      from: 'supC',
      who: 'Gamma Maker',
      state: 'in',
      day: '2026-12-01',
      currency: 'GBP',
      lines: [{ id: 'b1', stock: 'sku1', words: 'Supply', count: 1, price: 6000 }],
      steps: [{ to: 'in', by: 'ann', at: 1 }],
      by: 'ann',
      at: 1,
    }
    os.box.put('order', ord)
    os.box.put('buy', buy)
    await os.box.settled()

    // Same party or exceeding min(8000, 6000) is refused.
    expect((await ann.say('POST', '/api/modules/customers/tri-offset', {
      action: 'propose', customerRow: 'custA', supplierRow: 'custA', cents: 1000, currency: 'GBP', why: 'Same party',
    })).status).toBe(422)
    expect((await ann.say('POST', '/api/modules/customers/tri-offset', {
      action: 'propose', customerRow: 'custA', supplierRow: 'supC', cents: 7000, currency: 'GBP', why: 'Too much',
    })).status).toBe(422)

    // Ann proposes valid 5000 three-party offset.
    const t3Id = newId()
    expect((await ann.say('POST', '/api/modules/customers/tri-offset', {
      action: 'propose', id: t3Id, customerRow: 'custA', customerName: 'Alpha Dealer', supplierRow: 'supC', supplierName: 'Gamma Maker',
      bridge: 'Three-party signed memo #42', cents: 5000, currency: 'GBP', why: 'Signed tripartite settlement',
    })).status).toBe(200)

    // Dual control: proposer Ann cannot approve own proposal; non-owner Bob cannot approve either.
    expect((await ann.say('POST', '/api/modules/customers/tri-offset', { action: 'decide', id: t3Id, approved: true })).status).toBe(403)
    expect((await bob.say('POST', '/api/modules/customers/tri-offset', { action: 'decide', id: t3Id, approved: true })).status).toBe(403)
    // Ann's other login is Ann: the same email or phone, and the yes stays somebody else's.
    os.box.patch('person', 'ann', { email: 'ann@team.test' }); os.box.patch('person', 'pia', { email: 'Ann+till@team.test' }); await os.box.settled(); const pia = await came(os, 'pia')
    expect((await pia.say('POST', '/api/modules/customers/tri-offset', { action: 'decide', id: t3Id, approved: true })).status).toBe(403)
    os.box.patch('person', 'pia', { email: 'pia@team.test' }); await os.box.settled()

    // Second owner Olga approves: atomically reduces both customer receivable (8000 -> 3000) and supplier payable (6000 -> 1000).
    expect((await olga.say('POST', '/api/modules/customers/tri-offset', { action: 'decide', id: t3Id, approved: true, why: 'Memo verified' })).status).toBe(200)
    expect(os.box.one('triOffset', t3Id)).toMatchObject({ state: 'done' })
    const after = triSidesOf(os.box, 'custA', 'supC', 'GBP', '2026-12-27')
    expect(after.customerOwes).toBe(3000)
    expect(after.supplierOwed).toBe(1000)

    // What stands beside the money is in the language of the business.
    const notes = () => os.box.all('payment').filter((one) => os.box.one('triOffset', t3Id)!.settled!.payments.includes(one.turns ?? one.id)).map((one) => one.why)
    expect(notes().every((why) => /^Set-off T3-\d+$/.test(why ?? ''))).toBe(true); os.box.patch('house', 'house', { lang: 'vi' }); await os.box.settled()

    // Undo restores both balances (8000 and 6000), once somebody who neither asked for it nor booked it says yes; double undo is refused.
    expect(await ann.say('POST', '/api/modules/customers/tri-offset', { action: 'undo', id: t3Id, why: 'Counterparty withdrew memo' })).toMatchObject({ status: 202 })
    expect(os.box.one('triOffset', t3Id)).toMatchObject({ state: 'done' })
    // Not Ann, who asks, and not Olga, whose yes booked the payments that go back.
    for (const who of ['ann', 'olga']) await expect(secondYes(os, who)).rejects.toThrow()
    expect(os.box.one('triOffset', t3Id)).toMatchObject({ state: 'done' })
    await secondYes(os, 'pia')
    expect(os.box.one('triOffset', t3Id)).toMatchObject({ state: 'undone' })
    expect(notes().some((why) => /^Huỷ cấn trừ ba bên T3-\d+: Counterparty withdrew memo$/.test(why ?? ''))).toBe(true)
    const restored = triSidesOf(os.box, 'custA', 'supC', 'GBP', '2026-12-27')
    expect(restored.customerOwes).toBe(8000)
    expect(restored.supplierOwed).toBe(6000)
    expect((await ann.say('POST', '/api/modules/customers/tri-offset', { action: 'undo', id: t3Id, why: 'Again' })).status).toBe(409)
  })
})
