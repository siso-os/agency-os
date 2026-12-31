// Real-server end-to-end test for supplier rebates and credit notes reducing payables without cash movement.
import { afterEach, describe, expect, it } from 'vitest'
import type { Buy } from '../workspace/src/base/model.ts'
import { newId } from '../workspace/src/base/model.ts'
import { owedAfterCredits, remainingCreditOf } from '../workspace/src/buying/credits.ts'
import { came, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

describe('supplier rebates & credit notes through the server', () => {
  it('restricts creation and visibility to finance/owners, settles against matching purchases without cash, and reverses cleanly', async () => {
    const os = await open()
    const ann = await came(os, 'ann')
    const bob = await came(os, 'bob')

    const buyA: Buy = {
      id: 'buyA',
      number: 'P000001',
      from: 'sup1',
      who: 'Acme Supply',
      state: 'in',
      day: '2026-12-01',
      currency: 'GBP',
      lines: [{ id: 'l1', stock: 'sku1', words: 'Part A', count: 10, price: 1000 }],
      steps: [{ to: 'in', by: 'ann', at: 1 }],
      by: 'ann',
      at: 1,
    }
    const buyOther: Buy = { ...buyA, id: 'buyOther', number: 'P000002', from: 'sup2', who: 'Other Supply' }
    const buyDraft: Buy = { ...buyA, id: 'buyDraft', number: 'P000003', state: 'draft', steps: [] }
    os.box.put('buy', buyA)
    os.box.put('buy', buyOther)
    os.box.put('buy', buyDraft)
    await os.box.settled()

    // Non-finance member cannot create credit notes.
    expect((await bob.say('POST', '/api/modules/buying/credits', {
      action: 'create', from: 'sup1', who: 'Acme Supply', kind: 'rebate', day: '2026-12-10', cents: 3000, note: 'Q4 volume rebate',
    })).status).toBe(403)

    // Owner creates Q4 supplier rebate credit note.
    const creditId = newId()
    expect((await ann.say('POST', '/api/modules/buying/credits', {
      action: 'create', id: creditId, from: 'sup1', who: 'Acme Supply', kind: 'rebate', day: '2026-12-10', cents: 3000, currency: 'GBP', note: 'Q4 volume rebate',
    })).status).toBe(200)

    // Non-finance member sees zero credits on GET.
    const bobList = await bob.say<{ items: unknown[] }>('GET', '/api/modules/buying/credits')
    expect(bobList.items).toHaveLength(0)

    // Guardrails: wrong supplier, draft PO, or exceeding credit amount are refused.
    expect((await ann.say('POST', '/api/modules/buying/credits', { action: 'settle', id: creditId, buy: 'buyOther', cents: 1000 })).status).toBe(422)
    expect((await ann.say('POST', '/api/modules/buying/credits', { action: 'settle', id: creditId, buy: 'buyDraft', cents: 1000 })).status).toBe(409)
    expect((await ann.say('POST', '/api/modules/buying/credits', { action: 'settle', id: creditId, buy: 'buyA', cents: 5000 })).status).toBe(422)

    // Valid partial settlement reduces payable without creating any cash payment.
    const setId = newId()
    expect((await ann.say('POST', '/api/modules/buying/credits', {
      action: 'settle', id: creditId, settlementId: setId, buy: 'buyA', cents: 2500,
    })).status).toBe(200)
    expect(remainingCreditOf(os.box.one('supplierCredit', creditId)!)).toBe(500)
    expect(owedAfterCredits(os.box, os.box.one('buy', 'buyA')!)).toBe(7500)
    expect(os.box.all('payment')).toHaveLength(0)

    // Reversing restores both credit remaining and purchase payable; double reverse is refused (409).
    expect((await ann.say('POST', '/api/modules/buying/credits', {
      action: 'reverse', id: creditId, settlementId: setId, why: 'Applied to wrong invoice',
    })).status).toBe(200)
    expect(remainingCreditOf(os.box.one('supplierCredit', creditId)!)).toBe(3000)
    expect(owedAfterCredits(os.box, os.box.one('buy', 'buyA')!)).toBe(10_000)
    expect((await ann.say('POST', '/api/modules/buying/credits', {
      action: 'reverse', id: creditId, settlementId: setId, why: 'Again',
    })).status).toBe(409)
  })
})
