// @vitest-environment jsdom
// Lines of a supplier become things of ours: the counts said before, one code in several colours as one product, what stops, and the price by our rule.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Row, Supply, SupplyMakes, Table } from '../workspace/src/base/model.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { addList } from '../workspace/src/supply/lists.ts'
import { keepMakes, planMake, priceFor, ruled, runMake } from '../workspace/src/supply/make.ts'
import { readList, type List } from '../workspace/src/supply/read.ts'
import { workOf } from '../workspace/src/supply/work.ts'
import { cellsOf } from '../workspace/src/sheets-in/bring.ts'
import { letAllIn, letIn } from './supply-fixture.ts'

beforeEach(() => { setLocale('en') })
const base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'EUR' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'pic', name: 'Picture', type: 'picture' }, { id: 'from', name: 'Bought from', type: 'link', to: 'sellers' }], sell: { price: 'price', code: 'code', picture: 'pic' }, stock: { field: 'here', from: 'from', cost: 'cost', moves: [] } } as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'me', at: 1, made: 1 })
const open = (rows: Row[] = []) => new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), table: [GOODS, SELLERS], row: [row('Quay', 'sellers', {}), ...rows] })
const read = (text: string) => readList([{ name: 'S', cells: cellsOf(text) }], { currency: 'EUR' }) as List
const HEAD = 'Code,Name,Colour,Trade price,RRP,Image\n'
const bring = (box: Box, lines: string): Supply => box.put('supply', letIn(addList(box, { name: 'List', seller: 'Quay', way: 'file' }, read(HEAD + lines))))
const plan = (box: Box, rule?: SupplyMakes) => { const { theirs } = workOf(box, Date.now()); return { theirs, ...planMake(box, theirs, theirs, rule ? () => rule : undefined) } }
const WORDS = { colour: 'Colour', family: 'Family' }

describe('our price for a line of theirs', () => {
  it('is theirs and so much on top, up to the next one that ends as ours do', () => {
    expect(ruled(420, { percent: 5000, end: 90 }, 'EUR')).toBe(690); expect(ruled(420, { percent: 5000 }, 'EUR')).toBe(630); expect(ruled(460, { percent: 5000, end: 90 }, 'EUR')).toBe(690); expect(ruled(461, { percent: 5000, end: 90 }, 'EUR')).toBe(790)
    expect(ruled(10, { plus: 0, end: 90 }, 'EUR')).toBe(90); expect(ruled(500, { plus: 250, end: 0 }, 'EUR')).toBe(800); expect(ruled(12, { percent: 0, end: 0 }, 'EUR')).toBe(100)
    // Money without cents ends in a thousand, or a hundred for something small.
    expect(ruled(120_000, { percent: 3000, end: 0 }, 'VND')).toBe(156_000); expect(ruled(120_300, { percent: 3000, end: 90 }, 'VND')).toBe(156_900); expect(ruled(120, { percent: 5000, end: 0 }, 'JPY')).toBe(200)
  })
  it('is what they say it sells for where there is no rule, and none at all out of other money', () => {
    const box = open(); bring(box, 'A,Mug,,4.00,9.50,\nB,Jug,,4.00,,\n'); const [a, b] = workOf(box, Date.now()).theirs
    expect(priceFor(a!, undefined, 'EUR')).toBe(950); expect(priceFor(b!, undefined, 'EUR')).toBeUndefined(); expect(priceFor(b!, { percent: 10_000 }, 'EUR')).toBe(800); expect(priceFor(a!, { percent: 10_000 }, 'USD')).toBeUndefined()
  })
})
describe('lines that become products', () => {
  it('says how many are new, there already and without a price, and makes nothing yet', () => {
    const box = open([row('mug', 'goods', { name: 'Kelda mug', code: '4006381333931' })]); addList(box, { name: 'L', seller: 'Quay', way: 'file' }, read('Code,Name,EAN,Price\nA,Kelda mug,4006381333931,2\nB,Garden rake,,5\nC,Watering can,,\nD,,,3\n')); letAllIn(box)
    const now = plan(box, { percent: 5000 }); expect([now.make.length, now.there.length, now.priceless, now.products]).toEqual([3, 1, 1, 3]); expect(box.all('row').filter((one) => one.table === 'goods')).toHaveLength(1)
    const made = runMake(box, now, now.theirs, WORDS); expect(made).toHaveLength(3); expect(box.all('pair')).toHaveLength(4); expect(plan(box).make).toHaveLength(0); expect(thingsOf(box).find((one) => one.name === 'Garden rake')!.price).toBe(750)
    box.undo(); expect(box.all('row').filter((one) => one.table === 'goods')).toHaveLength(1); expect(box.all('pair')).toHaveLength(0)
  })
  it('one code in several colours is one product with a choice, made for a table that had none', () => {
    const box = open(); bring(box, 'M1,Kelda mug,Red,4,9,\nM1,Kelda mug,Blue,4,9,\nM1,Kelda mug,Green,4,9,\nR1,Rake,,5,11,\n'); const now = plan(box); expect([now.make.length, now.products]).toEqual([4, 2]); runMake(box, now, now.theirs, WORDS)
    const mugs = thingsOf(box).filter((one) => one.family === 'Kelda mug'); expect(mugs.map((one) => one.name)).toEqual(['Kelda mug, Red', 'Kelda mug, Blue', 'Kelda mug, Green']); const table = box.one('table', 'goods')!, [axis] = table.sell!.options!; expect(mugs.map((one) => one.row.values[axis!])).toEqual(['Red', 'Blue', 'Green'])
    expect(thingsOf(box).find((one) => one.name === 'Rake')!.family).toBe(''); expect(workOf(box, Date.now()).theirs.every((one) => one.heap === 'held')).toBe(true)
  })
  it('another colour joins the family, and one we have already stops', () => {
    const box = open(), list = bring(box, 'M1,Kelda mug,Red,4,9,\n'); let now = plan(box); runMake(box, now, now.theirs, WORDS); expect(thingsOf(box)[0]).toMatchObject({ name: 'Kelda mug, Red', family: '' })
    box.put('supply', { ...box.one('supply', list.id)!, lines: read(`${HEAD}M1,Kelda mug,Red,4,9,\nM1,Kelda mug,Blue,4,9,\n`).lines }); now = plan(box); expect(now.make.map((one) => [one.colour, !!one.joins])).toEqual([['Blue', true]]); runMake(box, now, now.theirs, WORDS)
    expect(thingsOf(box).map((one) => [one.name, one.family])).toEqual([['Kelda mug, Red', 'Kelda mug, Red'], ['Kelda mug, Blue', 'Kelda mug, Red']])
    // The same colour under another spelling of their code: nobody makes it twice.
    box.put('supply', { ...box.one('supply', list.id)!, lines: [...box.one('supply', list.id)!.lines, { code: 'M1 · red', of: 'M1', name: 'Kelda mug', colour: 'red' }] }); now = plan(box); expect(now.make).toHaveLength(0); expect(now.stop.map((one) => one.stop)).toEqual(['colour'])
  })
  it('the same colour twice in their list stops, unless the two lines say the same', () => {
    const box = open(); bring(box, 'M1,Kelda mug,Red,4,9,\nM1,Kelda mug,Red,5,9,\nM1,Kelda mug,Blue,4,9,\nR1,Rake,Oak,5,11,\nR1,Rake,Oak,5,11,\n'); const now = plan(box)
    expect(now.stop.map((one) => [one.colour, one.stop])).toEqual([['Red', 'twice']]); expect(now.make.map((one) => one.name)).toEqual(['Kelda mug', 'Rake'])
  })
  it('uses their pictures only when somebody said we may, and keeps the rule for the next time', () => {
    const box = open(); bring(box, 'M1,Kelda mug,,4,9,https://pics.example/m1.jpg\nM2,Jug,,4,9,not here\n'); let now = plan(box); expect(now.make[0]!.picture).toBeUndefined()
    keepMakes(box, 'Quay', { percent: 10_000, end: 90, pictures: true }); now = plan(box); expect(now.make.map((one) => [one.cents, one.picture])).toEqual([[890, 'https://pics.example/m1.jpg'], [890, undefined]])
    runMake(box, now, now.theirs, WORDS); expect(thingsOf(box).map((one) => [one.price, one.pictures])).toEqual([[890, ['https://pics.example/m1.jpg']], [890, []]])
  })
  it('skips patching supplier lists when keepMakes receives the same rule twice in a row', () => {
    const box = open(); bring(box, 'M1,Kelda mug,,4,9,\n')
    const rule: SupplyMakes = { percent: 5000, end: 90, pictures: true }
    const patch = vi.spyOn(box, 'patch')
    keepMakes(box, 'Quay', rule)
    expect(patch).toHaveBeenCalledTimes(1)
    keepMakes(box, 'Quay', { percent: 5000, end: 90, pictures: true })
    expect(patch).toHaveBeenCalledTimes(1)
    keepMakes(box, 'Quay', { percent: 5000, end: 90 })
    expect(patch).toHaveBeenCalledTimes(2)
  })
})
