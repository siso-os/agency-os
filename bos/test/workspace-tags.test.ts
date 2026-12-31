// Shelf tags: when a tag is on the pile, what is written down when it is printed, and who may see and say it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Person, PriceTag, Role, Row, Table } from '../workspace/src/base/model.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { askedNow, haveTags, linesFor, pileOf, runsOf, tagPrice, writeTags } from '../workspace/src/goods-prices/tags.ts'
import { chosenFor, labelsOf, priceFields, thingsIn } from '../workspace/src/print/onto.ts'
import { askedFor, labelsAt, pickedIn, pricedIn } from '../workspace/src/print/picked.ts'
import { mayWrite, sees } from '../workspace/src/server/sight.ts'
import { setValue } from '../workspace/src/fields/values.ts'

const NOW = Date.UTC(2027, 2, 30, 8), DAY = 86_400_000
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW }) })
afterEach(() => { vi.useRealTimers() })
const field = (id: string, type = 'text') => ({ id, name: id, type })
const table = (more: object = {}): Table => ({ id: 't', name: 'Goods', one: 'Thing', icon: 'Table2', order: 1, by: 'me', at: 0, views: [], fields: [field('name'), field('cost', 'money'), field('price', 'money'), field('trade', 'money'), field('web', 'money')], stock: { cost: 'cost', moves: [] }, sell: { price: 'price', channels: [{ id: 'web', name: 'Web', field: 'web', less: 10 }] }, ...more }) as unknown as Table
const row = (id: string, values: Row['values'] = {}): Row => ({ id, table: 't', order: 1, by: 'me', at: 0, made: 0, values: { name: id, cost: 4, price: 10, ...values } })
const open = (rows: Row[] = [row('pan'), row('pot', { price: 20 })], own: object = {}, more: object = {}) => { const held = bare({ name: 'Shop', currency: 'EUR' }); return new Box(memorySource(), { ...held, table: [table(own)], row: rows, ...more }) }
const pile = (box: Box) => pileOf(thingsOf(box), box.all('tag')), wants = (box: Box) => pile(box).wants.map((one) => [one.thing.id, one.was, one.now, one.n]), set = (box: Box, id: string, value: unknown, on = 'price') => setValue(box, box.one('row', id)!, on, value)
const print = (box: Box, many: Record<string, number>, price = 'price') => { const on = box.one('table', 't')!; return writeTags(box, on, price, linesFor(box, on, price, Object.entries(many).map(([one, n]) => ({ row: one, n })))!) }

describe('the pile', () => {
  it('begins with things that never had a tag, and holds none of them once they have one', () => {
    const box = open(); expect(pile(box)).toMatchObject({ wants: [], right: 0 }); expect(pile(box).none).toHaveLength(2)
    expect(haveTags(box, pile(box).none)).toBe(2); expect(pile(box)).toMatchObject({ wants: [], none: [], right: 2 }); expect(box.all('tag')).toMatchObject([{ had: true, price: 'price', by: box.me, lines: [{ row: 'pan', cents: 1000, n: 1 }, { row: 'pot', cents: 2000, n: 1 }] }])
  })
  it('takes a tag up when its price changed, and lets it go when the price went back or the tag was printed', () => {
    const box = open(); haveTags(box, thingsOf(box)); vi.advanceTimersByTime(1000)
    set(box, 'pan', 12); expect(wants(box)).toEqual([['pan', 1000, 1200, 1]]); set(box, 'pan', 10); expect(wants(box)).toEqual([])
    set(box, 'pan', 9.99); print(box, { pan: 1 }); expect(wants(box)).toEqual([]); expect(pile(box).right).toBe(2)
  })
  it('takes it up for a price of some days when they begin, and once more when they end', () => {
    const box = open(); haveTags(box, thingsOf(box))
    box.patch('row', 'pan', { deals: [{ id: 'd', field: 'price', cents: 800, from: NOW + DAY, until: NOW + 3 * DAY, by: 'me', at: NOW } as never] }); expect(wants(box)).toEqual([])
    vi.setSystemTime(NOW + DAY + 1); expect(wants(box)).toEqual([['pan', 1000, 800, 1]]); expect(pile(box).wants[0]!.until).toBe(NOW + 3 * DAY); print(box, { pan: 1 }); expect(wants(box)).toEqual([])
    vi.setSystemTime(NOW + 3 * DAY + 1); expect(wants(box)).toEqual([['pan', 800, 1000, 1]])
  })
  it('has nothing to print for a thing without a price, and a free one has a price', () => {
    const box = open([row('pan', { price: undefined }), row('pot', { price: 0 })]); expect(pile(box).none.map((one) => one.id)).toEqual(['pot']); haveTags(box, thingsOf(box)); expect(box.all('tag')[0]!.lines).toEqual([{ row: 'pot', cents: 0, n: 1 }])
    set(box, 'pot', undefined); expect(wants(box)).toEqual([])
  })
  it('asks for as many as were printed last', () => { const box = open(); print(box, { pan: 3 }); vi.advanceTimersByTime(5); set(box, 'pan', 11); expect(wants(box)).toEqual([['pan', 1000, 1100, 3]]) })
  it('goes by the price that stands on their labels, also where one is worked out from another', () => {
    const box = open([row('pan')], { labels: { price: 'web', lines: [], batch: false, until: false, on: 'L7160', look: 'auto', at: 1, used: [] } }); expect(tagPrice(box.one('table', 't')!)).toBe('web'); haveTags(box, thingsOf(box)); expect(box.all('tag')[0]!.lines[0]!.cents).toBe(900)
    vi.advanceTimersByTime(5); set(box, 'pan', 20); expect(wants(box)).toEqual([['pan', 900, 1800, 1]])
  })
  it('leaves what is in the bin alone', () => { const box = open(); haveTags(box, thingsOf(box)); set(box, 'pan', 12); box.patch('row', 'pan', { bin: NOW } as never); expect(wants(box)).toEqual([]) })
})

describe('what was printed', () => {
  it('says the price of that moment for good; the next print is one more', () => {
    const box = open(); print(box, { pan: 2, pot: 1 }); vi.advanceTimersByTime(60_000); set(box, 'pan', 15); print(box, { pan: 1 })
    expect(runsOf(box.all('tag'))).toMatchObject([{ n: 1, lines: [{ cents: 1500 }] }, { n: 3, lines: [{ cents: 1000 }, { cents: 2000 }] }])
  })
  it('is no step that undo takes back', () => { const box = open(); set(box, 'pan', 12); print(box, { pan: 1 }); box.undo(); expect(box.all('tag')).toHaveLength(1); expect(box.one('row', 'pan')!.values.price).toBe(10); expect(wants(box)).toEqual([['pan', 1200, 1000, 1]]) })
  it('is several records when it is long, and still one print', () => {
    const rows = Array.from({ length: 1203 }, (_, n) => row(`r${n}`)), box = open(rows); expect(haveTags(box, thingsOf(box))).toBe(1203); expect(box.all('tag').map((one) => one.lines.length)).toEqual([500, 500, 203]); expect(runsOf(box.all('tag'))).toMatchObject([{ n: 1203, had: true }])
  })
  it('counts the batches of one thing together and leaves out what has none to print', () => { const box = open(), on = box.one('table', 't')!; expect(linesFor(box, on, 'price', [{ row: 'pan', n: 2 }, { row: 'pan', n: 3 }, { row: 'pot', n: 0 }, { row: 'gone', n: 1 }])).toEqual([{ row: 'pan', cents: 1000, n: 5 }]) })
  it('is only written for a price somebody is asked', () => { const box = open(), on = box.one('table', 't')!; for (const one of ['cost', 'trade', undefined]) expect(linesFor(box, on, one, [{ row: 'pan', n: 1 }])).toBeNull(); expect(askedNow(on, box.one('row', 'pan')!, 'cost', { currency: 'EUR' })).toBeUndefined() })
})

describe('the label itself', () => {
  const said = (box: Box, price: string) => { const on = box.one('table', 't')!, things = thingsIn(box, on); return labelsOf(box, on, things, { pan: 1 }, { price, lines: [], batch: false, until: false }, 'en', (id) => id)[0]!.price }
  it('never says what a thing cost, whoever asks for it', () => {
    const box = open(), on = box.one('table', 't')!; expect(priceFields(on).map((one) => one.id)).toEqual(['price', 'trade', 'web']); expect(said(box, 'cost')).toBeUndefined(); expect(said(box, 'price')).toMatch(/10/)
    const old = { ...on, labels: { price: 'cost', lines: [], batch: false, until: false, on: 'L7160', look: 'auto' as const, at: 1, used: [] } }; expect(chosenFor(box, old, thingsIn(box, on), 'L7160').price).toBeUndefined()
  })
  it('says what the till asks on that day', () => { const box = open(); box.patch('row', 'pan', { deals: [{ id: 'd', field: 'price', cents: 850, from: NOW - 1, until: NOW + DAY, by: 'me', at: 1 } as never] }); expect(said(box, 'price')).toMatch(/8\.50/); expect(said(box, 'trade')).toBeUndefined() })
  it('can be had for a shelf that is empty, when it is asked for by name', () => {
    const box = open([{ ...row('pan'), lots: { by: 'soon' } } as never], { fields: [...table().fields, field('n', 'number')], stock: { field: 'n', cost: 'cost', moves: [] } }), on = box.one('table', 't')!; expect(thingsIn(box, on)).toEqual([]); expect(thingsIn(box, on, undefined, ['pan'])).toMatchObject([{ id: 'pan', here: 0 }]); expect(pickedIn('price=price,pan:1', thingsIn(box, on, undefined, askedFor('price=price,pan:1')))).toEqual({ pan: 1 })
  })
  it('is asked for by its address with the price on it', () => { const at = labelsAt('t', { pan: 2 }, 'price').split('/').at(-1)!, asked = decodeURIComponent(at), box = open(); expect(pricedIn(asked)).toBe('price'); expect(pricedIn('pan:2')).toBeUndefined(); expect(pickedIn(asked, thingsIn(box, box.one('table', 't')!))).toEqual({ pan: 2 }) })
})

describe('who may say and see it', () => {
  const seller: Role = { id: 'r', name: 'Shop', icon: 'Store', opens: ['goods'], parts: {}, by: 'me', at: 0, tables: { t: { sees: 'all', money: 'read', columns: { web: 'hidden' } } } } as unknown as Role
  const people = () => { const me = open().all('person')[0]!; return [{ ...me, id: 'nora', access: 'owner' }, { ...me, id: 'ben', access: 'member', roles: ['r'] }] as Person[] }
  const tag = (more: Partial<PriceTag> = {}): PriceTag => ({ id: 'x', table: 't', price: 'price', lines: [{ row: 'pan', cents: 1000, n: 1 }], by: 'nora', at: NOW, ...more }), box = () => open(undefined, {}, { person: people(), role: [seller] })
  const asks = (was: PriceTag | null, now: PriceTag | null, who = 'nora') => mayWrite(box(), who, { of: 'tag', id: 'x', was, now } as never)
  it('is written once, in ones own name, about goods that are there', () => {
    expect(asks(null, tag())).toBe(true); expect(asks(null, tag({ by: 'ben' }))).not.toBe(true); expect(asks(tag(), tag({ lines: [{ row: 'pan', cents: 900, n: 1 }] }))).not.toBe(true); expect(asks(tag(), null)).not.toBe(true)
    for (const wrong of [{ price: 'cost' }, { price: 'trade' }, { table: 'no' }, { at: NOW - 2 * DAY }, { lines: [] }, { lines: [{ row: 'no', cents: 1, n: 1 }] }, { lines: [{ row: 'pan', cents: 1.5, n: 1 }] }, { lines: [{ row: 'pan', cents: -1, n: 1 }] }, { lines: [{ row: 'pan', cents: 1, n: 0 }] }, { lines: [{ row: 'pan', cents: 1, n: 1 }, { row: 'pan', cents: 2, n: 1 }] }]) expect(asks(null, tag(wrong)), JSON.stringify(wrong)).not.toBe(true)
  })
  it('stays away from whoever may not see that price', () => {
    const here = box(); expect(sees(here, 'ben', 'tag', tag())).toBe(true); expect(sees(here, 'ben', 'tag', tag({ price: 'web' }))).toBe(false); expect(sees(here, 'nora', 'tag', tag({ price: 'web' }))).toBe(true)
    expect(asks(null, tag({ by: 'ben' }), 'ben')).toBe(true); expect(asks(null, tag({ by: 'ben', price: 'web' }), 'ben')).not.toBe(true)
  })
})
