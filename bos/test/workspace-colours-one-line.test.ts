// Several colours of ours on one line of a supplier: one buying price for all of them, and no count for any. Made-up goods and made-up suppliers only.
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Buy, Person, Row, Supply, Table } from '../workspace/src/base/model.ts'
import { lastSplit, shortOf, splitColours, unsplit } from '../workspace/src/goods/colours.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { waitingPrices } from '../workspace/src/goods/price-wait.ts'
import { swingsIn } from '../workspace/src/prices/swing.ts'
import { paperOf } from '../workspace/src/print/papers.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { cellsOf } from '../workspace/src/sheets-in/bring.ts'
import { availability, defaults } from '../workspace/src/shop/availability.ts'
import { addList, renewList } from '../workspace/src/supply/lists.ts'
import { planMake, runMake } from '../workspace/src/supply/make.ts'
import { take } from '../workspace/src/supply/pairs.ts'
import { readList, type List } from '../workspace/src/supply/read.ts'
import { offersToBuy, offersToPick, pickFrom, supplierEntryOf, supplierStockIndex, supplierSummaryOf } from '../workspace/src/supply/theirs.ts'
import { goodsOf, withPrices, workOf } from '../workspace/src/supply/work.ts'
import { letAllIn, letIn } from './supply-fixture.ts'
import { came, open as serve, shutAll } from './workspace-ways-kit.ts'

beforeEach(() => { setLocale('vi') })
afterAll(shutAll)
const base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = {
  ...base, id: 'goods', name: 'Sản phẩm', one: 'Sản phẩm', order: 1,
  fields: [
    { id: 'name', name: 'Tên', type: 'text' }, { id: 'here', name: 'Tồn kho', type: 'number' }, { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' }, { id: 'cost', name: 'Giá vốn', type: 'money', currency: 'VND' },
    { id: 'code', name: 'Mã', type: 'text' }, { id: 'brand', name: 'Hãng', type: 'text' }, { id: 'family', name: 'Dòng', type: 'text' }, { id: 'colour', name: 'Màu', type: 'text' },
  ],
  sell: { price: 'price', code: 'code', brand: 'brand', family: 'family', options: ['colour'] }, stock: { field: 'here', cost: 'cost', moves: [] },
} as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Nhà cung cấp', one: 'Nhà cung cấp', order: 2, fields: [{ id: 'name', name: 'Tên', type: 'text' }] } as unknown as Table
const row = (id: string, values: Row['values'], table = 'goods', order = 1): Row => ({ id, table, order, values: { name: id, ...values }, by: 'me', at: 1, made: 1 })
const WORDS = { colour: 'Màu', family: 'Dòng' }, HEAD = 'Code\tName\tBrand\tColour\tTrade price\tRetail price\tStock'
const list = (lines: string[]) => readList([{ name: 'S', cells: cellsOf([HEAD, ...lines].join('\n')) }], { currency: 'VND' }) as List
const bring = (box: Box, lines: string[], seller = 'sup'): Supply => box.put('supply', letIn(addList(box, { name: 'L', seller, way: 'file' }, list(lines))))
/** The next list of the same supplier, let through by somebody else. */
const again = (box: Box, lines: string[]) => box.put('supply', letIn(renewList(box, box.all('supply')[0]!.id, list(lines))!))
const line = (price: number, stock = '9', retail = 200000) => `Z10\tẤm Zorix\tZorix\tĐen, đỏ, xanh\t${price}\t${retail}\t${stock}`
const open = (rows: Row[] = []) => { const box = new Box(memorySource(), { ...bare({ name: 'Cửa hàng', currency: 'VND' }), table: [GOODS, SELLERS], row: [row('sup', { name: 'Ánh Dương' }, 'sellers'), row('two', { name: 'Bình Minh' }, 'sellers', 2), ...rows] }); box.patch('house', 'house', { sellsTheirs: true }); return box }
const make = (box: Box) => { const { theirs } = workOf(box, Date.now()); return runMake(box, planMake(box, theirs, theirs, () => ({ percent: 5000 }), () => true), theirs, WORDS) }
/** Three colours that came from one line. */
const three = (stock?: string) => { const box = open(); bring(box, [line(100000, stock)]); return { box, ids: make(box) } }
/** The same, of a product that was there before its colours. */
const parted = () => {
  const box = open([row('a', { name: 'Ấm Zorix (đen/đỏ/xanh)', code: 'Z10', price: 150000, cost: 100000 })])
  bring(box, [line(100000)]); take(box, [{ seller: 'sup', code: 'Z10', row: 'a', how: 'hand' }])
  splitColours(box, shortOf(box, thingsOf(box)), {}, WORDS)
  return { box, ids: thingsOf(box).map((one) => one.id) }
}
const good = (box: Box, id: string) => goodsOf(box, withPrices(workOf(box, Date.now()))).find((one) => one.row === id)!
const says = (box: Box, id: string, hide = false) => { const now = Date.now(); return supplierSummaryOf(supplierEntryOf(supplierStockIndex(box, now).stocks.get(id), box.one('row', id)!, hide, false), now, true).label }

describe.each([['made from the line', three], ['parted from one product', parted]] as const)('three colours %s', (_how, start) => {
  it('one has the line, and the other two say where they came from', () => {
    const { box, ids } = start(), pairs = box.all('pair').filter((one) => one.steps.length)
    expect([ids.length, pairs.length]).toEqual([3, 1])
    expect(ids.map((id) => box.one('row', id)!.colourOf)).toEqual([undefined, ids[0], ids[0]])
  })
  it('a dearer line is dearer for all of them: the price, the warning and the price to sell at', () => {
    const { box, ids } = start(), now = Date.now()
    expect(ids.map((id) => good(box, id).best?.cents)).toEqual([100000, 100000, 100000])
    again(box, [line(150000, '9', 300000)])
    expect(ids.map((id) => good(box, id).best?.cents)).toEqual([150000, 150000, 150000])
    expect(ids.map((id) => good(box, id).theirs[0]!.doubts?.map((one) => one.of))).toEqual([['price'], ['price'], ['price']])
    for (const id of ids) box.patch('row', id, { priceWait: undefined })
    const waits = waitingPrices(box).items
    expect(waits.map((one) => one.row).sort()).toEqual([...ids].sort())
    expect(waits.map((one) => [one.supplierRetail, one.cost, one.warning])).toEqual(waits.map(() => [300000, waits[0]!.cost, waits[0]!.warning]))
    for (const id of ids) expect([...offersToBuy(box, now).get(id) ?? []].map((one) => one.cents)).toEqual([150000])
  })
  it('a cost that follows the line is agreed to, for every colour', () => {
    const { box, ids } = start(); again(box, [line(150000)])
    const buy = (stock: string, price: number) => ({ id: 'b1', number: 'PM1', from: 'sup', who: 'Ánh Dương', day: '2026-12-30', state: 'in', currency: 'VND', by: 'ann', at: 2, lines: [{ id: 'l', stock, words: 'x', count: 1, price }] }) as unknown as Buy
    for (const id of ids) {
      box.patch('row', id, { values: { ...box.one('row', id)!.values, cost: 100000 } })
      expect(swingsIn(box, [{ of: 'buy', item: 'b1', was: null, now: buy(id, 150000) }], 'ann')).toEqual([])
      expect(swingsIn(box, [{ of: 'buy', item: 'b1', was: null, now: buy(id, 250000) }], 'ann')).toEqual([{ row: id, was: 100000, now: 250000 }])
    }
  })
  it('they have it: each is asked for, none is told as being there, and each can be bought at that price', () => {
    const { box, ids } = start(), now = Date.now(), index = supplierStockIndex(box, now)
    for (const id of ids) {
      expect([says(box, id), says(box, id, true), index.fromThem(box.one('row', id)!)]).toEqual(['Hỏi lại', 'Hỏi lại', undefined])
      expect([good(box, id).here, good(box, id).ask]).toEqual([false, true])
      expect(offersToPick(box, now).get(id)).toMatchObject([{ seller: 'sup', code: 'Z10', cents: 100000, ask: true }])
      expect(pickFrom(offersToBuy(box, now).get(id)!, 2)).toMatchObject({ offer: { seller: 'sup', code: 'Z10' }, by: 'only' })
      expect(availability(box, index.offers, defaults, now)(box.one('row', id)!, 0, 'Zorix')).toMatchObject({ source: 'ask', qty: 0 })
    }
  })
  it('none left is none of any', () => {
    const { box, ids } = start(); again(box, [line(100000, '0')])
    const now = Date.now(), index = supplierStockIndex(box, now)
    for (const id of ids) {
      expect([says(box, id), good(box, id).here, good(box, id).ask, good(box, id).theirs[0]!.here]).toEqual(['—', false, false, false])
      expect([offersToPick(box, now).get(id), offersToBuy(box, now).get(id)]).toEqual([undefined, undefined])
      expect(availability(box, index.offers, defaults, now)(box.one('row', id)!, 0, 'Zorix').source).toBe('out')
    }
  })
  it('a colour with a code of its own answers from that, and the others stay as they were', () => {
    const { box, ids } = start(), [first, second, third] = ids as [string, string, string], now = Date.now()
    bring(box, [`Z10-R\tẤm Zorix đỏ\tZorix\tĐỏ\t70000\t200000\t4`], 'two'); take(box, [{ seller: 'two', code: 'Z10-R', row: second, how: 'hand' }])
    expect([first, second, third].map((id) => good(box, id).theirs.map((one) => one.code))).toEqual([['Z10'], ['Z10-R'], ['Z10']])
    expect([says(box, first), says(box, second), says(box, third)]).toEqual(['Hỏi lại', '4', 'Hỏi lại'])
    expect(offersToPick(box, now).get(second)).toMatchObject([{ code: 'Z10-R', cents: 70000, left: 4 }])
    again(box, [line(150000)])
    expect([first, second, third].map((id) => good(box, id).best?.cents)).toEqual([150000, 70000, 150000])
  })
  it('on the paper to the supplier every colour goes by their code', () => {
    const { box, ids } = start()
    box.put('buy', { id: 'b2', number: 'PM2', from: 'sup', who: 'Ánh Dương', day: '2026-12-30', state: 'draft', currency: 'VND', by: 'me', at: 2, lines: ids.map((stock, n) => ({ id: `l${n}`, stock, words: `màu ${n}`, count: 1 })) } as unknown as Buy)
    expect(JSON.stringify(paperOf(box, { of: 'buy', id: 'b2' } as never)).split('Z10').length - 1).toBeGreaterThanOrEqual(3)
  })
})

it('a product with a count of its own is picked before one that has to be asked for', () => {
  const ask = { seller: 'a', who: 'A', code: '1', cents: 50, at: 0, read: 0, ask: true as const }, sure = { seller: 'b', who: 'B', code: '2', cents: 90, left: 5, at: 1, read: 0 }
  expect([pickFrom([ask, sure], 2)?.offer.seller, pickFrom([ask, sure], 9)?.offer.seller]).toEqual(['b', 'a'])
})

it('undo of the split leaves nothing behind: one product, its line, its price, and no reader more', () => {
  const box = open([row('a', { name: 'Ấm Zorix (đen/đỏ/xanh)', code: 'Z10', price: 150000, cost: 100000 })])
  bring(box, [line(100000)]); take(box, [{ seller: 'sup', code: 'Z10', row: 'a', how: 'hand' }])
  const before = JSON.stringify(good(box, 'a')), stock = JSON.stringify([...supplierStockIndex(box, 1).stocks])
  splitColours(box, shortOf(box, thingsOf(box)), {}, WORDS)
  const fresh = thingsOf(box).map((one) => one.id).filter((id) => id !== 'a'); expect(fresh).toHaveLength(2)
  expect(unsplit(box, lastSplit(box)!.together)).toEqual({ back: 1, kept: 0 })
  expect([JSON.stringify(good(box, 'a')), JSON.stringify([...supplierStockIndex(box, 1).stocks])]).toEqual([before, stock])
  for (const id of fresh) expect([workOf(box, Date.now()).byRow.get(id), offersToBuy(box, Date.now()).get(id)]).toEqual([undefined, undefined])
  expect(box.one('row', 'a')!.colourOf).toBeUndefined()
})

it('only the owner and a deputy say which product a colour came from, and only one of the same table', () => {
  const { box, ids } = three(), was = box.one('row', ids[2]!)!, { colourOf: _, ...without } = was
  for (const [id, roles, access] of [['clerk', [], 'member'], ['dep', ['deputy'], 'member'], ['boss', [], 'owner']] as const) box.put('person', { ...box.one('person', 'me')!, id, name: id, access, roles: [...roles] } as Person)
  const may = (who: string, a: Row, z: Row) => mayWrite(box as never, who, { of: 'row', was: a, now: z })
  expect(may('boss', was, without as Row)).toBe(true); expect(may('boss', without as Row, was)).toBe(true)
  expect(may('clerk', was, without as Row)).not.toBe(true); expect(may('clerk', without as Row, was)).not.toBe(true)
  expect(may('clerk', was, { ...was, values: { ...was.values, size: '2' } })).toBe(may('clerk', without as Row, { ...without, values: { ...was.values, size: '2' } } as Row))
  for (const bad of ['sup', 'nobody', was.id]) expect(may('boss', without as Row, { ...was, colourOf: bad })).not.toBe(true)
})

it('a sale from the line: every colour is offered without a count, the one that was picked is the one that is bought, and all of them share what is left', async () => {
  const { box, ids } = three('3')
  const os = await serve(undefined, { first: () => ({ ...bare({ currency: 'VND', lang: 'vi', sellingPolicy: { manualBuying: true }, settings: { version: 1, business: { name: 'Cửa hàng mẫu', kind: 'shop', currency: 'VND' }, packs: { vietnam: true, shop: true }, roles: [], tables: [], rules: { buyToSell: [], caps: {}, band: 0, agreedPrices: 'downToCost' } } } as never),
    table: box.all('table'), row: box.all('row'), supply: box.all('supply'), pair: box.all('pair') }) as never })
  const me = await came(os, 'me'), url = '/api/modules/orders/buy-for-sale'
  const offers = async () => (await me.say<{ offers: { id: string; row: string; ask?: true; left?: number; costCents?: number }[] }>('POST', url, { action: 'options', rows: ids })).offers
  const all = await offers()
  expect(all.map(({ row: of, ask, left, costCents }) => [of, ask, left, costCents]).sort()).toEqual(ids.map((id) => [id, true, undefined, 100000]).sort())
  const pick = (of: string, count: number) => ({ choice: all.find((one) => one.row === of)!.id, count, sellPrice: 180000 })
  // Two of one colour and two of another are four, and the line has three.
  expect((await me.say('POST', url, { action: 'place', who: 'Chị Lan', lines: [pick(ids[1]!, 2), pick(ids[2]!, 2)] })).status).toBe(409)
  expect(await me.say('POST', url, { action: 'place', who: 'Chị Lan', lines: [pick(ids[2]!, 2)] })).toMatchObject({ status: 200 })
  expect(os.box.all('buy').flatMap((one) => one.lines.map((each) => [each.stock, each.supplierCode, each.price]))).toEqual([[ids[2], 'Z10', 100000]])
  expect((await offers()).length).toBe(3)
})
it('colours made while the first prices were held, with no rule of ours, show the buying price of their line as soon as it is let in', () => {
  const box = open(); box.put('supply', addList(box, { name: 'L', seller: 'sup', way: 'file' }, list([line(100000)])))
  const { theirs } = workOf(box, Date.now()); const ids = runMake(box, planMake(box, theirs, theirs, undefined, () => true), theirs, WORDS)
  expect(waitingPrices(box).items.map((one) => one.cost)).toEqual([undefined, undefined, undefined])
  letAllIn(box)
  const waits = waitingPrices(box).items; expect(waits.map((one) => one.row).sort()).toEqual([...ids].sort())
  // One line of theirs has one price: every colour of it reads that one, not only the one that holds the pair.
  expect(waits.map((one) => [one.supplierRetail, one.cost])).toEqual([[200000, 100000], [200000, 100000], [200000, 100000]])
})
