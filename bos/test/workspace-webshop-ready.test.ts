// origin: siso build. What a product needs before it stands in the shop on the web: the house says, a slip in the price stops it, and what somebody took off stays off.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Row, type Table } from '../workspace/src/base/model.ts'
import { bySale, outOf, shelfOf, showThere } from '../workspace/src/goods/left.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { asksOf, haltsOf, isUnder, putReady, setNeeds } from '../workspace/src/goods/ready.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { shopHeld } from './shop-goods.ts'

const COST = { id: 'cost', name: 'Cost', type: 'money' as const }
const held = () => { const all = shopHeld(), table = all.table![0]!; return { ...all, table: [{ ...table, fields: [...table.fields, COST], stock: { ...table.stock!, cost: 'cost' } }] } }
const boxOf = () => new Box(memorySource(), held()), tableOf = (box: Pick<Box, 'all'>): Table => box.all('table')[0]!, put = (box: Box, id: string, values: Row['values']) => box.patch('row', id, { values: { ...box.one('row', id)!.values, ...values } }), HOUSE = { currency: 'GBP' }
const halts = (box: Box, id: string) => haltsOf(tableOf(box), box.one('row', id)!, HOUSE), there = (box: Box, id: string) => goodsIn(box).of.has(id)

describe('what a product needs', () => {
  it('asks for a picture where the house said nothing, and for what it ticked where it did', () => {
    const box = boxOf(), table = tableOf(box); expect(asksOf(table)).toContain('words'); expect(asksOf(table).some((one) => one.startsWith('field:'))).toBe(true); expect(asksOf(table)).not.toContain('field:cost')
    put(box, 'mug', { [table.sell!.picture!]: undefined }); expect(halts(box, 'mug')).toEqual(['picture']); const size = asksOf(table).find((one) => one.startsWith('field:'))!
    put(box, 'mug', { [table.sell!.picture!]: 'kept:a', [size.slice(6)]: ' ' }); expect(halts(box, 'mug')).toEqual([]); setNeeds(box, table.id, { needs: [size, 'field:cost' as never], self: false })
    expect(tableOf(box).sell!.needs).toEqual([size]); expect(halts(box, 'mug')).toEqual([size]); expect(there(box, 'mug')).toBe(false)
  })
  it('stops a price under what it cost, and lets a deal below it stand', () => {
    const box = boxOf(); expect(there(box, 'mug')).toBe(true); put(box, 'mug', { cost: 9.01 }); expect(isUnder(tableOf(box), box.one('row', 'mug')!, HOUSE)).toBe(true); expect(halts(box, 'mug')).toContain('under'); expect(there(box, 'mug')).toBe(false)
    put(box, 'mug', { cost: 9 }); expect(there(box, 'mug')).toBe(true); const now = Date.now()
    box.patch('row', 'mug', { deals: [{ id: 'd', field: tableOf(box).sell!.price, cents: 500, from: now - 1000, until: now + 1e8, why: 'The last ones', by: 'me', at: now }] }); expect(halts(box, 'mug')).not.toContain('under'); expect(there(box, 'mug')).toBe(true)
  })
  it('says nothing where nobody knows the cost, or it is in another money', () => { const box = boxOf(), table = tableOf(box); expect(isUnder(table, box.one('row', 'mug')!, HOUSE)).toBe(false); put(box, 'mug', { cost: 900 }); expect(isUnder({ ...table, fields: table.fields.map((one) => (one.id === 'cost' ? { ...one, currency: 'VND' } : one)) }, box.one('row', 'mug')!, HOUSE)).toBe(false) })
  it('lists what is missing by what would sell: who waits first, then what it brings', () => {
    const box = boxOf(), all = thingsOf(box), [a, b, c] = all as [typeof all[0], typeof all[0], typeof all[0]], sells = (one: typeof a, pace: number) => ({ ...one, price: 1000, item: { ...one!.item!, pace } }) as never
    expect([sells(a, 1), sells(b, 3), sells(c, 0)].sort(bySale(new Map([[c!.id, 2]]))).map((one: { id: string }) => one.id)).toEqual([c!.id, b!.id, a!.id]); expect(shelfOf(all).on.length + shelfOf(all).off).toBe(all.length)
  })
})
describe('going there by itself', () => {
  const tick = (box: Box) => tableOf(box).sell!.online!
  it('puts there what is ready, the first time, and never what somebody took off', () => {
    const box = boxOf(), on = tick(box), pic = tableOf(box).sell!.picture!; for (const id of ['mug', 'jug']) put(box, id, { [on]: undefined, [pic]: 'kept:a' }); put(box, 'pan', { [on]: undefined, [pic]: undefined })
    expect(putReady(box)).toBe(0); setNeeds(box, tableOf(box).id, { needs: ['picture'], self: true })
    // What was ready and off that day was kept out by somebody: it waits for a hand. What becomes ready later goes by itself.
    expect(putReady(box)).toBe(0); put(box, 'pan', { [pic]: 'kept:b' }); expect(putReady(box)).toBe(1); expect(box.one('row', 'pan')!.values[on]).toBe(true)
    const pan = thingsOf(box).find((one) => one.id === 'pan')!; expect(showThere(box, [pan], false)).toBe(1); expect(putReady(box)).toBe(0); expect(there(box, 'pan')).toBe(false); expect(outOf(thingsOf(box).find((one) => one.id === 'pan')!)).toEqual(['off'])
  })
})
describe('at the server', () => {
  let folder: string, os: Served
  beforeEach(async () => { folder = mkdtempSync(join(tmpdir(), 'os-ready-')); os = await serve({ keep: sqliteKeep(folder), first: held }) }); afterEach(async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) })
  const write = (id: string, values: Row['values']) => { const was = os.box.one('row', id)!; return os.write('me', [{ id: newId(), of: 'row', item: id, was: { values: Object.fromEntries(Object.keys(values).map((key) => [key, was.values[key]])) } as never, now: { values } as never, by: 'me', at: Date.now() }]) }
  it('takes no tick for what is not ready, whoever sends it', async () => {
    const on = os.box.all('table')[0]!.sell!.online!; await write('mug', { [on]: false }); await write('mug', { cost: 20 }); await expect(write('mug', { [on]: true })).rejects.toThrow(/not ready|chưa đủ/i)
    await write('mug', { cost: 2 }); await write('mug', { [on]: true }); expect(os.box.one('row', 'mug')!.values[on]).toBe(true)
  })
  it('remembers that a thing stood there, however it was taken off', async () => { const on = os.box.all('table')[0]!.sell!.online!; await write('mug', { [on]: false }); expect(os.box.one('row', 'mug')!.stood).toBe(true) })
})
