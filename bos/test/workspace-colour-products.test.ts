// @vitest-environment jsdom
// A colour is a product: lines of a supplier that list several, and products that were made without them. Made-up goods and made-up suppliers only.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { ownUndo } from '../workspace/src/base/own-undo.ts'
import type { Change, Person, Role, Row, Supply, Table } from '../workspace/src/base/model.ts'
import { lastSplit, linesFor, shortOf, splitColours, unsplit } from '../workspace/src/goods/colours.ts'
import { codesTaken, kindCode } from '../workspace/src/goods/codes.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { validReceipts } from '../workspace/src/goods/receipt-guard.ts'
import { cellsOf } from '../workspace/src/sheets-in/bring.ts'
import { addList } from '../workspace/src/supply/lists.ts'
import { makeNew, planMake, runMake, type Apart } from '../workspace/src/supply/make.ts'
import { take } from '../workspace/src/supply/pairs.ts'
import { Same } from '../workspace/src/supply/same.tsx'
import { readList, type List } from '../workspace/src/supply/read.ts'
import { supplierStockIndex } from '../workspace/src/supply/theirs.ts'
import { workOf } from '../workspace/src/supply/work.ts'
import { letIn } from './supply-fixture.ts'

beforeEach(() => { setLocale('vi') })
const base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = {
  ...base, id: 'goods', name: 'Sản phẩm', one: 'Sản phẩm', order: 1,
  fields: [
    { id: 'name', name: 'Tên', type: 'text' }, { id: 'here', name: 'Tồn kho', type: 'number' }, { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' },
    { id: 'cost', name: 'Giá vốn', type: 'money', currency: 'VND' }, { id: 'code', name: 'Mã', type: 'text' }, { id: 'pic', name: 'Ảnh', type: 'picture' }, { id: 'brand', name: 'Hãng', type: 'text' },
    { id: 'size', name: 'Dung tích', type: 'text' }, { id: 'web', name: 'Link web', type: 'text' }, { id: 'on', name: 'Lên web', type: 'check' },
    { id: 'family', name: 'Dòng', type: 'text' }, { id: 'colour', name: 'Màu', type: 'text' }, { id: 'from', name: 'Mua từ', type: 'link', to: 'sellers' },
  ],
  sell: { price: 'price', code: 'code', picture: 'pic', brand: 'brand', online: 'on', family: 'family', options: ['colour'] },
  stock: { field: 'here', from: 'from', cost: 'cost', moves: [] },
} as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Nhà cung cấp', one: 'Nhà cung cấp', order: 2, fields: [{ id: 'name', name: 'Tên', type: 'text' }] } as unknown as Table
const row = (id: string, values: Row['values'], table = 'goods', order = 1): Row => ({ id, table, order, values: { name: id, ...values }, by: 'me', at: 1, made: 1 })
const open = (rows: Row[] = [], goods = GOODS) => { const house = bare({ name: 'Cửa hàng', currency: 'VND' }); return new Box(memorySource(), { ...house, table: [goods, SELLERS], row: [row('sup', { name: 'Ánh Dương' }, 'sellers'), ...rows] }) }
/** Somebody else at the same box. */
const as = (box: Box, id: string, roles: string[] = []) => { box.put('person', { ...box.one('person', 'me')!, id, name: id, access: 'member', roles } as Person); box.me = id }
const list = (head: string, lines: string[]) => readList([{ name: 'S', cells: cellsOf([head, ...lines].join('\n')) }], { currency: 'VND' }) as List
const bring = (box: Box, head: string, lines: string[]): Supply => box.put('supply', letIn(addList(box, { name: 'L', seller: 'sup', way: 'file' }, list(head, lines))))
const HEAD = 'Code\tName\tBrand\tModel\tColour\tTrade price\tStock', WORDS = { colour: 'Màu', family: 'Dòng' }
/** What the page does where nobody touches a switch: what is sure is split, what is not is one product. */
const asShown: Apart = (_one, found) => !found.doubt
const made = (box: Box) => thingsOf(box).map((one) => [one.code, one.name, String(one.row.values.colour ?? '')])
const bought = (box: Box, apart?: Apart) => { const { theirs } = workOf(box, Date.now()), plan = planMake(box, theirs, theirs, () => ({ percent: 5000 }), apart); return { plan, theirs, ids: runMake(box, plan, theirs, WORDS) } }

describe('a supplier file', () => {
  it('one code on a row for each colour: a product each, and no two with one code', () => {
    const box = open(); bring(box, HEAD, ['Z10\tẤm Zorix\tZorix\t\tĐen\t100000\t3', 'Z10\tẤm Zorix\tZorix\t\tĐỏ\t100000\t0'])
    bought(box, asShown)
    expect(made(box)).toEqual([['Z10-DEN', 'Ấm Zorix, Đen', 'Đen'], ['Z10-DO', 'Ấm Zorix, Đỏ', 'Đỏ']])
  })
  it('a code of their own for each colour stays as they wrote it', () => {
    const box = open(); bring(box, HEAD, ['Z10-BK\tẤm Zorix\tZorix\tZ10\tĐen\t100000\t3', 'Z10-RD\tẤm Zorix\tZorix\tZ10\tĐỏ\t100000\t4'])
    bought(box, asShown)
    const codes = thingsOf(box).map((one) => one.code)
    expect(new Set(codes).size).toBe(2); expect(codes).toContain('Z10-RD')
  })
  it.each([
    ['without any accent', 'Am Zorix', 'Den, do, xanh duong', ['Den', 'Do', 'Xanh duong']],
    ['capitals without accent', 'Am Zorix', 'DEN / DO', ['Den', 'Do']],
    ['accent on one side only', 'Ấm Zorix', 'Đen, do', ['Đen', 'Do']],
    ['accent on the other side only', 'Ấm Zorix', 'Den, đỏ, xanh lá', ['Den', 'Đỏ', 'Xanh lá']],
  ])('several colours %s split the same as with accents', (_, name, cell, colours) => {
    const box = open(); bring(box, HEAD, [`Z10\t${name}\tZorix\t\t${cell}\t100000\t9`])
    const { plan } = bought(box, asShown)
    expect(plan.several.map((one) => [one.found.colours, one.found.doubt, one.apart])).toEqual([[colours, undefined, true]])
    expect([plan.make.length, plan.products]).toEqual([colours.length, 1]); expect(made(box).map((one) => one[2])).toEqual(colours)
  })
  it('several colours in the colour column: shown first, split in one press, taken back in one', () => {
    const box = open(); bring(box, HEAD, ['Z10\tẤm Zorix\tZorix\t\tĐen, đỏ, xanh dương\t100000\t9'])
    const { plan, ids, theirs } = bought(box, asShown)
    expect(plan.several.map((one) => [one.found.colours, one.apart])).toEqual([[['Đen', 'Đỏ', 'Xanh dương'], true]])
    expect([plan.make.length, plan.products]).toEqual([3, 1])
    expect(made(box)).toEqual([['Z10-DEN', 'Ấm Zorix, Đen', 'Đen'], ['Z10-DO', 'Ấm Zorix, Đỏ', 'Đỏ'], ['Z10-XANH-DUONG', 'Ấm Zorix, Xanh dương', 'Xanh dương']])
    expect(new Set(thingsOf(box).map((one) => one.family)).size).toBe(1)
    expect(thingsOf(box).map((one) => one.price)).toEqual([150000, 150000, 150000])
    // One code of theirs is one of ours, and their nine are of all the colours together: none of them is "in stock" by it.
    expect(box.all('pair')).toHaveLength(1)
    const stock = supplierStockIndex(box, Date.now())
    expect(ids.map((id) => stock.fromThem({ id }))).toEqual([undefined, undefined, undefined])
    expect(workOf(box, Date.now()).theirs.map((one) => one.heap)).toEqual(['held'])
    expect(planMake(box, workOf(box, Date.now()).theirs, theirs, undefined, asShown).make).toEqual([])
    box.undo()
    expect([thingsOf(box).length, workOf(box, Date.now()).theirs[0]!.held]).toEqual([0, undefined])
  })
  it('at the side, the colours take the place of the question, one press makes them and the message takes them back', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never
    const box = open(); box.quietly(() => box.patch('house', 'house', { lang: 'vi' })); bring(box, 'Code\tName\tColour\tTrade price', ['K7\tẤm Zorix\tĐen, đỏ, xanh\t100000'])
    const work = workOf(box, Date.now()), host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
    const press = async (words: string) => { const at = await vi.waitFor(() => { const found = [...document.querySelectorAll('button')].find((one) => one.textContent === words); if (!found) throw new Error(`No button ${words}`); return found }); await act(async () => { at.click() }) }
    await act(async () => { root.render(createElement(ToastProvider, { bind: ownUndo(box) } as never, createElement(BoxContext.Provider, { value: box }, createElement(Same, { one: work.theirs[0]!, work, may: { money: true, write: true, ask: false }, onDone: () => {} })))) })
    await press('Tạo mới')
    expect([made(box).length, host.textContent!.includes('Tách thành 3 mã'), host.textContent!.includes('Tên, hãng hoặc mã')]).toEqual([0, true, false])
    await press('Tạo 3 mã')
    expect(made(box)).toHaveLength(3)
    await press('Hoàn tác')
    expect(made(box)).toEqual([])
    act(() => { root.unmount() }); host.remove()
  })
  it('colours in the name come out of it', () => {
    const box = open(); bring(box, 'Code\tName\tTrade price', ['B5\tBình Zorix (đen/đỏ) 500ml\t80000'])
    bought(box, asShown)
    expect(made(box)).toEqual([['B5-DEN', 'Bình Zorix 500ml, Đen', 'Đen'], ['B5-DO', 'Bình Zorix 500ml, Đỏ', 'Đỏ']])
  })
  it('no colour: one product, as ever', () => {
    const box = open(); bring(box, 'Code\tName\tTrade price', ['N1\tDao, kéo và thớt Zorix\t80000', 'N2\tNồi Zorix (20cm/24cm)\t90000'])
    const { plan } = bought(box, asShown)
    expect([plan.several, made(box).map((one) => one[1])]).toEqual([[], ['Dao, kéo và thớt Zorix', 'Nồi Zorix (20cm/24cm)']])
  })
  it('what may be one thing in two colours is not split unless somebody says so', () => {
    const lines = ['T1\tTúi Zorix\tZorix\t\tĐen + trắng\t50000\t2'], box = open(); bring(box, HEAD, lines)
    bought(box, asShown); expect(thingsOf(box)).toHaveLength(1)
    const two = open(); bring(two, HEAD, lines); bought(two, () => true); expect(made(two).map((one) => one[2])).toEqual(['Đen', 'Trắng'])
  })
  it('where their own rows tell the colours apart, "đen/đỏ" is one of them', () => {
    const box = open(); bring(box, HEAD, ['K1\tKhăn Zorix\tZorix\t\tĐen/đỏ\t50000\t2', 'K1\tKhăn Zorix\tZorix\t\tTrắng\t50000\t2'])
    const { plan } = bought(box, asShown)
    expect([plan.several[0]!.found.doubt, made(box).map((one) => one[2])]).toEqual(['mixed', ['Đen/đỏ', 'Trắng']])
  })
  it('joins the product of ours that has one of the colours, and makes only those it lacks', () => {
    const box = open([row('red', { name: 'Ấm Zorix, Đỏ', code: 'Z9-DO', family: 'Ấm Zorix', colour: 'Đỏ', price: 90000 })])
    bring(box, HEAD, ['Z9-R\tẤm Zorix\tZorix\tZ9\tĐỏ\t50000\t1', 'Z9-X\tẤm Zorix\tZorix\tZ9\tĐen, đỏ, trắng\t50000\t1']); take(box, [{ seller: 'sup', code: 'Z9-R', row: 'red', how: 'hand' }])
    const { plan } = bought(box, asShown)
    expect([plan.make.map((one) => one.colour), plan.stop.map((one) => [one.colour, one.stop])]).toEqual([['Đen', 'Trắng'], [['Đỏ', 'colour']]])
    expect(new Set(thingsOf(box).map((one) => one.family))).toEqual(new Set(['Ấm Zorix']))
    expect(new Set(thingsOf(box).map((one) => one.code)).size).toBe(3)
  })
  it('a name that lists them all, and a column that says which: each row is that one', () => {
    const box = open(); bring(box, HEAD, ['K2\tẤm Zorix (đen/đỏ)\tZorix\t\tĐen\t100000\t3', 'K2\tẤm Zorix (đen/đỏ)\tZorix\t\tĐỏ\t100000\t2'])
    const { plan } = bought(box, asShown); expect([plan.several, thingsOf(box).length]).toEqual([[], 2])
  })
  it('without a yes it stays out: nobody asked, a colleague, or an assistant', () => {
    const lines = ['Z10\tẤm Zorix\tZorix\t\tĐen, đỏ\t100000\t9', 'N1\tThớt Zorix\tZorix\t\t\t100000\t9'], box = open(); bring(box, HEAD, lines)
    const { theirs } = workOf(box, Date.now())
    expect(planMake(box, theirs, theirs).stop.map((one) => one.stop)).toEqual(['several'])
    expect(makeNew(box, theirs, theirs)).toHaveLength(1)
    const staff = open(); bring(staff, HEAD, lines); as(staff, 'lan')
    expect(bought(staff, () => true).plan.stop.map((one) => one.stop)).toEqual(['several'])
    expect(made(staff).map((one) => one[1])).toEqual(['Thớt Zorix'])
    const deputy = open(); bring(deputy, HEAD, lines); deputy.put('role', { id: 'pho', name: 'Phó', order: 1, by: 'me', at: 1, deputy: true, tables: {} } as unknown as Role); as(deputy, 'pho-1', ['pho'])
    expect(bought(deputy, asShown).plan.stop).toEqual([])
  })
})

describe('products that were made without their colours', () => {
  const rows = () => [
    row('a', { name: 'Ấm Zorix (đen/đỏ/xanh)', code: 'Z10', price: 150000, cost: 100000, brand: 'Zorix', size: '2 lít', web: 'vd/am', on: true, pic: ['a.jpg'], here: 7, from: ['sup'] }),
    row('b', { name: 'Bình Zorix', code: 'B5', price: 90000 }, 'goods', 2), row('c', { name: 'Túi Zorix đen/trắng', code: 'T1', price: 50000 }, 'goods', 3),
    row('d', { name: 'Thớt Zorix', code: 'N1', price: 50000 }, 'goods', 4), row('e', { name: 'Ấm Zorix (đen/đỏ)', code: 'Z10-DO', price: 50000, colour: 'Đen' }, 'goods', 5),
  ]
  const shop = () => { const box = open(rows()); bring(box, 'Code\tName\tColour\tTrade price\tStock', ['NB5\tBình\tTrắng; hồng\t60000\t4']); take(box, [{ seller: 'sup', code: 'NB5', row: 'b', how: 'hand' }]); return box }
  it('are found by their own name or the supplier\'s line, the sure ones first', () => {
    const box = shop()
    expect(shortOf(box, thingsOf(box)).map((one) => [one.one.id, one.found.colours.join(' '), one.found.doubt ?? 'sure', one.head])).toEqual([
      ['a', 'Đen Đỏ Xanh', 'sure', 'Ấm Zorix'], ['b', 'Trắng Hồng', 'sure', 'Bình Zorix'], ['c', 'Đen Trắng', 'loose', 'Túi Zorix'],
    ])
  })
  it('are split many at once: the old one keeps what is its own, the new ones cost the same and have no stock', () => {
    const box = shop(), before = box.one('row', 'a')!.values, short = shortOf(box, thingsOf(box)).filter((one) => !one.found.doubt), steps: Change[][] = []
    box.heed((step) => steps.push(step), true)
    const fresh = open(rows()), done = splitColours(box, short, { a: 1 }, WORDS)
    expect([done.split, done.made, done.left]).toEqual([2, 3, []])
    const all = thingsOf(box), kin = all.filter((one) => one.family === all.find((each) => each.id === 'a')!.family)
    expect(thingsOf(box).find((one) => one.id === 'a')!.left).toBe(7)
    expect(box.one('row', 'a')!.values).toEqual({ ...before, name: 'Ấm Zorix, Đỏ', colour: 'Đỏ', family: 'Ấm Zorix' })
    expect(kin.map((one) => [one.code, one.name])).toEqual([['Z10', 'Ấm Zorix, Đỏ'], ['Z10-DEN', 'Ấm Zorix, Đen'], ['Z10-XANH', 'Ấm Zorix, Xanh']])
    const { here, web, pic, on, ...rest } = kin[1]!.row.values
    expect([here, web, pic, on]).toEqual([undefined, undefined, undefined, false])
    expect(rest).toMatchObject({ price: 150000, cost: 100000, brand: 'Zorix', size: '2 lít', from: ['sup'] })
    // The supplier's four are of both colours together.
    expect(supplierStockIndex(box, Date.now()).fromThem({ id: 'b' })).toBeUndefined()
    expect(shortOf(box, all).map((one) => one.one.id)).toEqual(['c'])
    // The server reads each step again by itself, and refuses one that says more than the product it came from.
    const step = steps.find((some) => some.some((one) => one.of === 'row' && one.item === 'a'))!
    expect(validReceipts(fresh, step)).toBe(true)
    const dearer = structuredClone(step), run = dearer.find((one) => one.of === 'productRun')!.now as { lines: { row: string; made?: true; cells: { field: string; now: unknown }[] }[] }, line = run.lines.find((one) => one.made)!
    line.cells.find((one) => one.field === 'price')!.now = 1; (dearer.find((one) => one.item === line.row)!.now as Row).values.price = 1
    expect(validReceipts(fresh, dearer)).toBe(false)
  })
  it('go back by one press; one whose new colour is in use stays, whole', () => {
    const box = shop(), says = () => ['a', 'b'].map((id) => { const { here: _stock, ...rest } = box.one('row', id)!.values; return rest }), before = says(), short = shortOf(box, thingsOf(box)).slice(0, 2)
    splitColours(box, short, {}, WORDS)
    const last = lastSplit(box)!; expect(last.runs).toHaveLength(2)
    expect(unsplit(box, last.together)).toEqual({ back: 2, kept: 0 })
    expect(says()).toEqual(before)
    expect([thingsOf(box).length, lastSplit(box)]).toEqual([5, undefined])
    splitColours(box, shortOf(box, thingsOf(box)).slice(0, 2), {}, WORDS)
    const used = thingsOf(box).find((one) => one.code === 'Z10-XANH')!
    box.patch('row', 'd', { values: { ...box.one('row', 'd')!.values, from: [used.id] } })
    expect(unsplit(box, lastSplit(box)!.together)).toEqual({ back: 1, kept: 1 })
    expect(thingsOf(box).filter((one) => one.family === 'Ấm Zorix')).toHaveLength(3)
  })
  it('only the owner and a deputy split', () => {
    const box = shop(), short = shortOf(box, thingsOf(box)); as(box, 'lan')
    expect(splitColours(box, short, {}, WORDS)).toMatchObject({ split: 0, made: 0 })
    expect([thingsOf(box).length, box.all('productRun').length]).toEqual([5, 0])
  })
  it('a table that keeps no colours yet gets a column for them; two products of one name get families of their own', () => {
    const goods = { ...GOODS, fields: GOODS.fields.filter((one) => !['family', 'colour'].includes(one.id)), sell: { ...GOODS.sell!, family: undefined, options: undefined } } as unknown as Table
    const box = open([row('a', { name: 'Ấm Zorix (đen/đỏ)', code: 'A1' }), row('b', { name: 'Ấm Zorix (đen/đỏ)', code: 'A2' }, 'goods', 2)], goods)
    expect(splitColours(box, shortOf(box, thingsOf(box)), {}, WORDS)).toMatchObject({ split: 2, made: 2 })
    expect(new Set(thingsOf(box).map((one) => one.family)).size).toBe(2)
  })
  it('a code is never given twice', () => {
    const box = shop(), short = shortOf(box, thingsOf(box))[0]!
    expect(linesFor(short, 0, codesTaken(box)).map((one) => one[1])).toEqual(['', 'Z10-DO-2', 'Z10-XANH'])
    const taken = new Set<string>(); expect([kindCode('A 1', 'Xanh lá', taken), kindCode('A 1', 'xanh la', taken), kindCode('', 'Đỏ', taken)]).toEqual(['A-1-XANH-LA', 'A-1-XANH-LA-2', ''])
  })
})
