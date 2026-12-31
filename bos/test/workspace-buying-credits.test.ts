// Supplier rebates, volume bonuses & credit notes: lower what we owe, set against open purchases (oldest-due or named),
// zero cash movement, immutable reversal undo, and strict permissions — tested through the real HTTP server.
import { afterEach, describe, expect, it } from 'vitest'
import type { BuyLine, Row, Table } from '../workspace/src/base/model.ts'
import { cancel, receive, writeBuy } from '../workspace/src/buying/acts.ts'
import { asksBy, owedOn } from '../workspace/src/buying/owed.ts'
import { writes } from '../workspace/src/buying/server.ts'
import { payables } from '../workspace/src/cash/payables.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { AT, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

const base = { by: 'ann', at: 1, views: [], icon: 'Table2' }
const GOODS = {
  ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1,
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }, { id: 'from', name: 'From', type: 'link', to: 'sellers' }],
  stock: { field: 'here', from: 'from', moves: [] }, sell: { price: 'price' },
} as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'ann', at: 1, made: 1 })
const line = (stock: string, count: number, price: number): BuyLine => ({ id: `${stock}-${count}`, stock, words: stock, count, price })

async function setup() {
  const os = await open(undefined, { who: (req) => req.headers.get('user') })
  os.box.patch('house', 'house', { currency: 'EUR' })
  os.box.put('table', GOODS)
  os.box.put('table', SELLERS)
  os.box.put('row', row('mug', 'goods', { name: 'Mug', from: ['kiln'] }))
  os.box.put('row', row('kiln', 'sellers', { name: 'Kiln Supply' }))
  os.box.put('row', row('quay', 'sellers', { name: 'Quay Goods' }))
  os.box.put('role', { ...draftOf(os.box, 'accounts', false), id: 'acct', order: 1, by: 'ann', at: 1 })
  os.box.patch('person', 'bob', { roles: ['acct'] })
  os.box.put('person', { ...os.box.one('person', 'bob')!, id: 'cam', name: 'Cam', access: 'member', roles: [] })

  // Two open received purchases from Kiln (b1 due earlier: 2000, b2 due later: 3000), one draft (bDraft), one from Quay (bQuay)
  const b1 = writeBuy(os.box, { from: 'kiln', who: 'Kiln Supply', day: '2026-11-01', due: '2026-11-15', lines: [line('mug', 2, 1000)] })
  const b2 = writeBuy(os.box, { from: 'kiln', who: 'Kiln Supply', day: '2026-11-10', due: '2026-11-30', lines: [line('mug', 3, 1000)] })
  const bDraft = writeBuy(os.box, { from: 'kiln', who: 'Kiln Supply', day: '2026-11-12', lines: [line('mug', 1, 1000)] })
  const bQuay = writeBuy(os.box, { from: 'quay', who: 'Quay Goods', day: '2026-11-05', lines: [line('mug', 2, 500)] })
  expect(receive(os.box, b1.id)).toBeUndefined()
  expect(receive(os.box, b2.id)).toBeUndefined()
  expect(receive(os.box, bQuay.id)).toBeUndefined()
  await os.box.settled()

  const post = (who: string, body: object) => os.fetch(new Request(AT + '/api/modules/buying/credits', {
    method: 'POST',
    headers: { user: who, origin: AT, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }))
  return { os, post, b1, b2, bDraft, bQuay }
}

describe('supplier rebates, volume bonuses & credit notes through the real server', () => {
  it('records a rebate without auto-netting, settles oldest-due first with zero cash movement, and reverses cleanly', async () => {
    const { os, post, b1, b2 } = await setup()
    // Permissions: ordinary staff (cam) refused 403, guest/agent refused 404; finance (bob) and owner (ann) allowed
    expect((await post('cam', { action: 'list' })).status).toBe(403)
    expect((await post('gus', { action: 'list' })).status).toBe(404)
    expect((await post('scout', { action: 'list' })).status).toBe(404)
    expect(writes.supplierCredit!({} as never)).toBe('server')

    // Record a 2500 volume bonus for Kiln Supply
    const created = await (await post('bob', { action: 'create', kind: 'volume_bonus', from: 'kiln', who: 'Kiln Supply', cents: 2500, ref: 'VB-Q4', note: 'Q4 tier bonus' })).json()
    expect(created.credit).toMatchObject({ number: 'CN000001', kind: 'volume_bonus', cents: 2500 })
    // Never auto-netted: payables are still 2000 + 3000 = 5000!
    expect(owedOn(os.box.one('buy', b1.id)!, [], '2026-12-01').owes).toBe(2000)
    expect(owedOn(os.box.one('buy', b2.id)!, [], '2026-12-01').owes).toBe(3000)

    // Settle all 2500 oldest-due first -> b1 gets 2000 (cleared!), b2 gets 500 (2500 left)
    const billsBefore = os.box.all('bill').length
    const settled = await (await post('bob', { action: 'settle', creditId: created.credit.id })).json()
    expect(settled.settled).toBe(2500)
    expect(settled.remaining).toBe(0)
    expect(settled.settlements.map((s: { buy: string; cents: number }) => [s.buy, s.cents])).toEqual([[b1.id, 2000], [b2.id, 500]])
    // NO cash moved: bill count unchanged, paid is still 0 on both purchases!
    expect(os.box.all('bill').length).toBe(billsBefore)
    expect(owedOn(os.box.one('buy', b1.id)!, asksBy(os.box.all('bill')).get(b1.id), '2026-12-01')).toMatchObject({ all: 0, paid: 0, owes: 0 })
    expect(owedOn(os.box.one('buy', b2.id)!, asksBy(os.box.all('bill')).get(b2.id), '2026-12-01')).toMatchObject({ all: 2500, paid: 0, owes: 2500 })
    // Cash payables view reflects reduced balance automatically!
    expect(payables(os.box, '2026-12-01').filter((p) => p.from === 'kiln').map((p) => [p.id, p.owes])).toEqual([[b2.id, 2500]])
    // Cannot cancel b1 while credit is applied, and cannot void a settled credit note
    expect(cancel(os.box, b1.id)).toEqual({ why: 'paid' })
    expect((await post('bob', { action: 'void', creditId: created.credit.id })).status).toBe(409)

    // Undo the settlement: appends negative reversal rows (history intact), restores payables to 2000 + 3000, zero cash movement
    const undone = await (await post('ann', { action: 'undo', creditId: created.credit.id, note: 'Applied to wrong quarter' })).json()
    expect(undone.reversed).toBe(2500)
    expect(undone.remaining).toBe(2500)
    expect(os.box.one('supplierCredit', created.credit.id)!.settlements).toHaveLength(4) // 2 positive + 2 negative reversals
    expect(owedOn(os.box.one('buy', b1.id)!, [], '2026-12-01').owes).toBe(2000)
    expect(owedOn(os.box.one('buy', b2.id)!, [], '2026-12-01').owes).toBe(3000)
    expect(os.box.all('bill').length).toBe(billsBefore)
    // Second undo refused (409); now voiding the unapplied credit succeeds
    expect((await post('ann', { action: 'undo', creditId: created.credit.id })).status).toBe(409)
    expect((await post('ann', { action: 'void', creditId: created.credit.id, why: 'Duplicate' })).status).toBe(200)
    expect((await post('ann', { action: 'settle', creditId: created.credit.id })).status).toBe(409)
  })

  it('supports named purchase allocations and refuses over-allocation, drafts, and cross-supplier purchases', async () => {
    const { os, post, b1, b2, bDraft, bQuay } = await setup()
    const { credit } = await (await post('ann', { action: 'create', kind: 'credit_note', from: 'kiln', who: 'Kiln Supply', cents: 1200 })).json()

    // Refused cases: draft purchase, other supplier, exceeds payable, exceeds credit, duplicate buy
    expect((await post('ann', { action: 'settle', creditId: credit.id, allocations: [{ buy: bDraft.id, cents: 500 }] })).status).toBe(400)
    expect((await post('ann', { action: 'settle', creditId: credit.id, allocations: [{ buy: bQuay.id, cents: 500 }] })).status).toBe(400)
    expect((await post('ann', { action: 'settle', creditId: credit.id, allocations: [{ buy: b2.id, cents: 1201 }] })).status).toBe(400)
    expect((await post('ann', { action: 'settle', creditId: credit.id, allocations: [{ buy: b1.id, cents: 100 }, { buy: b1.id, cents: 100 }] })).status).toBe(400)
    // Nothing written after refusals
    expect(os.box.one('supplierCredit', credit.id)!.settlements).toHaveLength(0)

    // Named settlement specifically against b2 (leaving b1 untouched!)
    const res = await (await post('ann', { action: 'settle', creditId: credit.id, allocations: [{ buy: b2.id, cents: 900 }] })).json()
    expect(res.settled).toBe(900)
    expect(res.remaining).toBe(300)
    expect(owedOn(os.box.one('buy', b1.id)!, [], '2026-12-01').owes).toBe(2000)
    expect(owedOn(os.box.one('buy', b2.id)!, [], '2026-12-01').owes).toBe(2100)
  })
})
