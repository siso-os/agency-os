// Real-server test for oversold ("sell-ahead") cost backfill when purchases arrive:
// sold 3 before stock arrives -> 2 arrive at one price -> cancelled draft purchase -> 1 arrives at another price ->
// later purchase does not overwrite (filled in once) -> 1 returned -> day-of-sale profit, return-day profit,
// net profit, shelf stock and accounting identity all hold to the cent. Also tests return before purchase arrives.
import { afterEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Change, Order, Row, Table } from '../workspace/src/base/model.ts'
import { cancel as cancelBuy, receive as receiveBuy, writeBuy } from '../workspace/src/buying/acts.ts'
import { bring, comeBack } from '../workspace/src/order-rules/acts.ts'
import { earnedOf, sumUp, within } from '../workspace/src/profit/earned.ts'
import { byBatch } from '../workspace/src/stock/goods.ts'
import { lotsOf } from '../workspace/src/stock/stock.ts'
import { came, open, shutAll } from './workspace-ways-kit.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { secondYes } from './second-yes.ts'

afterEach(() => shutAll())

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00Z`).getTime()

/** Capture changes produced by running a Box operation on a snapshot of the server's current state, then push through POST /api/changes. */
async function runThroughServer(
  os: Awaited<ReturnType<typeof open>>,
  browser: Awaited<ReturnType<typeof came>>,
  actor: string,
  fn: (box: Box) => void,
) {
  const held = structuredClone(os.box.all('table').length ? {
    house: os.box.all('house'),
    person: os.box.all('person'),
    role: os.box.all('role'),
    table: os.box.all('table'),
    row: os.box.all('row'),
    order: os.box.all('order'),
    bill: os.box.all('bill'),
    payment: os.box.all('payment'),
    batch: os.box.all('batch'),
    trip: os.box.all('trip'),
    piece: os.box.all('piece'),
    buy: os.box.all('buy'),
    supply: os.box.all('supply'),
    pair: os.box.all('pair'),
    productProposal: os.box.all('productProposal'),
    deed: os.box.all('deed'),
  } : {})
  const changes: Change[] = []
  const src = memorySource()
  const box = new Box(
    { ...src, write: async (batch) => { changes.push(...batch) } },
    held as never,
  )
  box.me = actor
  fn(box)
  await box.settled()
  if (!changes.length) return { status: 200, changes: [] }
  const res = await browser.put(...changes)
  return { status: res.status, why: res.why, changes }
}

describe('sell-ahead cost backfill through the real server', () => {
  it('sold 3 before stock arrives, 2 arrive at 1000, cancelled draft, 1 arrives at 1500, filled in once, 1 returned: profits and stock are exact', async () => {
    const os = await open()
    const ann = await came(os, 'ann')
    const bob = await came(os, 'bob')
    const currency = os.box.one('house', 'house')!.currency

    const goodsTable: Table = {
      id: 't_goods', name: 'Goods', one: 'Item', icon: 'Box', order: 1, by: 'ann', at: at('2026-12-01'), views: [],
      sell: { price: 'f_price' },
      stock: { field: 'f_left', cost: 'f_cost', moves: [] },
      fields: [
        { id: 'f_name', name: 'Name', type: 'text' },
        { id: 'f_price', name: 'Price', type: 'money', currency },
        { id: 'f_left', name: 'In stock', type: 'number' },
        { id: 'f_cost', name: 'Cost', type: 'money', currency },
      ],
    }
    const supTable: Table = {
      id: 't_sup', name: 'Suppliers', one: 'Supplier', icon: 'Truck', order: 2, by: 'ann', at: at('2026-12-01'), views: [],
      fields: [{ id: 'f_sname', name: 'Name', type: 'text' }],
    }
    const lamp: Row = {
      id: 'r_lamp', table: 't_goods', order: 1, by: 'ann', at: at('2026-12-01'), made: at('2026-12-01'),
      values: { f_name: 'Desk Lamp', f_price: 50, f_left: 0 },
    }
    const supA: Row = { id: 'sup_a', table: 't_sup', order: 1, by: 'ann', at: at('2026-12-01'), made: at('2026-12-01'), values: { f_sname: 'Supplier A' } }
    const supB: Row = { id: 'sup_b', table: 't_sup', order: 2, by: 'ann', at: at('2026-12-01'), made: at('2026-12-01'), values: { f_sname: 'Supplier B' } }

    const setup = await ann.put(
      { id: 'c1', of: 'table', item: goodsTable.id, was: null, now: goodsTable, by: 'ann', at: at('2026-12-01') },
      { id: 'c2', of: 'table', item: supTable.id, was: null, now: supTable, by: 'ann', at: at('2026-12-01') },
      { id: 'c3', of: 'row', item: lamp.id, was: null, now: lamp, by: 'ann', at: at('2026-12-01') },
      { id: 'c4', of: 'row', item: supA.id, was: null, now: supA, by: 'ann', at: at('2026-12-01') },
      { id: 'c5', of: 'row', item: supB.id, was: null, now: supB, by: 'ann', at: at('2026-12-01') },
    )
    expect(setup.status).toBe(200)

    // Enable batch tracking on Desk Lamp at 0 stock
    const batchInit = await runThroughServer(os, ann, 'ann', (box) => {
      byBatch(box, lamp.id, { by: 'first' })
    })
    expect(batchInit.status).toBe(200)

    // Day 1: Seller creates buy-for-sale order for 3 units @ 5000 each (= 15000) before any stock exists.
    const saleRes = await bob.say('POST', '/api/modules/orders/buy-for-sale', {
      action: 'place',
      newOrderId: 'ord_sa_1',
      who: 'Walk-in Buyer',
      currency,
      lines: [{ stock: lamp.id, supplierRow: supA.id, supplierName: 'Supplier A', count: 3, sellPrice: 5000 }],
    })
    expect(saleRes.status).toBe(200)
    const ord = os.box.one('order', 'ord_sa_1')!
    expect(ord.sellAhead).toBe(true)
    const saleDay = new Date(ord.at).toISOString().slice(0, 10)

    // Hand over the sale (confirmed -> ready -> over) BEFORE stock arrives!
    const handOver = await runThroughServer(os, ann, 'ann', (box) => {
      expect(bring(box, 'ord_sa_1', 'ready')).toBeUndefined()
      expect(bring(box, 'ord_sa_1', 'over')).toBeUndefined()
    })
    expect(handOver.status).toBe(200)
    expect(os.box.one('order', 'ord_sa_1')!.state).toBe('over')

    // Shelf shows level = -3, short = 3; profit has unknown cost (blind = 15000) before purchase arrives.
    const shelf0 = lotsOf(os.box, os.box.one('table', 't_goods')!, os.box.one('row', lamp.id)!)!
    expect(shelf0).toMatchObject({ level: -3, short: 3, value: 0 })
    const earned0 = earnedOf(os.box)
    expect(sumUp(earned0.facts)).toMatchObject({ net: 15000, blind: 15000, cost: 0, earned: 0 })

    // Purchase 1 arrives: 2 units @ 1000 each (= 2000).
    let buy1Id = ''
    const rcv1 = await runThroughServer(os, ann, 'ann', (box) => {
      const b1 = writeBuy(box, {
        from: supA.id, who: 'Supplier A', day: saleDay, order: 'ord_sa_1',
        lines: [{ id: 'bl1', stock: lamp.id, words: 'Desk Lamp', count: 2, price: 1000 }],
      })
      buy1Id = b1.id
      expect(receiveBuy(box, b1.id)).toBeUndefined()
    })
    expect(rcv1.status).toBe(200)

    // Shelf now level = -1, short = 1, value = 0. Still 1 unit uncovered -> sale cost STILL blind!
    const shelf1 = lotsOf(os.box, os.box.one('table', 't_goods')!, os.box.one('row', lamp.id)!)!
    expect(shelf1).toMatchObject({ level: -1, short: 1, value: 0 })
    expect(sumUp(earnedOf(os.box).facts)).toMatchObject({ net: 15000, blind: 15000, cost: 0, earned: 0 })

    // Cancelling Purchase 1 now MUST be refused because its 2 units already covered the oversold sale.
    const cancelUsed = await runThroughServer(os, ann, 'ann', (box) => {
      expect(cancelBuy(box, buy1Id, 'mistake')).toMatchObject({ why: 'sold' })
    })
    expect(cancelUsed.changes).toHaveLength(0)

    // Draft Purchase 2 (wrong supplier @ 1800) is cancelled before arrival -> must not cover the sale.
    const cancelledDraft = await runThroughServer(os, ann, 'ann', (box) => {
      const bCancel = writeBuy(box, {
        from: supB.id, who: 'Supplier B', day: saleDay, order: 'ord_sa_1',
        lines: [{ id: 'bl_c', stock: lamp.id, words: 'Desk Lamp', count: 1, price: 1800 }],
      })
      expect(cancelBuy(box, bCancel.id, 'supplier out of stock')).toBeUndefined()
    })
    expect(cancelledDraft.status).toBe(200)
    expect(lotsOf(os.box, os.box.one('table', 't_goods')!, os.box.one('row', lamp.id)!)!).toMatchObject({ level: -1, short: 1 })

    // Purchase 3 arrives: 1 unit @ 1500 -> finishes covering the 3rd unit!
    const rcv2 = await runThroughServer(os, ann, 'ann', (box) => {
      const b2 = writeBuy(box, {
        from: supB.id, who: 'Supplier B', day: saleDay, order: 'ord_sa_1',
        lines: [{ id: 'bl2', stock: lamp.id, words: 'Desk Lamp', count: 1, price: 1500 }],
      })
      expect(receiveBuy(box, b2.id)).toBeUndefined()
    })
    // It costs half as much again as the last one, so the other owner looks first (`prices/swing.ts`).
    expect(rcv2.status).toBe(202)
    const olga = await came(os, 'olga'), olgaAgrees = () => runThroughServer(os, olga, 'olga', (box) => { expect(agree(box, box.all('deed').find((one) => one.state === 'asks')!, undefined, true)).toBe('done') })
    expect((await olgaAgrees()).status).toBe(200)

    // Sale cost is now filled in: 2 * 1000 + 1 * 1500 = 3500; profit of that day = 15000 - 3500 = 11500!
    const shelf2 = lotsOf(os.box, os.box.one('table', 't_goods')!, os.box.one('row', lamp.id)!)!
    expect(shelf2).toMatchObject({ level: 0, short: 0, value: 0 })
    const earned2 = earnedOf(os.box)
    expect(sumUp(within(earned2.facts, saleDay, saleDay))).toMatchObject({ net: 15000, blind: 0, cost: 3500, earned: 11500 })

    // Later replenishment Purchase 4 arrives: 4 units @ 2000 -> sale cost was filled in ONCE and is NEVER overwritten!
    const rcv3 = await runThroughServer(os, ann, 'ann', (box) => {
      const b3 = writeBuy(box, {
        from: supA.id, who: 'Supplier A', day: saleDay,
        lines: [{ id: 'bl3', stock: lamp.id, words: 'Desk Lamp', count: 4, price: 2000 }],
      })
      expect(receiveBuy(box, b3.id)).toBeUndefined()
    })
    // A third more again.
    expect(rcv3.status).toBe(202)
    expect((await olgaAgrees()).status).toBe(200)
    expect(lotsOf(os.box, os.box.one('table', 't_goods')!, os.box.one('row', lamp.id)!)!).toMatchObject({ level: 4, short: 0, value: 8000 })
    expect(sumUp(earnedOf(os.box).facts)).toMatchObject({ net: 15000, blind: 0, cost: 3500, earned: 11500 })

    // Customer returns 1 unit to shelf -> goes back to Batch 2 @ 1500!
    const lineId = os.box.one('order', 'ord_sa_1')!.lines[0]!.id
    const ret = await runThroughServer(os, ann, 'ann', (box) => {
      expect(comeBack(box, 'ord_sa_1', [{ line: lineId, count: 1 }], { shelf: true, why: '1 not needed' })).toBeUndefined()
    })
    expect(ret.status).toBe(202)
    await secondYes(os, 'olga')

    // Verify final shelf, profit, and exact accounting identity:
    // Net sold: 2 @ 5000 = 10000; Net cost: 3500 - 1500 = 2000; Net earned: 8000; Stock left: 4*2000 + 1*1500 = 9500!
    const shelf3 = lotsOf(os.box, os.box.one('table', 't_goods')!, os.box.one('row', lamp.id)!)!
    expect(shelf3).toMatchObject({ level: 5, short: 0, value: 9500 })
    const earned3 = earnedOf(os.box)
    const totals = sumUp(earned3.facts)
    expect(totals).toMatchObject({ n: 2, sold: 15000, back: 5000, net: 10000, blind: 0, cost: 2000, earned: 8000 })
    expect(earned3.first + earned3.came - totals.cost! - earned3.losses.reduce((n, l) => n + l.cents, 0)).toBe(earned3.stock)
    expect(earned3.stock).toBe(9500)
  })

  it('handles a customer return BEFORE the purchase arrives so only net units need coverage and profit is never blind', async () => {
    const os = await open()
    const ann = await came(os, 'ann')
    const currency = os.box.one('house', 'house')!.currency

    const goodsTable: Table = {
      id: 't_goods2', name: 'Goods', one: 'Item', icon: 'Box', order: 1, by: 'ann', at: at('2026-12-01'), views: [],
      sell: { price: 'f_price' },
      stock: { field: 'f_left', cost: 'f_cost', moves: [] },
      fields: [
        { id: 'f_name', name: 'Name', type: 'text' },
        { id: 'f_price', name: 'Price', type: 'money', currency },
        { id: 'f_left', name: 'In stock', type: 'number' },
        { id: 'f_cost', name: 'Cost', type: 'money', currency },
      ],
    }
    const kettle: Row = {
      id: 'r_kettle', table: 't_goods2', order: 1, by: 'ann', at: at('2026-12-01'), made: at('2026-12-01'),
      values: { f_name: 'Kettle', f_price: 40, f_left: 0 },
    }
    const ord: Order = {
      id: 'ord_pre_ret', number: '1099', who: 'Cafe Buyer', currency, state: 'draft', steps: [], sellAhead: true,
      lines: [{ id: 'l_k', words: 'Kettle', count: 3, price: 4000, tax: '0', stock: kettle.id }],
      by: 'ann', at: at('2026-12-10'),
    }
    expect((await ann.put(
      { id: 'p1', of: 'table', item: goodsTable.id, was: null, now: goodsTable, by: 'ann', at: at('2026-12-01') },
      { id: 'p2', of: 'row', item: kettle.id, was: null, now: kettle, by: 'ann', at: at('2026-12-01') },
      { id: 'p3', of: 'order', item: ord.id, was: null, now: ord, by: 'ann', at: at('2026-12-10') },
    )).status).toBe(200)

    expect((await runThroughServer(os, ann, 'ann', (box) => {
      byBatch(box, kettle.id, { by: 'first' })
      expect(bring(box, ord.id, 'confirmed')).toBeUndefined()
      expect(bring(box, ord.id, 'ready')).toBeUndefined()
      expect(bring(box, ord.id, 'over')).toBeUndefined()
    })).status).toBe(200)
    expect(lotsOf(os.box, os.box.one('table', 't_goods2')!, os.box.one('row', kettle.id)!)!).toMatchObject({ level: -3, short: 3 })

    // Customer returns 1 unit BEFORE any purchase arrives!
    expect((await runThroughServer(os, ann, 'ann', (box) => {
      expect(comeBack(box, ord.id, [{ line: 'l_k', count: 1 }], { shelf: true, why: 'reduced to 2' })).toBeUndefined()
    })).status).toBe(202)
    await secondYes(os, 'olga')
    expect(lotsOf(os.box, os.box.one('table', 't_goods2')!, os.box.one('row', kettle.id)!)!).toMatchObject({ level: -2, short: 2 })

    // Supplier delivers 2 units @ 1100 -> covers the net 2 owed; shelf hits 0 and profit is exact & not blind.
    expect((await runThroughServer(os, ann, 'ann', (box) => {
      const b = writeBuy(box, {
        who: 'Kettle Supplier', day: '2026-12-12', order: ord.id,
        lines: [{ id: 'bk1', stock: kettle.id, words: 'Kettle', count: 2, price: 1100 }],
      })
      expect(receiveBuy(box, b.id)).toBeUndefined()
    })).status).toBe(200)

    const shelf = lotsOf(os.box, os.box.one('table', 't_goods2')!, os.box.one('row', kettle.id)!)!
    expect(shelf).toMatchObject({ level: 0, short: 0, value: 0 })
    const earned = earnedOf(os.box)
    const totals = sumUp(earned.facts)
    expect(totals).toMatchObject({ n: 2, sold: 12000, back: 4000, net: 8000, blind: 0, cost: 2200, earned: 5800 })
    expect(earned.first + earned.came - totals.cost! - earned.losses.reduce((n, l) => n + l.cents, 0)).toBe(earned.stock)
  })
})
