// Warehouse shelf places (zone, aisle, bin): create/manage bins, assign products & batches, look up locations while
// picking or receiving, and enforce permissions — tested through the real HTTP server.
import { afterEach, describe, expect, it } from 'vitest'
import type { Row, Table } from '../workspace/src/base/model.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { binLabelFor, findBinByCode } from '../workspace/src/stock/bins.ts'
import { byBatch, takeIn } from '../workspace/src/stock/goods.ts'
import { writes } from '../workspace/src/stock/server.ts'
import { AT, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

const base = { by: 'ann', at: 1, views: [], icon: 'Table2' }
const GOODS = {
  ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1,
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }],
  stock: { field: 'here', moves: [] }, sell: { price: 'price' },
} as unknown as Table
const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'ann', at: 1, made: 1 })

async function setup() {
  const os = await open(undefined, { who: (req) => req.headers.get('user') })
  os.box.put('table', GOODS)
  os.box.put('row', row('mug', 'goods', { name: 'Ceramic Mug' }))
  os.box.put('row', row('pan', 'goods', { name: 'Steel Pan' }))
  byBatch(os.box, 'mug')
  const taken = takeIn(os.box, 'mug', { n: 10, code: 'LOT-1', came: '2026-11-10', cents: 400 })
  expect(taken.ok).toBe(true)
  const batchId = taken.ok ? taken.parts[0]!.batch!.id : ''

  // Warehouse staff (bob) can write stock tables; read-only sales (cam) can only lookup/read bins.
  const wh = { ...draftOf(os.box, 'warehouse', false), id: 'wh', order: 1, by: 'ann', at: 1, tables: { goods: { sees: 'all' as const, change: true } } }
  const ro = { ...draftOf(os.box, 'sales', false), id: 'ro', order: 2, by: 'ann', at: 1, tables: { goods: { sees: 'all' as const } } }
  os.box.put('role', wh)
  os.box.put('role', ro)
  os.box.patch('person', 'bob', { roles: ['wh'] })
  os.box.put('person', { ...os.box.one('person', 'bob')!, id: 'cam', name: 'Cam', access: 'member', roles: ['ro'] })
  await os.box.settled()

  const post = (who: string, body: object) => os.fetch(new Request(AT + '/api/modules/stock/bins', {
    method: 'POST',
    headers: { user: who, origin: AT, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }))
  return { os, post, batchId }
}

describe('warehouse shelf places (zone, aisle, bin) through the real server', () => {
  it('creates unique zone-aisle-bin places, assigns products & batches, resolves scans while picking/receiving, and guards deactivation', async () => {
    const { os, post, batchId } = await setup()
    // Permissions: server-only writes; guest/agent 404; read-only cam 403 on write, 200 on list/lookup
    expect(writes.shelfBin!({} as never)).toBe('server')
    expect((await post('gus', { action: 'list' })).status).toBe(404)
    expect((await post('scout', { action: 'list' })).status).toBe(404)
    expect((await post('cam', { action: 'create', zone: 'A', aisle: '01', bin: 'B1' })).status).toBe(403)
    expect((await post('cam', { action: 'list' })).status).toBe(200)

    // Warehouse staff (bob) creates A-01-B1 and A-02-C3 in main store, and same A-01-B1 in store-2
    const b1Res = await post('bob', { action: 'create', zone: 'a', aisle: '01', bin: 'b1', name: 'Top rack' })
    const b1 = await b1Res.json()
    expect([b1Res.status, b1]).toEqual([200, expect.objectContaining({ bin: expect.objectContaining({ code: 'A-01-B1', zone: 'A', aisle: '01', slot: 'B1', scanCode: 'LOC-A-01-B1', name: 'Top rack' }) })])
    // Duplicate in same store refused (409); same code in another warehouse store allowed (200)
    expect((await post('bob', { action: 'create', zone: 'A', aisle: '01', bin: 'B1' })).status).toBe(409)
    expect((await post('bob', { action: 'create', store: 'wh2', zone: 'A', aisle: '01', bin: 'B1' })).status).toBe(200)
    const b2 = await (await post('bob', { action: 'create', zone: 'A', aisle: '02', bin: 'C3', name: 'Overflow pallet' })).json()

    // Assign mug's home bin to A-01-B1, and assign mug's LOT-1 batch to overflow bin A-02-C3
    expect((await post('bob', { action: 'assign', binId: b1.bin.id, row: 'mug' })).status).toBe(200)
    expect((await post('bob', { action: 'assign', binId: b2.bin.id, batch: batchId })).status).toBe(200)

    // Lookup while picking/receiving: by product returns home bin + batch bin + combined label!
    const byRow = await (await post('cam', { action: 'lookup', row: 'mug' })).json()
    expect(byRow).toMatchObject({ found: true, kind: 'row', label: 'A-01-B1 · A-02-C3', home: { code: 'A-01-B1' } })
    expect(byRow.batchBins).toHaveLength(1)
    expect(byRow.batchBins[0]).toMatchObject({ batch: batchId, bin: { code: 'A-02-C3' } })
    // Pure helper used on scan screen returns exact same label & resolves LOC-/VT- barcodes
    expect(binLabelFor(os.box, 'mug')).toBe('A-01-B1 · A-02-C3')
    expect(findBinByCode(os.box, 'loc-a-01-b1')?.id).toBe(b1.bin.id)
    expect(findBinByCode(os.box, 'VT-A-02-C3')?.id).toBe(b2.bin.id)

    // Lookup by scanned bin barcode returns bin + its products/batches
    const byScan = await (await post('cam', { action: 'lookup', code: 'LOC-A-01-B1' })).json()
    expect(byScan).toMatchObject({ found: true, kind: 'bin', bin: { code: 'A-01-B1' }, rows: [{ id: 'mug', name: 'Ceramic Mug' }] })
    const byBatch = await (await post('cam', { action: 'lookup', batch: batchId })).json()
    expect(byBatch).toMatchObject({ found: true, kind: 'batch', bin: { code: 'A-02-C3' }, homeBin: { code: 'A-01-B1' } })

    // Cannot deactivate an occupied bin (409); after clearing assignment (undo), deactivation succeeds and assigning to inactive bin is refused (409)
    expect((await post('bob', { action: 'update', binId: b1.bin.id, off: true })).status).toBe(409)
    expect((await post('bob', { action: 'assign', binId: null, row: 'mug' })).status).toBe(200)
    expect((await post('bob', { action: 'update', binId: b1.bin.id, off: true })).status).toBe(200)
    expect((await post('bob', { action: 'assign', binId: b1.bin.id, row: 'pan' })).status).toBe(409)
    // Reactivate -> assignable again
    expect((await post('bob', { action: 'update', binId: b1.bin.id, off: false })).status).toBe(200)
    expect((await post('bob', { action: 'assign', binId: b1.bin.id, row: 'pan' })).status).toBe(200)
  })
})
