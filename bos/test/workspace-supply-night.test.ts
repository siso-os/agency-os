// What the night prepared waits for a person in the morning. It changes no match and no price; only where an owner said so are proven matches taken. Synthetic.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { House, Night, Pair, Row, Supply, SupplyLine, Table } from '../workspace/src/base/model.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { openLists } from '../workspace/src/server/lists.ts'
import { NotThere } from '../workspace/src/server/reach.ts'
import { applyMatchChanges, planBulkUndo } from '../workspace/src/supply/bulk.ts'
import { nightCodes, nightId, putAside, tookStill } from '../workspace/src/supply/night.ts'
import { pairId, refuse, standsAt, take } from '../workspace/src/supply/pairs.ts'
import { withPrices, workOf } from '../workspace/src/supply/work.ts'
import { AT, came, edit, open as openServer, shutAll } from './workspace-ways-kit.ts'

const DAY = 86_400_000, NOW = new Date('2027-03-03T05:20:00').getTime(), base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'EUR' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'brand', name: 'Brand', type: 'text' }, { id: 'model', name: 'Model', type: 'text' }, { id: 'from', name: 'From', type: 'link', to: 'sellers' }], stock: { field: 'here', from: 'from', cost: 'cost', moves: [] }, sell: { price: 'price', code: 'code', brand: 'brand' } } as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'me', at: 1, made: 1 })
const ROWS = [row('pan', 'goods', { name: 'Kelda pan P-24', brand: 'Kelda', model: 'P-24', price: 20, cost: 9 }), row('jug', 'goods', { name: 'Orrin jug J-15', brand: 'Orrin', model: 'J-15', price: 18, cost: 8 }), row('Quay', 'sellers', { name: 'Quayside Trading' })]
const line = (code: string, name: string, brand: string, model: string, price: number): SupplyLine => ({ code, name, brand, model, left: 4, price })
const PAN = line('Q1', 'Kelda pan P-24', 'Kelda', 'P-24', 900), JUG = line('Q2', 'Orrin jug J-15', 'Orrin', 'J-15', 800), TRAY = line('Q3', 'Bamboo tray', 'Tarn', 'T-9', 300), VASE = line('Q4', 'Clay vase', 'Tarn', 'V-2', 400), WRONG = { ...JUG, name: 'Orrin jug J-19', model: 'J-19' }
const csv = (lines: SupplyLine[]) => ['Code,Name,Brand,Model,Stock,Price', ...lines.map((one) => [one.code, one.name, one.brand, one.model, one.left, (one.price! / 100).toFixed(2)].join(','))].join('\n')
const list = (lines: SupplyLine[]): Supply => ({ id: 'list', name: 'List', seller: 'Quay', way: 'link', url: 'https://quay.example/list.csv', daily: true, currency: 'EUR', lines, read: NOW - DAY, reads: [{ id: 'r1', at: NOW - DAY, by: 'server', many: lines.length }], changes: [], by: 'me', at: 1 })
const held = (code: string, to: string): Pair => ({ id: pairId('Quay', code), seller: 'Quay', code, by: 'me', at: 1, steps: [{ id: `s-${code}`, to: 'held', row: to, how: 'model', by: 'me', at: NOW - 9 * DAY }] })
const open = (lines: SupplyLine[], pair: Pair[] = [], house: Partial<House> = {}) => { const start = bare({ name: 'Shop', currency: 'EUR' }); return new Box(memorySource(), { ...start, house: [{ ...start.house![0]!, ...house }], table: [GOODS, SELLERS], row: ROWS, supply: [list(lines)], pair }) }
const night = async (box: Box, says: SupplyLine[] | NotThere) => { await openLists({ box, inTurn: (run) => run(), reach: async (at) => { if (says instanceof NotThere) throw says; return { bytes: new TextEncoder().encode(csv(says)) as Uint8Array<ArrayBuffer>, type: 'text/csv', at } } }).look(Date.now()) }
const ready = (box: Box, later = false) => nightCodes(box.all('night'), withPrices(workOf(box, Date.now())), later).map((one) => one.code).sort(), on = (box: Box, code: string) => standsAt(box.one('pair', pairId('Quay', code))).held?.row
const prices = (box: Box) => box.all('row').map((one) => one.values.price)

beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW, toFake: ['Date'] }) })
afterEach(async () => { vi.useRealTimers(); await shutAll() })

describe('the night prepares', () => {
  it('what the list has new, and nothing it had before; no match and no price is changed', async () => {
    const box = open([JUG, TRAY]), was = prices(box); await night(box, [JUG, TRAY, PAN, VASE]); expect(box.one('supply', 'list')!.lines).toHaveLength(4)
    expect(box.one('night', nightId('Quay'))).toMatchObject({ by: 'server', at: NOW, items: [{ code: 'Q1', what: 'match', row: 'pan' }, { code: 'Q4', what: 'new' }] }); expect(ready(box)).toEqual(['Q1', 'Q4']); expect(box.all('pair')).toEqual([]); expect(prices(box)).toEqual(was)
  })
  it('a match that no longer looks right since this list', async () => { const box = open([PAN, JUG], [held('Q1', 'pan'), held('Q2', 'jug')]); expect(ready(box)).toEqual([]); await night(box, [PAN, WRONG]); expect(box.one('night', nightId('Quay'))!.items).toEqual([{ code: 'Q2', what: 'doubt', row: 'jug', at: NOW }]); expect(on(box, 'Q2')).toBe('jug') })
  it('one closes by itself once it is answered or gone, stays the next night while it is so, and is not filed twice', async () => {
    const box = open([JUG, TRAY], [held('Q2', 'jug')]); await night(box, [JUG, TRAY, PAN, VASE]); take(box, [{ seller: 'Quay', code: 'Q1', row: 'pan' }]); expect(ready(box)).toEqual(['Q4'])
    vi.setSystemTime(NOW + DAY); await night(box, [JUG, TRAY, PAN, VASE]); expect(box.one('night', nightId('Quay'))!.items).toEqual([{ code: 'Q4', what: 'new', at: NOW }]); vi.setSystemTime(NOW + 2 * DAY); await night(box, [JUG, TRAY, PAN, { ...VASE, left: 0 }]); expect(ready(box)).toEqual([])
  })
  it('one that was put aside stays aside, and comes back with something new to say', async () => {
    const box = open([JUG, TRAY], [held('Q2', 'jug')]); await night(box, [JUG, TRAY, PAN, VASE]); const pan = workOf(box, Date.now()).byKey.get('Quay/Q1')!; expect(putAside(box, [pan], true)).toBe(1); expect([ready(box), ready(box, true)]).toEqual([['Q4'], ['Q1']]); expect(putAside(box, [pan], true)).toBe(0)
    vi.setSystemTime(NOW + DAY); await night(box, [JUG, TRAY, PAN, VASE]); expect(ready(box, true)).toEqual(['Q1'])
    refuse(box, pan, 'pan'); vi.setSystemTime(NOW + 2 * DAY); await night(box, [JUG, TRAY, PAN, VASE]); expect(ready(box, true)).toEqual([]); putAside(box, [workOf(box, Date.now()).byKey.get('Quay/Q4')!], true); putAside(box, [workOf(box, Date.now()).byKey.get('Quay/Q4')!], false); expect(ready(box)).toContain('Q4')
  })
  it('nothing where the list could not be read, or is a supplier’s first', async () => { const box = open([JUG]); await night(box, new NotThere('gone' as never)); expect(box.all('night')).toEqual([]); const first = open([]); await night(first, [PAN, JUG]); expect(first.all('night')).toEqual([]) })
})

describe('only where an owner has said so', () => {
  it('proven matches are taken and can be put back in one go; a price that moved is never', async () => {
    const box = open([JUG, TRAY], [], { nightMatches: true }), was = prices(box); await night(box, [{ ...JUG, price: 1900 }, TRAY, PAN, VASE]); expect([on(box, 'Q1'), on(box, 'Q2')]).toEqual(['pan', 'jug']); expect(prices(box)).toEqual(was); expect(ready(box)).toEqual(['Q4'])
    const took = tookStill(box, box.all('night'), NOW)[0]!; expect(took.n).toBe(2); expect(box.one('pair', pairId('Quay', 'Q1'))!.steps[0]!.by).toBe('server')
    applyMatchChanges(box, planBulkUndo(box, box.me, { batch: took.batch }).changes); expect([on(box, 'Q1'), on(box, 'Q2')]).toEqual([undefined, undefined]); expect(tookStill(box, box.all('night'), NOW)).toEqual([])
  })
  it('one of which both sides say something else is not', async () => { const box = open([TRAY], [], { nightMatches: true }); await night(box, [TRAY, { ...PAN, name: 'Kelda pan P-24 28 cm', brand: 'Orrin' }]); expect(on(box, 'Q1')).toBeUndefined() })
})

describe('on the server', () => {
  async function setup(byName = true) {
    vi.useRealTimers(); const os = await openServer(undefined, byName ? { who: (req) => req.headers.get('user') } : {}), { box } = os
    for (const one of [GOODS, SELLERS]) box.put('table', { ...one, by: 'ann' }); for (const one of ROWS) box.put('row', one); box.put('supply', { ...list([PAN, VASE]), by: 'ann', read: Date.now() }); box.put('night', { id: nightId('Quay'), seller: 'Quay', by: 'server', at: Date.now(), items: [{ code: 'Q1', what: 'match', row: 'pan', at: 5 }, { code: 'Q4', what: 'new', at: 5 }] })
    box.put('role', { ...draftOf(box, 'warehouse', false), id: 'matcher', order: 1, by: 'ann', at: 1, tables: { goods: { sees: 'all' as const, change: true }, sellers: { sees: 'all' as const } } }); box.put('role', { ...draftOf(box, 'warehouse', false), id: 'reader', order: 2, by: 'ann', at: 1, tables: { goods: { sees: 'all' as const } } })
    box.patch('person', 'bob', { roles: ['matcher'] }); box.patch('person', 'gus', { access: 'member', roles: ['reader'] }); box.patch('person', 'cy', { roles: ['matcher'], exception: { rights: ['suppliers', 'tables.sellers.sees'], deny: ['goods.cost', 'goods.from'] } } as never); await box.settled()
    return { os, box, sees: async (who: string) => ((await (await os.fetch(new Request(`${AT}/api/all`, { headers: { user: who } }))).json()) as { held: { night?: Night[] } }).held.night ?? [] }
  }
  it('is told to whoever sees that supplier, and to nobody who may not know them', async () => { const { sees } = await setup(); expect(await sees('ann')).toHaveLength(1); expect(await sees('bob')).toHaveLength(1); expect(await sees('cy')).toEqual([]); expect(await sees('gus')).toEqual([]) })
  it('a person puts one aside in their own name, and writes nothing else in it', async () => {
    const { os, box } = await setup(false), was = box.one('night', nightId('Quay'))!, bob = await came(os, 'bob'), cy = await came(os, 'cy'), send = async (who: typeof bob, now: unknown) => (await who.put(edit('night', box.one('night', was.id)!, now as Night | null))).status, aside = (by: string, code = 'Q1') => ({ ...was, later: { [code]: { by, at: Date.now() } } })
    for (const [who, now] of [[cy, aside('cy')], [bob, aside('ann')], [bob, aside('bob', 'Q9')], [bob, { ...was, items: [] }], [bob, { ...was, took: { batch: 'x', n: 1, at: 1 } }], [bob, null]] as const) expect(await send(who, now)).not.toBe(200)
    expect(box.one('night', was.id)).toEqual(was); expect(await send(bob, aside('bob'))).toBe(200); expect(Object.keys(box.one('night', was.id)!.later!)).toEqual(['Q1'])
  })
})
