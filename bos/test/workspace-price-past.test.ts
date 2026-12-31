// How a price went, read from what is written down anyway: the edits of a row, its prices for some days, its batches and what was put right in them.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Change, Held, Role, Row, Table } from '../workspace/src/base/model.ts'
import { putDeals, planDeals } from '../workspace/src/goods-prices/dealing.ts'
import { lineOf, turnsOf } from '../workspace/src/goods/history.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { costAfterAll, takeIn } from '../workspace/src/stock/goods.ts'
import { seenPast } from '../workspace/src/server/sight.ts'
import { setValue } from '../workspace/src/fields/values.ts'

beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2027-03-03T10:00:00') }) })
const MADE = Date.parse('2027-01-01T10:00:00')
const table: Table = { id: 't', name: 'Things', one: 'Thing', icon: 'Table2', order: 1, by: 'me', at: 1, views: [], sell: { price: 'price', channels: [{ id: 'web', name: 'Web', field: 'web' }] }, stock: { field: 'n', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'web', name: 'Web', type: 'money' }, { id: 'n', name: 'Here', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money' }] }
const row = (values: Row['values'], more: Partial<Row> = {}): Row => ({ id: 'pan', table: 't', order: 1, values: { name: 'Pan', ...values }, by: 'me', at: 1, made: MADE, ...more })
function open(one: Row, more: Held = {}) {
  const held = bare({}), box = new Box(memorySource(), { ...held, table: [table], row: [one], ...more }), thing = () => thingsOf(box)[0]!
  return { box, thing, turns: (changes: Change[] = box.changes.filter((each) => each.of === 'row')) => turnsOf(box, thing(), changes), set: (field: string, value: unknown, on: string) => { vi.setSystemTime(new Date(`${on}T10:00:00`)); setValue(box, box.one('row', 'pan')!, field, value) } }
}
describe('every change of a price', () => {
  it('names the price before, the price after, who and when, the newest first', () => {
    const { turns, set, box } = open(row({ price: 20, web: 18 })); set('price', 25, '2027-03-04'); set('web', 21.5, '2027-03-05'); set('name', 'Frying pan', '2027-03-06')
    expect(turns().map((one) => [one.what, one.was, one.now, one.how, one.by])).toEqual([['web', 1800, 2150, 'hand', box.me], ['price', 2000, 2500, 'hand', box.me]])
  })
  it('says nothing of a price that went there and back in one go, and says when one was taken away', () => {
    const { turns, box, set } = open(row({ price: 20 })), at = (price: unknown) => setValue(box, box.one('row', 'pan')!, 'price', price)
    at(25); vi.advanceTimersByTime(5_000); at(20); expect(turns()).toEqual([]); set('price', undefined, '2027-03-05'); expect(turns()).toMatchObject([{ was: 2000 }]); expect(turns()[0]).not.toHaveProperty('now')
  })
  it('knows a file and a rule of the house from a hand', () => {
    const { turns, set, box } = open(row({ price: 20 }), { rule: [{ id: 'r', name: 'Friday price', on: true, when: { is: 'added', table: 't' }, tests: [], then: [], by: 'me', at: 1, since: 1 }] })
    set('price', 25, '2027-03-04'); box.put('haul', { id: 'h', file: 'prices.csv', table: 't', lines: [{ row: 'pan', was: { price: 20 }, now: { price: 25 } }], by: 'me', at: Date.now() })
    set('price', 19, '2027-03-05'); box.put('ran', { id: 'x', rule: 'r', at: Date.now(), on: { of: 'row', id: 'pan' }, did: [{ id: 'a', do: 'set' }] })
    expect(turns().map((one) => [one.how, one.words])).toEqual([['rule', 'Friday price'], ['file', 'prices.csv']])
  })
  it('has a price for some days with the one it stood instead of, and the line goes back up by itself', () => {
    const { turns, thing, box } = open(row({ price: 20 })); putDeals(box, planDeals([thing()], 'price', { cents: 1500 }, { from: '2027-03-03', until: '2027-03-04' }, 'Too many of them', () => true), 'Too many of them')
    expect(turns()).toMatchObject([{ how: 'days', was: 2000, now: 1500, words: 'Too many of them' }]); vi.setSystemTime(new Date('2027-03-20T10:00:00'))
    const line = lineOf(turns(), 'price', Date.now(), thing().price); expect(line.map((one) => one.cents).slice(-3)).toEqual([1500, 2000, 2000]); expect(line.at(-1)!.at).toBe(Date.now())
  })
})
describe('what one costs us', () => {
  const lots = { by: 'first' as const, at: MADE, on: '2027-01-01' }
  it('follows the batches, and a delivery at the same cost is no change', () => {
    const { turns, box, thing } = open(row({ price: 20, cost: 8 }, { lots })); takeIn(box, 'pan', { n: 4, cents: 800, came: '2027-01-05', from: 'Ona' }); takeIn(box, 'pan', { n: 4, cents: 800, came: '2027-02-05', from: 'Ona', code: 'b' }); takeIn(box, 'pan', { n: 4, cents: 950, came: '2027-03-01', from: 'Bram' })
    expect(turns().map((one) => [one.what, one.how, one.was, one.now, one.words])).toEqual([['cost', 'bought', 800, 950, 'Bram'], ['cost', 'first', undefined, 800, 'Ona']])
    vi.advanceTimersByTime(60_000); costAfterAll(box, 'pan', box.all('batch').at(-1)!.id, 990); expect(turns()[0]).toMatchObject({ how: 'after', was: 950, now: 990 }); expect(lineOf(turns(), 'cost', Date.now(), undefined).at(-1)!.cents).toBe(990); expect(thing().price).toBe(2000)
  })
  it('reads the column where it is only counted', () => { const { turns, set } = open(row({ price: 20, cost: 8 })); set('cost', 9, '2027-03-04'); expect(turns()).toMatchObject([{ what: 'cost', how: 'hand', was: 800, now: 900 }]) })
  it('has no word of a cost for somebody whose role hides it', () => {
    const { box, set } = open(row({ price: 20, cost: 8 }), { role: [{ id: 'sells', name: 'Sells', icon: 'User', order: 1, opens: ['tables'], parts: {}, tables: { t: { sees: 'all', columns: { cost: 'hidden' } } }, by: 'me', at: 1 }] satisfies Role[], person: [...bare({}).person!, { id: 'lee', name: 'Lee', role: '', team: '', email: '', access: 'member', roles: ['sells'] }] })
    set('cost', 9, '2027-03-04'); const seen = seenPast(box, 'lee', 'pan', box.changes); expect(JSON.stringify(seen)).not.toContain('"cost":9')
  })
})
