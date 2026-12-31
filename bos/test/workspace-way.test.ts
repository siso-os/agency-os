// The way of a new product to a finished page: one step at a time, the days it waits there, red where the house says, and what makes words a page.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Copy, House, Row, Table } from '../workspace/src/base/model.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { countWay, doneIn, isPage, markWay, setWay, stepOf, wayOf, wordsIn } from '../workspace/src/goods-way/way.ts'

const ZONE = 'Asia/Ho_Chi_Minh', at = (day: string, hour = 9) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00+07:00`), NOW = at('2027-03-31'), DAY = 86_400_000
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW }) })
const field = (id: string, type = 'text') => ({ id, name: id, type })
const table = (sell: object = {}) => ({ id: 't', name: 'Goods', one: 'Thing', icon: 'Table2', order: 1, by: 'me', at: 0, views: [], fields: [field('name'), field('price', 'money'), field('cost', 'money'), field('photo', 'picture'), field('group'), field('size'), field('about', 'long'), field('online', 'check')], stock: { field: 'n', cost: 'cost', moves: [] }, sell: { price: 'price', picture: 'photo', group: 'group', words: 'about', facts: ['size'], online: 'online', needs: ['picture', 'words', 'field:size'], ...sell } }) as unknown as Table
const ABOUT = 'A carafe of ribbed glass that holds a litre, with a lid that stays on when it is tipped.', WHOLE = { name: 'Carafe', price: 20, cost: 8, photo: ['p1'], group: 'Glass', size: '10 cm', about: ABOUT }
const row = (id: string, values: Row['values'], more: Partial<Row> = {}): Row => ({ id, table: 't', order: 1, values, by: 'me', at: at('2027-03-28'), made: at('2027-03-28'), ...more })
const without = (...ids: (keyof typeof WHOLE)[]) => Object.fromEntries(Object.entries(WHOLE).filter(([id]) => !ids.includes(id as keyof typeof WHOLE)))
function open(rows: Row[], { house = {}, sell = {}, copies = [] }: { house?: Partial<House>; sell?: object; copies?: Copy[] } = {}) {
  const held = bare({ name: 'Shop', currency: 'EUR' }); return new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, zone: ZONE, ...house }], table: [table(sell)], row: rows, copy: copies })
}
const way = (box: Box, now = Date.now()) => wayOf(thingsOf(box), box.one('house', 'house')!, box.all('copy'), now)
const steps = (box: Box) => Object.fromEntries(way(box).map((one) => [one.thing.id, one.step]))

describe('the step it is at', () => {
  it('is the first one it has not passed, whatever comes after', () => {
    const box = open([row('a', { name: 'New' }), row('b', without('photo', 'size', 'about')), row('c', without('size', 'about')), row('d', without('about')), row('e', WHOLE), row('f', { ...WHOLE, online: true })])
    expect(steps(box)).toEqual({ a: 'price', b: 'picture', c: 'details', d: 'words', e: 'shop' }); expect(countWay(way(box))).toMatchObject({ price: { n: 1 }, shop: { n: 1 } })
  })
  it('a price under what it cost is no price yet', () => { const box = open([row('a', { ...WHOLE, price: 7 })]); expect(way(box)[0]).toMatchObject({ step: 'price', lacks: ['under'] }) })
  it('has no step a table has no column for', () => {
    const box = open([row('a', without('photo', 'about'))], { sell: { picture: undefined, words: undefined, online: undefined, needs: [] } }); expect(way(box)).toEqual([])
  })
  it('lets go of what somebody took out of the shop, what is thrown away, and what has long been there', () => {
    const old = at('2026-01-01'); expect(steps(open([row('a', WHOLE, { stood: true }), row('b', WHOLE, { bin: 1 }), row('c', { ...without('about'), online: true }, { made: old }), row('d', { ...without('about'), online: true })]))).toEqual({ d: 'words' })
  })
})
describe('what makes words a page', () => {
  it('a link alone is none', () => { expect(wordsIn('https://shop.example/a-very-long-address/that-goes-on-and-on-for-more-than-sixty-letters www.shop.example/x')).toBe(''); expect(isPage('https://shop.example/a-very-long-address/that-goes-on-and-on-for-more-than-sixty-letters')).toBe(false) })
  it('a sentence is enough, and where the house asks for 300 words it is 300 and not 299', () => {
    const words = (n: number) => Array.from({ length: n }, (_, k) => `word${k}`).join(' '); expect([isPage(ABOUT), isPage('Nice.')]).toEqual([true, false])
    expect([isPage(words(299), 300), isPage(words(300), 300), isPage(`${words(299)} https://a.example/x — ·`, 300)]).toEqual([false, true, false])
  })
  it('says when they are written and only wait for a yes', () => { const box = open([row('a', without('about'))], { copies: [{ id: 'k', good: 'a', state: 'asks', words: ABOUT, by: 'me', at: 1 } as Copy] }); expect(way(box)[0]).toMatchObject({ step: 'words', asks: true }) })
})
describe('how long it waits', () => {
  it('counts days of the calendar of the house, and is red the day after what the house says', () => {
    const made = at('2027-03-28', 23), box = open([row('a', without('about'), { at: made, made })]); expect(way(box)[0]).toMatchObject({ days: 3, late: false })
    expect(way(box, at('2027-04-01', 1))[0]).toMatchObject({ days: 4, late: true }); setWay(box, { days: { words: 10 } }); expect(way(box, at('2027-04-01', 1))[0]).toMatchObject({ days: 4, late: false })
  })
  it('starts anew at each step, and a change that brings it no further changes nothing', () => {
    const box = open([row('a', { name: 'New' })]); expect(markWay(box)).toBe(1); expect(box.one('row', 'a')!.way).toEqual({ is: 'price', at: at('2027-03-28') }); expect(markWay(box)).toBe(0)
    box.patch('row', 'a', { values: { name: 'Newer' }, at: NOW }); expect(markWay(box)).toBe(0); expect(way(box)[0]).toMatchObject({ days: 3 })
    const later = NOW + 2 * DAY; vi.setSystemTime(later); box.patch('row', 'a', { values: { name: 'Newer', price: 9 }, at: later }); expect(way(box)[0]).toMatchObject({ step: 'picture', days: 0 })
    expect(markWay(box)).toBe(1); expect(box.one('row', 'a')!.way).toEqual({ is: 'picture', at: later })
  })
  it('a rule of the house that moves it counts from then, not from its last change', () => {
    const box = open([row('a', without('size'))], { sell: { needs: ['picture', 'words'] } }); markWay(box); expect(box.one('row', 'a')!.way?.is).toBe('shop')
    vi.setSystemTime(NOW + 5 * DAY); box.patch('table', 't', { sell: table().sell! }); expect(way(box)[0]).toMatchObject({ step: 'details', days: 0 })
  })
  it('forgets the day once it is finished', () => { const box = open([row('a', WHOLE)]); markWay(box); box.patch('row', 'a', { values: { ...WHOLE, online: true } }); expect(markWay(box)).toBe(1); expect(box.one('row', 'a')!.way).toBeUndefined(); expect(doneIn(thingsOf(box), box.one('house', 'house')!, NOW)).toBe(1) })
  it('the one that is late stands first, and the longest of them on top', () => {
    const since = (day: string) => ({ at: at(day), made: at(day) }); expect(way(open([row('a', { name: 'a' }, since('2027-03-30')), row('b', { name: 'b' }, since('2027-03-10')), row('c', WHOLE, since('2027-03-20'))])).map((one) => one.thing.id)).toEqual(['b', 'c', 'a'])
  })
})
it('what the house says is kept only where it is another number, and never a wrong one', () => {
  const box = open([]), said = () => box.one('house', 'house')!.way
  setWay(box, { days: { price: 1, picture: 3, words: 0, shop: 91 }, words: 300 }); expect(said()).toEqual({ days: { price: 1 }, words: 300 }); setWay(box, { days: { price: 3 } }); expect(said()).toBeUndefined()
  expect(stepOf({ table: table(), row: row('a', { name: 'x' }), online: false }, box.one('house', 'house')!)?.step).toBe('price')
})
