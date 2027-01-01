// @vitest-environment jsdom
// Everything for sale as one list: what stands, what is missing, what it costs where, and what an empty box most likely says.
import { createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { ToastProvider } from '@siso-blocks/ui'
import { BoxContext } from '../workspace/src/base/box.ts'
import ThingPage from '../workspace/src/goods/thing.tsx'
import { minor } from '../workspace/src/money/sums.ts'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { onto } from '../workspace/src/base/merge.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Deal, Order, Row, Table } from '../workspace/src/base/model.ts'
import { columnsOf, countViews, fitting, inOrder, lessBy, mayStand, nextSort, says, sift, thingsOf, usual, type Thing } from '../workspace/src/goods/list.ts'
import { apart, cardsOf, shelfOf, showThere } from '../workspace/src/goods/left.ts'
import { cellsOf, fillFields, fillIn, fullness, layOn, takeAll } from '../workspace/src/goods/many.ts'
import { messageFor } from '../workspace/src/goods/say.ts'
import { MOST, axesOf, gather, gatherStops, giveAxes, headOf, kindSays, kindsOf, makeKinds, planKinds } from '../workspace/src/goods/kinds.ts'
import { endDeal, planDeals, putDeals } from '../workspace/src/goods-prices/dealing.ts'
import { dealFields, dealOn, inTheWay, lastTurn, nextTurn } from '../workspace/src/goods-prices/deals.ts'
import { asCsv, asFile, backOf, readFile, runFile, takeBack, type How } from '../workspace/src/goods/file.ts'
import { codesIn, giveCodes, isOurs, ownCode } from '../workspace/src/goods/codes.ts'
import { misread, plainCode, whatIs } from '../workspace/src/base/code.ts'
import { OWN, askPhotos, cellAt, keepPlace, placesOf, shows, stand } from '../workspace/src/goods-stalls/places.ts'
import { guessesFor, nextCode } from '../workspace/src/goods/suggest.ts'
import { askEach, leftOf, planOf, putPrices, readPaste } from '../workspace/src/goods-prices/reprice.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { cutsAt, listed } from '../workspace/src/till/cuts.ts'
import { homeware } from '../workspace/src/sample-goods.ts'

beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2027-03-03T10:00:00') }) })
const SAY = { facts: 'Facts', brand: 'Brand', ask: 'ask us', left: 'left', none: 'none left' }
const table: Table = {
  id: 't', name: 'Things', one: 'Thing', icon: 'Table2', order: 1, by: 'me', at: 1, views: [],
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money', currency: 'GBP' }, { id: 'web', name: 'Web', type: 'money', currency: 'GBP' }, { id: 'face', name: 'Picture', type: 'picture' }, { id: 'kind', name: 'Kind', type: 'choice', options: [{ id: 'k1', label: 'Pans', tone: 'info' }, { id: 'k2', label: 'Pots', tone: 'ok' }] }, { id: 'maker', name: 'Maker', type: 'text' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'n', name: 'Here', type: 'number' }, { id: 'low', name: 'Low', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'GBP' }, { id: 'stuff', name: 'Made of', type: 'text' }, { id: 'web2', name: 'Online', type: 'check' }],
  sell: { price: 'price', group: 'kind', picture: 'face', code: 'code', brand: 'maker', facts: ['stuff'], online: 'web2', channels: [{ id: 'web', name: 'Web', field: 'web', less: 10 }] }, stock: { field: 'n', low: 'low', cost: 'cost', moves: [] },
}
const open = (...rows: Row['values'][]) => { const held = bare({}), box = new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, currency: 'GBP' }], table: [table], row: rows.map((values, n) => ({ id: `r${n + 1}`, table: 't', order: n, values, by: 'me', at: 1, made: 1 })) }); return { box, all: () => thingsOf(box), one: (n: number) => thingsOf(box)[n - 1]! } }
const some = (n: number, on = '2027-03-01') => ({ n, on, at: 1, by: 'me' })

describe('a product', () => {
  it('says how it stands, and what is still missing of what its table asks', () => {
    const { all } = open({ name: 'Pan', price: 20, n: some(3), low: 5, face: 'a.webp', kind: 'k1', maker: 'Ona', code: 'P1' }, { name: 'Pot', n: some(0) }, { name: 'Tea', price: 0 }, { price: 9 })
    expect(all().map((one) => [one.name, one.state, one.missing])).toEqual([['Pan', 'low', []], ['Pot', 'out', ['price', 'picture', 'group', 'brand', 'code']], ['Tea', 'blank', ['picture', 'group', 'brand', 'code']]])
  })
  it('costs elsewhere what the rule says until somebody sets it by hand', () => {
    const { box, one } = open({ name: 'Pan', price: 19.99 })
    expect(one(1).prices.map((each) => [each.id, each.cents, each.own])).toEqual([['price', 1999, true], ['web', 1799, false]])
    box.patch('row', 'r1', { values: { ...one(1).row.values, web: 25 } }); expect(one(1).prices[1]).toMatchObject({ cents: 2500, own: true })
    box.patch('row', 'r1', { values: { ...one(1).row.values, web: 0 } }); expect(one(1).prices[1]).toMatchObject({ cents: 0, own: true })
    box.patch('row', 'r1', { values: { name: 'Pan' } }); expect(one(1).prices.map((each) => each.cents)).toEqual([undefined, undefined])
  })
  it('is worked out in whole cents, and in round thousands where money has none', () => { expect(lessBy(333, 10, 'GBP')).toBe(300); expect(lessBy(729_000, 18, 'VND')).toBe(598_000); expect(lessBy(999, 50, 'VND')).toBe(500) })
  it('stands in the shop once it is ticked and has a price and a picture', () => {
    const { all } = open({ name: 'A', price: 1, face: 'a', web2: true }, { name: 'B', price: 1, web2: true }, { name: 'C', price: 1, face: 'c' }, { name: 'D', face: 'd', web2: true })
    expect(all().map((one) => [one.online, mayStand(one)])).toEqual([[true, true], [true, false], [false, true], [true, false]]); expect(countViews(all())).toMatchObject({ all: 4, online: 1, off: 3, sell: 3, ask: 1 })
  })
  it('changes when a sale goes through at the counter', () => {
    const { box, one } = open({ name: 'Pan', price: 20, n: some(6), low: 5 }); expect(one(1).state).toBe('fine')
    box.patch('row', 'r1', { slips: [{ id: 's', n: -2, at: Date.now(), by: 'me', order: 'o1' }] }); expect(one(1)).toMatchObject({ level: 4, state: 'low' })
  })
})
describe('the list', () => {
  const four = () => open({ name: 'Nồi inox 24', price: 5, n: some(9), maker: 'Ona', code: 'KEL-0001' }, { name: 'Pan 9', price: 3, n: some(0) }, { name: 'Pan 10', n: some(4) }, { name: 'Lid', price: 4 })
  it('finds words without their accents, and a code without its dashes', () => { const one = four().one(1); for (const words of ['noi 24', 'INOX', 'kel0001', 'KEL-0001', 'ona noi', '']) expect(says(one, words), words).toBe(true); expect(says(one, 'pan')).toBe(false) })
  it('puts what is out on top until somebody sorts, and what has nothing last', () => {
    const all = four().all(), names = (list: Thing[]) => list.map((one) => one.name)
    expect(names(inOrder(all, null))[0]).toBe('Pan 9'); expect(names(inOrder(all, { by: 'price', down: false }))).toEqual(['Pan 9', 'Lid', 'Nồi inox 24', 'Pan 10']); expect(names(inOrder(all, { by: 'price', down: true }))).toEqual(['Nồi inox 24', 'Lid', 'Pan 9', 'Pan 10'])
    expect(names(inOrder(all, { by: 'name', down: false }))).toEqual(['Lid', 'Nồi inox 24', 'Pan 9', 'Pan 10'])
  })
  it('turns a head up, down and back', () => { const up = nextSort(null, 'price'), down = nextSort(up, 'price'); expect([up, down, nextSort(down, 'price'), nextSort(down, 'name')]).toEqual([{ by: 'price', down: false }, { by: 'price', down: true }, null, { by: 'name', down: false }]) })
  it('narrows by view, words and price together', () => { const all = four().all(); expect(sift(all, 'sell', '', {}).map((one) => one.name)).toEqual(['Nồi inox 24', 'Lid']); expect(sift(all, 'all', '', { from: 400, to: 500 }).map((one) => one.name)).toEqual(['Nồi inox 24', 'Lid']); expect(sift(all, 'missing', 'pan', { miss: ['price'] }).map((one) => one.name)).toEqual(['Pan 10']) })
  it('offers a column only where a table has it', () => {
    const ids = (one: Table) => columnsOf([one], (id) => id).map((each) => each.id)
    expect(ids(table)).toEqual(['picture', 'name', 'code', 'brand', 'group', 'state', 'level', 'theirs', 'price', 'channel:web', 'full', 'online', 'pace', 'field:low', 'field:cost', 'field:stuff'])
    const { stock: _, ...still } = table; expect(ids({ ...still, sell: { price: 'price' } })).not.toContain('level'); expect(usual(columnsOf([table], (id) => id))).toContain('channel:web')
  })
})
describe('what an empty box most likely says', () => {
  const rows = (last: Row['values']) => open({ name: 'Ona pan 24', maker: 'Ona', kind: 'k1', code: 'ONAP0001', price: 20, cost: 10, stuff: 'Steel' }, { name: 'Ona pan 26', maker: 'Ona', kind: 'k1', code: 'ONAP0002', price: 30, cost: 15, stuff: 'Steel' }, { name: 'Brin pan 28', maker: 'Brin', kind: 'k1', code: 'BRIP0009', price: 40, cost: 20, stuff: 'Steel' }, last)
  const told = (last: Row['values']) => { const { all, one } = rows(last); return Object.fromEntries(guessesFor(all(), one(4)).map((each) => [each.field, [each.value, each.why]])) }
  it('reads the maker and the group off the name, and the rest off names like it', () => { expect(told({ name: 'Ona pan 30' })).toMatchObject({ maker: ['Ona', 'named'], kind: ['k1', 'named'], stuff: ['Steel', 'alike'] }) })
  it('counts on from the last code that looks like it', () => { expect(told({ name: 'Ona pan 30', maker: 'Ona', kind: 'k1' })['code']).toEqual(['ONAP0003', 'next']) })
  it('never gives a code away twice', () => { const { all, one, box } = rows({ name: 'Ona pan 30', maker: 'Ona', kind: 'k1' }); box.patch('row', 'r3', { values: { ...one(3).row.values, code: 'BRIP0009, ONAP0003' } }); expect(nextCode(all(), one(4))?.code).toBe('ONAP0004') })
  it.each(['VND', 'JPY', 'GBP'])('shows the suggested %s price that accepting it will save', currency => {
    const { box, one, all } = rows({ name: 'Pan', kind: 'k1', cost: 3000 })
    box.patch('table', 't', { fields: table.fields.map(f => f.type === 'money' ? { ...f, currency } : f) })
    const item = one(4), guess = guessesFor(all(), item).find(each => each.need === 'price')!
    const host = document.createElement('div'), root = createRoot(host)
    flushSync(() => root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(ThingPage, { id: item.id })))))
    const page = host.querySelector('.gt-guesses')?.textContent
    root.unmount()
    takeAll(box, [{ id: item.id, guess }])
    expect(one(4).currency).toBe(currency)
    expect(page).toContain('Price: ' + minor(one(4).price!, currency, currency === 'GBP', true))
  })
  it('says a price only from what the group usually adds', () => { expect(told({ name: 'Ona pan 30', kind: 'k1', cost: 30 })['price']).toEqual([59.9, 'usual']); expect(told({ name: 'Ona pot', kind: 'k2', cost: 30 })['price']).toBeUndefined() })
  it('says nothing of what is there already, and nothing where nothing is like it', () => { expect(told({ name: 'Ona pan 30', maker: 'Brin', kind: 'k2', code: 'X', price: 1, stuff: 'Tin' })).toEqual({}); expect(told({ name: 'Zither' })).toEqual({}) })
})
describe('the message for a customer', () => {
  it('has only what is known', () => {
    const { one } = open({ name: 'Pan', price: 20, maker: 'Ona', stuff: 'Steel' }, { name: 'Pot' })
    expect(messageFor(one(1), SAY)).toBe('Pan\n\nFacts:\n- Brand: Ona\n- Made of: Steel\n\nPrice: £20.00'); expect(messageFor(one(1), SAY, { channel: 'web' })).toContain('Web: £18'); expect(messageFor(one(2), SAY)).toBe('Pot\n\nPrice: ask us')
  })
})
describe('the shop to look around in', () => {
  it('has no thing that went out more often than it came in, in either language and either money', () => {
    for (const [currency, lang] of [['GBP', 'en'], ['VND', 'vi']] as const) {
      const { stores, ...shop } = homeware(currency, lang), held = bare({}), box = new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, currency, stores }], ...shop }), all = thingsOf(box)
      expect(all).toHaveLength(50); expect(stores.filter((one) => one.main)).toHaveLength(1)
      for (const one of all) { expect(one.level === undefined || one.level >= 0, `${one.name} ${one.level}`).toBe(true); if (one.item?.lots) expect(one.item.lots.short ?? 0, one.name).toBe(0) }
      const views = countViews(all); expect(views.ask).toBeGreaterThan(3); expect(views.missing).toBeGreaterThan(5); expect(views.missing).toBeLessThan(20)
    }
  })
})

describe('many prices at once', () => {
  const shop = () => open({ name: 'Pan', code: 'P-1', price: 20, cost: 12 }, { name: 'Pot', code: 'P-2', price: 40, web: 30 }, { name: 'Lid', code: 'P-3' }, { name: 'Lid, blue', code: 'p3', price: 5 })
  it('reads a list as a spreadsheet copies it, or as somebody types it', () => {
    expect(readPaste('P-1\tPan\t1,250.50\n\nP-2 £18\nP-3; 7\nnothing here\nP-4', 'GBP')).toEqual({ asked: [{ code: 'P-1', cents: 125050 }, { code: 'P-2', cents: 1800 }, { code: 'P-3', cents: 700 }], unread: [{ at: 5, says: 'nothing here' }, { at: 6, says: 'P-4' }] })
    setLocale('vi'); expect(readPaste('P-1\t1.250.000 ₫', 'VND').asked).toEqual([{ code: 'P-1', cents: 1_250_000 }])
  })
  it('holds back what nobody can mean, and says why', () => {
    const { all } = shop(), plan = planOf(all(), 'price', readPaste('p1 21\nP-2 40\nP-1 22\nP-3 6\nX 1', 'GBP').asked)
    expect(plan.take.map((one) => [one.one!.name, one.was, one.cents])).toEqual([['Pan', 2000, 2100]]); expect(plan.same.map((one) => one.code)).toEqual(['P-2']); expect(plan.held.map((one) => [one.code, one.why])).toEqual([['P-1', 'twice'], ['P-3', 'unknown'], ['X', 'unknown']])
  })
  it('holds back a jump and a loss until somebody lets them through, and never what may not be changed', () => {
    const { all } = shop(), why = (list: string, free?: boolean, may?: () => boolean) => { const plan = planOf(all(), 'price', readPaste(list, 'GBP').asked, { free, may }); return plan.held.map((one) => one.why) }
    expect(why('P-1 27\nP-2 26')).toEqual(['big', 'big']); expect(why('P-1 11')).toEqual(['cost']); expect(why('P-1 11\nP-2 90', true)).toEqual([]); expect(why('P-1 21', true, () => false)).toEqual(['may'])
  })
  it('changes one place only, sets it by hand there, and goes back in one step', () => {
    const { box, all } = shop(), plan = planOf(all(), 'web', askEach(all(), 'web', { percent: -10 }))
    expect(plan.held.map((one) => [one.one!.name, one.why])).toEqual([['Lid', 'none']]); expect(putPrices(box, 'web', plan.take)).toBe(3)
    expect(all().map((one) => one.prices.map((each) => each.cents))).toEqual([[2000, 1620], [4000, 2700], [undefined, undefined], [500, 405]]); expect(all()[0]!.prices[1]!.own).toBe(true)
    box.undo(); expect(all()[0]!.prices[1]).toMatchObject({ cents: 1800, own: false }); expect(all()[1]!.prices[1]!.cents).toBe(3000)
  })
  it('says what each place leaves of its price', () => {
    const { all } = shop(), [pan, pot, lid] = all().map(leftOf)
    expect(pan!.at.map((one) => Math.round(one.keeps!))).toEqual([40, 33]); expect(pan!.under).toBe(false); expect(pot).toMatchObject({ unset: false, under: false }); expect(pot!.cost).toBeUndefined(); expect(lid!.unset).toBe(true)
  })
})

describe('filling in many', () => {
  it('reads cells as a spreadsheet copies them, line ends and quotes in a cell too', () => { expect(cellsOf('a\tb\r\n"two\nlines"\t"say ""hi"""\n\n')).toEqual([['a', 'b'], ['two\nlines', 'say "hi"']]); expect(cellsOf('')).toEqual([]) })
  it('lays them where somebody stands, and says what hung over', () => {
    expect(layOn([['1', '2'], ['', '4'], ['5', '6']], ['a', 'b', 'c'], ['x', 'y'], 1, 1)).toEqual({ edits: [{ id: 'b', field: 'y', typed: '1' }], lost: 4, rows: 1 })
  })
  it('fills what is empty, names a choice by its words, and leaves alone what stands there or does not fit', () => {
    const { box, one } = open({ name: 'Pan', price: 20 }, { name: 'Pot' }), lay = (over?: boolean) => fillIn(box, [{ id: 'r1', field: 'price', typed: '25' }, { id: 'r1', field: 'kind', typed: 'pans' }, { id: 'r2', field: 'kind', typed: 'Sofas' }, { id: 'r2', field: 'price', typed: '£1,200.50' }], 'GBP', over)
    expect(lay()).toMatchObject({ cells: 2, rows: 2, kept: [{ id: 'r1', field: 'price', why: 'there', now: '20' }, { id: 'r2', field: 'kind', why: 'wrong' }] }); expect([one(1).group, one(1).price, one(2).price]).toEqual(['Pans', 2000, 120050])
    expect(lay(true).cells).toBe(1); expect(one(1).price).toBe(2500); box.undo(); expect(one(1).price).toBe(2000)
  })
  it('takes suggestions as one step and never over what somebody typed meanwhile', () => {
    const { box, all, one } = open({ name: 'Ona pan', kind: 'k1', maker: 'Ona' }, { name: 'Ona pot', kind: 'k2' }, { name: 'Ona lid', kind: 'k2' }), some = all().flatMap((each) => guessesFor(all(), each).filter((guess) => guess.need === 'brand').map((guess) => ({ id: each.id, guess })))
    expect(some.length).toBe(2); box.patch('row', 'r3', { values: { ...one(3).row.values, maker: 'Else' } }); expect(takeAll(box, some)).toMatchObject({ cells: 1, rows: 1 }); expect(all().map((each) => each.brand)).toEqual(['Ona', 'Ona', 'Else'])
  })
  it('asks only for columns the table keeps, and measures how far the list is', () => { const { all } = open({ name: 'Pan', price: 1, face: 'a', kind: 'k1', maker: 'O', code: '1' }, { name: 'Pot' }); expect(fillFields(table).map((one) => one.id)).toEqual(['maker', 'kind', 'code', 'price', 'stuff']); expect(fullness(all())).toBe(50) })
})

describe('what is left, and what stands in the online shop', () => {
  it('puts the sizes of one thing on one card, from the lowest price that can be sold', () => {
    const { box, all } = open({ name: 'Ona pan 24', price: 20, n: some(0) }, { name: 'Tea', price: 3 }, { name: 'Ona pan 28', price: 30, n: some(2) }, { name: 'Ona pan 30', price: 35, n: some(1) }, { name: 'Lid', n: some(1) })
    box.patch('table', 't', { fields: [...table.fields, { id: 'fam', name: 'Family', type: 'text' }], sell: { ...table.sell!, family: 'fam' } }); for (const id of ['r1', 'r3', 'r4']) box.patch('row', id, { values: { ...box.one('row', id)!.values, fam: 'Ona pan' } })
    expect([apart('Ona pan, 28 cm', 'Ona pan'), apart('Ona pan red', 'Ona pan'), apart('Ona pan', 'Ona pan'), apart('Lid', 'Ona pan')]).toEqual(['28 cm', 'Red', 'Ona pan', 'Lid'])
    expect(cardsOf(all()).map((one) => [one.name, one.all.length, one.cents, !!one.from, one.here])).toEqual([['Ona pan', 3, 3000, true, true], ['Tea', 1, 300, false, true], ['Lid', 1, undefined, false, false]])
  })
  it('says the one reason a product is not in the shop, and puts there only what may stand', () => {
    const { box, all } = open({ name: 'A', price: 1, face: 'a', web2: true }, { name: 'B', price: 1, face: 'b' }, { name: 'C', web2: true }), shelf = shelfOf(all())
    expect(shelf.on.map((one) => one.name)).toEqual(['A']); expect(shelf.off).toBe(2); expect(shelf.out.map((one) => [one.why, one.things.map((each) => each.name)])).toEqual([['off', ['B']], ['price', ['C']], ['picture', ['C']]])
    expect(showThere(box, all(), true)).toBe(1); expect(shelfOf(all()).on.length).toBe(2); expect(showThere(box, all(), false)).toBe(3); box.undo(); expect(shelfOf(all()).on.length).toBe(2)
  })
})

describe('the columns that have room', () => {
  const some = ['picture', 'name', 'group', 'level', 'price', 'channel:a', 'channel:b', 'full'].map((id) => ({ id, name: id, ...(id.startsWith('channel:') ? { channel: id.slice(8) } : {}) })), left = (room: number) => fitting(some, room).map((one) => one.id)
  it('leaves out the last channel first, then the group, then what is missing, and never the name, the count or the price', () => {
    expect(left(2000)).toEqual(some.map((one) => one.id)); expect(left(1100)).toEqual(['picture', 'name', 'group', 'level', 'price', 'channel:a', 'full']); expect(left(950)).toEqual(['picture', 'name', 'group', 'level', 'price', 'full']); expect(left(800)).toEqual(['picture', 'name', 'level', 'price', 'full']); expect(left(200)).toEqual(['picture', 'name', 'level', 'price'])
  })
})
describe('sizes and colours', () => {
  const kinds: Table = { ...table, fields: [...table.fields, { id: 'set', name: 'Family', type: 'text' }, { id: 'size', name: 'Size', type: 'text' }, { id: 'hue', name: 'Colour', type: 'choice', options: [{ id: 'h1', label: 'Red', tone: 'crit' }, { id: 'h2', label: 'Blue', tone: 'info' }] }], sell: { ...table.sell!, family: 'set', options: ['size', 'hue'] } }
  const shop = (...rows: Row['values'][]) => { const held = open(...rows); held.box.patch('table', 't', { fields: kinds.fields, sell: kinds.sell }); return held }
  const pan = { name: 'Pan, 24, red', price: 20, code: 'P1', n: some(3), face: 'a.webp', maker: 'Ona', stuff: 'Iron', set: 'Pan', size: '24', hue: 'h1', web2: true }
  it('makes one for each combination there is not yet, and names what it makes', () => {
    const { all, one } = shop(pan, { ...pan, name: 'Pan, 28, red', code: 'P2', size: '28' }), plan = planKinds(all(), one(1), { size: ['24', ' 28 ', '30', '30'], hue: ['Red', 'blue'] })
    expect(plan).toEqual({ fresh: [['24', 'blue'], ['28', 'blue'], ['30', 'Red'], ['30', 'blue']], there: 2 }); expect(headOf(all(), one(1))).toBe('Pan'); expect(kindSays(one(1))).toBe('24, Red')
  })
  it('gives each its own code, picture and stock, and one undo takes all of them back', () => {
    const { box, all, one } = shop(pan), made = makeKinds(box, all(), one(1), [['30', 'Red'], ['30', 'Green']]), fresh = made.map((id) => all().find((each) => each.id === id)!)
    expect(fresh.map((each) => [each.name, each.code, each.pictures.length, each.price, each.brand, each.level, each.online])).toEqual([['Pan, 30, red', '', 0, 2000, 'Ona', undefined, false], ['Pan, 30, green', '', 0, 2000, 'Ona', undefined, false]])
    expect(kindsOf(all(), one(1)).map((each) => kindSays(each))).toEqual(['24, Red', '30, Red', '30, Green']); box.undo(); expect(all()).toHaveLength(1); expect(box.one('table', 't')!.fields.find((each) => each.id === 'hue')!.options).toHaveLength(2)
  })
  it('refuses what it cannot make, and says which', () => {
    const { all, one } = shop(pan, { name: 'Lid', price: 5 }), why = (plan: ReturnType<typeof planKinds>) => [plan.stop, plan.at?.id]
    expect(why(planKinds(all(), one(1), {}))).toEqual(['none', undefined]); expect(why(planKinds(all(), one(1), { size: ['24'] }))).toEqual(['none', undefined]); expect(why(planKinds(all(), one(2), { size: ['24'] }))).toEqual(['own', 'size'])
    expect(planKinds(all(), one(2), { size: ['24'] }, { size: '20', hue: 'Red' }).fresh).toEqual([['24', 'Red']]); expect(why(planKinds(all(), one(1), { hue: ['Green'] }, {}, false))).toEqual(['choice', 'hue'])
    const sizes = (n: number) => ({ size: Array.from({ length: n }, (_, at) => `s${at}`) }); expect(planKinds(all(), one(1), sizes(MOST - 1)).stop).toBeUndefined(); expect(planKinds(all(), one(1), sizes(MOST)).stop).toBe('many')
    const plain = open(pan); expect(planKinds(plain.all(), plain.one(1), { size: ['1'] }).stop).toBe('axes')
  })
  it('makes products that are there kinds of one, or refuses the whole of it', () => {
    const { box, all } = shop({ name: 'Mug red', price: 4, code: 'M1' }, { name: 'Mug blue', price: 5, code: 'M2' }, pan), field = axesOf(kinds)[1]!, two = () => all().slice(0, 2), says = { r1: 'Red', r2: 'Blue', r3: 'x' }
    expect([gatherStops(two().slice(1), field, says), gatherStops(two(), undefined, says), gatherStops(all(), field, says), gatherStops(two(), field, { r1: 'Red' }), gatherStops(two(), field, { r1: 'Red', r2: ' red' })].map((one) => [one!.stop, one!.one?.id])).toEqual([['few', undefined], ['axes', undefined], ['family', 'r3'], ['blank', 'r2'], ['same', 'r2']])
    expect(gatherStops(two(), field, says)).toBeUndefined(); gather(box, all(), two(), field, says); expect(kindsOf(all(), two()[0]!).map((one) => [one.name, one.code, one.price, kindSays(one)])).toEqual([['Mug red', 'M1', 400, 'Red'], ['Mug blue', 'M2', 500, 'Blue']]); box.undo(); expect(two().map((one) => one.family)).toEqual(['', ''])
  })
  it('gives a table that keeps none the columns for it, and takes one that is there already', () => {
    const { box, one } = open(pan); giveAxes(box, table, ['made of', 'Size'], 'Family'); const now = box.one('table', 't')!
    expect(axesOf(now).map((each) => each.name)).toEqual(['Made of', 'Size']); expect(now.fields).toHaveLength(table.fields.length + 2); expect(planKinds([one(1)], one(1), { stuff: ['Steel'] }, { [axesOf(now)[1]!.id]: 'M' }).fresh).toEqual([['Steel', 'M']])
  })
})
describe('a price for some days', () => {
  const DAY = 86_400_000, day = (on: string) => new Date(`${on}T00:00:00`).getTime(), deal = (part: Partial<Deal> = {}): Deal => ({ id: 'd1', field: 'price', cents: 1500, from: day('2027-03-03'), until: day('2027-03-06'), why: 'Weekend', by: 'me', at: 1, ...part })
  const pan = { name: 'Pan', price: 20, n: some(3), low: 1, web2: true, cost: 12 }
  it('counts its first moment and not its last, and the price before holds again by itself', () => {
    const { box, one } = open(pan); box.patch('row', 'r1', { deals: [deal()] }); const at = (time: number) => listed(box, 'r1', time)
    expect([at(day('2027-03-03') - 1), at(day('2027-03-03')), at(day('2027-03-06') - 1), at(day('2027-03-06'))]).toEqual([2000, 1500, 1500, 2000])
    expect([one(1).price, one(1).was, one(1).prices[0]]).toEqual([1500, 2000, expect.objectContaining({ cents: 1500, usual: 2000 })]); expect(one(1).prices[1]).toMatchObject({ cents: 1800, own: false })
    expect(goodsIn(box).products[0]).toMatchObject({ price: 1500, was: 2000 }); vi.setSystemTime(day('2027-03-06')); expect([one(1).price, one(1).was]).toEqual([2000, undefined]); expect(goodsIn(box).products[0]).toMatchObject({ price: 2000, was: null })
    expect([lastTurn(box.all('row'), day('2027-03-04')), nextTurn(box.all('row'), day('2027-03-04')), nextTurn(box.all('row'), day('2027-03-06'))]).toEqual([day('2027-03-03'), day('2027-03-06'), Infinity])
  })
  it('may begin where another ends, never inside it, and each place has its own', () => {
    const row = { deals: [deal()] }, way = (from: string, until: string, field = 'price') => inTheWay(row, field, day(from), day(until))?.id
    expect([way('2027-03-06', '2027-03-08'), way('2027-03-01', '2027-03-03'), way('2027-03-05', '2027-03-08'), way('2027-03-04', '2027-03-05'), way('2027-03-01', '2027-03-09'), way('2027-03-04', '2027-03-05', 'web')]).toEqual([undefined, undefined, 'd1', 'd1', 'd1', undefined])
  })
  it('keeps both when two people set one at the same moment, and the one said first holds', () => {
    const mine = onto<Partial<Row>>({}, { deals: [deal({ id: 'z', at: 5 })] }, {}), both = onto<Partial<Row>>({}, { deals: [deal({ id: 'a', at: 6, cents: 1 })] }, mine)!
    expect(both.deals!.map((one) => one.id).sort()).toEqual(['a', 'z']); expect(dealOn(both, 'price', day('2027-03-04'))!.id).toBe('z')
  })
  it('shows what it will do before it does it, for one and for many, and undoes it as one', () => {
    const { box, all, one } = open(pan, { ...pan, name: 'Pot', cost: 19 }, { name: 'Lid' }, { ...pan, name: 'Tea' }); box.patch('row', 'r4', { deals: [deal({ from: day('2027-03-05'), until: day('2027-03-09') })] })
    const days = { from: '2027-03-03', until: '2027-03-05' }, plan = planDeals(all(), 'price', { percent: 10 }, days, 'Weekend')
    expect(plan.take.map((each) => [each.one.name, each.cents, each.loud])).toEqual([['Pan', 1800, undefined], ['Pot', 1800, 'cost']]); expect(plan.held.map((each) => [each.one.name, each.why])).toEqual([['Lid', 'blank'], ['Tea', 'way']])
    // Today begins now, not this morning; the last day is a whole one.
    expect(plan.days).toEqual({ from: Date.now(), until: day('2027-03-06') }); expect(putDeals(box, plan, ' Weekend ')).toBe(2); expect([one(1).price, one(2).price, one(1).row.deals![0]!.why]).toEqual([1800, 1800, 'Weekend']); box.undo(); expect([one(1).price, one(2).price]).toEqual([2000, 2000])
    const stop = (said: object, over: object = {}, why = 'x') => planDeals([one(1)], 'price', said, { ...days, ...over }, why).stop
    expect([stop({ cents: 1 }, { until: '' }), stop({ cents: 1 }, { until: '2027-03-01' }), stop({ cents: 1 }, { from: '2027-03-01', until: '2027-03-02' }), stop({}), stop({ percent: 100 }), stop({ cents: 1 }, {}, ' ')]).toEqual(['until', 'days', 'past', 'number', 'number', 'why'])
    expect(planDeals([one(1)], 'price', { cents: 2000 }, days, 'x').held[0]!.why).toBe('same'); expect(planDeals([one(1)], 'price', { cents: 1200 }, days, 'x').take[0]!.loud).toBe('far'); expect(planDeals([one(1)], 'price', { cents: 1500 }, days, 'x', () => false).held[0]!.why).toBe('may')
  })
  it('is called off with a reason and never written over; the days it leaves are free again', () => {
    const { box, one } = open(pan); box.patch('row', 'r1', { deals: [deal(), deal({ id: 'd2', from: day('2027-03-10'), until: day('2027-03-12') })] })
    expect(endDeal(box, 'r1', 'd1', ' ')).toBe(false); expect(endDeal(box, 'r1', 'd1', 'Sold out')).toBe(true); expect(endDeal(box, 'r1', 'd1', 'Again')).toBe(false); expect(endDeal(box, 'r1', 'd2', 'Not now')).toBe(true)
    const [first, second] = one(1).row.deals!; expect(one(1).price).toBe(2000); expect([first!.until, first!.off!.why, second!.cents]).toEqual([day('2027-03-06'), 'Sold out', 1500]); expect(inTheWay(one(1).row, 'price', Date.now(), Date.now() + 20 * DAY)).toBeUndefined()
    expect(new Set(dealFields({ deals: [deal()] }, one(1).row))).toEqual(new Set(['price'])); expect(dealFields(one(1).row, one(1).row)).toEqual([])
  })
  it('is the price at the counter: nobody needs to be allowed to change prices for it', () => {
    const { box } = open(pan); box.patch('row', 'r1', { deals: [deal({ until: Date.now() + 60_000 })] }); const sale = (price: number) => ({ drawer: 'x', lines: [{ id: 'l', stock: 'r1', words: 'Pan', count: 1, price, tax: 0 }] }) as unknown as Order
    expect([cutsAt(box, null, sale(1500)), cutsAt(box, null, sale(1400))]).toEqual([false, true])
    // The days end while it is being paid for: it still costs what was said a moment ago, and not tomorrow.
    vi.setSystemTime(Date.now() + 120_000); expect(cutsAt(box, null, sale(1500))).toBe(false); vi.setSystemTime(Date.now() + 2 * 3_600_000); expect(cutsAt(box, null, sale(1500))).toBe(true)
  })
  it('does not weigh a new usual price against the price of these days', () => {
    const { box, all } = open(pan); box.patch('row', 'r1', { deals: [deal({ cents: 1300 })] }); expect(planOf(all(), 'price', askEach(all(), 'price', { percent: 5 })).take.map((line) => [line.was, line.cents])).toEqual([[2000, 2100]])
  })
})
describe('many products out of one file', () => {
  const shop = () => { const held = open({ name: 'Pan', price: 20, code: 'P-1', kind: 'k1', cost: 12, n: some(3) }, { name: 'Pot', price: 30, web: 25, code: 'P-2', maker: 'Ona' }, { name: 'Lid', price: 5, code: 'P-3' }); const read = (text: string, how: Partial<How> = {}) => readFile(held.all(), table, cellsOf(text), { currency: 'GBP', ...how }); return { ...held, read } }
  const does = (read: ReturnType<typeof readFile>) => read.lines.map((one) => [one.code, one.does, ...one.changes.map((each) => `${each.field.id} ${each.was}>${each.now}`), ...one.bad.map((bad) => bad.why)])
  it('finds a line by its code, leaves what is empty and what is the same, and empties what says so', () => {
    const { read } = shop(), got = read('Code\tName\tPrice\tWeb\tMaker\tColour\nP-1\tPan\t21,50\t\t\tx\np-2\t\t30.00\t[clear]\t[xoá]\tx\nP-3\tLid\t5\t\t\tx\n\t\t9')
    expect(does(got)).toEqual([['P-1', 'change', 'price 20>21.5'], ['p-2', 'change', 'web 25>', 'maker Ona>'], ['P-3', 'same']]); expect(got.heads.at(-1)).toEqual({ name: 'Colour' }); expect(got.codeless).toBe(1); expect(got.lines.map((one) => one.at)).toEqual([2, 3, 4])
  })
  it('leaves a line out whole when one thing in it is wrong, with every reason', () => {
    const { read } = shop(), got = read('SKU\tGiá bán\tKind\tOnline\tName\nP-1\tdear\tSpoons\tmaybe\t[clear]\nP-2\t1\nP-2\t2\nP-9\t3\nP-1x\t4')
    expect(does(got)).toEqual([['P-1', 'wrong', 'number', 'choice', 'yesno', 'keeps'], ['P-2', 'wrong', 'twice'], ['P-2', 'wrong', 'twice'], ['P-9', 'wrong', 'unknown'], ['P-1x', 'wrong', 'unknown']])
    expect(does(read('code\tprice\nP-1\t11.99'))).toEqual([['P-1', 'wrong', 'price 20>11.99', 'cost']]); expect(does(read('code\tprice\nP-1\t21', { may: (_, __, field) => field !== 'price' }))).toEqual([['P-1', 'wrong', 'may']])
    expect([read('').stop, read('Name\tPrice\nPan\t3').stop]).toEqual(['empty', 'nocode']); expect(does(read('code\tprice\nP-7\t3', { fresh: true, binned: new Set(['p-7']) }))).toEqual([['P-7', 'wrong', 'binned']])
  })
  it('makes what is not there only when asked, and only with a name', () => {
    const { box, all, read } = shop(), text = 'code\tname\tprice\tonline\nN-1\tJug\t9\tyes\nN-2\t\t4\t', got = read(text, { fresh: true }); expect(does(got)).toEqual([['N-1', 'make', 'code >N-1', 'name >Jug', 'price >9', 'web2 no>yes'], ['N-2', 'wrong', 'code >N-2', 'price >4', 'nameless']].map((line) => line.map((one) => one.replace('web2 no>', 'web2 >'))))
    runFile(box, table, 'new.csv', got, got); expect(all().map((one) => one.name)).toEqual(['Pan', 'Pot', 'Lid', 'Jug']); expect(all()[3]).toMatchObject({ code: 'N-1', price: 900, online: true }); expect(does(read(text, { fresh: true }))[0]).toEqual(['N-1', 'same'])
  })
  it('does it once: the same file again changes nothing, and a catalogue that moved meanwhile is looked at again', () => {
    const { box, one, read } = shop(), text = 'code\tprice\nP-1\t22\nP-2\t33', shown = read(text); box.patch('row', 'r2', { values: { ...one(2).row.values, price: 31 } })
    expect(runFile(box, table, 'a.csv', shown, read(text))).toBe('moved'); expect(one(1).price).toBe(2000); expect(typeof runFile(box, table, 'a.csv', read(text), read(text))).toBe('object'); expect([one(1).price, one(2).price]).toEqual([2200, 3300]); expect(runFile(box, table, 'a.csv', read(text), read(text))).toBe('nothing'); expect(box.all('haul')).toHaveLength(1)
  })
  it('is taken back as a whole, but not over what somebody changed or sold since', () => {
    const { box, all, one, read } = shop(), text = 'code\tname\tprice\tmaker\nP-1\t\t22\tBo\nP-2\t\t33\t\nN-1\tJug\t9\t\nN-2\tCup\t4\t', shown = read(text, { fresh: true }), haul = runFile(box, table, 'a.csv', shown, shown); if (typeof haul === 'string') throw new Error(haul)
    box.patch('row', 'r2', { values: { ...one(2).row.values, price: 34 } }); const jug = all().find((each) => each.name === 'Jug')!; box.put('trip', { id: 'x', row: jug.id, do: 'in', n: 1, at: 1, by: 'me' } as never)
    expect(backOf(box, haul).map((each) => [each.name, each.stays])).toEqual([['Pan', undefined], ['Pot', 'moved'], ['Jug', 'used'], ['Cup', undefined]]); expect(takeBack(box, haul.id)).toBe(2); expect(takeBack(box, haul.id)).toBe(0)
    expect(all().map((each) => [each.name, each.price, each.brand])).toEqual([['Pan', 2000, ''], ['Pot', 3400, 'Ona'], ['Lid', 500, ''], ['Jug', 900, '']]); expect(box.one('haul', haul.id)!.back).toMatchObject({ n: 2, by: 'me' })
  })
  it('comes out as a file that changes nothing when it comes back', () => {
    const { box, all, read } = shop(); box.patch('row', 'r3', { values: { ...box.one('row', 'r3')!.values, name: 'Lid, "24"', stuff: 'Steel; glass' } }); const cells = asFile(all(), table); expect(cells[0]!.slice(0, 2)).toEqual(['Code', 'Name']); expect(asCsv(cells)).toContain('"Lid, ""24"""')
    expect(new Set(readFile(all(), table, cells, { currency: 'GBP' }).lines.map((one) => one.does))).toEqual(new Set(['same'])); expect(read('x').stop).toBe('nocode')
  })
})
describe('where each product stands', () => {
  const shop = () => { const held = open({ name: 'Pan', price: 20, face: 'a.webp', n: some(3), web2: true }, { name: 'Pot', price: 30, face: 'b.webp', n: some(0), web2: true }, { name: 'Lid', price: 5, n: some(2) }, { name: 'Tray', web2: true, face: 'c.webp' }, { name: 'Jug', price: 9, face: 'd.webp', n: some(1) }), now = () => held.box.one('table', 't')!; return { ...held, now, places: () => placesOf(now(), 'Ours'), at: (n: number, place = 0) => cellAt(held.one(n), placesOf(now(), 'Ours')[place]!) } }
  it('is read off the product: there, what it lacks, and never there without a price', () => {
    const { at, places } = shop(); expect(places().map((one) => [one.id, one.name, one.on, one.photos])).toEqual([[OWN, 'Ours', 'web2', 1], ['web', 'Web', undefined, 1]])
    expect([1, 2, 3, 4, 5].map((n) => [at(n).on, at(n).can, ...at(n).lacks])).toEqual([[true, true], [true, true, 'stock'], [false, false, 'photos'], [false, false, 'price'], [false, true]])
  })
  it('keeps nothing of a further place until somebody says so, and then in a column of its own', () => {
    const { box, now, at, places } = shop(); expect([at(1, 1).on, at(1, 1).can]).toEqual([false, false]); keepPlace(box, now(), 'web', 'Web: there'); keepPlace(box, now(), 'web', 'Web: there')
    expect(now().fields.filter((one) => one.name === 'Web: there')).toHaveLength(1); expect(places()[1]!.on).toBe(now().fields.at(-1)!.id); expect(at(1, 1).can).toBe(true); expect(now().sell!.channels![0]).toMatchObject({ field: 'web', less: 10 })
  })
  it('asks for as many pictures as the place wants', () => {
    const { box, now, at } = shop(); expect(askPhotos(box, now(), OWN, 3)).toBe(true); expect([at(1).short, at(1).on, at(1).can, at(3).short]).toEqual([2, true, false, 3]); expect([0, 21, 1.5, NaN].map((n) => askPhotos(box, now(), OWN, n))).toEqual([false, false, false, false]); expect(at(1).place.photos).toBe(3)
    askPhotos(box, now(), 'web', 2); expect([at(1).place.photos, at(1, 1).place.photos]).toEqual([3, 2])
  })
  it('puts many there as one step, leaves out what cannot stand there, and changes nothing the second time', () => {
    const { box, all, at, places } = shop(); expect(stand(box, all(), places()[0]!, true)).toBe(1); expect(stand(box, all(), places()[0]!, true)).toBe(0); expect([at(3).on, at(5).on]).toEqual([false, true]); box.undo(); expect(at(5).on).toBe(false)
    expect(stand(box, all(), places()[0]!, false)).toBe(3); expect(box.one('row', 'r4')!.values.web2).toBeUndefined(); expect(stand(box, all(), places()[1]!, true)).toBe(0); expect(stand(box, all(), places()[0]!, true, () => false)).toBe(0)
  })
  it('sorts them by what is to be done, for one place or for all', () => {
    const { at } = shop(), of = (n: number) => [at(n), at(n, 1)]; expect((['all', 'care', 'ready', 'lacks'] as const).map((show) => [1, 2, 3, 4, 5].filter((n) => shows(of(n), show)))).toEqual([[1, 2, 3, 4, 5], [2], [5], [3, 4]]); expect(shows(of(5), 'ready', 'web')).toBe(false)
  })
})
describe('codes', () => {
  it('are the same thing in every form a scanner or a hand gives them', () => {
    expect(['4006381333931', ' 4006381 333931', '4-006381-333931', ']E04006381333931', '04006381333931'].map(plainCode)).toEqual(Array(5).fill('4006381333931'))
    expect(['036000291452', '0036000291452', '00036000291452'].map(plainCode)).toEqual(Array(3).fill('036000291452')); expect(['96385074', '0000096385074', ']E496385074'].map(plainCode)).toEqual(Array(3).fill('96385074')); expect(plainCode(' p-1x ')).toBe('P-1X')
    expect([misread('4006381333930'), misread('4006381333931'), misread('036000291453'), misread('036000291452'), misread('P-1'), misread('12345')]).toEqual([true, false, true, false, false, false])
  })
  it('mean one thing or say why not: shared ones are never guessed', () => {
    const { box, all } = open({ name: 'Pan', code: '4006381333931, P-1' }, { name: 'Pot', code: '96385074' }, { name: 'Lid', code: 'p-1' }, { name: 'Jug' }), boxes = [{ row: 'r4', code: 'L7' }], what = (code: string) => { const heard = whatIs(all(), code, boxes); return 'one' in heard ? heard.one.name : 'many' in heard ? heard.many.map((one) => one.name) : heard }
    expect([what('04006381333931'), what('0000096385074'), what('P-1'), what('l7'), what('4006381333930'), what('4711'), what(' ')]).toEqual(['Pan', 'Pot', ['Pan', 'Lid'], 'Jug', { bad: true }, { none: true }, { none: true }]); expect(box.all('batch')).toEqual([])
  })
  it('are given out by us only to what has none, never twice, and not after the bin either', () => {
    const { box, all, one } = open({ name: 'Pan', code: 'P-1' }, { name: 'Pot' }, { name: 'Lid', code: ' ' }, { name: 'Old', code: ownCode(41) }, { name: 'Jug', code: '4006381333930' }); box.patch('row', 'r4', { bin: 1 })
    expect(ownCode(1)).toBe('2000000000015'); expect([isOurs(ownCode(9)), isOurs('4006381333931'), isOurs('2000000000016')]).toEqual([true, false, false])
    const got = giveCodes(box, all()); expect([...got]).toEqual([['r2', ownCode(42)], ['r3', ownCode(43)]]); expect(giveCodes(box, all()).size).toBe(0); expect([one(1).code, one(2).code]).toEqual(['P-1', ownCode(42)]); box.undo(); expect([one(2).code, one(3).code]).toEqual(['', ''])
    expect(giveCodes(box, all(), () => false).size).toBe(0)
  })
  it('that are missing, shared or typed wrong are told apart', () => {
    const { all } = open({ name: 'Pan', code: 'P-1' }, { name: 'Pot' }, { name: 'Lid', code: 'p-1' }, { name: 'Jug', code: '4006381333930' }, { name: 'Tray', code: 'T-1' }), told = codesIn(all())
    expect([told.none.map((one) => one.name), told.shared.map((one) => [one.code, one.things.map((each) => each.name)]), told.wrong.map((one) => one.name), told.fine]).toEqual([['Pot'], [['P-1', ['Pan', 'Lid']]], ['Jug'], 1]); expect(says(all()[0]!, 'p-1')).toBe(true)
  })
})
