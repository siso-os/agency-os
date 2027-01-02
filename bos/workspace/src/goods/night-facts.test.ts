// What a night may fill in, and what it must leave alone. All of it made up.
import { describe, expect, it } from 'vitest'
import { bare } from '../bare.ts'
import { Box } from '../base/box.ts'
import { memorySource } from '../base/browser.ts'
import type { Field, Held, Pair, Row, Supply, SupplyLine, Table } from '../base/model.ts'
import { judge, sees } from '../server/sight.ts'
import { pairId } from '../supply/pairs.ts'
import { byProduct, cellOf, emptyAgain, fillFacts, filledIn, nameOf, printed, type OutsideFacts } from './night-facts.ts'
import { catalogue, takeBack } from './runs.ts'

const NOW = Date.now(), base = { by: 'me', at: 1 }
const COLS: Field[] = [
  { id: 'name', name: 'Tên', type: 'text' }, { id: 'code', name: 'Mã hàng', type: 'text' }, { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' }, { id: 'cost', name: 'Giá vốn', type: 'money', currency: 'VND' }, { id: 'left', name: 'Tồn', type: 'number' },
  { id: 'brand', name: 'Thương hiệu', type: 'text' }, { id: 'group', name: 'Nhóm', type: 'text' }, { id: 'from', name: 'Nhà cung cấp', type: 'link', to: 'sellers' },
  { id: 'unit', name: 'Đơn vị tính', type: 'text' }, { id: 'hue', name: 'Màu sắc', type: 'text' }, { id: 'made', name: 'Chất liệu', type: 'text' }, { id: 'kg', name: 'Trọng lượng (kg)', type: 'text' }, { id: 'watt', name: 'Công suất (W)', type: 'number' }, { id: 'bar', name: 'Mã vạch', type: 'text' }, { id: 'words', name: 'Mô tả', type: 'long' }, { id: 'note', name: 'Xuất xứ', type: 'choice', options: [{ id: 'it', label: 'Ý', tone: 'grey' } as never] },
]
const GOODS: Table = { ...base, id: 'goods', name: 'Goods', one: 'thing', icon: '', order: 1, views: [], fields: COLS, stock: { field: 'left', cost: 'cost', from: 'from', moves: [] }, sell: { price: 'price', code: 'code', brand: 'brand', group: 'group', words: 'words', barcode: 'bar' } }
const SELLERS: Table = { ...base, id: 'sellers', name: 'Suppliers', one: 'supplier', icon: '', order: 2, views: [], fields: [{ id: 'n', name: 'Name', type: 'text' }] }
const thing = (id: string, values: Row['values'] = {}): Row => ({ ...base, made: 1, id, table: 'goods', order: 1, values: { name: `Thing ${id}`, code: id.toUpperCase(), price: 10, ...values } })
const line = (code: string, more: Partial<SupplyLine> = {}): SupplyLine => ({ code, name: `Thing ${code}`, ...more })
const list = (lines: SupplyLine[], seller = 'quay'): Supply => ({ ...base, id: `list-${seller}`, name: 'List', seller, way: 'file', currency: 'VND', lines, read: NOW, reads: [], changes: [] })
const pair = (code: string, row: string, how: Pair['steps'][0]['how'] = 'code', seller = 'quay'): Pair => ({ ...base, id: pairId(seller, code), seller, code, steps: [{ id: `s-${seller}-${code}`, to: 'held', row, how, by: 'me', at: 1 }] })
const open = (held: Held) => new Box(memorySource(), { ...bare(), table: [GOODS, SELLERS], ...held, row: [...(held.row ?? []), ...['quay', 'dock'].map((id): Row => ({ ...base, made: 1, id, table: 'sellers', order: 1, values: { n: id } }))] })
const shop = (...all: [string, ...[string, string][]][]): OutsideFacts[] => [{ ref: 'Web', all: all.map(([code, ...says]) => ({ code, says })) }]
const said = (box: Box, id: string) => { const { name: _n, code: _c, price: _p, ...rest } = box.one('row', id)!.values; return rest }

describe('a night fills', () => {
  it('a column for barcodes by its other names too, and never with a number that is not one', () => {
    const box = open({ row: [thing('a'), thing('b')] }); fillFacts(box, shop(['a', ['Mã vạch', '5901234123457']], ['b', ['EAN', '12345']]), NOW)
    expect(said(box, 'a')).toEqual({ bar: '5901234123457' }); expect(said(box, 'b')).toEqual({})
  })

  it('what is empty, out of a matched list and the web shop, in the words the shop uses, and says where each came from', () => {
    const box = open({ row: [thing('a'), thing('b'), thing('c', { unit: 'Cái', hue: 'Xanh' })], supply: [list([line('Q1', { unit: 'cái', colour: 'Đỏ', price: 5, brand: 'Kelda', group: 'Lamps' })])], pair: [pair('Q1', 'a')] })
    const night = fillFacts(box, shop(['b', ['Vật liệu', 'Gỗ sồi'], ['Khối lượng', '850 g'], ['Công suất', '1.5 kW'], ['Xuất xứ', 'ý']]), NOW)!
    expect(said(box, 'a')).toEqual({ unit: 'Cái', hue: 'Đỏ' })
    expect(said(box, 'b')).toEqual({ made: 'Gỗ sồi', kg: '0.85', watt: 1500, note: 'it' })
    expect(said(box, 'c')).toEqual({ unit: 'Cái', hue: 'Xanh' })
    expect(night.fills.map(({ field, from, ref }) => [field, from, ref])).toEqual(expect.arrayContaining([['unit', 'supplier', 'quay'], ['made', 'store', 'Web']]))
    expect(filledIn(night)).toBe(6)
  })
  it('never a price, a cost, a brand, a group, a supplier, a long text, or over what stands there', () => {
    const box = open({ row: [thing('a', { made: 'Kính' })], supply: [], pair: [] })
    expect(fillFacts(box, shop(['a', ['Giá bán', '99'], ['Giá vốn', '5'], ['Tồn', '3'], ['Thương hiệu', 'Kelda'], ['Nhóm', 'Đèn'], ['Nhà cung cấp', 'quay'], ['Mô tả', 'Đẹp'], ['Chất liệu', 'Gỗ']]), NOW)).toBeUndefined()
    expect(said(box, 'a')).toEqual({ made: 'Kính' }); expect(box.one('row', 'a')!.values.price).toBe(10)
  })
  it('nothing where two sources disagree, and says how many', () => {
    const box = open({ row: [thing('a')], supply: [list([line('Q1', { colour: 'Đỏ', unit: 'Bộ' })]), list([line('D1', { colour: 'Xanh', unit: 'bộ' })], 'dock')], pair: [pair('Q1', 'a'), pair('D1', 'a', 'code', 'dock')] })
    expect(fillFacts(box, [], NOW)!.unsure).toBe(1); expect(said(box, 'a')).toEqual({ unit: 'Bộ' })
  })
  it('nothing from a match by name alone, a match somebody has not looked at yet, or a code of no product of ours', () => {
    const box = open({ row: [thing('a'), thing('b')], supply: [list([line('Q1', { colour: 'Đỏ' }), line('Q2', { colour: 'Đỏ' }), line('Q3', { colour: 'Đỏ' })])], pair: [pair('Q1', 'a', 'name'), { ...pair('Q2', 'b'), steps: [{ ...pair('Q2', 'b').steps[0]!, waiting: true }] }] })
    expect(fillFacts(box, shop(['zz', ['Màu', 'Đỏ']]), NOW)).toBeUndefined()
  })
  it('nothing for a code that two products share, here or there', () => {
    const box = open({ row: [thing('a'), thing('a2', { code: 'A' }), thing('b')] })
    expect(fillFacts(box, shop(['A', ['Màu', 'Đỏ']], ['b', ['Màu', 'Đỏ']], ['B', ['Màu', 'Xanh']]), NOW)).toBeUndefined()
  })
  it('a number on the box only when a maker prints it, and for one product', () => {
    expect([printed('8934567890120'), printed('8934567890123'), printed('2000000000015'), printed('5901234123457, 8934567890120'), printed('5901234123457 ')]).toEqual(['8934567890120', undefined, undefined, undefined, '5901234123457'])
    const box = open({ row: [thing('a'), thing('b'), thing('c'), thing('d', { bar: '5901234123457' })] })
    fillFacts(box, shop(['a', ['barcode', '5901234123457']], ['b', ['barcode', '8934567890120']]), NOW)
    expect([said(box, 'a'), said(box, 'b')]).toEqual([{}, { bar: '8934567890120' }])
    const two = open({ row: [thing('a'), thing('b')] }); expect(fillFacts(two, shop(['a', ['barcode', '8934567890120']], ['b', ['barcode', '8934567890120']]), NOW)).toBeUndefined()
  })
  it('not the unit of a list that counts in cartons', () => {
    const box = open({ row: [thing('a')], supply: [list([line('Q1', { unit: 'Thùng', pack: 12 })])], pair: [pair('Q1', 'a')] }); expect(fillFacts(box, [], NOW)).toBeUndefined()
  })
  it('only so many the first time, and the rest the next night', () => {
    const box = open({ row: ['a', 'b', 'c'].map((id) => thing(id)) }), web = shop(['a', ['Màu', 'Đỏ']], ['b', ['Màu', 'Đỏ']], ['c', ['Màu', 'Đỏ']])
    expect(fillFacts(box, web, NOW, 2)).toMatchObject({ more: 1, fills: [{ rows: ['a', 'b'] }] }); expect(filledIn(fillFacts(box, web, NOW + 1, 2)!)).toBe(1); expect(fillFacts(box, web, NOW + 2, 2)).toBeUndefined()
  })
  it('keeps a night of thousands small, for it comes along at every opening', () => {
    const rows = Array.from({ length: 3000 }, (_, n) => thing(`p${n}`)), box = open({ row: rows })
    const night = fillFacts(box, shop(...rows.map((one): [string, [string, string]] => [one.id, ['Đơn vị', 'Cái']])), NOW, 3000)!
    expect(filledIn(night)).toBe(3000); expect(JSON.stringify(night).length).toBeLessThan(30_000)
  })
})
it('reads a cell for sure or not at all', () => {
  const kg = COLS.find((one) => one.id === 'kg')!, text = COLS.find((one) => one.id === 'made')!
  expect(['1,5 kg', '850g', '850', '1.200 g', '0 kg', 'nặng'].map((one) => cellOf(kg, one))).toEqual(['1.5', '0.85', undefined, undefined, undefined, undefined])
  expect(['Gỗ  sồi', '-', 'N/A', 'Liên hệ', '$12', '120.000₫', 'Gọi 0912 345 678', 'x@y.test', 'https://a.test', 'x'.repeat(121)].map((one) => cellOf(text, one))).toEqual(['Gỗ sồi', ...Array(9).fill(undefined)])
  expect(['Màu', 'COLOR', 'Trọng lượng (kg)', 'Đường kính'].map(nameOf)).toEqual(['colour', 'colour', 'weight', 'duong kinh'])
})
describe('a night is taken back', () => {
  const filled = () => { const box = open({ row: [thing('a'), thing('b')] }); fillFacts(box, shop(['a', ['Màu', 'Đỏ'], ['Chất liệu', 'Gỗ']], ['b', ['Màu', 'Đỏ']]), NOW); return box }
  it('with one press, what somebody changed since stays, it is switched off, and it never fills the same cell again', () => {
    const box = filled(), run = catalogue(box, NOW + 1)[0]!; expect(run).toMatchObject({ kind: 'night' }); expect(run.lines[0]!.cells[0]!.from).toMatchObject({ from: 'store', ref: 'Web' })
    box.patch('row', 'a', { values: { ...box.one('row', 'a')!.values, hue: 'Đỏ đô' } })
    expect(takeBack(box, run.id, undefined, NOW + 1)).toBe(2)
    expect([said(box, 'a'), said(box, 'b')]).toEqual([{ hue: 'Đỏ đô' }, {}])
    expect(box.one('house', 'house')!.shopJobs?.overrides?.product_facts?.enabled).toBe(false)
    expect(catalogue(box, NOW + 1)[0]!.lines.every((one) => one.state === 'undone')).toBe(true)
    expect(fillFacts(box, shop(['b', ['Màu', 'Đỏ']]), NOW + 2)).toBeUndefined()
  })
  it('for one product, and then it goes on', () => {
    const box = filled(), { id } = box.all('factNight')[0]!; expect(emptyAgain(box, id, new Set(['b']), NOW)).toBe(1)
    expect([said(box, 'a'), said(box, 'b')]).toEqual([{ hue: 'Đỏ', made: 'Gỗ' }, {}]); expect(box.one('house', 'house')!.shopJobs).toBeUndefined(); expect(emptyAgain(box, id, new Set(['b']), NOW)).toBe(0)
  })
  it('within a week, by an owner, and nobody else reads or writes it', () => {
    const box = filled(), was = box.all('factNight')[0]!; expect(emptyAgain(box, was.id, undefined, NOW + 7 * 86_400_000)).toBe(0)
    box.put('person', { ...box.one('person', 'me')!, id: 'bob', access: 'member' })
    const back = (by: string, more: object = {}) => ({ ...was, backs: [{ by, at: NOW, rows: ['b'] }], ...more }), may = (who: string, now: object | null, from: object | null = was) => judge(box, who, { of: 'factNight', was: from, now } as never)
    expect([sees(box, 'me', 'factNight', was), sees(box, 'bob', 'factNight', was)]).toEqual([true, false])
    expect([may('me', back('me')), may('me', null) === true, may('me', was, null) === true, may('me', back('me', { fills: [] })) === true, may('bob', back('bob')) === true, may('me', { ...was, backs: [{ by: 'me', at: NOW, rows: ['zz'] }] }) === true]).toEqual([true, false, false, false, false, false])
    expect(byProduct(was).get('a')).toHaveLength(2)
  })
})
