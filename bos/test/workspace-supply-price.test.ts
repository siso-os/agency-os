// Our selling price, changed beside a supplier's line: the same floors, the same sign-off and the same way back as a price changed in Products. Synthetic.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Change, Row, Supply, SupplyLine, Table } from '../workspace/src/base/model.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { applyRun, reverse } from '../workspace/src/prices/batch.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { lastChange, theirRetail, weighPrices } from '../workspace/src/supply/our-price.ts'
import { take } from '../workspace/src/supply/pairs.ts'
import { goodsOf, workOf } from '../workspace/src/supply/work.ts'
import { came, open as openServer, shutAll } from './workspace-ways-kit.ts'

const NOW = new Date('2027-03-03T10:00:00').getTime(), DAY = 86_400_000, base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'EUR' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'from', name: 'From', type: 'link', to: 'sellers' }], stock: { field: 'here', from: 'from', cost: 'cost', moves: [] }, sell: { price: 'price', code: 'code' } } as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const row = (id: string, table: string, values: Row['values'], more: Partial<Row> = {}): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'me', at: 1, made: 1, ...more })
const ROWS = [row('mug', 'goods', { code: 'MUG', price: 10, cost: 6 }), row('pan', 'goods', { code: 'PAN', price: 100, cost: 50 }, { priceRule: { floor: 9000 } }), row('jug', 'goods', { code: 'JUG', price: 20, cost: 8 }), row('Quay', 'sellers', {}), row('Mill', 'sellers', {})]
const list = (seller: string, lines: SupplyLine[], more: Partial<Supply> = {}): Supply => ({ id: `list-${seller}`, name: 'List', seller, way: 'file', currency: 'EUR', lines, read: Date.now(), reads: [], changes: [], by: 'me', at: 1, ...more })
const LISTS = () => [list('Quay', [{ code: 'Q1', name: 'mug', left: 8, price: 600, sell: 1100 }, { code: 'Q2', name: 'pan', left: 2, price: 5000, sell: 9500 }]), list('Mill', [{ code: 'M2', name: 'pan', left: 1, price: 5100, sell: 9900 }])]
const open = () => { const box = new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), table: [GOODS, SELLERS], row: ROWS, supply: LISTS() }); take(box, [{ seller: 'Quay', code: 'Q1', row: 'mug' }, { seller: 'Quay', code: 'Q2', row: 'pan' }, { seller: 'Mill', code: 'M2', row: 'pan' }]); return box }
const may = () => true, price = (box: Box, id: string) => box.one('row', id)!.values.price
const weigh = (box: Box, typed: Record<string, string>, more: Partial<Parameters<typeof weighPrices>[3]> = {}) => weighPrices(box, thingsOf(box), new Map(Object.entries(typed)), { reason: 'Beside their list', large: false, may, ...more })
const why = (all: ReturnType<typeof weigh>) => Object.fromEntries(all.lines.map((one) => [one.one.id, one.why ?? (one.same ? 'same' : 'goes')]))

beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW, toFake: ['Date'] }) })
afterEach(async () => { vi.useRealTimers(); await shutAll() })

describe('what a typed price would do', () => {
  it('weighs each line by itself: one goes, one is under its floor, one is left as it is', () => {
    const box = open(), all = weigh(box, { mug: '10.50', pan: '80' })
    expect(why(all)).toEqual({ mug: 'goes', pan: 'floor', jug: 'same' }); expect(all.run.lines.map((one) => one.row)).toEqual(['mug']); expect(all.stopped).toBe(1)
    expect([price(box, 'mug'), box.all('priceRun')]).toEqual([10, []])
  })
  it('never sells under what it cost, whatever is ticked', () => { expect(why(weigh(open(), { mug: '5' }, { large: true }))).toMatchObject({ mug: 'cost' }) })
  it('what is no amount changes nothing and says so', () => { const all = weigh(open(), { mug: 'soon', jug: '20' }); expect(why(all)).toMatchObject({ mug: 'unread', jug: 'same' }); expect(all.run.lines).toEqual([]) })
  it('a move of more than usual waits for somebody to say yes to it, a floor does not open with it', () => {
    const box = open(), first = weigh(box, { mug: '10.50', jug: '40' }); expect([first.large, first.run.lines.map((one) => one.row)]).toEqual([1, ['mug']])
    const yes = weigh(box, { mug: '10.50', jug: '40', pan: '20' }, { large: true }); expect(yes.run.lines.map((one) => one.row).sort()).toEqual(['jug', 'mug']); expect(why(yes)).toMatchObject({ pan: 'floor' })
  })
  it('whoever may not set prices changes none', () => { const all = weigh(open(), { mug: '10.50' }, { may: () => false }); expect(all.run.lines).toEqual([]); expect(why(all)).toMatchObject({ mug: 'may' }) })
})

describe('one press, and one press back', () => {
  it('many go in one entry of the price ledger, and all of them come back', () => {
    const box = open(), { run } = weigh(box, { mug: '10.50', jug: '21' }); expect(applyRun(box, run)).toBeUndefined()
    expect([price(box, 'mug'), price(box, 'jug'), box.all('priceRun').length]).toEqual([10.5, 21, 1]); expect(applyRun(box, reverse(run, box.me))).toBeUndefined(); expect([price(box, 'mug'), price(box, 'jug')]).toEqual([10, 20])
  })
  it('one of them comes back by itself for seven days, and not over what somebody set since', () => {
    const box = open(), { run } = weigh(box, { mug: '10.50', jug: '21' }); applyRun(box, run)
    const last = lastChange(box, 'mug')!; expect(last.back.lines.map((one) => one.row)).toEqual(['mug']); applyRun(box, last.back); expect([price(box, 'mug'), price(box, 'jug')]).toEqual([10, 21]); expect(lastChange(box, 'mug')).toBeUndefined()
    vi.setSystemTime(NOW + 8 * DAY); expect(lastChange(box, 'jug')).toBeUndefined()
  })
})

describe('the shop price suppliers name', () => {
  const good = (box: Box, id: string) => goodsOf(box, workOf(box, Date.now())).find((one) => one.row === id)!
  it('is there to take where all who name one agree', () => { const box = open(); expect(theirRetail(good(box, 'mug'), 'EUR')).toEqual({ cents: 1100 }); expect(theirRetail(good(box, 'pan'), 'EUR')).toEqual({ why: 'apart' }); expect(theirRetail(good(box, 'mug'), 'VND')).toEqual({ why: 'none' }) })
  it('is not taken from a match that looks wrong', () => { const box = open(), one = good(box, 'mug'); expect(theirRetail({ theirs: one.theirs.map((each) => ({ ...each, heap: 'doubt' as const })) }, 'EUR')).toEqual({ why: 'doubt' }) })
})

describe('the server', () => {
  const setup = async () => {
    vi.useRealTimers(); const os = await openServer(), { box } = os
    for (const one of [GOODS, SELLERS]) box.put('table', { ...one, by: 'ann' }); for (const one of ROWS) box.put('row', { ...one, by: 'ann' }); for (const one of LISTS()) box.put('supply', { ...one, by: 'ann' })
    const role = (id: string, change: string[]) => box.put('role', { ...draftOf(box, 'sales', false), id, order: 1, by: 'ann', at: 1, tables: { goods: { sees: 'all' as const, ...(change.length ? { change: true } : {}) } } } as never)
    role('looks', []); box.patch('person', 'bob', { roles: ['looks'] }); await box.settled()
    // What their browser would send: the ledger entry and the products, in one go.
    const sent = (me: string, typed: Record<string, string>, bend: (all: Change[]) => Change[] = (all) => all) => { const theirs = new Box(memorySource(), { ...bare({ name: 'Shop', currency: box.one('house', 'house')!.currency }, { id: me, name: me }), table: box.all('table'), row: box.all('row') }); let step: Change[] = []; theirs.heed((all) => { step = all }, true); applyRun(theirs, weigh(theirs, typed, { reason: 'Beside their list' }).run); return bend(step) }
    return { os, box, sent }
  }
  it('takes a whole change from whoever sets prices, and keeps it in the ledger in their name', async () => {
    const { os, box, sent } = await setup(), step = sent('ann', { mug: '10.50' }); expect(step.length).toBeGreaterThan(1); expect((await (await came(os, 'ann')).put(...step)).status).toBe(200)
    expect(price(box, 'mug')).toBe(10.5); expect(box.all('priceRun')).toEqual([expect.objectContaining({ by: 'ann' })])
  })
  it('turns away one who only looks, and one that was bent under the floor on its way', async () => {
    const { os, box, sent } = await setup(); expect((await (await came(os, 'bob')).put(...sent('bob', { mug: '10.50' }))).status).not.toBe(200)
    const low = sent('ann', { pan: '95' }, (all) => JSON.parse(JSON.stringify(all).replaceAll('9500', '4000').replaceAll('"price":95', '"price":40')) as Change[]); expect(JSON.stringify(low)).toContain('4000'); expect((await (await came(os, 'ann')).put(...low)).status).not.toBe(200)
    expect([price(box, 'mug'), price(box, 'pan'), box.all('priceRun')]).toEqual([10, 100, []])
  })
})
