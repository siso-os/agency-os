// What suppliers still owe us: what was ordered and did not come, by supplier; a purchase that comes in parts; the order as a paper, and never the same twice.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Buy, BuyLine, Held, Row, Table } from '../workspace/src/base/model.ts'
import { place, receive, writeBuy, type Written } from '../workspace/src/buying/acts.ts'
import { broughtBy, isAwaited, owingIn, partsOf } from '../workspace/src/buying/open.ts'
import { opensUp } from '../workspace/src/hands/may.ts'
import { send } from '../workspace/src/print/letters.ts'
import { kindsOf, paperOf } from '../workspace/src/print/papers.ts'
import { canonical } from '../workspace/src/print/sheet.ts'
import { finish } from '../workspace/src/store/against.ts'
import { stockOf, levelOf } from '../workspace/src/stock/stock.ts'

const NOW = Date.parse('2027-03-03T10:00:00'), DAY = 86_400_000
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW }) })
const line = (id: string, count: number, price?: number, more: Partial<BuyLine> = {}): BuyLine => ({ id: `l-${id}`, stock: id, words: id, count, ...(price === undefined ? {} : { price }), ...more })
const table: Table = { id: 't', name: 'Things', one: 'Thing', icon: 'Table2', order: 1, by: 'me', at: 1, views: [], sell: { price: 'price' }, stock: { field: 'n', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'n', name: 'Here', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money' }] }
const makers: Table = { id: 'm', name: 'Suppliers', one: 'Supplier', icon: 'Truck', order: 2, by: 'me', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'mail', name: 'Email', type: 'email' }] }
const row = (id: string, of = 't', values: Row['values'] = { price: 20, n: 0 }): Row => ({ id, table: of, order: 1, values: { name: id, ...values }, by: 'me', at: 1, made: 1 })
function open(part: Partial<Held> = {}) {
  const held = bare({}), box = new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, currency: 'EUR' }], table: [table, makers], row: [row('pan'), row('pot'), row('mill', 'm', { mail: 'orders@mill.example' }), row('kiln', 'm', {})], ...part })
  const buy = (more: Partial<Written> = {}): Buy => writeBuy(box, { from: 'mill', who: 'Mill', day: '2027-03-03', lines: [line('pan', 24, 1000), line('pot', 10, 500)], ...more }), one = (id: string) => box.one('buy', id)!, here = (id: string) => levelOf(box, table, box.one('row', id)!)
  return { box, buy, one, here }
}

describe('what is awaited', () => {
  it('is what was ordered, or bought for an order; a draft nobody sent owes nothing', () => {
    const { box, buy } = open(), { id } = buy(); expect(owingIn(box, '2027-03-03')).toEqual([]); expect(place(box, id, '2027-03-10')).toBeUndefined()
    const [mill] = owingIn(box, '2027-03-03'); expect(mill).toMatchObject({ who: 'Mill', left: 34, late: 0, worth: 29_000 }); expect(mill!.buys[0]).toMatchObject({ since: '2027-03-03', due: { day: '2027-03-10', by: 'said' }, late: 0 })
    expect(isAwaited({ state: 'draft', order: 'o1' })).toBe(true); expect(isAwaited({ state: 'in', placed: { at: 1, by: 'me' } })).toBe(false)
  })
  it('is late the day after they said, never on the day itself, and never of a mere guess', () => {
    const { box, buy } = open(); place(box, buy().id, '2027-03-10'); expect(owingIn(box, '2027-03-10')[0]!.buys[0]!.late).toBe(0); expect(owingIn(box, '2027-03-12')[0]!.buys[0]!.late).toBe(2)
    const none = open(); place(none.box, none.buy().id); expect(owingIn(none.box, '2027-06-01')[0]!.buys[0]).toMatchObject({ due: { by: 'usual' }, late: 0 })
  })
  it('goes by what somebody wrote down that they take, and else by their last deliveries', () => {
    const { box, buy } = open({ table: [{ ...table, stock: { ...stockOf(table)!, comes: { mill: 5 } } }, makers] }); place(box, buy().id); expect(owingIn(box, '2027-03-10')[0]!.buys[0]).toMatchObject({ due: { day: '2027-03-08', by: 'said' }, late: 2 })
    const past = (id: string, came: string): Buy => ({ id, number: id, from: 'mill', who: 'Mill', state: 'in', day: came, currency: 'EUR', lines: [line('pan', 1, 100)], steps: [{ to: 'draft', by: 'me', at: Date.parse('2027-01-01T10:00:00') }, { to: 'in', by: 'me', at: Date.parse(`${came}T10:00:00`) }], by: 'me', at: 1 })
    const took = open({ buy: [past('P1', '2027-01-04'), past('P2', '2027-01-04')] }); place(took.box, took.buy().id); expect(owingIn(took.box, '2027-03-07')[0]!.buys[0]).toMatchObject({ due: { day: '2027-03-06', by: 'took' }, late: 1 })
  })
  it('puts whoever is latest first, and says no worth where a price is missing', () => {
    const { box, buy } = open(); place(box, buy().id, '2027-03-09'); place(box, buy({ from: 'kiln', who: 'Kiln', lines: [line('pot', 3)] }).id, '2027-03-04'); const all = owingIn(box, '2027-03-08'); expect(all.map((one) => one.who)).toEqual(['Kiln', 'Mill']); expect(all[0]).not.toHaveProperty('worth')
  })
})

describe('a purchase that comes in parts', () => {
  it('takes in what came and leaves the rest awaited, with how much came of it', () => {
    const { box, buy, one, here } = open(), { id } = buy(); place(box, id, '2027-03-10'); expect(receive(box, id, new Map([['l-pan', 10], ['l-pot', 0]]))).toBeUndefined()
    expect([here('pan'), here('pot')]).toEqual([10, 0]); expect(one(id)).toMatchObject({ state: 'in', lines: [{ id: 'l-pan', count: 10 }] })
    const rest = box.all('buy').find((each) => each.rest === id)!; expect(rest).toMatchObject({ state: 'draft', number: 'P000002', placed: { for: '2027-03-10' } }); expect(rest.lines.map((each) => [each.id, each.count])).toEqual([['l-pan', 14], ['l-pot', 10]])
    expect(owingIn(box, '2027-03-03')[0]!.buys[0]!.lines.map((each) => [each.came, each.asked])).toEqual([[10, 24], [0, 10]])
    receive(box, rest.id, new Map([['l-pan', 4], ['l-pot', 10]])); const last = owingIn(box, '2027-03-03')[0]!; expect(last.left).toBe(10); expect(last.buys[0]!.lines).toMatchObject([{ came: 14, asked: 24 }]); expect(here('pan')).toBe(14)
    receive(box, last.buys[0]!.buy.id); expect(owingIn(box, '2027-03-03')).toEqual([]); expect(here('pan')).toBe(24)
  })
  it('leaves nothing awaited of a draft nobody ordered', () => { const { box, buy, here } = open(), { id } = buy(); receive(box, id, new Map([['l-pan', 10], ['l-pot', 0]])); expect(box.all('buy')).toHaveLength(1); expect(here('pan')).toBe(10) })
  it('writes nothing at all when nothing came, or when it cannot be taken in', () => {
    const { box, buy, one, here } = open(), { id } = buy(); place(box, id); const before = one(id); expect(receive(box, id, new Map([['l-pan', 0], ['l-pot', 0]]))).toEqual({ why: 'lines' }); box.patch('row', 'pot', { bin: 1 } as never)
    expect(receive(box, id, new Map([['l-pan', 3], ['l-pot', 1]]))).toMatchObject({ why: 'gone' }); expect(one(id)).toEqual(before); expect(box.all('buy')).toHaveLength(1); expect(here('pan')).toBe(0)
  })
  it('shares an amount off a line to the cent, and counts by the piece once a box is open', () => {
    const { here, rest } = partsOf({ lines: [line('pan', 24, 1000, { off: 100, by: 12 })] }, new Map([['l-pan', 7]])); expect([here[0]!.off, rest[0]!.off]).toEqual([29, 71]); expect([here[0]!.by, rest[0]!.by]).toEqual([undefined, undefined])
    expect(partsOf({ lines: [line('pan', 24, 1000, { by: 12 })] }, new Map([['l-pan', 12]]))).toMatchObject({ here: [{ count: 12, by: 12 }], rest: [{ count: 12, by: 12 }] })
  })
  it('simply takes in more than was asked for', () => { const { box, buy, here } = open(), { id } = buy(); place(box, id); receive(box, id, new Map([['l-pan', 30]])); expect(here('pan')).toBe(30); expect(box.all('buy')).toHaveLength(1) })
  it('is the same when it is scanned at the door', () => {
    const { box, buy } = open(), { id } = buy(); place(box, id); box.put('scan', { id: `buy.${id}`, of: 'buy', doc: id, scans: [{ id: 's', row: 'pan', n: 20, by: 'me', at: 1 }], by: 'me', at: 1 }); expect(finish(box, `buy.${id}`, 'fit')).toMatchObject({ done: true })
    expect(box.all('buy').find((one) => one.rest === id)!.lines.map((one) => [one.stock, one.count])).toEqual([['pan', 4], ['pot', 10]])
  })
})

describe('ordered', () => {
  it('is never the same twice while it is awaited, and may be again once it came or asks for another number', () => {
    const { box, buy, one } = open(), first = buy(), twin = buy(); expect(place(box, first.id)).toBeUndefined(); expect(place(box, twin.id)).toEqual({ why: 'same', twin: 'P000001' }); expect(one(twin.id).placed).toBeUndefined()
    expect(place(box, buy({ lines: [line('pan', 25, 1000), line('pot', 10, 500)] }).id)).toBeUndefined(); expect(place(box, buy({ from: 'kiln', who: 'Kiln' }).id)).toBeUndefined(); receive(box, first.id); expect(place(box, twin.id)).toBeUndefined()
  })
  it('keeps when it was ordered when only the day changes', () => { const { box, buy, one } = open(), { id } = buy(); place(box, id, '2027-03-10'); vi.setSystemTime(NOW + DAY); place(box, id, '2027-03-15'); expect(one(id).placed).toEqual({ at: NOW, by: 'me', for: '2027-03-15' }) })
  it('by an agent waits for a yes', () => { const { buy } = open(), was = buy(); expect(opensUp({ of: 'buy', was, now: { ...was, placed: { at: 1, by: 'bot' } } } as never)).toBe(true); expect(opensUp({ of: 'buy', was, now: { ...was, note: 'x' } } as never)).toBe(false) })
  it('says when the same goods came from them a day or two ago', () => { const { box, buy, one } = open(), first = buy(); receive(box, first.id); const again = buy({ day: '2027-03-05' }); expect(broughtBy(box.all('buy'), one(again.id))?.id).toBe(first.id); expect(broughtBy(box.all('buy'), { ...one(again.id), day: '2027-03-08' })).toBeUndefined(); expect(broughtBy(box.all('buy'), { ...one(again.id), from: 'kiln', who: 'Kiln' })).toBeUndefined() })
})

describe('the order as a paper', () => {
  it('says what we ask for by their own code, and nothing we noted for ourselves', () => {
    const { box, buy } = open({ pair: [{ id: 'p', seller: 'mill', code: 'MM-7', steps: [{ id: 's', to: 'held', row: 'pan', by: 'me', at: 1 }], at: 1 } as never] }), { id } = buy({ note: 'Ivy waits for it', off: 200, extra: 900 }), sheet = paperOf(box, { of: 'buy', id })!, said = canonical(sheet)
    expect(sheet.title).toBe('Purchase order P000001'); for (const word of ['Mill', 'orders@mill.example', 'yours MM-7', '288']) expect(said).toContain(word); expect(said).not.toContain('Ivy'); expect(said).not.toContain('297')
  })
  it('leaves every price off when one is missing', () => { const { box, buy } = open(), { id } = buy({ lines: [line('pan', 24, 1000), line('pot', 10)] }); expect(canonical(paperOf(box, { of: 'buy', id })!)).not.toContain('240'); expect(canonical(paperOf(box, { of: 'buy', id })!)).toContain('34 pieces') })
  it('goes out as a link like every other paper, and is no paper once it is here', () => { const { box, buy } = open(), { id } = buy(), letter = send(box, { of: 'buy', id, who: 'Mill' }); expect(letter).toMatchObject({ on: { of: 'buy', id }, sheet: { kind: 'purchase' } }); receive(box, id); expect(kindsOf(box, 'buy', id)).toEqual([]) })
})
