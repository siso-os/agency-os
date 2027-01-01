import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '../workspace/src/server/server.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Change, Row, Table } from '../workspace/src/base/model.ts'
import { book, checkRow, generatedFloor, guard, impact, wrongPrice } from '../workspace/src/prices/guard.ts'
import { discounted, nearest } from '../workspace/src/prices/round.ts'

const table: Table = { id: 't', name: 'Shelf', one: 'Item', by: 'me', at: 0, order: 0, icon: '', views: [],
  fields: ['price', 'web', 'cost'].map(id => ({ id, type: 'money', name: id })),
  stock: { field: 'qty', cost: 'cost', moves: [] }, sell: { price: 'price', channels: [{ id: 'web', field: 'web', name: 'Web', less: 10 }] } }
const row: Row = { id: 'one', table: 't', by: 'me', at: 0, made: 0, order: 0, values: { price: 100, cost: 60 }, priceRule: { floor: 8000 } }
const box = new Box(memorySource(), { ...bare(), table: [table], row: [row] })
const edit = (price: number, more: Partial<Row> = {}, was = row): Change => ({ id: 'edit', of: 'row', item: row.id, by: 'me', at: 0, was, now: { ...was, values: { ...was.values, price }, ...more } })

describe('normal prices and margin', () => {
  it('ignores a deal in the book but checks newly scheduled deals', () => {
    const deal = { id: 'one', field: 'price', cents: 5000, from: 0, until: Date.now() + 10000, at: 0, by: 'me', why: 'sale' }
    const sale = { ...row, deals: [deal] }
    expect(book(table, sale, 'USD')[0]?.cents).toBe(10000)
    expect(wrongPrice(box, [edit(105, {}, sale)])).toBeUndefined()
    expect(wrongPrice(box, [edit(100, { deals: [deal] })])).toBe('floor')
  })
  it('keeps the floor ahead of the large change and never takes a batch label as permission', () => {
    const soft = { floor: 80, soft: true }
    expect(guard(100, 69, 50, soft)).toBe('reason')
    expect(guard(100, 69, 50, soft, { reason: ' ' })).toBe('reason')
    expect(guard(100, 69, 50, soft, { reason: 'damaged' })).toBe('large')
    expect(guard(100, 69, 50, soft, { reason: 'upload', large: true }, true)).toBe('floor')
    expect(guard(100, 75, 50, { floor: 80 }, { reason: 'upload' })).toBe('floor')
    expect(guard(100, 69, 70, soft, { reason: 'damaged', large: true })).toBe('cost')
  })
  it('requires a fresh confirmation above the threshold, including indirect channels', () => {
    const priceSign = { id: 'ok', field: 'price', large: true }
    expect(wrongPrice(box, [edit(135)])).toBe('large')
    expect(wrongPrice(box, [edit(135, { priceSign })])).toBeUndefined()
    expect(wrongPrice(box, [edit(135, { priceSign }, { ...row, priceSign })])).toBe('large')
    expect(guard(100, 130, undefined)).toBeUndefined()
    expect(guard(100, 111, undefined, { floor: 0, limit: 10 })).toBe('large')
    expect(guard(0, 135, undefined)).toBeUndefined()
    expect(wrongPrice(box, [edit(85)])).toBe('floor')
    expect(checkRow(table, { ...row, values: { price: 82, web: 100 } }, { ...row, values: { price: 82 } }, 'USD', 6000)).toBe('floor')
  })
  it('reads the real cost even if no cost was sent and refuses invalid values and staff floor edits', () => {
    expect(wrongPrice(box, [edit(55, {}, { ...row, priceRule: undefined })])).toBe('cost')
    for (const bad of [-1, 10.111, Infinity]) expect(wrongPrice(box, [edit(bad)])).toBe('invalid')
    expect(wrongPrice(box, [{ ...edit(100, { priceRule: undefined }), by: 'staff' }])).toBe('owner')
    expect(wrongPrice(box, [edit(100, { priceRule: { floor: -1 } })])).toBe('invalid')
  })
  it('lets an owner under the cost with a written reason, one price at a time, and nobody else', () => {
    const plain = { ...row, priceRule: undefined }, sign = (reason?: string) => ({ priceSign: { id: 'why', field: 'price', large: true, ...(reason === undefined ? {} : { reason }) } }), under = (reason?: string) => edit(55, sign(reason), plain)
    expect([under(), under(' '), under('Hàng trưng bày')].map((one) => wrongPrice(box, [one], true))).toEqual(['reason', 'reason', undefined])
    expect(wrongPrice(box, [{ ...under('Hàng trưng bày'), by: 'staff' }], true)).toBe('cost')
    expect(wrongPrice(box, [under('Hàng trưng bày'), { ...under('Hàng trưng bày'), id: 'two' }], true)).toBe('cost')
    expect(wrongPrice(box, [edit(55, { ...sign('Hàng trưng bày'), priceRule: row.priceRule })], true)).toBe('floor')
    const deal = { id: 'd', field: 'price', cents: 5000, from: 0, until: Date.now() + 10000, at: 0, by: 'me', why: 'sale' }
    expect(wrongPrice(box, [edit(100, { deals: [deal], ...sign('Hàng trưng bày') }, plain)], true)).toBe('cost')
    // Their own sign-in, but not their own hand: an app, an import, a job.
    expect(wrongPrice(box, [under('Hàng trưng bày')])).toBe('cost')
  })
  it('only computes margins when cost is visible', () => {
    expect(impact(100, 120, 60)).toEqual({ delta: 20, before: 40, after: 50 })
    expect(impact(100, 120)).toEqual({ delta: 20 })
    expect(impact(100, 0, 60).after).toBeUndefined()
  })
  it('generates static floors once, never overwrites by default, rounds halves to even', () => {
    expect(generatedFloor(60, { floor: 85 }, 1.5, 1)).toBeUndefined()
    expect(generatedFloor(60, { floor: 85 }, 1.5, 1, true)).toEqual({ floor: 90 })
    expect(generatedFloor(undefined, undefined, 1.5, 1)).toBeUndefined()
    for (const factor of [1, 11, NaN]) expect(generatedFloor(60, undefined, factor, 1)).toBeUndefined()
    expect([2500n, 3500n].map(n => nearest(n, 1n, 1000))).toEqual([2000, 4000])
    expect(discounted(12500, 0, true)).toBe(12000)
    expect(discounted(13500, 0, true)).toBe(14000)
  })
})

it('checks a posted lot down to its last minor unit before falling back to the sheet', () => {
  const stock = { ...table, fields: [...table.fields, { id: 'qty', type: 'number' as const, name: 'Quantity' }] }
  const tracked = { ...row, lots: { at: 0, on: '2026-01-01', by: 'first' as const } }
  const goods = new Box(memorySource(), { ...bare(), table: [stock], row: [tracked],
    batch: [{ id: 'lot', row: 'one', by: 'me', came: '2026-01-01', at: 1, cents: 9000, code: 'A', total: 27001 }],
    trip: [{ id: 'in', row: 'one', batch: 'lot', do: 'in', at: 1, by: 'me', on: '2026-01-01', n: 3 }] })
  expect(wrongPrice(goods, [edit(100, {}, { ...tracked, values: { ...tracked.values, price: 99 } })])).toBe('cost')
  expect(wrongPrice(goods, [edit(101, {}, tracked)])).toBeUndefined()
})

it('refuses the whole step at the server and retries the same change once', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'price-test-'))
  const os = await serve({ keep: sqliteKeep(folder), first: () => ({ ...bare(), table: [table], row: [row] }) })
  try {
    const origin = 'http://team.test'
    let cookie = ''
    const request = (path: string, body?: unknown) => os.fetch(new Request(origin + '/api/' + path, {
      method: body ? 'POST' : 'GET', headers: { origin, cookie }, body: body ? JSON.stringify(body) : undefined,
    }), '10.0.0.1')
    const door = await request('door', { link: (await os.link('me')).split('/').at(-1) })
    expect(door.status).toBe(200)
    cookie = door.headers.get('set-cookie')!.split(';')[0]!
    expect((await request('changes', { changes: [edit(75)] })).status).toBe(400)
    const put = () => request('changes', { changes: [edit(105)] })
    expect((await put()).status).toBe(200)
    const first = await (await request('all')).json()
    expect(first.held.row[0].values.price).toBe(105)
    expect((await put()).status).toBe(200)
    expect((await (await request('all')).json()).at).toBe(first.at)
  } finally {
    await os.close()
    rmSync(folder, { recursive: true, force: true })
  }
})
