// @vitest-environment jsdom
// Colour variants end-to-end: unreadable colours flagged (never guessed), cross-SKU same-model grouping & joining, per-colour availability, ZIP colour naming.
import { beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Row, Supply, Table } from '../workspace/src/base/model.ts'
import { colourStates } from '../workspace/src/goods/left.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { collectPicsForZip } from '../workspace/src/goods-pics/pics-zip.ts'
import { addList } from '../workspace/src/supply/lists.ts'
import { joinTargetOf, planMake, productGroupCount, runMake } from '../workspace/src/supply/make.ts'
import { take } from '../workspace/src/supply/pairs.ts'
import { colourReadable } from '../workspace/src/supply/match/side.ts'
import { readList, type List } from '../workspace/src/supply/read.ts'
import { workOf } from '../workspace/src/supply/work.ts'
import { cellsOf } from '../workspace/src/sheets-in/bring.ts'
import { letIn } from './supply-fixture.ts'

beforeEach(() => { setLocale('vi') })

const base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = {
  ...base, id: 'goods', name: 'Sản phẩm', one: 'Sản phẩm', order: 1,
  fields: [
    { id: 'name', name: 'Tên', type: 'text' },
    { id: 'here', name: 'Tồn kho', type: 'number' },
    { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' },
    { id: 'cost', name: 'Giá vốn', type: 'money', currency: 'VND' },
    { id: 'code', name: 'Mã', type: 'text' },
    { id: 'pic', name: 'Ảnh', type: 'picture' },
    { id: 'family', name: 'Dòng', type: 'text' },
    { id: 'colour', name: 'Màu', type: 'text' },
    { id: 'from', name: 'Mua từ', type: 'link', to: 'sellers' },
  ],
  sell: { price: 'price', code: 'code', picture: 'pic', family: 'family', options: ['colour'] },
  stock: { field: 'here', from: 'from', cost: 'cost', moves: [] },
} as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Nhà cung cấp', one: 'Nhà cung cấp', order: 2, fields: [{ id: 'name', name: 'Tên', type: 'text' }] } as unknown as Table
const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'me', at: 1, made: 1 })
const open = (rows: Row[] = []) => new Box(memorySource(), { ...bare({ name: 'Cửa hàng', currency: 'VND' }), table: [GOODS, SELLERS], row: [row('sup-ad', 'sellers', { name: 'Ánh Dương' }), ...rows] })
const read = (text: string) => readList([{ name: 'S', cells: cellsOf(text) }], { currency: 'VND' }) as List
const HEAD = 'Code,Name,Brand,Model,Colour,Trade price,RRP\n'
const bring = (box: Box, lines: string): Supply => box.put('supply', letIn(addList(box, { name: 'L', seller: 'sup-ad', way: 'file' }, read(HEAD + lines))))

describe('colours across flows (#1088)', () => {
  it('flags unreadable colour cells in readList and stops them in planMake without guessing', () => {
    expect(colourReadable('Đỏ', true)).toBe(true)
    expect(colourReadable('Xanh dương', true)).toBe(true)
    expect(colourReadable('Oak', true)).toBe(true)
    expect(colourReadable('Màu số 9', true)).toBe(false)
    expect(colourReadable('N/A', true)).toBe(false)
    const list = read(HEAD + 'DT-88,Đèn tường,Luma,DT-88,Màu số 9,900000,1500000\nDT-89,Đèn ngủ,Luma,DT-89,N/A,500000,900000\nDT-90,Đèn bàn,Luma,DT-90,Đỏ,600000,1000000\n')
    expect(list.odd.filter((o) => o.part === 'colour').map((o) => o.said)).toEqual(['Màu số 9', 'N/A'])
    const box = open()
    box.put('supply', letIn(addList(box, { name: 'L', seller: 'sup-ad', way: 'file' }, list)))
    const { theirs } = workOf(box, Date.now())
    const plan = planMake(box, theirs, theirs)
    expect(plan.stop.map((s) => [s.their.code, s.stop])).toEqual([['DT-88', 'badColour'], ['DT-89', 'badColour']])
    expect(plan.make.map((m) => m.their.code)).toEqual(['DT-90'])
  })

  it('groups different SKUs sharing the same brand and model into one product and joins existing families', () => {
    const box = open([
      row('v-red', 'goods', { name: 'Đèn thả Bắc Âu, Đỏ', code: 'VB-100-RD', family: 'Đèn thả Bắc Âu', colour: 'Đỏ', price: 3_200_000, here: 5 }),
    ])
    bring(box, [
      'VB-100-RD,Đèn thả Bắc Âu,Luma,VB-100,Đỏ,2100000,3200000',
      'VB-100-WH,Đèn thả Bắc Âu,Luma,VB-100,Trắng,2100000,3200000',
      'DT-99-RD,Đèn bàn gốm,Luma,DT-99,Đỏ,850000,1450000',
      'DT-99-BK,Đèn bàn gốm,Luma,DT-99,Đen,850000,1450000',
    ].join('\n'))
    take(box, [{ seller: 'sup-ad', code: 'VB-100-RD', row: 'v-red', how: 'hand' }])
    const { theirs } = workOf(box, Date.now())
    const unmatched = theirs.filter((one) => !one.held)
    expect(productGroupCount(unmatched)).toBe(2)
    const white = theirs.find((one) => one.code === 'VB-100-WH')!
    const join = joinTargetOf(box, white, theirs)
    expect(join?.joins).toBe('v-red')
    const plan = planMake(box, unmatched, theirs)
    expect([plan.make.length, plan.products]).toEqual([3, 2])
    runMake(box, plan, theirs, { colour: 'Màu', family: 'Dòng' })
    const all = thingsOf(box)
    expect(all.filter((one) => one.family === 'Đèn thả Bắc Âu').map((one) => one.name)).toEqual(['Đèn thả Bắc Âu, Đỏ', 'Đèn thả Bắc Âu, Trắng'])
    expect(all.filter((one) => one.family === 'Đèn bàn gốm').map((one) => one.name)).toEqual(['Đèn bàn gốm, Đỏ', 'Đèn bàn gốm, Đen'])
  })

  it('prints per-colour availability concisely and adds missing colour to ZIP filenames', () => {
    const box = open([
      row('v-red', 'goods', { name: 'Đèn thả Bắc Âu, Đỏ', code: 'VB-100-RD', family: 'Đèn thả Bắc Âu', colour: 'Đỏ', here: 5 }),
      row('v-blk', 'goods', { name: 'Đèn thả Bắc Âu, Đen', code: 'VB-100-BK', family: 'Đèn thả Bắc Âu', colour: 'Đen', here: 0 }),
      row('v-crm', 'goods', { name: 'Đèn thả Bắc Âu, Kem', code: 'VB-100-CR', family: 'Đèn thả Bắc Âu', colour: 'Kem' }),
    ])
    const all = thingsOf(box)
    expect(colourStates(all, { here: 'sẵn', out: 'hết', ask: 'liên hệ' })).toBe('Đỏ: sẵn · Đen: hết · Kem: liên hệ')
    const planned = collectPicsForZip([
      { id: 'v-1', code: 'VB-100', name: 'Đèn thả Bắc Âu', colour: 'Xanh dương', pictures: ['https://example.com/a.jpg'] },
      { id: 'v-2', code: 'VB-101', name: 'Đèn bàn gốm', colour: 'Đen', pictures: ['https://example.com/b.jpg'] },
    ], [])
    expect(planned[0]!.entryName).toContain('xanh-duong')
    expect(planned[1]!.entryName).toContain('den-ban-gom-den')
  })
})
