// Real-server end-to-end test for three-party debt offset: live balance checks, dual-control approval, atomic settlement and undo.
import { afterEach, describe, expect, it } from 'vitest'
import type { Buy, Order } from '../workspace/src/base/model.ts'
import { newId } from '../workspace/src/base/model.ts'
import { reversalsIn } from '../workspace/src/order-rules/acts.ts'
import { putTo } from '../workspace/src/yes/gate.ts'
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

    // Undo restores both balances (8000 and 6000), once the other owner says yes, also when she booked it: two people saw it. Double undo is refused.
    expect(await ann.say('POST', '/api/modules/customers/tri-offset', { action: 'undo', id: t3Id, why: 'Counterparty withdrew memo' })).toMatchObject({ status: 202 })
    expect(os.box.one('triOffset', t3Id)).toMatchObject({ state: 'done' })
    // Only an owner is asked: a member cannot open a set-off. And never whoever wants it undone.
    const asked = os.box.all('deed').find((one) => one.state === 'asks')!
    expect(putTo(os.box, asked).sort()).toEqual(['olga', 'pia'])
    for (const who of ['ann', 'bob']) await expect(secondYes(os, who)).rejects.toThrow()
    expect(os.box.one('triOffset', t3Id)).toMatchObject({ state: 'done' })
    await secondYes(os, 'olga')
    expect(os.box.one('triOffset', t3Id)).toMatchObject({ state: 'undone' })
    expect(notes().some((why) => /^Huỷ cấn trừ ba bên T3-\d+: Counterparty withdrew memo$/.test(why ?? ''))).toBe(true)
    const restored = triSidesOf(os.box, 'custA', 'supC', 'GBP', '2026-12-27')
    expect(restored.customerOwes).toBe(8000)
    expect(restored.supplierOwed).toBe(6000)
    expect((await ann.say('POST', '/api/modules/customers/tri-offset', { action: 'undo', id: t3Id, why: 'Again' })).status).toBe(409)
  })

  it('says at once that nobody can say yes, and holds real money beside it to the strict rule', async () => {
    const os = await open(), ann = await came(os, 'ann'), olga = await came(os, 'olga'); await came(os, 'bob')
    const tableId = os.box.all('table')[0]!.id, line = [{ id: 'l1', words: 'Batch', count: 1, price: 8000, tax: '0' as const }]
    for (const [id, name] of [['custA', 'Alpha Dealer'], ['supC', 'Gamma Maker']] as const) os.box.put('row', { id, table: tableId, order: 1, by: 'ann', at: 1, made: 1, values: { name } })
    os.box.put('order', { id: 'ordA', number: 'O000100', who: 'Alpha Dealer', row: 'custA', lines: line, currency: 'GBP', state: 'confirmed', steps: [{ id: 's1', to: 'confirmed', by: 'ann', at: 1 }], by: 'ann', at: 1 })
    os.box.put('buy', { id: 'buyC', number: 'P000100', from: 'supC', who: 'Gamma Maker', state: 'in', day: '2026-12-01', currency: 'GBP', lines: [{ id: 'b1', stock: 'sku1', words: 'Supply', count: 1, price: 6000 }], steps: [{ to: 'in', by: 'ann', at: 1 }], by: 'ann', at: 1 })
    await os.box.settled()
    const id = newId(), say = (who: typeof ann, more: object) => who.say('POST', '/api/modules/customers/tri-offset', { id, ...more })
    expect((await say(ann, { action: 'propose', customerRow: 'custA', customerName: 'Alpha Dealer', supplierRow: 'supC', supplierName: 'Gamma Maker', cents: 5000, currency: 'GBP', why: 'Signed' })).status).toBe(200)
    expect((await say(olga, { action: 'decide', approved: true })).status).toBe(200)

    // The same step with cash in it: what the set-off wrote is for another owner, the cash keeps whoever sold and took it out.
    const was = os.box.one('triOffset', id)!, wrote = os.box.one('payment', was.settled!.payments[0]!)!
    const undo = { of: 'triOffset' as const, item: id, was, now: { ...was, state: 'undone' as const } }
    const back = (more: object) => ({ of: 'payment' as const, item: newId(), was: null, now: { ...wrote, id: newId(), dir: 'back' as const, turns: wrote.id, ...more } })
    expect(reversalsIn(os.box, [undo, back({}), back({ way: 'cash' }), back({ turns: undefined })]).map(({ owner, hands }) => [!!owner, hands.length > 0])).toEqual([[true, false], [false, true], [false, true]])
    // A payment of the set-off that is turned back without undoing it is no undo.
    expect(reversalsIn(os.box, [back({})])[0]).not.toHaveProperty('owner')

    // Ann left: Olga is the only owner, and the page says so now, not a request that waits for ever.
    os.box.patch('person', 'ann', { left: Date.now() }); await os.box.settled()
    expect(await say(olga, { action: 'undo', why: 'Memo withdrawn' })).toMatchObject({ status: 409, why: 'alone' })
    expect(os.box.all('deed').filter((one) => one.state === 'asks')).toEqual([])
    expect(os.box.one('triOffset', id)).toMatchObject({ state: 'done' })
  })
})
