// Making: recipes (set & made), 5-deep nesting, cycles, production runs, exact-cent batches, labour, take-back,
// concurrency, below-zero guard, margins & underwater, role cost walls, 2k perf, sizes & colours matrix + bulk edit, and agents.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { HOUSE, bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { KINDS, Taken, type Change, type Held, type Person, type Role, type Row, type Table } from '../workspace/src/base/model.ts'
import { renumber } from '../workspace/src/base/renumber.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { figures } from '../workspace/src/hands/goods.ts'
import { thingsOf, thingOf } from '../workspace/src/goods/list.ts'
import { leafCostOf, marginOf, underwater, unitCostOf } from '../workspace/src/making/cost.ts'
import { applyMatrix, codeFamily, comboKey, familyRows, patchFamilyRows, planMatrix, repriceFamily, toggleFamilyOnline } from '../workspace/src/making/family.ts'
import type { Make } from '../workspace/src/making/kinds.ts'
import { flattenSet, needQty, setFree, setMake, validateMake } from '../workspace/src/making/recipe.ts'
import { finishMake, orderMissing, planMissing, shortagesFor, startMake, takeBackMake, writeMake } from '../workspace/src/making/runs.ts'
import { bring, comeBack } from '../workspace/src/order-rules/acts.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { asSeen, judge, sees } from '../workspace/src/server/sight.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { byBatch, goOut, keepFor, stopBatch, takeIn } from '../workspace/src/stock/goods.ts'
import { canTick, workOf } from '../workspace/src/mine/work.ts'
import { isOn } from '../workspace/src/own/block.ts'
import { onShelf } from '../workspace/src/stock/shelf.ts'
import { levelOf, lotsOf } from '../workspace/src/stock/stock.ts'
import { shelfWord } from '../workspace/src/stock/word.ts'
import { openDrawer, sell } from '../workspace/src/till/acts.ts'
import { goodOf, lineFor } from '../workspace/src/till/goods.ts'

const person = (id: string, access: Person['access'] = 'member', more: Partial<Person> = {}): Person => ({
  id, name: id, role: '', team: '', email: `${id}@example.com`, access, ...more,
})

const GOODS_TABLE: Table = {
  id: 'goods',
  name: 'Products',
  one: 'Product',
  icon: 'Package',
  order: 1,
  by: 'ann',
  at: 1,
  views: [],
  fields: [
    { id: 'name', name: 'Name', type: 'text' },
    { id: 'price', name: 'Price', type: 'money', currency: 'EUR' },
    { id: 'cost', name: 'Cost', type: 'money', currency: 'EUR' },
    { id: 'stock', name: 'In stock', type: 'number' },
    { id: 'low', name: 'Order at', type: 'number' },
    { id: 'from', name: 'Supplier', type: 'text' },
    { id: 'code', name: 'Code', type: 'text' },
    { id: 'online', name: 'Online', type: 'check' },
    { id: 'pic', name: 'Picture', type: 'picture' },
  ],
  stock: { field: 'stock', cost: 'cost', low: 'low', from: 'from', moves: [] },
  sell: { price: 'price', code: 'code', online: 'online', picture: 'pic' },
}

const mkRow = (id: string, name: string, values: Record<string, unknown> = {}, more: Partial<Row> = {}): Row => ({
  id,
  table: 'goods',
  order: 1,
  values: { name, online: true, pic: 'pic.jpg', ...values },
  by: 'ann',
  at: 10,
  made: 10,
  ...more,
})

function shopBox(rows: Row[] = [], extra: Partial<{ wage: number; roles: Role[]; people: Person[] }> = {}) {
  const base = bare({ name: 'Workshop', currency: 'EUR' })
  return new Box(memorySource(), {
    ...base,
    house: [{ ...HOUSE, id: 'house', name: 'Workshop', currency: 'EUR', lang: 'en', me: 'ann', ...(extra.wage ? { making: { wage: extra.wage } } : {}) }],
    person: [
      person('ann', 'owner'),
      person('bob', 'member'),
      person('gus', 'guest'),
      ...(extra.people ?? []),
    ],
    role: extra.roles ?? [],
    table: [GOODS_TABLE],
    row: rows,
  })
}

describe('registration & basic permissions', () => {
  it('registers making and make in the workspace', () => {
    expect(KINDS).toContain('make')
    expect(modulesFor('en').find((one) => one.id === 'making')?.label).toBe('Making')
    expect(modulesFor('vi').find((one) => one.id === 'making')?.label).toBe('Sản xuất')
  })

  it('lets team members see and write make while hiding it from guests', () => {
    const box = shopBox([mkRow('lamp', 'Oak lamp', { price: 80, stock: 5 })])
    const item: Make = {
      id: 'one',
      number: 'M000001',
      row: 'lamp',
      n: 5,
      state: 'wait',
      parts: [],
      steps: [{ to: 'wait', by: 'bob', at: 1 }],
      by: 'bob',
      at: 1,
    }
    expect(sees(box, 'bob', 'make', item)).toBe(true)
    expect(sees(box, 'gus', 'make', item)).toBe(false)
    expect(judge(box, 'bob', { of: 'make', was: null, now: item })).toBe(true)
    expect(judge(box, 'ann', { of: 'make', was: null, now: item })).toBe('name')
  })
})

describe('recipes (made of): nesting, cycles, and offcut %', () => {
  it('allows nesting 5 levels deep and rejects the 6th level and any cycle on client and server', () => {
    const box = shopBox([
      mkRow('r0', 'Level 0'),
      mkRow('r1', 'Level 1'),
      mkRow('r2', 'Level 2'),
      mkRow('r3', 'Level 3'),
      mkRow('r4', 'Level 4'),
      mkRow('r5', 'Level 5'),
      mkRow('r6', 'Level 6'),
    ])
    // Build chain r0 -> r1 -> r2 -> r3 -> r4 -> r5 (5 edges deep)
    expect(setMake(box, 'r4', { as: 'made', parts: [{ row: 'r5', n: 1 }] })).toBeUndefined()
    expect(setMake(box, 'r3', { as: 'made', parts: [{ row: 'r4', n: 1 }] })).toBeUndefined()
    expect(setMake(box, 'r2', { as: 'made', parts: [{ row: 'r3', n: 1 }] })).toBeUndefined()
    expect(setMake(box, 'r1', { as: 'made', parts: [{ row: 'r2', n: 1 }] })).toBeUndefined()
    expect(setMake(box, 'r0', { as: 'made', parts: [{ row: 'r1', n: 1 }] })).toBeUndefined()

    // 6th level rejected (r5 -> r6 makes r0 6 levels deep)
    expect(setMake(box, 'r5', { as: 'made', parts: [{ row: 'r6', n: 1 }] })).toBe('deep')
    expect(judge(box, 'ann', { of: 'row', was: box.one('row', 'r5')!, now: { ...box.one('row', 'r5')!, make: { as: 'made', parts: [{ row: 'r6', n: 1 }] } } })).toBe('circle')

    // Self-cycle rejected
    expect(setMake(box, 'r6', { as: 'set', parts: [{ row: 'r6', n: 1 }] })).toBe('circle')
    // Indirect cycle r5 -> r0 rejected
    expect(validateMake(box, 'r5', { as: 'made', parts: [{ row: 'r0', n: 1 }] })).toBe('circle')
    expect(judge(box, 'ann', { of: 'row', was: box.one('row', 'r5')!, now: { ...box.one('row', 'r5')!, make: { as: 'made', parts: [{ row: 'r0', n: 1 }] } } })).toBe('circle')
  })

  it('adds offcut / loss percentage cleanly to effective part quantity', () => {
    expect(needQty(2, 10)).toBe(2.2)
    expect(needQty(1, 0)).toBe(1)
  })
})

describe('sets (made on sale): availability, deduction, and snapshot returns', () => {
  it('computes set availability across shop, till, list, and agent, and handles shared parts', () => {
    const box = shopBox([
      mkRow('shade', 'Paper shade', { price: 20, cost: 8, stock: 10 }),
      mkRow('stand', 'Oak stand', { price: 30, cost: 12, stock: 6 }),
      mkRow('cable', 'Fabric cable', { price: 5, cost: 2, stock: 11 }),
      mkRow('lamp', 'Oak lamp', { price: 75 }),
      mkRow('pair', 'Lamp pair', { price: 140 }),
    ])
    setMake(box, 'lamp', { as: 'set', parts: [{ row: 'shade', n: 1 }, { row: 'stand', n: 1 }, { row: 'cable', n: 2, loss: 10 }] })
    // cable need per lamp = 2.2, 11 / 2.2 = 5 -> lamp can make 5 (shade=10, stand=6, cable=5)
    expect(setFree(box, box.one('row', 'lamp')!)).toBe(5)
    // pair = 2 lamps -> needs 2 shade, 2 stand, 4.4 cable -> floor(11 / 4.4) = 2
    setMake(box, 'pair', { as: 'set', parts: [{ row: 'lamp', n: 2 }] })
    expect(flattenSet(box, 'pair').get('cable')).toBe(4.4)
    expect(setFree(box, box.one('row', 'pair')!)).toBe(2)

    const house = box.one('house', 'house')!
    expect(goodOf(box, house, GOODS_TABLE, box.one('row', 'lamp')!)?.left).toBe(5)
    expect(shelfWord(box, GOODS_TABLE, box.one('row', 'lamp')!)?.is).toBe('here')
    expect(thingOf(box, house, GOODS_TABLE, box.one('row', 'pair')!)?.free).toBe(2)
    expect(goodsIn(box).byId.get('pair')?.variants[0]?.free).toBe(2)
    expect(onShelf(box, GOODS_TABLE, box.one('row', 'pair')!)).toContain('2 can be made')
  })

  it('deducts parts on sale and returns the ORIGINAL snapshot parts even if the recipe changed afterwards', () => {
    const box = shopBox([
      mkRow('shade', 'Paper shade', { price: 20, cost: 8, stock: 10 }),
      mkRow('stand', 'Oak stand', { price: 30, cost: 12, stock: 10 }),
      mkRow('bulb', 'Warm bulb', { price: 8, cost: 3, stock: 10 }),
      mkRow('lamp', 'Oak lamp', { price: 75 }),
    ])
    byBatch(box, 'shade')
    byBatch(box, 'stand')
    byBatch(box, 'bulb')
    setMake(box, 'lamp', { as: 'set', parts: [{ row: 'shade', n: 1 }, { row: 'stand', n: 1 }] })

    // Sell 2 lamps via an order (confirmed -> over)
    const order = box.put('order', newOrder(box, { who: 'Kai', lines: [newLine({ words: 'Oak lamp', count: 2, price: 7500, stock: 'lamp' }, '0')] }))
    expect(bring(box, order.id, 'confirmed')).toBeUndefined()
    // Snapshot stamped on confirmation!
    const confirmed = box.one('order', order.id)!
    expect(confirmed.lines[0]!.parts).toEqual([{ row: 'shade', n: 1 }, { row: 'stand', n: 1 }])
    expect(setFree(box, box.one('row', 'lamp')!)).toBe(8) // 2 held

    expect(bring(box, order.id, 'ready')).toBeUndefined()
    expect(bring(box, order.id, 'over')).toBeUndefined()
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'shade')!)).toBe(8)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'stand')!)).toBe(8)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'bulb')!)).toBe(10)

    // NOW change the lamp's recipe to use bulb instead of stand!
    setMake(box, 'lamp', { as: 'set', parts: [{ row: 'shade', n: 1 }, { row: 'bulb', n: 1 }] })

    // Return 1 lamp to shelf -> MUST return 1 shade and 1 STAND (original snapshot), NOT bulb!
    expect(comeBack(box, order.id, [{ line: confirmed.lines[0]!.id, count: 1 }], { shelf: true })).toBeUndefined()
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'shade')!)).toBe(9)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'stand')!)).toBe(9)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'bulb')!)).toBe(10)
  })

  it('deducts set parts directly at the counter (till)', () => {
    const box = shopBox([
      mkRow('shade', 'Paper shade', { price: 20, cost: 8, stock: 5 }),
      mkRow('stand', 'Oak stand', { price: 30, cost: 12, stock: 5 }),
      mkRow('lamp', 'Oak lamp', { price: 75 }),
    ])
    setMake(box, 'lamp', { as: 'set', parts: [{ row: 'shade', n: 1 }, { row: 'stand', n: 1 }] })
    const drawer = openDrawer(box, 'Main', 10000)
    if (typeof drawer === 'string') throw new Error(drawer)
    const good = goodOf(box, box.one('house', 'house')!, GOODS_TABLE, box.one('row', 'lamp')!)!
    const sale = sell(box, { id: 'sale-1', lines: [lineFor(good, 2)], taxIn: true }, [{ way: 'cash', amount: 15000 }], drawer)
    if (typeof sale === 'string') throw new Error(sale)
    expect(sale.lines[0]!.parts).toHaveLength(2)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'shade')!)).toBe(3)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'stand')!)).toBe(3)
  })
})

describe('production runs (made): lifecycle, exact cents, labour, shortages, take-back, concurrency, below-zero', () => {
  it('runs wait -> on -> done with FIFO batch cost, labour wage, and exact-cent batch of 7 out of 100.00', () => {
    // 7 units whose parts cost 100.00 (10,000 cents) total -> 10 parts of 10.00 each (1,000 cents each) = 10,000 cents
    const box = shopBox([
      mkRow('clay', 'Stoneware clay', { price: 0, cost: 10, stock: 0 }),
      mkRow('vase', 'Hand-thrown vase', { price: 35, cost: 0, stock: 0 }),
    ])
    byBatch(box, 'clay')
    takeIn(box, 'clay', { n: 10, code: 'CLAY-1', cents: 1000 }) // 10 units @ 10.00 = 100.00
    // Recipe: 7 vases use 10 units of clay (10/7 each? Better: 1 unit needs 1 clay @ 1000c + 1 glaze @ 428.57? Or 10 clay total in a run of 7 -> parts override or 2 parts totaling 10000c!)
    // Use exact recipe: 1 clay (n=1, 1000c) + 1 cord (n=1) where clay batch has 7 @ 1000c (7000c) and glaze batch has 6 @ 500c (3000c):
    // Actually: 1 vase needs 10/7? No, let's test with parts totaling 10,000 cents cleanly:
    // 1 vase needs 1 clay (cost 1000c -> 7 * 1000 = 7000c) + 10 min labour at 2571c? Wait: 7 * 1000 = 7000c + 3000c labour (7 * 15 min @ 1714c? Or 100 min @ 1800c = 3000c!).
    // Even simpler: 7 vases, each uses 2 parts -> override used = 10 clay @ 1000c = 10,000 cents exactly!
    setMake(box, 'vase', { as: 'made', parts: [{ row: 'clay', n: 1 }] })
    const planned = writeMake(box, { row: 'vase', n: 7 })
    expect(planned.ok).toBe(true)
    if (!planned.ok) return
    expect(startMake(box, planned.make.id).ok).toBe(true)
    const finished = finishMake(box, planned.make.id, { done: 7, parts: { clay: 10 } })
    expect(finished.ok).toBe(true)
    if (!finished.ok) return
    expect(finished.make.cost).toBe(10000)
    expect(finished.make.batch).toBeTruthy()
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'clay')!)).toBe(0)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'vase')!)).toBe(7)

    // Sell all 7 vases one by one and sum their COGS -> MUST equal 10,000 cents to the exact cent!
    let soldCents = 0
    for (let i = 0; i < 7; i += 1) {
      const out = goOut(box, 'vase', 1, { why: `Sale ${i + 1}` })
      expect(out.ok).toBe(true)
      if (out.ok) soldCents += out.cents ?? 0
    }
    expect(soldCents).toBe(10000)
    const shelf = lotsOf(box, GOODS_TABLE, box.one('row', 'vase')!)!
    expect(shelf.level).toBe(0)
    expect(shelf.value).toBe(0)
    expect(shelf.lots.find((l) => l.batch.id === finished.make.batch)?.spent).toBe(10000)
  })

  it('includes hourly wage labour cost in unit cost and finished run batch cost', () => {
    const box = shopBox(
      [
        mkRow('wood', 'Oak plank', { cost: 10, stock: 20 }),
        mkRow('stool', 'Oak stool', { price: 45, stock: 0 }),
      ],
      { wage: 1800 }, // 18.00 / hour -> 6.00 for 20 min
    )
    setMake(box, 'stool', { as: 'made', parts: [{ row: 'wood', n: 1 }], minutes: 20 })
    const cost = unitCostOf(box, box.one('row', 'stool')!)
    expect(cost.parts).toBe(1000)
    expect(cost.labour).toBe(600)
    expect(cost.total).toBe(1600)

    const planned = writeMake(box, { row: 'stool', n: 3 })
    if (!planned.ok) throw new Error('plan failed')
    startMake(box, planned.make.id)
    const done = finishMake(box, planned.make.id)
    if (!done.ok) throw new Error('finish failed')
    expect(done.make.labour).toBe(1800) // 60 min * 1800/hr
    expect(done.make.cost).toBe(4800) // 3000 parts + 1800 labour
  })

  it('records partial completion, broken units, and note, and puts all parts back on take-back', () => {
    const box = shopBox([
      mkRow('shade', 'Paper shade', { cost: 5, stock: 12 }),
      mkRow('stand', 'Oak stand', { cost: 10, stock: 12 }),
      mkRow('lamp', 'Oak lamp', { price: 60, stock: 0 }),
    ])
    byBatch(box, 'shade')
    byBatch(box, 'stand')
    setMake(box, 'lamp', { as: 'made', parts: [{ row: 'shade', n: 1 }, { row: 'stand', n: 1 }] })

    const planned = writeMake(box, { row: 'lamp', n: 12 })
    if (!planned.ok) throw new Error('plan failed')
    startMake(box, planned.make.id)
    const done = finishMake(box, planned.make.id, { done: 10, broken: 2, note: 'Two shades tore on assembly' })
    if (!done.ok) throw new Error('finish failed')
    expect(done.make.done).toBe(10)
    expect(done.make.broken).toBe(2)
    expect(done.make.note).toBe('Two shades tore on assembly')
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'shade')!)).toBe(0)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'stand')!)).toBe(0)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'lamp')!)).toBe(10)
    expect(done.make.cost).toBe(18000) // 12 * (500 + 1000) carried by 10 finished units

    // Take back: finished batch goes off shelf, all 12 shades & 12 stands go back to original batches!
    const back = takeBackMake(box, done.make.id, 'Entered wrong run')
    expect(back.ok).toBe(true)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'lamp')!)).toBe(0)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'shade')!)).toBe(12)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'stand')!)).toBe(12)
  })

  it('refuses take-back once any finished unit has been sold', () => {
    const box = shopBox([
      mkRow('wood', 'Oak plank', { cost: 5, stock: 10 }),
      mkRow('tray', 'Oak tray', { price: 30, stock: 0 }),
    ])
    setMake(box, 'tray', { as: 'made', parts: [{ row: 'wood', n: 1 }] })
    const planned = writeMake(box, { row: 'tray', n: 4 })
    if (!planned.ok) throw new Error('plan failed')
    startMake(box, planned.make.id)
    finishMake(box, planned.make.id)
    goOut(box, 'tray', 1, { why: 'Sold 1' })
    const back = takeBackMake(box, planned.make.id)
    expect(back).toEqual({ ok: false, why: 'sold' })
  })

  it('shows shortages and creates buying drafts for missing parts', () => {
    const box = shopBox([
      mkRow('shade', 'Paper shade', { cost: 5, stock: 3, from: 'Paper Co' }),
      mkRow('stand', 'Oak stand', { cost: 10, stock: 15, from: 'Timber Mill' }),
      mkRow('lamp', 'Oak lamp', { price: 60, stock: 0 }),
    ])
    setMake(box, 'lamp', { as: 'made', parts: [{ row: 'shade', n: 1 }, { row: 'stand', n: 1 }] })
    const short = shortagesFor(box, 'lamp', 10)
    expect(short).toHaveLength(1)
    expect(short[0]!.row).toBe('shade')
    expect(short[0]!.short).toBe(7)

    const buys = orderMissing(box, short, { note: 'For Oak lamps' })
    expect(buys).toHaveLength(1)
    expect(buys[0]!.who).toBe('Paper Co')
    expect(buys[0]!.state).toBe('draft')
    expect(buys[0]!.lines[0]!.count).toBe(7)
    expect(buys[0]!.lines[0]!.stock).toBe('shade')
  })

  it('warns before taking a shelf below zero and allows it only when explicitly confirmed', () => {
    const box = shopBox([
      mkRow('shade', 'Paper shade', { cost: 5, stock: 3 }),
      mkRow('lamp', 'Oak lamp', { price: 60, stock: 0 }),
    ])
    setMake(box, 'lamp', { as: 'made', parts: [{ row: 'shade', n: 1 }] })
    const planned = writeMake(box, { row: 'lamp', n: 5 })
    if (!planned.ok) throw new Error('plan failed')
    startMake(box, planned.make.id)

    // Without below: true -> refused with shortage list, shelf untouched
    const blocked = finishMake(box, planned.make.id)
    expect(blocked.ok).toBe(false)
    if (!blocked.ok && blocked.why === 'short') expect(blocked.short[0]!.short).toBe(2)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'shade')!)).toBe(3)

    // With below: true -> finishes and shelf stands at -2
    const forced = finishMake(box, planned.make.id, { below: true })
    expect(forced.ok).toBe(true)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'shade')!)).toBe(-2)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'lamp')!)).toBe(5)
  })

  it('prevents double-finish locally and rejects concurrent second finish on the server', () => {
    const box = shopBox([
      mkRow('wood', 'Oak plank', { cost: 5, stock: 20 }),
      mkRow('tray', 'Oak tray', { price: 30, stock: 0 }),
    ])
    setMake(box, 'tray', { as: 'made', parts: [{ row: 'wood', n: 2 }] })
    const planned = writeMake(box, { row: 'tray', n: 3 })
    if (!planned.ok) throw new Error('plan failed')
    startMake(box, planned.make.id)
    const beforeFinish = box.one('make', planned.make.id)!

    // Client 1 finishes
    expect(finishMake(box, planned.make.id).ok).toBe(true)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'wood')!)).toBe(14)

    // Calling finishMake a second time fails cleanly without deducting again
    expect(finishMake(box, planned.make.id)).toEqual({ ok: false, why: 'twice' })
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'wood')!)).toBe(14)

    // Server guard: Client 2 (which had seen state 'on') tries to write state 'done' against server's already-'done' record
    const alreadyDone = box.one('make', planned.make.id)!
    expect(judge(box, 'ann', { of: 'make', was: alreadyDone, now: { ...beforeFinish, state: 'done', done: 3 } })).toBe('stepped')
  })
})

describe('cost & margin: immediate updates through sub-assemblies and underwater list', () => {
  it('updates cost and margin immediately through sub-assemblies when a leaf part gets dearer', () => {
    const box = shopBox([
      mkRow('wire', 'Copper wire', { cost: 2, stock: 50 }),
      mkRow('cord', 'Wired cord', { price: 10, stock: 10 }),
      mkRow('lamp', 'Desk lamp', { price: 15, stock: 5 }),
    ])
    setMake(box, 'cord', { as: 'made', parts: [{ row: 'wire', n: 2 }] }) // 4.00
    setMake(box, 'lamp', { as: 'made', parts: [{ row: 'cord', n: 3 }] }) // 12.00 vs price 15.00 -> earns 3.00 (20%)

    expect(marginOf(box, box.one('row', 'lamp')!)).toMatchObject({ cost: 1200, price: 1500, left: 300, percent: 20, underwater: false })
    expect(underwater(box)).toHaveLength(0)

    // Wire gets dearer: 2.00 -> 3.00 -> cord becomes 6.00 -> lamp becomes 18.00 (> price 15.00 -> UNDERWATER!)
    const wire = box.one('row', 'wire')!
    box.patch('row', 'wire', { values: { ...wire.values, cost: 3 }, at: Date.now() + 1000 })

    expect(marginOf(box, box.one('row', 'cord')!)).toMatchObject({ cost: 600, price: 1000, left: 400, underwater: false })
    expect(marginOf(box, box.one('row', 'lamp')!)).toMatchObject({ cost: 1800, price: 1500, left: -300, underwater: true })
    expect(underwater(box).map((u) => u.row.id)).toEqual(['lamp'])
  })
})

describe('roles & cost walls', () => {
  it('hides run cost, labour, part cents, batch total, and house hourly wage from roles without cost access', () => {
    const floorRole: Role = {
      id: 'floor',
      name: 'Workshop floor',
      icon: 'hammer',
      order: 1,
      opens: ['making', 'goods', 'stock'],
      parts: {},
      tables: {
        goods: { sees: 'all', add: true, change: true, drop: false, money: 'hidden' },
      },
      by: 'ann',
      at: 1,
    }
    const box = shopBox(
      [
        mkRow('wood', 'Oak plank', { cost: 10, stock: 10 }),
        mkRow('stool', 'Oak stool', { price: 45, stock: 0 }),
      ],
      { wage: 1800, roles: [floorRole], people: [person('mai', 'member', { roles: ['floor'] })] },
    )
    setMake(box, 'stool', { as: 'made', parts: [{ row: 'wood', n: 1 }], minutes: 20 })
    const planned = writeMake(box, { row: 'stool', n: 2 })
    if (!planned.ok) throw new Error('plan failed')
    startMake(box, planned.make.id)
    const finished = finishMake(box, planned.make.id)
    if (!finished.ok) throw new Error('finish failed')

    // Mai can see the run, but cost, labour, and part.cents are stripped
    expect(sees(box, 'mai', 'make', finished.make)).toBe(true)
    const seenMake = asSeen(box, 'mai', 'make', finished.make)
    expect(seenMake.cost).toBeUndefined()
    expect(seenMake.labour).toBeUndefined()
    expect(seenMake.parts[0]!.cents).toBeUndefined()

    // Batch total & cents are stripped for Mai
    const batch = box.one('batch', finished.make.batch!)!
    const seenBatch = asSeen(box, 'mai', 'batch', batch)
    expect(seenBatch.cents).toBeUndefined()
    expect(seenBatch.total).toBeUndefined()

    // House hourly wage is stripped for Mai
    const seenHouse = asSeen(box, 'mai', 'house', box.one('house', 'house')!)
    expect(seenHouse.making).toBeUndefined()
  })
})

describe('performance: 2,000 products with 5 parts each', () => {
  it('computes thingsOf for 2,000 products with 5-part sets quickly', () => {
    const rows: Row[] = []
    for (let i = 0; i < 20; i += 1) rows.push(mkRow(`p${i}`, `Part ${i}`, { price: 5, cost: 2, stock: 1000 }))
    for (let i = 0; i < 2000; i += 1) {
      rows.push(
        mkRow(`g${i}`, `Product ${i}`, { price: 50, stock: 10 }, {
          make: {
            as: 'set',
            parts: [
              { row: `p${i % 20}`, n: 1 },
              { row: `p${(i + 1) % 20}`, n: 1 },
              { row: `p${(i + 2) % 20}`, n: 2 },
              { row: `p${(i + 3) % 20}`, n: 1 },
              { row: `p${(i + 4) % 20}`, n: 1 },
            ],
          },
        }),
      )
    }
    const box = shopBox(rows)
    const t0 = performance.now()
    const list = thingsOf(box)
    const elapsed = performance.now() - t0
    expect(list).toHaveLength(2020)
    expect(list[25]!.free).toBe(500)
    expect(elapsed).toBeLessThan(1500)
  })
})

describe('sizes & colours: matrix builder, omission, incremental add, bulk family edit, web shop grouping', () => {
  it('creates a 2x2 matrix with omission, supports incremental additions, bulk edits, and groups in web shop', () => {
    const box = shopBox([mkRow('lamp', 'Oak lamp', { price: 80, stock: 0, code: '' })])
    const house = box.one('house', 'house')!
    const axes = [
      { name: 'Finish', values: ['Oak', 'Walnut'] },
      { name: 'Size', values: ['Small', 'Large'] },
    ]
    // Omit Walnut + Large -> 3 variants instead of 4
    const omit = new Set([comboKey(['Walnut', 'Large'])])
    const one = thingOf(box, house, GOODS_TABLE, box.one('row', 'lamp')!)!
    const plan = planMatrix(box, one, axes, omit)
    expect(plan.rows).toHaveLength(4)
    expect(plan.rows.filter((r) => r.omitted)).toHaveLength(1)
    expect(plan.rows.find((r) => r.isStart)?.values).toEqual(['Oak', 'Small'])

    const res = applyMatrix(
      box,
      'lamp',
      axes,
      plan.rows.filter((r) => !r.omitted).map((r, i) => ({ key: r.key, values: r.values, priceCents: 8000 + i * 500, stock: 5 })),
    )
    expect(res.updated).toBe('lamp')
    expect(res.added).toHaveLength(2)

    const freshTable = box.one('table', 'goods')!
    const members = familyRows(box, freshTable, plan.family)
    expect(members).toHaveLength(3)

    // Incremental addition: add "Medium" to Size -> adds only Oak/Medium and Walnut/Medium (2 new rows)
    const moreAxes = [
      { name: 'Finish', values: ['Oak', 'Walnut'] },
      { name: 'Size', values: ['Small', 'Medium', 'Large'] },
    ]
    const updatedOne = thingOf(box, house, freshTable, box.one('row', 'lamp')!)!
    const plan2 = planMatrix(box, updatedOne, moreAxes, omit)
    expect(plan2.rows.filter((r) => r.exists)).toHaveLength(3)
    expect(plan2.toAdd).toBe(2)
    const res2 = applyMatrix(
      box,
      'lamp',
      moreAxes,
      plan2.rows.filter((r) => !r.exists && !r.omitted).map((r) => ({ key: r.key, values: r.values, stock: 3 })),
    )
    expect(res2.added).toHaveLength(2)

    const allMembers = familyRows(box, box.one('table', 'goods')!, plan.family)
    expect(allMembers).toHaveLength(5)

    // Bulk edits: codes, +10% reprice, online toggle, inline patch
    expect(codeFamily(box, box.one('table', 'goods')!, allMembers, 'LAMP')).toBe(5)
    expect(box.one('row', 'lamp')!.values.code).toBe('LAMP-OAK-SMAL')
    expect(repriceFamily(box, box.one('table', 'goods')!, familyRows(box, box.one('table', 'goods')!, plan.family), { percent: 10 })).toBe(5)
    expect(box.one('row', 'lamp')!.values.price).toBe(88)
    expect(toggleFamilyOnline(box, box.one('table', 'goods')!, familyRows(box, box.one('table', 'goods')!, plan.family), true)).toBeGreaterThanOrEqual(0)
    expect(patchFamilyRows(box, box.one('table', 'goods')!, [{ id: 'lamp', priceCents: 9100, stock: 9 }])).toBe(1)
    expect(box.one('row', 'lamp')!.values.price).toBe(91)

    // Web shop groups all 5 rows into 1 Product with Finish & Size options
    const shop = goodsIn(box)
    expect(shop.products).toHaveLength(1)
    expect(shop.products[0]!.variants).toHaveLength(5)
    expect(shop.products[0]!.options.map((o) => o.name)).toEqual(['Finish', 'Size'])
  })
})

describe('agents & MCP tool ceiling', () => {

  it('lets an agent read recipes/margins, run production, and create variants through widened tools', () => {
    const bot = person('bot', 'member', { agent: true, boss: 'ann', may: { rows: 'alone' } })
    const box = shopBox(
      [
        mkRow('shade', 'Paper shade', { price: 20, cost: 8, stock: 10 }),
        mkRow('lamp', 'Oak lamp', { price: 50, stock: 0 }),
      ],
      { people: [bot] },
    )
    setMake(box, 'lamp', { as: 'made', parts: [{ row: 'shade', n: 2 }], minutes: 15 })

    // Agent reads recipe & margin via open
    const opened = act(box, 'bot', 'open', { what: 'row/lamp' })
    expect(opened.wrong).toBeFalsy()
    expect(opened.text).toContain('Made of')
    expect(opened.text).toContain('Margin')

    // Agent creates variants via slip (do: 'kinds') — adding table columns waits for a person's yes
    const kinds = act(box, 'bot', 'slip', { do: 'kinds', what: 'row/lamp', axes: [{ name: 'Colour', values: ['Oak', 'Black'] }] })
    expect(kinds.wrong).toBeFalsy()
    if (kinds.deed) agree(box, box.one('deed', kinds.deed)!)
    expect(box.all('row').filter((r) => !r.bin)).toHaveLength(3)

    // Agent plans & finishes a production run (requires a person's yes because figures() flags stock/make!)
    const planned = act(box, 'bot', 'slip', { do: 'make', what: 'row/lamp', count: 2 })
    expect(planned.deed).toBeTruthy()
    const deed = box.one('deed', planned.deed!)!
    expect(figures(box, deed.changes).length).toBeGreaterThan(0)
    agree(box, deed)
    const run = box.all('make')[0]!
    expect(run.n).toBe(2)

    const overview = act(box, 'bot', 'open', { what: 'making' })
    expect(overview.text).toContain(run.number)

    // Agent finishes the run (gated by person's yes)
    const finished = act(box, 'bot', 'slip', { do: 'make', slip: `make/${run.id}`, state: 'done' })
    expect(finished.wrong).toBeFalsy()
    if (finished.deed) agree(box, box.one('deed', finished.deed)!)
    expect(box.one('make', run.id)?.state).toBe('done')
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'lamp')!)).toBe(2)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'shade')!)).toBe(6)
  })
})

describe('Hearth & Loam sample shop', () => {
  it('seeds Hearth & Loam sample shop with a made recipe, a set, runs, and a two-choice family with a sold-out variant', async () => {
    const start = await shop({ orders: 40, pictures: 'https://img.example' })
    const box = new Box(memorySource(), start)

    // Workshop wage + production runs
    expect(box.one('house', 'house')?.making?.wage).toBeGreaterThan(0)
    expect(box.all('make').length).toBeGreaterThanOrEqual(3)

    // Made-ahead lamp + underwater bundle + set
    expect(box.one('row', 'globe-floor-lamp-terrazzo')?.make?.as).toBe('made')
    expect(box.one('row', 'rocking-set-brown')?.make?.as).toBe('set')
    expect(underwater(box).some((u) => u.row.id === 'wok-set-steel')).toBe(true)

    // Two-choice family (jute-rug: Colour × Size) in storefront with sold-out Sage · L
    const goods = goodsIn(box)
    const rug = goods.products.find((p) => p.variants.some((v) => v.id === 'jute-rug-natural-s'))!
    expect(rug).toBeTruthy()
    expect(rug.options.length).toBe(2)
    const soldOut = rug.variants.find((v) => v.id === 'jute-rug-sage-l')
    expect(soldOut?.state).toBe('out')

    // Single-axis family (tufted-sofa) keeps only 1 option axis (Colour)
    const sofa = goods.products.find((p) => p.variants.some((v) => v.id === 'tufted-sofa-emerald'))!
    expect(sofa.options.length).toBe(1)
  })
})

const snapOf = (b: Box): Held => Object.fromEntries(KINDS.map((k) => [k, [...b.all(k)]])) as Held

describe('review fixes 1–9: stopped batches, sub-assembly runs, set refusal, cost-blind server finish, unknown cost, setFree cache, leafCostOf, concurrent numbering, sizes/homeOf', () => {
  const dirs: string[] = []
  const servers: Served[] = []
  afterEach(async () => {
    vi.useRealTimers()
    for (const s of servers.splice(0)) await s.close().catch(() => {})
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
  })

  it('#1 never touches a stopped (recalled) batch even with below: true, and never takes kept-for-order stock without below: true', () => {
    const box = shopBox([
      mkRow('part', 'Glass globe', { cost: 10, stock: 0 }),
      mkRow('lamp', 'Globe lamp', { price: 50, stock: 0 }),
    ])
    byBatch(box, 'part')
    takeIn(box, 'part', { n: 5, code: 'GOOD', cents: 1000 })
    takeIn(box, 'part', { n: 10, code: 'BAD', cents: 1000 })
    const badBatch = box.all('batch').find((b) => b.code === 'BAD')!
    stopBatch(box, 'part', badBatch.id, 'Cracked glass')
    // Keep 3 of the 5 good globes for a customer order -> only 2 free!
    keepFor(box, 'part', 3, 'cust-order-1')

    setMake(box, 'lamp', { as: 'made', parts: [{ row: 'part', n: 1 }] })
    const planned = writeMake(box, { row: 'lamp', n: 4 })
    if (!planned.ok) throw new Error('plan failed')
    startMake(box, planned.make.id)

    // Without below: true -> refused because only 2 free (3 kept for customer, 10 stopped)
    const blocked = finishMake(box, planned.make.id)
    expect(blocked.ok).toBe(false)
    if (!blocked.ok && blocked.why === 'short') expect(blocked.short[0]!.have).toBe(2)

    // Even with below: true -> takes from GOOD batch only, NEVER from stopped BAD batch!
    const forced = finishMake(box, planned.make.id, { below: true })
    expect(forced.ok).toBe(true)
    const badOut = box.all('trip').filter((t) => t.batch === badBatch.id && t.do === 'out')
    expect(badOut).toHaveLength(0)
    const shelf = lotsOf(box, GOODS_TABLE, box.one('row', 'part')!)!
    expect(shelf.lots.find((l) => l.batch.id === badBatch.id)!.left).toBe(10)
  })

  it('#2 marks a short made sub-assembly with make: true, leaves it out of orderMissing, and plans waiting runs via planMissing', () => {
    const box = shopBox([
      mkRow('wire', 'Copper wire', { cost: 2, stock: 100, from: 'Wire Co' }),
      mkRow('cord', 'Wired cord', { stock: 1 }),
      mkRow('shade', 'Paper shade', { cost: 5, stock: 0, from: 'Paper Co' }),
      mkRow('lamp', 'Desk lamp', { price: 50, stock: 0 }),
    ])
    setMake(box, 'cord', { as: 'made', parts: [{ row: 'wire', n: 2 }] })
    setMake(box, 'lamp', { as: 'made', parts: [{ row: 'cord', n: 1 }, { row: 'shade', n: 1 }] })

    const short = shortagesFor(box, 'lamp', 5)
    const cordShort = short.find((s) => s.row === 'cord')!
    const shadeShort = short.find((s) => s.row === 'shade')!
    expect(cordShort.make).toBe(true)
    expect(cordShort.short).toBe(4)
    expect(shadeShort.make).toBeUndefined()

    // orderMissing creates PO ONLY for shade, NEVER for made sub-assembly cord
    const buys = orderMissing(box, short)
    expect(buys).toHaveLength(1)
    expect(buys[0]!.lines.map((l) => l.stock)).toEqual(['shade'])

    // planMissing creates a waiting run of 4 cords instead
    const runs = planMissing(box, short)
    expect(runs).toHaveLength(1)
    expect(runs[0]!.row).toBe('cord')
    expect(runs[0]!.n).toBe(4)
    expect(runs[0]!.state).toBe('wait')
  })

  it('#3 refuses writeMake for a set product with why: set', () => {
    const box = shopBox([
      mkRow('cup', 'Cup', { cost: 3, stock: 10 }),
      mkRow('gift', 'Gift box', { price: 20, stock: 0 }),
    ])
    setMake(box, 'gift', { as: 'set', parts: [{ row: 'cup', n: 2 }] })
    expect(writeMake(box, { row: 'gift', n: 3 })).toEqual({ ok: false, why: 'set' })
  })

  it('#4 lets a cost-blind worker finish a run over the real server while stamping true cost on run & batch for the owner', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bos-making-srv-'))
    dirs.push(dir)
    const staffRole: Role = {
      id: 'floor',
      name: 'Workshop floor',
      icon: 'hammer',
      order: 1,
      opens: ['making', 'goods', 'stock'],
      parts: { orders: { sees: 'all', add: false, change: false, drop: false }, bills: { sees: 'none', add: false, change: false, drop: false }, customers: { sees: 'none', add: false, change: false, drop: false }, docs: { sees: 'none', add: false, change: false, drop: false }, hours: { sees: 'own', add: false, change: false, drop: false }, wages: { sees: 'none', add: false, change: false, drop: false }, numbers: { sees: 'none', add: false, change: false, drop: false }, checks: { sees: 'none', add: false, change: false, drop: false }, jobs: { sees: 'none', add: false, change: false, drop: false } },
      tables: { goods: { sees: 'all', add: true, change: true, drop: false, columns: { cost: 'hidden' } } },
      by: 'ann',
      at: 1,
    }
    const first = (): Held => {
      const held = bare({ name: 'Workshop', currency: 'GBP', zone: 'UTC' }, { id: 'ann', name: 'Ann' })
      return {
        ...held,
        house: [{ ...held.house![0]!, making: { wage: 2400 } }],
        person: [...held.person!, person('sam', 'member', { roles: ['floor'] })],
        role: [staffRole],
        table: [...(held.table ?? []), GOODS_TABLE],
        row: [
          mkRow('shade', 'Paper shade', { cost: 10, stock: 10 }),
          mkRow('lamp', 'Oak lamp', { price: 60, stock: 0 }),
        ],
      }
    }
    const os = await serve({ keep: sqliteKeep(join(dir, 'db.sqlite')), first })
    servers.push(os)

    // Owner sets recipe and starts a run of 2 lamps (30 min each -> 60 min -> 24.00 labour + 4×10.00 parts = 64.00 total)
    const ownerChanges: Change[] = []
    const ownerBox = new Box({ read: async () => snapOf(os.box), write: async (c) => { ownerChanges.push(...c); await os.write('ann', c) } }, snapOf(os.box))
    ownerBox.me = 'ann'
    setMake(ownerBox, 'lamp', { as: 'made', parts: [{ row: 'shade', n: 2 }], minutes: 30 })
    await ownerBox.settled()
    const planned = writeMake(ownerBox, { row: 'lamp', n: 2 })
    if (!planned.ok) throw new Error('plan failed')
    startMake(ownerBox, planned.make.id)
    await ownerBox.settled()

    // Worker sees the workspace through asSeen (zero cost visibility)
    const workerHeld: Held = {
      house: os.box.all('house').map((h) => asSeen(os.box, 'sam', 'house', h)),
      person: os.box.all('person').map((p) => asSeen(os.box, 'sam', 'person', p)),
      role: os.box.all('role').map((r) => asSeen(os.box, 'sam', 'role', r)),
      table: os.box.all('table').filter((t) => sees(os.box, 'sam', 'table', t)).map((t) => asSeen(os.box, 'sam', 'table', t)),
      row: os.box.all('row').filter((r) => sees(os.box, 'sam', 'row', r)).map((r) => asSeen(os.box, 'sam', 'row', r)),
      batch: os.box.all('batch').filter((b) => sees(os.box, 'sam', 'batch', b)).map((b) => asSeen(os.box, 'sam', 'batch', b)),
      trip: os.box.all('trip').filter((t) => sees(os.box, 'sam', 'trip', t)).map((t) => asSeen(os.box, 'sam', 'trip', t)),
      make: os.box.all('make').filter((m) => sees(os.box, 'sam', 'make', m)).map((m) => asSeen(os.box, 'sam', 'make', m)),
    }
    const workerBox = new Box({ read: async () => workerHeld, write: async (c) => { await os.write('sam', c) } }, workerHeld)
    workerBox.me = 'sam'
    const fin = finishMake(workerBox, planned.make.id)
    expect(fin.ok).toBe(true)
    await workerBox.settled()

    // Worker's view still has NO costs
    const workerSeenMake = asSeen(os.box, 'sam', 'make', os.box.one('make', planned.make.id)!)
    expect(workerSeenMake.cost).toBeUndefined()
    expect(workerSeenMake.labour).toBeUndefined()

    // Owner on the server IMMEDIATELY sees the true cost (4 × 1000 + 2400 = 6400) on BOTH run and finished batch!
    const serverMake = os.box.one('make', planned.make.id)!
    expect(serverMake.state).toBe('done')
    expect(serverMake.cost).toBe(6400)
    expect(serverMake.labour).toBe(2400)
    expect(serverMake.parts[0]!.cents).toBe(4000)
    const serverBatch = os.box.one('batch', serverMake.batch!)!
    expect(serverBatch.total).toBe(6400)
    expect(serverBatch.cents).toBe(3200)
  })

  it('#5 keeps cost unknown (never 0) when a part has no cost, naming the unknown part', () => {
    const box = shopBox([
      mkRow('mystery', 'Mystery brass bolt', { stock: 20 }), // NO cost column and NO batch cost
      mkRow('shade', 'Paper shade', { cost: 10, stock: 20 }),
      mkRow('lamp', 'Oak lamp', { price: 50, stock: 0 }),
    ])
    setMake(box, 'lamp', { as: 'made', parts: [{ row: 'shade', n: 1 }, { row: 'mystery', n: 2 }] })
    const planned = writeMake(box, { row: 'lamp', n: 2 })
    if (!planned.ok) throw new Error('plan failed')
    startMake(box, planned.make.id)
    const finished = finishMake(box, planned.make.id)
    expect(finished.ok).toBe(true)
    if (!finished.ok) return
    expect(finished.make.cost).toBeUndefined()
    expect(finished.make.unknown).toEqual(['mystery'])
    const batch = box.one('batch', finished.make.batch!)!
    expect(batch.total).toBeUndefined()
    expect(batch.cents).toBeUndefined()
  })

  it('#6 invalidates setFree cache on order confirmation (counted part) AND at midnight when a batch expires', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-06-10T10:00:00Z'))

    // Part A: counted (no batches) — confirming an order holds it
    const box = shopBox([
      mkRow('bean', 'Coffee beans', { cost: 5, stock: 5 }),
      mkRow('cup', 'Filter coffee', { price: 4, stock: 0 }),
    ])
    setMake(box, 'cup', { as: 'set', parts: [{ row: 'bean', n: 1 }] })
    expect(setFree(box, box.one('row', 'cup')!)).toBe(5)

    // Confirm an order for 2 bags of beans directly (without touching row array)
    const ord = newOrder(box, { who: 'Bob', lines: [newLine({ stock: 'bean', words: 'Coffee beans', count: 2, price: 500 })] })
    box.put('order', ord)
    bring(box, ord.id, 'confirmed')
    expect(setFree(box, box.one('row', 'cup')!)).toBe(3)

    // Part B: batch with best-before 2026-06-10 — valid today, expired after midnight!
    const box2 = shopBox([
      mkRow('milk', 'Oat milk', { cost: 2, stock: 0 }),
      mkRow('latte', 'Oat latte', { price: 5, stock: 0 }),
    ])
    byBatch(box2, 'milk')
    takeIn(box2, 'milk', { n: 4, code: 'M1', cents: 200, until: '2026-06-10' })
    setMake(box2, 'latte', { as: 'set', parts: [{ row: 'milk', n: 1 }] })
    expect(setFree(box2, box2.one('row', 'latte')!)).toBe(4)

    // Advance past midnight -> batch is now past its best-before date -> 0 can be sold!
    vi.setSystemTime(new Date('2026-06-11T00:05:00Z'))
    expect(setFree(box2, box2.one('row', 'latte')!)).toBe(0)
  })

  it('#7 uses costNow first else newest delivery in leafCostOf (editing a name/photo never flips cost)', () => {
    const box = shopBox([
      mkRow('wood', 'Oak plank', { stock: 0 }), // no cost column
    ])
    byBatch(box, 'wood')
    takeIn(box, 'wood', { n: 5, code: 'B1', cents: 1000 })
    takeIn(box, 'wood', { n: 5, code: 'B2', cents: 1500 })
    expect(leafCostOf(box, box.one('row', 'wood')!)).toBe(1500)

    // Now set cost column to 12.00 -> costNow wins consistently
    const r = box.one('row', 'wood')!
    box.patch('row', 'wood', { values: { ...r.values, cost: 12 }, at: r.at + 1000 })
    expect(leafCostOf(box, box.one('row', 'wood')!)).toBe(1200)

    // Even if a newer delivery arrives at 18.00 and then somebody edits the product's name (moving row.at), costNow stays the one truth
    takeIn(box, 'wood', { n: 2, code: 'B3', cents: 1800 })
    expect(leafCostOf(box, box.one('row', 'wood')!)).toBe(1200)
    box.patch('row', 'wood', { values: { ...box.one('row', 'wood')!.values, name: 'Oak plank, kiln dried' }, at: Date.now() + 99_999 })
    expect(leafCostOf(box, box.one('row', 'wood')!)).toBe(1200)
  })

  it('#8 assigns collision-free run numbers via Taken + renumber when two devices create a run simultaneously', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bos-making-num-'))
    dirs.push(dir)
    const first = (): Held => {
      const held = bare({ name: 'Workshop', currency: 'GBP', zone: 'UTC' }, { id: 'ann', name: 'Ann' })
      return {
        ...held,
        table: [...(held.table ?? []), GOODS_TABLE],
        row: [
          mkRow('shade', 'Paper shade', { cost: 10, stock: 20 }),
          mkRow('lamp', 'Oak lamp', { price: 60, stock: 0 }),
        ],
      }
    }
    const os = await serve({ keep: sqliteKeep(join(dir, 'db.sqlite')), first })
    servers.push(os)

    const setupBox = new Box({ read: async () => snapOf(os.box), write: async (c) => { await os.write('ann', c) } }, snapOf(os.box))
    setMake(setupBox, 'lamp', { as: 'made', parts: [{ row: 'shade', n: 1 }] })
    await setupBox.settled()

    // Two devices both start from the same snapshot and both create M000001
    const snap = snapOf(os.box)
    const devA = new Box(memorySource(), snap)
    const devB = new Box(memorySource(), snap)
    const runA = writeMake(devA, { row: 'lamp', n: 2 })
    const runB = writeMake(devB, { row: 'lamp', n: 3 })
    if (!runA.ok || !runB.ok) throw new Error('plan failed')
    expect(runA.make.number).toBe('M000001')
    expect(runB.make.number).toBe('M000001')

    // Device A writes first -> succeeds as M000001
    await os.write('ann', devA.changes)

    // Device B writes with M000001 -> server throws Taken proposing M000002, renumber() fixes it cleanly, retry succeeds!
    let caught: unknown
    try {
      await os.write('ann', devB.changes)
    } catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(Taken)
    const taken = caught as Taken
    expect(taken.free).toEqual([{ of: 'make', item: runB.make.id, number: 'M000002' }])

    renumber(taken.free, devB.changes, devB.changes, (of, id) => devB.one(of, id))
    await os.write('ann', devB.changes)

    const numbers = os.box.all('make').map((m) => m.number).sort()
    expect(numbers).toEqual(['M000001', 'M000002'])
  })

  it('#9 deducts only the named size variant row and resolves a merged/joined row via homeOf', () => {
    const box = shopBox([
      mkRow('frame-s', 'Oak frame, S', { cost: 10, stock: 8, family: 'oak-frame', size: 'S' }),
      mkRow('frame-l', 'Oak frame, L', { cost: 15, stock: 8, family: 'oak-frame', size: 'L' }),
      { ...mkRow('frame-dup', 'Oak frame small dup', { cost: 10, stock: 0 }), bin: 1, joined: { to: 'frame-s', at: 1, by: 'ann', moved: [] } },
      mkRow('mirror-s', 'Framed mirror S', { price: 45, stock: 0 }),
      mkRow('mirror-dup', 'Framed mirror via merged part', { price: 45, stock: 0 }),
    ])

    // Case A: recipe names specific size row `frame-s` -> deducts ONLY `frame-s`, `frame-l` untouched
    setMake(box, 'mirror-s', { as: 'made', parts: [{ row: 'frame-s', n: 1 }] })
    const r1 = writeMake(box, { row: 'mirror-s', n: 3 })
    if (!r1.ok) throw new Error('plan failed')
    startMake(box, r1.make.id)
    expect(finishMake(box, r1.make.id).ok).toBe(true)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'frame-s')!)).toBe(5)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'frame-l')!)).toBe(8)

    // Case B: recipe names merged row `frame-dup` -> homeOf resolves to `frame-s` and deducts `frame-s`
    box.patch('row', 'mirror-dup', { make: { as: 'made', parts: [{ row: 'frame-dup', n: 1 }] } })
    const r2 = writeMake(box, { row: 'mirror-dup', n: 2 })
    if (!r2.ok) throw new Error('plan failed')
    expect(r2.make.parts[0]!.row).toBe('frame-s')
    startMake(box, r2.make.id)
    expect(finishMake(box, r2.make.id).ok).toBe(true)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'frame-s')!)).toBe(3)
    expect(levelOf(box, GOODS_TABLE, box.one('row', 'frame-l')!)).toBe(8)
  })
})

describe('a run given to somebody', () => {
  it('stands in their day until it is made, with its day, and they are told once', () => {
    const box = shopBox([mkRow('wood', 'Oak plank', { cost: 10, stock: 40 }), mkRow('stool', 'Oak stool', { price: 45, stock: 0 })], { people: [person('mai', 'member')] })
    box.patch('house', 'house', { places: ['+making'] })
    setMake(box, 'stool', { as: 'made', parts: [{ row: 'wood', n: 2 }] })
    const run = writeMake(box, { row: 'stool', n: 3, who: 'mai', due: '2030-05-01' }); if (!run.ok) throw new Error(run.why)
    const mine = () => workOf(box, 'mai').filter((one) => one.of === 'make')
    expect(mine().map((one) => [one.title, one.due, canTick(one)])).toEqual([['Make 3 × Oak stool', '2030-05-01', false]])
    expect(box.all('notice').map((one) => [one.to, one.words, one.on])).toEqual([['mai', 'asks you to make 3 × Oak stool', { of: 'make', id: run.make.id }]])
    startMake(box, run.make.id); expect(mine()).toHaveLength(1)
    finishMake(box, run.make.id, { done: 3 }); expect(mine()).toHaveLength(0); expect(workOf(box, box.me).filter((one) => one.of === 'make')).toHaveLength(0)
  })
})

describe('a page nobody turned on', () => {
  it('stays out of the menu, and an agent that plans a run says that the page is off', () => {
    const box = shopBox([mkRow('wood', 'Oak plank', { cost: 10, stock: 40 }), mkRow('stool', 'Oak stool', { price: 45, stock: 0 })], { people: [person('scout', 'member', { agent: true })] })
    setMake(box, 'stool', { as: 'made', parts: [{ row: 'wood', n: 2 }] })
    expect(isOn(box.one('house', 'house')!, 'making')).toBe(false)
    expect(act(box, 'scout', 'slip', { do: 'make', what: 'row/stool', count: 2 }).text).toContain('The page Making is switched off here')
    box.patch('house', 'house', { places: ['+making'] })
    expect(act(box, 'scout', 'slip', { do: 'make', what: 'row/stool', count: 2 }).text).not.toContain('switched off')
  })
})
