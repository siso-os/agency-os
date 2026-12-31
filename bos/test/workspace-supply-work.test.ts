// @vitest-environment jsdom
// Suppliers' lists beside ours: which heap a code is on, what a yes, a no and a second look leave behind, what is different since the last time, and what
// somebody who may not see a cost gets of it.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Pair, Row, Supply, SupplyLine, Table } from '../workspace/src/base/model.ts'
import { asThem } from '../workspace/src/roles/open.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { addList, changed, healthOf, readWrong, renewList, wrongSince } from '../workspace/src/supply/lists.ts'
import { shrunk } from '../workspace/src/supply/hold.ts'
import { keep, letGo, pairId, refuse, standsAt, take } from '../workspace/src/supply/pairs.ts'
import type { List } from '../workspace/src/supply/read.ts'
import { goodsOf, workOf } from '../workspace/src/supply/work.ts'
import { letIn } from './supply-fixture.ts'

const NOW = new Date('2027-03-03T10:00:00').getTime(), DAY = 86_400_000
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW }) })
const base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'EUR' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'brand', name: 'Brand', type: 'text' }, { id: 'model', name: 'Model', type: 'text' }, { id: 'colour', name: 'Colour', type: 'text' }, { id: 'from', name: 'From', type: 'link', to: 'sellers' }], stock: { field: 'here', from: 'from', cost: 'cost', moves: [] }, sell: { price: 'price', code: 'code', brand: 'brand' } } as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'me', at: 1, made: 1 })
const OURS = [row('mug', 'goods', { name: 'Kelda mug K-200 red', brand: 'Kelda', model: 'K-200', colour: 'red', code: '4006381333931', cost: 4, here: 3 }), row('pan', 'goods', { name: 'Kelda pan P-24 24 cm', brand: 'Kelda', model: 'P-24', cost: 10 }), row('jug', 'goods', { name: 'Orrin jug 1.5 L', brand: 'Orrin', cost: 8, here: 0 })]
const open = (more: Row[] = []) => new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), table: [GOODS, SELLERS], row: [...OURS, row('Quay', 'sellers', {}), row('Mill', 'sellers', {}), ...more] })
const read = (lines: SupplyLine[], more: Partial<List> = {}): List => ({ head: 1, headings: ['Code'], map: { code: 'Code' }, sure: ['code'], currency: 'EUR', lines, odd: [], twice: [], made: false, prices: false, ...more })
const LINES: SupplyLine[] = [{ code: 'Q1', name: 'Mug red', bars: '4006381333931', left: 8, price: 420 }, { code: 'Q2', name: 'Kelda pan P-24', brand: 'Kelda', model: 'P-24', left: 0, price: 900 }, { code: 'Q3', name: 'Garden hose 20 m', left: 5, price: 1500 }]
const list = (box: Box, seller = 'Quay', lines = LINES, more: Partial<Supply> = {}) => { const one = box.put('supply', letIn(addList(box, { name: 'List', seller, way: 'file' }, read(lines)))); return Object.keys(more).length ? box.put('supply', { ...one, ...more }) : one }
const work = (box: Box) => workOf(box, Date.now()), heap = (box: Box, code: string, seller = 'Quay') => work(box).byKey.get(`${seller}/${code}`)?.heap, stands = (box: Box, code: string) => standsAt(box.one('pair', pairId('Quay', code)))

describe('which heap', () => {
  it('puts the same bars and the same model with the sure ones, and what is like nothing with none', () => {
    const box = open(); list(box)
    expect(['Q1', 'Q2', 'Q3'].map((code) => heap(box, code))).toEqual(['sure', 'sure', 'none']); expect(work(box).byKey.get('Quay/Q1')!.found!.row).toBe('mug')
  })
  it('a taken one is ours, and the page of our things has it with its price against what it cost', () => {
    const box = open(); list(box); expect(take(box, [{ seller: 'Quay', code: 'Q1', row: 'mug', how: 'barcode', score: 100 }])).toEqual({ done: [expect.objectContaining({ code: 'Q1' })], held: [] })
    expect(heap(box, 'Q1')).toBe('held'); const good = goodsOf(box, work(box)).find((one) => one.row === 'mug')!
    expect(good).toMatchObject({ name: 'Kelda mug K-200 red', here: true, own: 3, best: { cents: 420, currency: 'EUR' }, vs: 500 })
    expect(goodsOf(box, work(box)).filter((one) => !one.row).map((one) => one.code).sort()).toEqual(['Q2', 'Q3'])
  })
  it('refused is not said again, and what was wrong is learnt for that supplier alone', () => {
    const box = open(); list(box); list(box, 'Mill'); refuse(box, { seller: 'Quay', code: 'Q2' }, 'pan', ['model'])
    expect(heap(box, 'Q2')).toBe('none'); expect(heap(box, 'Q2', 'Mill')).toBe('sure')
  })
  it('one that was matched and no longer looks right is doubtful, until somebody says it is right', () => {
    const box = open(), one = list(box); take(box, [{ seller: 'Quay', code: 'Q2', row: 'pan', how: 'model', score: 95 }]); expect(heap(box, 'Q2')).toBe('held')
    renewList(box, one.id, read([{ ...LINES[1]!, name: 'Kelda pan P-28 28 cm', model: 'P-28' }])); expect(heap(box, 'Q2')).toBe('doubt')
    keep(box, { seller: 'Quay', code: 'Q2' }, 'pan'); expect(heap(box, 'Q2')).toBe('held'); expect(stands(box, 'Q2').held).toMatchObject({ row: 'pan', kept: true })
  })
  it('one chosen by hand is not doubted, unless our thing is gone', () => {
    const box = open(); list(box); take(box, [{ seller: 'Quay', code: 'Q3', row: 'jug' }]); expect(heap(box, 'Q3')).toBe('held')
    box.drop('row', 'jug'); expect(work(box).byKey.get('Quay/Q3')).toMatchObject({ heap: 'doubt', gone: true })
  })
  it('a sale does not make it work everything out again, a new code on our thing does', () => {
    const box = open(); list(box); const { index } = work(box); box.patch('row', 'mug', { values: { ...box.one('row', 'mug')!.values, here: 2 } }); expect(work(box).index).toBe(index)
    box.patch('row', 'mug', { values: { ...box.one('row', 'mug')!.values, code: '20001' } }); expect(work(box).index).not.toBe(index); expect(heap(box, 'Q1')).not.toBe('sure')
  })
  it('a list that is not used says nothing, and one that is too old is to be asked again', () => {
    const box = open(), one = list(box, 'Quay', LINES, { days: 7 }); take(box, [{ seller: 'Quay', code: 'Q1', row: 'jug' }]); vi.setSystemTime(NOW + 8 * DAY)
    expect(goodsOf(box, work(box)).find((good) => good.row === 'jug')).toMatchObject({ here: false, ask: true }); expect(healthOf(box.one('supply', one.id)!, Date.now())).toBe('old')
    box.patch('supply', one.id, { off: true }); expect(work(box).theirs).toEqual([])
  })
  it('two lists of one supplier are read together: the count from the one that counts, the price from whichever says it', () => {
    const box = open(); list(box, 'Quay', [{ code: 'Q1', name: 'Mug', left: 8 }]); list(box, 'Quay', [{ code: 'Q1', name: 'Mug, red', price: 410 }], { prices: true })
    expect(work(box).byKey.get('Quay/Q1')!.line).toMatchObject({ left: 8, price: 410 }); expect(work(box).theirs).toHaveLength(1)
  })
})

describe('what was said', () => {
  it('one thing has one code at a supplier: the second is told, and only takes its place when somebody says so', () => {
    const box = open(); list(box); take(box, [{ seller: 'Quay', code: 'Q1', row: 'mug' }]); const again = take(box, [{ seller: 'Quay', code: 'Q3', row: 'mug' }])
    expect(again).toEqual({ done: [], held: [{ take: { seller: 'Quay', code: 'Q3', row: 'mug' }, by: 'Q1' }] }); expect(stands(box, 'Q3').held).toBeUndefined()
    take(box, [{ seller: 'Quay', code: 'Q3', row: 'mug' }], true); expect(stands(box, 'Q1').held).toBeUndefined(); expect(stands(box, 'Q3').held!.row).toBe('mug')
    expect(take(box, [{ seller: 'Mill', code: 'Q3', row: 'mug' }]).done).toHaveLength(1)
  })
  it('two in one go that want the same thing: the first has it', () => { const box = open(); const out = take(box, [{ seller: 'Quay', code: 'Q1', row: 'mug' }, { seller: 'Quay', code: 'Q3', row: 'mug' }]); expect(out.done).toHaveLength(1); expect(out.held[0]!.by).toBe('Q1') })
  it('every word stays, and a whole take is one step of undo', () => {
    const box = open(); take(box, [{ seller: 'Quay', code: 'Q1', row: 'mug' }, { seller: 'Quay', code: 'Q2', row: 'pan' }]); expect(box.all('pair')).toHaveLength(2); box.undo(); expect(box.all('pair')).toHaveLength(0)
    take(box, [{ seller: 'Quay', code: 'Q1', row: 'mug' }]); letGo(box, { seller: 'Quay', code: 'Q1' }, 'mug'); refuse(box, { seller: 'Quay', code: 'Q1' }, 'mug'); take(box, [{ seller: 'Quay', code: 'Q1', row: 'mug' }])
    expect(box.one('pair', pairId('Quay', 'q1 '))!.steps.map((one) => one.to)).toEqual(['held', 'off', 'refused', 'held']); expect(stands(box, 'Q1').not.size).toBe(0)
  })
})

describe('what is different since the last time', () => {
  it('says each thing once, and nothing the first time', () => {
    const box = open(), one = list(box); expect(one.changes).toEqual([])
    renewList(box, one.id, read([{ ...LINES[0]!, left: 0, price: 450 }, { ...LINES[1]!, left: 4 }, { code: 'Q9', name: 'Bowl', left: 2 }]), undefined, true)
    expect(box.one('supply', one.id)!.changes.map(({ code, what, was, now }) => [code, what, was, now])).toEqual([['Q1', 'out', 8, 0], ['Q1', 'price', 420, 450], ['Q2', 'back', 0, 4], ['Q9', 'new', undefined, 2], ['Q3', 'gone', 5, undefined]])
  })
  it('a word that became a number is no news of being back', () => { expect(changed([{ code: 'a', name: 'A', has: true, said: 'in stock' }], [{ code: 'a', name: 'A', left: 3 }], 1)).toMatchObject([{ what: 'left', was: 'in stock', now: 3 }]) })
  it('a list that lost more than half of itself is looked at first', () => { const many = Array.from({ length: 30 }, (_, n) => ({ code: String(n), name: 'x' })); expect(shrunk(many, many.slice(0, 14))).toBe(true); expect(shrunk(many, many.slice(0, 15))).toBe(false); expect(shrunk(many.slice(0, 5), [])).toBe(false) })
  it('what could not be read keeps what it said, and says since when', () => {
    const box = open(), one = list(box), bad = readWrong(readWrong(one, 'gone', { by: 'server', at: NOW + DAY }), 'slow', { by: 'server', at: NOW + 2 * DAY })
    expect(bad.lines).toBe(one.lines); expect(bad.read).toBe(NOW); expect([healthOf(bad, NOW), wrongSince(bad)]).toEqual(['wrong', NOW + DAY])
  })
})

describe('who sees and says it', () => {
  it('whoever does not see a cost sees the lists without one', () => {
    const box = open(); list(box); box.put('role', { ...draftOf(box, 'warehouse', false), id: 'w', order: 1, by: 'me', at: 1 }); const theirs = asThem(box, { role: 'w' })!.box
    const seen = theirs.all('supply')[0]!; expect(seen.lines.map((one) => one.left)).toEqual([8, 0, 5]); expect(JSON.stringify(seen)).not.toContain('420')
  })
  it('what was said about a code is in the name of whoever said it, and stays', () => {
    const box = open(), here = { one: box.one.bind(box), all: box.all.bind(box) } as never, me = box.me, pair: Pair = { id: 'p', seller: 'Quay', code: 'Q1', steps: [{ id: 's', to: 'held', row: 'mug', by: me, at: NOW - 2 * 3_600_000 }], by: me, at: 1 }; box.put('pair', pair)
    const ask = (now: Pair | null) => mayWrite(here, me, { of: 'pair', was: pair, now } as never)
    expect(ask({ ...pair, steps: [...pair.steps, { id: 't', to: 'off', row: 'mug', by: me, at: NOW }] })).toBe(true)
    expect(ask({ ...pair, steps: [...pair.steps, { id: 't', to: 'off', row: 'mug', by: 'tom', at: NOW }] })).not.toBe(true)
    expect(ask({ ...pair, steps: [{ ...pair.steps[0]!, row: 'pan' }] })).not.toBe(true); expect(ask(null)).not.toBe(true)
  })
})
