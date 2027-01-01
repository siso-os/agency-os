// Bulk approval, refusal and persistent undo of supplier code matches, run through the real HTTP server and SQLite store.
import { afterEach, describe, expect, it } from 'vitest'
import type { Row, Supply, SupplyLine, Table } from '../workspace/src/base/model.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { pairId, standsAt } from '../workspace/src/supply/pairs.ts'
import { chunkItems, runChunkedMatch } from '../workspace/src/supply/bulk.ts'
import { AT, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

const base = { by: 'ann', at: 1, views: [], icon: 'Table2' }
const GOODS = {
  ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1,
  fields: [
    { id: 'name', name: 'Name', type: 'text' },
    { id: 'here', name: 'In stock', type: 'number' },
    { id: 'price', name: 'Price', type: 'money', currency: 'EUR' },
    { id: 'cost', name: 'Cost', type: 'money', currency: 'EUR' },
    { id: 'code', name: 'Code', type: 'text' },
    { id: 'brand', name: 'Brand', type: 'text' },
    { id: 'model', name: 'Model', type: 'text' },
    { id: 'colour', name: 'Colour', type: 'text' },
    { id: 'from', name: 'From', type: 'link', to: 'sellers' },
  ],
  stock: { field: 'here', from: 'from', cost: 'cost', moves: [] },
  sell: { price: 'price', code: 'code', brand: 'brand' },
} as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'ann', at: 1, made: 1 })

const ean = (n: number) => {
  const b = `893000${String(100000 + n)}`
  let s = 0
  ;[...b].reverse().forEach((c, i) => { s += Number(c) * (i % 2 ? 1 : 3) })
  return b + ((10 - (s % 10)) % 10)
}

async function setup() {
  const os = await open(undefined, { who: (req) => req.headers.get('user') })
  os.box.put('table', GOODS)
  os.box.put('table', SELLERS)
  const items: Row[] = [
    row('p1', 'goods', { name: 'Kova Kettle K-100', brand: 'Kova', model: 'K-100', code: ean(1), cost: 40, here: 2 }),
    row('p2', 'goods', { name: 'Kova Pan P-24 24 cm', brand: 'Kova', model: 'P-24', code: ean(2), cost: 50, here: 1 }),
    row('p3', 'goods', { name: 'Orrin Glass Jug 1.5L', brand: 'Orrin', model: 'J-15', code: ean(3), cost: 20, here: 0 }),
    row('p4', 'goods', { name: 'Nonstick Skillet Zeta 28cm', brand: 'Orrin', code: 'ZETA28', cost: 30, here: 1 }),
    row('sA', 'sellers', { name: 'Supplier North' }),
    row('sB', 'sellers', { name: 'Supplier South' }),
  ]
  for (const r of items) os.box.put('row', r)

  const linesA: SupplyLine[] = [
    { code: 'A1', name: 'Kova Kettle K-100', brand: 'Kova', bars: ean(1), left: 6, price: 3900 },
    { code: 'A2', name: 'Kova Pan P-24', brand: 'Kova', model: 'P-24', left: 3, price: 4800 },
    { code: 'A3', name: 'Unrelated lamp L-9', brand: 'Kova', left: 2, price: 4100 },
    { code: 'A4', name: 'Nonstick Skillet Zeta 28cm', left: 4, price: 2900 },
    { code: 'A5', name: 'Vela Glass Jug 1.5L', brand: 'Vela', bars: ean(3), left: 5, price: 1800 },
  ]
  const linesB: SupplyLine[] = [
    { code: 'B1', name: 'Orrin Glass Jug 1.5L', brand: 'Orrin', bars: ean(3), left: 9, price: 1900 },
    { code: 'B2', name: 'Kova Pan P-24', brand: 'Kova', model: 'P-24', left: 4, price: 4700 },
    { code: 'B3', name: 'Kova Kettle K-100 copy 1', brand: 'Kova', bars: ean(1), left: 2, price: 3950 },
    { code: 'B4', name: 'Kova Kettle K-100 copy 2', brand: 'Kova', bars: ean(1), left: 2, price: 3990 },
  ]
  const listA: Supply = { id: 'supA', name: 'North sheet', seller: 'sA', way: 'file', currency: 'EUR', lines: linesA, read: Date.now(), reads: [], changes: [], by: 'ann', at: 1 }
  const listB: Supply = { id: 'supB', name: 'South sheet', seller: 'sB', way: 'file', currency: 'EUR', lines: linesB, read: Date.now(), reads: [], changes: [], by: 'ann', at: 1 }
  os.box.put('supply', listA)
  os.box.put('supply', listB)

  // Add a read-only viewer role with no write permission on goods, and a cost-blind matcher role.
  const viewer = { ...draftOf(os.box, 'sales', false), id: 'viewer', order: 1, by: 'ann', at: 1, tables: { goods: { sees: 'all' as const }, sellers: { sees: 'all' as const } } }
  const matcher = { ...draftOf(os.box, 'warehouse', false), id: 'matcher', order: 2, by: 'ann', at: 1, tables: { goods: { sees: 'all' as const, change: true }, sellers: { sees: 'all' as const } } }
  os.box.put('role', viewer)
  os.box.put('role', matcher)
  os.box.patch('person', 'bob', { roles: ['matcher'] })
  os.box.put('person', { ...os.box.one('person', 'bob')!, id: 'cam', name: 'Cam', access: 'member', roles: ['viewer'] })
  await os.box.settled()

  const post = (who: string, body: object) => os.fetch(new Request(AT + '/api/modules/supply/matches', {
    method: 'POST',
    headers: { user: who, origin: AT, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }))
  return { os, post }
}

describe('bulk supplier match approval, refusal, and undo through the real server', () => {
  it('approves chosen matches in one audited batch, blocks unconfirmed name guesses and conflicts, and undoes the whole batch without deleting history', async () => {
    const { os, post } = await setup()
    // Attempt to approve: A1->p1 (exact), A2->p2 (exact), A3->p1 (same product conflict), A4->p4 (name guess without confirmName), A5->p3 (brand mismatch)
    const res = await post('ann', {
      action: 'approve',
      items: [
        { seller: 'sA', code: 'A1', row: 'p1', how: 'barcode', score: 100 },
        { seller: 'sA', code: 'A2', row: 'p2', how: 'model', score: 95 },
        { seller: 'sA', code: 'A3', row: 'p1', how: 'barcode', score: 100 },
        { seller: 'sA', code: 'A4', row: 'p4', how: 'name', score: 80 },
        { seller: 'sA', code: 'A5', row: 'p3', how: 'barcode', score: 90 },
      ],
    })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.approved).toBe(2)
    expect(data.batch).toBeTruthy()
    expect(data.items.map((i: { code: string; ok: boolean; why?: string }) => [i.code, i.ok, i.why])).toEqual([
      ['A1', true, undefined],
      ['A2', true, undefined],
      ['A3', false, 'conflict'],
      ['A4', false, 'name_unconfirmed'],
      ['A5', false, 'brand_mismatch'],
    ])
    expect(standsAt(os.box.one('pair', pairId('sA', 'A1'))).held).toMatchObject({ row: 'p1', batch: data.batch })
    expect(standsAt(os.box.one('pair', pairId('sA', 'A2'))).held).toMatchObject({ row: 'p2', batch: data.batch })

    // Running the same approve again is idempotent (already_matched, zero duplicate steps)
    const again = await (await post('ann', { action: 'approve', items: [{ seller: 'sA', code: 'A1', row: 'p1', how: 'barcode' }] })).json()
    expect(again.approved).toBe(0)
    expect(again.items[0]).toMatchObject({ ok: false, why: 'already_matched' })
    expect(os.box.one('pair', pairId('sA', 'A1'))!.steps).toHaveLength(1)

    // With confirmName: true, the name guess is approved
    const named = await (await post('ann', { action: 'approve', confirmName: true, items: [{ seller: 'sA', code: 'A4', row: 'p4', how: 'name' }] })).json()
    expect(named.approved).toBe(1)
    expect(standsAt(os.box.one('pair', pairId('sA', 'A4'))).held?.row).toBe('p4')

    // Undo the whole first batch (even by another authorized user bob!)
    const undone = await (await post('bob', { action: 'undo', batch: data.batch, note: 'wrong sheet' })).json()
    expect(undone.undone).toBe(2)
    expect(standsAt(os.box.one('pair', pairId('sA', 'A1'))).held).toBeUndefined()
    expect(standsAt(os.box.one('pair', pairId('sA', 'A2'))).held).toBeUndefined()
    // History is preserved (held + off with undoes pointer, never deleted)
    const stepsA1 = os.box.one('pair', pairId('sA', 'A1'))!.steps
    expect(stepsA1.map((s) => s.to)).toEqual(['held', 'off'])
    expect(stepsA1[1]).toMatchObject({ by: 'bob', undoes: stepsA1[0]!.id, note: 'wrong sheet' })
    // A4 was in a different batch, so it remains active
    expect(standsAt(os.box.one('pair', pairId('sA', 'A4'))).held?.row).toBe('p4')
    // Second undo of the same batch is idempotent (0 undone, reported not_active)
    const undoneAgain = await (await post('bob', { action: 'undo', batch: data.batch })).json()
    expect(undoneAgain.undone).toBe(0)
    expect(undoneAgain.items.every((i: { ok: boolean; why?: string }) => !i.ok && i.why === 'not_active')).toBe(true)
  })

  it('re-weighs exact matches for approve_exact, holds ambiguous duplicate targets and brand mismatches, and is idempotent', async () => {
    const { os, post } = await setup()
    // Dry run writes nothing
    const dry = await (await post('ann', { action: 'approve_exact', dryRun: true })).json()
    // sA: A1 -> p1 (exact!), A2 -> p2 (exact!); A4 -> name guess; A5 -> brand differs
    // sB: B1 -> p3 (exact!), B2 -> p2 (exact!); B3 & B4 both have ean(1) for p1 -> rivals (held!)
    expect(dry.dryRun).toBe(true)
    expect(dry.count).toBe(4)
    expect(dry.kept.duplicate_target).toBe(1)
    expect(os.box.all('pair')).toHaveLength(0)

    // Real run approves the 4 exact matches in one batch
    const run = await (await post('ann', { action: 'approve_exact' })).json()
    expect(run.approved).toBe(4)
    expect(run.items.map((i: { code: string }) => i.code).sort()).toEqual(['A1', 'A2', 'B1', 'B2'])
    // Second run approves 0
    const run2 = await (await post('ann', { action: 'approve_exact' })).json()
    expect(run2.approved).toBe(0)
  })

  it('bulk refuses with a required reason and enforces permissions and recent-match privacy', async () => {
    const { os, post } = await setup()
    // Empty reason refused with 422
    expect((await post('ann', { action: 'refuse', items: [{ seller: 'sA', code: 'A5', row: 'p3' }], note: '   ' })).status).toBe(422)
    // Invalid chip refused with 422
    expect((await post('ann', { action: 'refuse', items: [{ seller: 'sA', code: 'A5', row: 'p3' }], why: ['bogus'] })).status).toBe(422)
    // Valid bulk refuse writes refused steps with chips and note
    const refused = await (await post('ann', { action: 'refuse', items: [{ seller: 'sA', code: 'A5', row: 'p3' }], why: ['brand'], note: 'Wrong brand' })).json()
    expect(refused.refused).toBe(1)
    expect(os.box.one('pair', pairId('sA', 'A5'))!.steps[0]).toMatchObject({ to: 'refused', why: ['brand'], note: 'Wrong brand' })

    // Permissions: viewer (cam) gets 403, guest (gus) and agent (scout) get 404 from server policy
    expect((await post('cam', { action: 'approve_exact' })).status).toBe(403)
    expect((await post('gus', { action: 'approve_exact' })).status).toBe(404)
    expect((await post('scout', { action: 'approve_exact' })).status).toBe(404)

    // Recent matches: bob (cost-blind matcher) approves B1, ann approves B2
    await post('bob', { action: 'approve', items: [{ seller: 'sB', code: 'B1', row: 'p3', how: 'barcode' }] })
    await post('ann', { action: 'approve', items: [{ seller: 'sB', code: 'B2', row: 'p2', how: 'model' }] })
    // bob sees only his own recent matches, never ann's, and is refused scope:'all'
    expect((await post('bob', { action: 'recent', scope: 'all' })).status).toBe(403)
    const bobRecent = await (await post('bob', { action: 'recent' })).json()
    expect(bobRecent.items.map((i: { code: string }) => i.code)).toEqual(['B1'])
    expect(JSON.stringify(bobRecent)).not.toContain('1900') // no supplier buying price leaked
    // ann (owner) sees everybody's recent matches with scope:'all', newest first
    const allRecent = await (await post('ann', { action: 'recent', scope: 'all' })).json()
    expect(allRecent.items.map((i: { code: string }) => i.code).sort()).toEqual(['B1', 'B2'])
    // Undoing by items leaves it out of recent matches
    const undoOne = await (await post('bob', { action: 'undo', items: [{ seller: 'sB', code: 'B1' }] })).json()
    expect(undoOne.undone).toBe(1)
    const afterUndo = await (await post('bob', { action: 'recent' })).json()
    expect(afterUndo.items).toEqual([])
  })

  it('chunks selections over 500 into one shared batch and undoes all of them in one click', async () => {
    const { os, post } = await setup()
    const total = 650
    const manyRows: Row[] = []
    const manyLines: SupplyLine[] = []
    const items: { seller: string; code: string; row: string; how: 'barcode' }[] = []
    for (let i = 1; i <= total; i += 1) {
      const id = `bulk-r-${i}`
      const code = `B-${i}`
      const bar = ean(1000 + i)
      manyRows.push(row(id, 'goods', { name: `Bulk Lamp ${i}`, brand: 'Kova', code: bar, cost: 10, here: 1 }))
      manyLines.push({ code, name: `Bulk Lamp ${i}`, brand: 'Kova', bars: bar, left: 2, price: 900 })
      items.push({ seller: 'sA', code, row: id, how: 'barcode' })
    }
    os.box.together(() => {
      for (const r of manyRows) os.box.put('row', r)
      os.box.put('supply', { id: 'supBulk', name: 'Bulk sheet', seller: 'sA', way: 'file', currency: 'EUR', lines: manyLines, read: Date.now(), reads: [], changes: [], by: 'ann', at: 1 })
    })
    await os.box.settled()

    // Unchunked 650 is still rejected by the server cap
    expect((await post('ann', { action: 'approve', items })).status).toBe(400)

    // Chunked into <= 500 sharing one batch id produces one combined result
    const batch = 'bulk-over-500-demo'
    const sentSizes: number[] = []
    const ran = await runChunkedMatch(items, 'approved', async (chunk, sharedBatch) => {
      sentSizes.push(chunk.length)
      const res = await post('ann', { action: 'approve', items: chunk, batch: sharedBatch })
      return res.ok ? await res.json() : undefined
    }, batch)
    expect(sentSizes).toEqual([500, 150])
    expect(ran.failedChunks).toBe(0)
    expect(ran.result?.batch).toBe(batch)
    expect(ran.result?.approved).toBe(total)
    expect(chunkItems(items).map((c) => c.length)).toEqual([500, 150])

    // Every single approved pair carries the shared batch id and can be undone together
    const undone = await (await post('ann', { action: 'undo', batch })).json()
    expect(undone.undone).toBe(total)
    expect(os.box.all('pair').every((p) => !standsAt(p).held)).toBe(true)

    // Partial chunk failure keeps the count from succeeded chunks and flags failedChunks
    const partial = await runChunkedMatch(items.slice(0, 600), 'refused', async (chunk, sharedBatch) => {
      if (chunk.length === 100) return undefined
      return { batch: sharedBatch, refused: chunk.length, items: [] }
    }, 'partial-batch-1')
    expect(partial.failedChunks).toBe(1)
    expect(partial.result?.refused).toBe(500)
    expect(partial.result?.batch).toBe('partial-batch-1')
  })
})
