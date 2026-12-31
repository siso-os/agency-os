// How far a customer is, read from what they bought and never typed over it, and whom to look after some days after a sale.
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Call, Order, OrderState, Row, Table } from '../workspace/src/base/model.ts'
import { opener, reason, short } from '../workspace/src/calls/say.ts'
import { everyDue, rang } from '../workspace/src/calls/who.ts'
import { knownOf, NOBODY } from '../workspace/src/customers/book.ts'
import { quietAfter, stageOf, talkingTo, toldOf } from '../workspace/src/customers/stage.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { ask } from '../workspace/src/order-rules/quotes.ts'

const DAY = 86_400_000, now = Date.now(), base = { by: 'ann', at: 1 }
const PEOPLE: Table = { ...base, id: 'people', name: 'Customers', one: 'customer', icon: 'Users', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }] }
const row = (id: string): Row => ({ ...base, id, table: 'people', order: 1, made: 1, values: { name: id, phone: `09440002${id.length}${id.charCodeAt(0) % 10}` } })
const start = () => new Box({ read: async () => ({}), write: async () => {} }, { ...bare({ name: 'Shop', currency: 'VND' }, { id: 'ann', name: 'Ann' }), table: [PEOPLE], row: ['lan', 'minh', 'tu', 'hoa', 'binh', 'dung'].map(row) })
const sold = (box: Box, id: string, who: string, daysAgo: number, price = 100_000, state: OrderState = 'over'): Order => box.put('order', { ...(newOrder(box, { id, who, row: who, state, lines: [newLine({ id: `${id}-1`, words: 'Cloth', count: 1, price: 1000 }), newLine({ id: `${id}-2`, words: 'Chair', count: 1, price })] }) as Order), at: now - daysAgo * DAY, steps: [{ id: `${id}-s`, to: state, by: 'ann', at: now - daysAgo * DAY }] })
const at = (box: Box, who: string) => stageOf(knownOf(box).get(who) ?? NOBODY, { told: toldOf(box).get(who), talks: talkingTo(box, now).has(who) }, now)
const said = (box: Box, id: string, stage: Call['stage'], daysAgo = 1) => box.put('call', { id, to: 'lan', name: 'Lan', why: 'again', how: 'spoke', by: 'ann', at: now - daysAgo * DAY, words: 'x', ...(stage ? { stage } : {}) })

describe('how far somebody is', () => {
  it('is read from what they bought, paid or not, and an order that was called off is none', () => {
    const box = start(); expect(at(box, 'lan')).toBe('new'); sold(box, 'a', 'lan', 2, 1, 'cancelled'); expect(at(box, 'lan')).toBe('new'); sold(box, 'b', 'lan', 2); expect(at(box, 'lan')).toBe('bought'); sold(box, 'c', 'lan', 1); expect(at(box, 'lan')).toBe('again')
  })
  it('is what somebody said last, until there is a sale: that outranks every word', () => {
    const box = start(); said(box, 'one', 'talking/price', 5); expect(at(box, 'lan')).toBe('talking'); said(box, 'two', 'no/refused', 3); said(box, 'three', undefined, 1); expect(at(box, 'lan')).toBe('no'); sold(box, 'b', 'lan', 90); expect(at(box, 'lan')).toBe('bought')
  })
  it('is in talks while a price is asked for', () => { const box = start(); ask(box, { who: 'Lan', row: 'lan' }); expect(at(box, 'lan')).toBe('talking') })
  it('goes quiet by their own habit, or after half a year', () => {
    const days = (...all: number[]) => all.map((one) => now - one * DAY); expect(quietAfter(days(10))).toBe(180); expect(quietAfter(days(70, 50, 30))).toBe(36); expect(quietAfter(days(9, 6, 3))).toBe(30); expect(quietAfter(days(5, 5, 5))).toBe(180)
    const box = start(); sold(box, 'a', 'lan', 200); expect(at(box, 'lan')).toBe('quiet'); for (const [id, ago] of [['x', 120], ['y', 100], ['z', 80]] as const) sold(box, id, 'minh', ago); expect(at(box, 'minh')).toBe('quiet')
  })
})
describe('after a sale', () => {
  const shop = () => { const box = start(); sold(box, 'a', 'lan', 5, 900_000); sold(box, 'b', 'minh', 5, 10_000); sold(box, 'c', 'tu', 1, 900_000); sold(box, 'd', 'hoa', 20, 900_000); sold(box, 'e', 'binh', 30, 20_000); sold(box, 'f', 'dung', 40, 20_000); return box }
  it('somebody asks how it is, a few days on, and only for a large one', () => {
    const due = everyDue(shop(), now).filter((one) => one.why === 'after'); expect(due.map((one) => [one.id, one.thing])).toEqual([['lan', 'Chair']])
    for (const lang of ['en', 'vi'] as const) for (const words of [reason(due[0]!, lang, now), short(due[0]!, lang, now), opener(due[0]!, { id: 'ann', name: 'Ann' } as never, { name: 'Shop', lang } as never, now)]) expect(words).not.toMatch(/undefined|NaN/)
  })
  it('is asked once', () => { const box = shop(), [due] = everyDue(box, now).filter((one) => one.why === 'after'); rang(box, due!, 'spoke', { words: 'Likes it.' }); expect(everyDue(box, now).some((one) => one.why === 'after')).toBe(false) })
})
it('whoever said no is not brought back by a day that was named', () => {
  const box = start(), call = said(box, 'one', undefined, 9); box.put('call', { ...call, again: '2026-01-02' }); expect(everyDue(box, now).map((one) => one.why)).toEqual(['again']); box.put('call', { ...call, again: '2026-01-02', stage: 'no/refused' }); expect(everyDue(box, now)).toEqual([])
})
