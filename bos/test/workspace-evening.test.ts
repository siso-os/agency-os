// An evening live, where it goes wrong: two people and one piece, the same page pasted twice, a claim added to an order that was paid, goods that do
// not go back, a price nobody agreed to, and what a browser may not change.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Evening, Row, Table } from '../workspace/src/base/model.ts'
import { linesIn } from '../workspace/src/evening/read.ts'
import { buyersOf, claimed, lapse, longer, settle, take, toLook, wrongEvening } from '../workspace/src/evening/take.ts'
import { bring, pay } from '../workspace/src/order-rules/acts.ts'
import { sumOf } from '../workspace/src/order-rules/order.ts'
import { tillOf } from '../workspace/src/order-rules/pay.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { goodAt } from '../workspace/src/till/goods.ts'

const NOW = new Date('2027-03-03T20:00:00').getTime(), MIN = 60_000
beforeEach(() => { vi.useFakeTimers({ now: NOW }) })
const GOODS = { id: 'goods', name: 'Goods', order: 1, fields: [{ id: 'n', name: 'Name', type: 'text' }, { id: 'p', name: 'Price', type: 'money', currency: 'EUR' }, { id: 'c', name: 'Count', type: 'number' }], sell: { price: 'p' }, stock: { field: 'c' }, by: 'me', at: 0 } as unknown as Table
const PEOPLE = { id: 'people', name: 'Customers', order: 2, buyers: true, fields: [{ id: 'n', name: 'Name', type: 'text' }, { id: 't', name: 'Phone', type: 'phone' }], by: 'me', at: 0 } as unknown as Table
const row = (id: string, table: string, values: Record<string, unknown>): Row => ({ id, table, order: 1, values, by: 'me', at: 0 }) as unknown as Row
const EVENING: Evening = { id: 'e', name: 'Friday', net: 'facebook', state: 'on', minutes: 30, most: 10, said: [], by: 'me', at: NOW, shows: [{ id: 's1', code: 'A1', good: 'lamp', price: 800 }, { id: 's2', code: 'A2', good: 'vase' }, { id: 's3', code: 'A3', good: 'vase', most: 2 }] }
const start = (more: Partial<Evening> = {}, count = 3) => { const box = new Box(memorySource(), { ...bare({ name: 'House', currency: 'EUR' }), table: [GOODS, PEOPLE], row: [row('lamp', 'goods', { n: 'Lamp', p: 10, c: count }), row('vase', 'goods', { n: 'Vase', p: 25, c: 9 }), row('kim', 'people', { n: 'Kim Dell', t: '0912 000 111' })], evening: [{ ...EVENING, ...more }] } as never); return { box, say: (text: string, now = Date.now()) => take(box, 'e', linesIn(text).comes, now), left: (id: string) => goodAt(box, id)?.left, ev: () => box.one('evening', 'e')!, rows: () => buyersOf(box.all('order'), tillOf(box), 'e', Date.now()) } }

describe('who wrote first is served first', () => {
  it('gives what is there, and says who came too late', () => {
    const { box, say, left, ev } = start(); expect(say('Lan: A1 x2\nMinh: A1 2\nKim: A1')).toEqual({ fresh: 3, again: 0, claims: 2, missed: 2, cancels: 0, asks: 0 })
    expect(left('lamp')).toBe(0); expect(ev().said.map((one) => one.got?.map(({ n, no }) => [n, no]))).toEqual([[[2, undefined]], [[1, undefined], [1, 'gone']], [[1, 'gone']]])
    expect(box.all('order').map((one) => [one.who, one.lines[0]!.count, one.state, sumOf(one).all])).toEqual([['Lan', 2, 'confirmed', 1600], ['Minh', 1, 'confirmed', 800]])
  })
  it('keeps the price of the list on the order, and what is less that evening as taken off', () => { const { box, say } = start(); say('Lan: A1 x2'); expect(box.all('order')[0]!.lines[0]).toMatchObject({ price: 1000, off: { cents: 400 }, count: 2 }) })
  it('stops at so many of one thing, however many lie there', () => { const { say, ev } = start(); say('Lan: A3 x2\nMinh: A3'); expect(ev().said[1]!.got).toEqual([{ show: 's3', n: 1, no: 'most' }]); expect(claimed(start().box.all('order'), 'e').size).toBe(0) })
  it('makes one order for each buyer, and adds to it', () => {
    const { box, say } = start(); say('Lan: A1'); say('Lan: A1\nLan: A1'); say('lan : A2 x2'); expect(box.all('order')).toHaveLength(1)
    expect(box.all('order')[0]!.lines.map((one) => [one.id, one.count, one.off])).toEqual([['s1', 2, { cents: 400 }], ['s2', 2, undefined]])
  })
  it('changes nothing when the same page comes twice', () => { const { box, say, left } = start(), page = 'Lan: A1\nMinh: A2'; say(page); const was = JSON.stringify(box.all('order')); expect(say(page)).toMatchObject({ fresh: 0, again: 2 }); expect(JSON.stringify(box.all('order'))).toBe(was); expect(left('lamp')).toBe(2) })
  it('starts another order when the first was paid', () => { const { box, say } = start(); say('Lan: A1'); const one = box.all('order')[0]!; pay(box, { order: one.id, way: 'transfer', amount: 800 }); say('Lan: A2'); expect(box.all('order').map((each) => each.lines.length)).toEqual([1, 1]) })
  it('takes nothing before it begins or once it is over', () => { for (const state of ['plan', 'over'] as const) { const { box, say } = start({ state }); expect(say('Lan: A1').fresh).toBe(0); expect(box.all('order')).toHaveLength(0) } })
})
describe('what else they write', () => {
  it('lets go of what they cancel, and of the order with the last of it', () => {
    const { box, say, left } = start(); say('Lan: A1 x2, A2'); say('Lan: cancel A1'); expect(left('lamp')).toBe(3); expect(box.all('order')[0]!.lines.map((one) => one.id)).toEqual(['s2'])
    say('Lan: hủy A2'); expect(box.all('order')[0]!.state).toBe('cancelled'); expect(left('vase')).toBe(9); expect(say('Minh: cancel A1')).toMatchObject({ cancels: 0, asks: 1 })
  })
  it('does not cancel what was paid', () => { const { box, say } = start(); say('Lan: A1'); pay(box, { order: box.all('order')[0]!.id, way: 'cash', amount: 800 }); expect(say('Lan: cancel A1')).toMatchObject({ cancels: 0, asks: 1 }); expect(box.all('order')[0]!.state).toBe('confirmed') })
  it('puts their number on the order, once, and finds their page by it', () => { const { box, say } = start(); say('K.D.: A1\nK.D.: 0912000111'); say('K.D.: A2 0912 000 111'); expect(box.all('order')[0]).toMatchObject({ row: 'kim', note: '0912000111' }) })
  it('knows a number that was written before the first claim', () => { const { box, say } = start(); say('Lan: 0912 000 999'); say('Lan: A1'); expect(box.all('order')[0]!.note).toBe('0912 000 999') })
})
describe('what is left to a person', () => {
  it('gives more than one comment may ask for, never more than there is, and is asked once', () => {
    const { box, say, ev, left } = start({ most: 2 }); say('Lan: A2 x5\nMinh: A1?\nKim: A1 x3'); expect(toLook(ev()).map((one) => one.who)).toEqual(['Lan', 'Minh', 'Kim'])
    const [lan, minh, kim] = ev().said.map((one) => one.id) as [string, string, string]; expect(settle(box, 'e', lan, { show: 's2', n: 5 })).toMatchObject([{ show: 's2', n: 5 }]); expect(settle(box, 'e', lan, { show: 's2', n: 5 })).toEqual([]); expect(left('vase')).toBe(4)
    settle(box, 'e', minh); expect(settle(box, 'e', kim, { show: 's1', n: 9 })).toMatchObject([{ n: 3 }, { n: 6, no: 'gone' }]); expect(toLook(ev())).toEqual([]); expect(box.all('order')).toHaveLength(2)
  })
  it('stays open when there is nothing to give', () => { const { box, say, ev } = start({}, 0); say('Lan: A1'); expect(settle(box, 'e', ev().said[0]!.id, { show: 's1', n: 1 })).toMatchObject([{ no: 'gone' }]); expect(toLook(ev())).toHaveLength(1); expect(box.all('order')).toHaveLength(0) })
})
describe('what nobody paid', () => {
  it('goes back after its minutes, and not before', () => { const { box, say, left, rows } = start(); say('Lan: A1 x3'); expect(lapse(box, NOW + 30 * MIN - 1)).toBe(0); expect(left('lamp')).toBe(0); vi.setSystemTime(NOW + 31 * MIN); expect(rows()[0]!.is).toBe('late'); expect(lapse(box)).toBe(1); expect(lapse(box)).toBe(0); expect(left('lamp')).toBe(3); expect(rows()[0]!.is).toBe('back'); say('Minh: A1'); expect(left('lamp')).toBe(2) })
  it('waits on from the last claim, or as long as somebody says', () => { const { box, say } = start(); say('Lan: A1'); say('Lan: A2', NOW + 20 * MIN); expect(lapse(box, NOW + 40 * MIN)).toBe(0); longer(box, box.all('order')[0]!.id, 10, NOW + 45 * MIN); expect(lapse(box, NOW + 59 * MIN)).toBe(0); expect(lapse(box, NOW + 60 * MIN)).toBe(1) })
  it('leaves alone what was paid, all of it or a part, and what was handed over', () => { const { box, say, rows } = start(); say('Lan: A1\nMinh: A2\nKim: A2'); const by = (who: string) => box.all('order').find((one) => one.who === who)!, lan = by('Lan'), minh = by('Minh'), kim = by('Kim'); expect([pay(box, { order: lan.id, way: 'cash', amount: 800 }), pay(box, { order: minh.id, way: 'cash', amount: 100 }), bring(box, kim.id, 'ready') ?? bring(box, kim.id, 'over')].map((one) => (typeof one === 'string' ? one : 'done'))).toEqual(['done', 'done', 'done']); expect(lapse(box, NOW + 90 * MIN)).toBe(0); expect(rows().map((one) => one.is).sort()).toEqual(['paid', 'part', 'waits']) })
  it('waits for ever where no minutes are said', () => { const { box, say } = start({ minutes: 0 }); say('Lan: A1'); expect(box.all('order')[0]!.evening).toEqual({ id: 'e' }); expect(lapse(box, NOW + 999 * MIN)).toBe(0) })
})
describe('its walls', () => {
  it('begins with something to show', () => { const { box } = start(); expect(wrongEvening(box, { shows: [] })).toBe('empty'); expect(wrongEvening(box, { shows: [EVENING.shows[0]!, { ...EVENING.shows[1]!, code: 'A1' }] })).toBe('twice'); expect(wrongEvening(box, { shows: [{ id: 'x', code: 'A1', good: 'none' }] })).toBe('gone'); expect(wrongEvening(box, EVENING)).toBeUndefined() })
  it('keeps what was written and what it was about', () => {
    const { box, say, ev } = start(), ask = (now: Evening | null, was: Evening | null = ev()) => mayWrite(box, box.me, { of: 'evening', item: 'e', was, now } as never); say('Lan: A1')
    const was = ev(); expect(ask({ ...was, said: [] })).not.toBe(true); expect(ask(null)).not.toBe(true); expect(ask({ ...was, shows: was.shows.slice(1) })).not.toBe(true); expect(ask({ ...was, shows: was.shows.map((one) => ({ ...one, good: 'vase' })) })).not.toBe(true)
    expect(ask({ ...was, shows: was.shows.slice(0, 2), name: 'Late Friday', state: 'over' })).toBe(true)
  })
})
