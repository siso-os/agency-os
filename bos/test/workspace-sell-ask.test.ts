// "Xin bán": a line of a supplier that is none of ours yet, asked for by somebody who does not decide, and answered by an owner or a deputy. Made-up goods and made-up suppliers only.
import { beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Person, Row, Supply, Table } from '../workspace/src/base/model.ts'
import { supplyAsks, sellStops } from '../workspace/src/supply/asks.ts'
import { addList } from '../workspace/src/supply/lists.ts'
import { askToSell, askedFor, decideSell, openAsks, sellAskId } from '../workspace/src/supply/sell-ask.ts'
import { take } from '../workspace/src/supply/pairs.ts'
import { writes } from '../workspace/src/supply/server.ts'
import { readList, type List } from '../workspace/src/supply/read.ts'
import { cellsOf } from '../workspace/src/sheets-in/bring.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { workOf } from '../workspace/src/supply/work.ts'
import { letIn } from './supply-fixture.ts'

beforeEach(() => { setLocale('vi') })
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
const WORDS = { colour: 'Màu', family: 'Dòng' }, HEAD = 'Code\tName\tBrand\tColour\tTrade price\tRetail price\tStock\tBarcode'
const list = (lines: string[]) => readList([{ name: 'S', cells: cellsOf([HEAD, ...lines].join('\n')) }], { currency: 'VND' }) as List
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@x.test`, access: 'member', ...more }) as Person
/** A shop with an owner, a deputy, and two clerks; one supplier whose list has a lamp, a kettle with two colours and a line with no name. */
const shop = () => {
  const box = new Box(memorySource(), { ...bare({ name: 'Cửa hàng', currency: 'VND' }), table: [GOODS, SELLERS], row: [row('sup', { name: 'Ánh Dương' }, 'sellers')] })
  box.put('role', { id: 'dep', name: 'Phó', icon: 'Shield', at: 1, by: 'me', order: 1, deputy: true, opens: ['goods', 'supply'], parts: {}, tables: { goods: { sees: 'all', add: true, change: true } } } as never)
  for (const one of [person('boss', { access: 'owner' }), person('phó', { roles: ['dep'] }), person('an'), person('bo'), person('ai', { agent: true } as never), person('kh', { access: 'guest' })]) box.put('person', one)
  box.put('supply', letIn(addList(box, { name: 'L', seller: 'sup', way: 'file' }, list(['L1\tĐèn Aria\tAria\t\t100000\t200000\t5\t4006381333931', 'K1\tẤm Zorix\tZorix\tđen\t50000\t90000\t3\t', 'K1\tẤm Zorix\tZorix\tđỏ\t50000\t90000\t3\t']))))
  return box
}
const as = (box: Box, who: string) => { box.me = who; return box }
const WHY = sellStops('vi')

describe('asking', () => {
  it('a clerk asks, and nothing is made, and no price is in it', () => {
    const box = as(shop(), 'an'), before = thingsOf(box).length, got = askToSell(box, 'sup', 'L1')
    expect(got).toMatchObject({ ok: true, again: false, ask: { id: sellAskId('sup', 'L1'), state: 'open', by: 'an', name: 'Đèn Aria' } })
    expect(thingsOf(box)).toHaveLength(before)
    expect(JSON.stringify(askedFor(box, 'sup', 'L1'))).not.toMatch(/100000|200000|price|cents/i)
  })
  it('one request for a line: asking again is the same one, with the same clock', () => {
    const box = as(shop(), 'an'); const first = askToSell(box, 'sup', 'L1'); as(box, 'bo')
    const second = askToSell(box, 'sup', 'L1')
    expect(second).toMatchObject({ ok: true, again: true }); expect(box.all('sellAsk')).toHaveLength(1)
    expect(askedFor(box, 'sup', 'L1')).toMatchObject({ by: 'an', at: first.ok ? first.ask.at : -1 })
  })
  it('only a line that is no product yet is asked for; one that is, or is not there, is not', () => {
    const box = as(shop(), 'an'), { theirs } = workOf(box, Date.now()); box.put('row', row('kettle', { name: 'Ấm Zorix', code: 'K1' }))
    take(box, [{ seller: 'sup', code: theirs.find((one) => one.code === 'L1')!.code, row: 'kettle', how: 'hand' }])
    expect(askToSell(box, 'sup', 'L1')).toEqual({ ok: false, stop: 'there' }); expect(askToSell(box, 'sup', 'NOPE')).toEqual({ ok: false, stop: 'gone' })
  })
  it('an owner, a deputy, an agent and a guest do not ask', () => {
    for (const who of ['boss', 'phó', 'ai', 'kh']) expect(askToSell(as(shop(), who), 'sup', 'L1')).toEqual({ ok: false, stop: 'who' })
  })
})

describe('answering', () => {
  const asked = (who = 'an') => { const box = as(shop(), who); askToSell(box, 'sup', 'L1'); return box }
  it('the deputy says yes once and the product is made the normal way, in one run that can be taken back', () => {
    const box = as(asked(), 'phó'), id = sellAskId('sup', 'L1'), got = decideSell(box, id, true, WORDS)
    expect(got.ok && got.row).toBeTruthy()
    expect(box.one('sellAsk', id)).toMatchObject({ state: 'made', decidedBy: 'phó', row: got.ok ? got.row : '' })
    expect(thingsOf(box).map((one) => one.name)).toContain('Đèn Aria')
    expect(workOf(box, Date.now()).theirs.find((one) => one.code === 'L1')!.held?.row).toBe(got.ok ? got.row : '')
    expect(openAsks(box)).toHaveLength(0)
  })
  it('nobody answers their own, and a clerk, an agent and a guest answer nothing', () => {
    const box = asked('phó'); expect(box.all('sellAsk')).toHaveLength(0)
    const one = asked(); for (const who of ['an', 'bo', 'ai', 'kh']) expect(decideSell(as(one, who), sellAskId('sup', 'L1'), true, WORDS)).toEqual({ ok: false, stop: 'who' })
    expect(thingsOf(one).map((each) => each.name)).not.toContain('Đèn Aria')
  })
  it('somebody made a deputy after they asked still does not answer their own', () => {
    const box = asked(); box.patch('person', 'an', { roles: ['dep'] })
    expect(decideSell(as(box, 'an'), sellAskId('sup', 'L1'), true, WORDS)).toEqual({ ok: false, stop: 'own' }); expect(box.one('sellAsk', sellAskId('sup', 'L1'))!.state).toBe('open')
  })
  it('a no needs its reason, makes nothing, and the line can be asked for again only after a new one', () => {
    const box = as(asked(), 'boss'), id = sellAskId('sup', 'L1')
    expect(decideSell(box, id, false, WORDS)).toEqual({ ok: false, stop: 'note' }); expect(box.one('sellAsk', id)!.state).toBe('open')
    expect(decideSell(box, id, false, WORDS, 'Hết hợp đồng')).toEqual({ ok: true })
    expect(box.one('sellAsk', id)).toMatchObject({ state: 'refused', note: 'Hết hợp đồng', decidedBy: 'boss' }); expect(thingsOf(box).map((one) => one.name)).not.toContain('Đèn Aria')
    expect(decideSell(box, id, true, WORDS)).toEqual({ ok: false, stop: 'done' })
  })
  it('a line that became a product meanwhile closes the request and makes no second one', () => {
    const box = asked(), count = () => thingsOf(box).filter((one) => one.name === 'Đèn Aria').length
    as(box, 'boss'); box.put('row', row('lamp', { name: 'Đèn Aria', code: 'L1' })); take(box, [{ seller: 'sup', code: 'L1', row: 'lamp', how: 'hand' }])
    expect(decideSell(box, sellAskId('sup', 'L1'), true, WORDS)).toEqual({ ok: true, row: 'lamp' }); expect(count()).toBe(1); expect(box.one('sellAsk', sellAskId('sup', 'L1'))!.state).toBe('made')
  })
  it('what the press would not make stays asked, with the reason on it', () => {
    const box = as(shop(), 'an'); askToSell(box, 'sup', 'L1'); as(box, 'boss')
    box.put('row', row('alike', { name: 'Đèn bàn Aria', code: '4006381333931', brand: 'Aria' }))
    const got = decideSell(box, sellAskId('sup', 'L1'), true, WORDS), kept = box.one('sellAsk', sellAskId('sup', 'L1'))!
    expect(got).toEqual({ ok: false, stop: 'alike' }); expect([kept.state, kept.why]).toEqual(['open', 'alike']); expect(thingsOf(box).filter((one) => one.name === 'Đèn Aria')).toHaveLength(0)
    expect(supplyAsks(box, 'vi')[0]!.line).toContain(WHY.alike)
  })
})

describe('Duyệt', () => {
  it('the owner and the deputy are asked, with yes and a no that takes a reason; the asker and a clerk are not', () => {
    const box = shop(); as(box, 'an'); askToSell(box, 'sup', 'L1')
    expect(supplyAsks(as(box, 'boss'), 'vi')).toHaveLength(1); expect(supplyAsks(as(box, 'phó'), 'vi')).toHaveLength(1)
    for (const who of ['an', 'bo', 'ai']) expect(supplyAsks(as(box, who), 'vi')).toEqual([])
    const [ask] = supplyAsks(as(box, 'phó'), 'vi'); expect(JSON.stringify([ask!.title, ask!.line])).not.toMatch(/100000|200000/)
    expect(() => ask!.refuse!('')).toThrow(WHY.note); ask!.yes!.run(); expect(thingsOf(box).map((one) => one.name)).toContain('Đèn Aria'); expect(supplyAsks(box, 'vi')).toEqual([])
  })
})

describe('what a server lets through', () => {
  const ctx = (box: Box, who: string, was: unknown, now: unknown) => writes.sellAsk({ here: box as never, me: box.one('person', who)!, was: was as never, now: now as never } as never)
  const one = (more = {}) => ({ id: sellAskId('sup', 'L1'), seller: 'sup', code: 'L1', name: 'Đèn Aria', state: 'open', by: 'an', at: 5, ...more })
  it('a clerk asks in their own name, once, with nothing decided', () => {
    const box = shop()
    expect(ctx(box, 'an', null, one())).toBe(true)
    expect(ctx(box, 'bo', null, one())).toBe('name'); expect(ctx(box, 'boss', null, one({ by: 'boss' }))).toBe('role'); expect(ctx(box, 'ai', null, one({ by: 'ai' }))).toBe('role')
    for (const bad of [{ id: 'other' }, { state: 'made' }, { row: 'x' }, { decidedBy: 'an' }, { seller: 'nobody' }]) expect(ctx(box, 'an', null, one(bad))).toBe('fixed')
    expect(ctx(box, 'an', one(), null)).toBe('fixed')
  })
  it('only an owner or a deputy who is not the asker answers, and a no keeps its reason', () => {
    const box = shop(), yes = one({ state: 'made', row: 'r', decidedBy: 'phó', decidedAt: 9 }), no = one({ state: 'refused', note: 'vì sao', decidedBy: 'phó', decidedAt: 9 })
    expect(ctx(box, 'phó', one(), yes)).toBe(true); expect(ctx(box, 'phó', one(), no)).toBe(true); expect(ctx(box, 'boss', one(), { ...yes, decidedBy: 'boss' })).toBe(true)
    expect(ctx(box, 'phó', one(), { ...no, note: '' })).toBe('fixed'); expect(ctx(box, 'phó', one(), { ...yes, decidedBy: 'boss' })).toBe('name')
    expect(ctx(box, 'an', one(), yes)).toBe('role'); expect(ctx(box, 'ai', one(), yes)).toBe('agent'); expect(ctx(box, 'phó', yes, one())).toBe('fixed')
    expect(ctx(box, 'phó', one({ by: 'phó' }), yes)).toBe('fixed')
  })
})
