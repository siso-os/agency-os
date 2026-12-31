// Orders written overnight: off until somebody says so, once a day before the shop opens, one for each supplier, never a second beside one that waits, never sent.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { asksFor } from '../workspace/src/asks.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Batch, Buy, House, Person, Row, Table, Trip } from '../workspace/src/base/model.ts'
import { isAwaited } from '../workspace/src/buying/open.ts'
import { nightDue, nightsFor, noNight, worthOfNight, writeNight, yesNight } from '../workspace/src/buying/night.ts'

const ZONE = 'Asia/Ho_Chi_Minh', at = (day: string, hour: number, minute = 0) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+07:00`), D1 = '2027-03-31', D2 = '2027-04-01'
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: at(D1, 5) }) })
const base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'low', name: 'Order at', type: 'number' }, { id: 'from', name: 'From', type: 'link', to: 'sellers' }], stock: { field: 'here', from: 'from', low: 'low', moves: [] } } as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const goods = (id: string, from: string | undefined, here: number) => ({ row: { id, table: 'goods', order: 1, values: { name: id, low: 4, ...(from ? { from: [from] } : {}) }, by: 'me', at: 0, made: 0, lots: { by: 'first', at: 0, on: '2027-03-01' } } as unknown as Row, batch: { id: `${id}-b`, row: id, code: '', came: '2027-03-01', by: 'me', at: 0 } as Batch, trip: { id: `${id}-t`, row: id, batch: `${id}-b`, do: 'in', n: here, on: '2027-03-01', at: 0, by: 'me' } as Trip })
const seller = (id: string) => ({ id, table: 'sellers', order: 1, values: { name: id }, by: 'me', at: 0, made: 0 }) as Row
const THINGS = [goods('pan', 'Kiln', 2), goods('pot', 'Kiln', 1), goods('mill', 'Quay', 1), goods('jar', 'Quay', 50), goods('stray', undefined, 0)]
function open({ on = true, buys = [], people = [], house = {} }: { on?: boolean; buys?: Buy[]; people?: Person[]; house?: Partial<House> } = {}) {
  const held = bare({ name: 'Shop', currency: 'EUR' })
  return new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, zone: ZONE, ...(on ? { nightBuys: { by: 'me' } } : {}), ...house }], person: [...held.person!, ...people], table: [GOODS, SELLERS], row: [...THINGS.map((one) => one.row), seller('Kiln'), seller('Quay')], batch: THINGS.map((one) => one.batch), trip: THINGS.map((one) => one.trip), buy: buys })
}
const buy = (id: string, more: Partial<Buy> = {}): Buy => ({ id, number: id, from: 'Kiln', who: 'Kiln', state: 'draft', day: D1, currency: 'EUR', lines: [{ id: 'l', stock: 'jar', words: 'jar', count: 1 }], steps: [{ to: 'draft', by: 'me', at: 1 }], by: 'me', at: 1, ...more })
const made = (box: Box) => box.all('buy').filter((one) => one.night).map((one) => [one.who, one.lines.map((line) => line.stock).sort().join(' ')]).sort()

describe('when it is time', () => {
  it('is off until somebody switches it on', () => { const box = open({ on: false }); expect(writeNight(box)).toBe(0); expect(box.all('buy')).toEqual([]) })
  it('goes by the clock of the house, from five until ten', () => {
    const box = open(), due = (hour: number, minute = 0) => nightDue(box, at(D1, hour, minute))
    expect([due(4, 59), due(5), due(9, 59), due(10), due(23)]).toEqual([undefined, D1, D1, undefined, undefined])
  })
  it('is done once a day, with nothing to order too', () => {
    const box = open(); expect(writeNight(box)).toBe(2); expect(writeNight(box)).toBe(0); expect(box.one('house', 'house')!.nightBuys).toEqual({ by: 'me', last: D1 })
  })
})
describe('what it writes', () => {
  it('one draft for each supplier, with what is low, and none for a thing nobody is known to bring', () => { const box = open(); writeNight(box); expect(made(box)).toEqual([['Kiln', 'pan pot'], ['Quay', 'mill']]) })
  it('neither orders nor sends anything', () => {
    const box = open(); writeNight(box)
    expect(box.all('buy').every((one) => one.state === 'draft' && !one.placed && !isAwaited(one) && one.by === 'me' && one.steps[0]!.by === 'me' && one.day === D1 && one.night === D1)).toBe(true)
    expect(box.all('letter')).toEqual([]); expect(box.all('trip')).toHaveLength(THINGS.length)
  })
  it('never a second one beside one that waits, whoever wrote it, and by name where the supplier is no row', () => {
    const one = open({ buys: [buy('P1')] }); writeNight(one); expect(made(one)).toEqual([['Quay', 'mill']])
    const { from: _from, ...named } = buy('P1'), two = open({ buys: [named] }); writeNight(two); expect(made(two)).toEqual([['Quay', 'mill']])
  })
  it('does not stand back for one that is ordered, or bought for an order of a customer', () => {
    const box = open({ buys: [buy('P1', { placed: { at: 1, by: 'me' } }), buy('P2', { from: 'Quay', who: 'Quay', order: 'o' })] }); writeNight(box); expect(made(box)).toEqual([['Kiln', 'pan pot'], ['Quay', 'mill']])
  })
  it('stacks nothing the next night', () => { const box = open(); writeNight(box); vi.setSystemTime(at(D2, 5)); expect(writeNight(box)).toBe(0); expect(made(box)).toHaveLength(2) })
  it('writes nothing for somebody who left', () => {
    const box = open({ people: [{ id: 'old', name: 'Old', left: 1 } as unknown as Person], house: { nightBuys: { by: 'old' } } }); expect(writeNight(box)).toBe(0); expect(box.all('buy')).toEqual([])
  })
})
describe('the answer', () => {
  const asks = (box: Box) => asksFor('en').buying(box)
  it('waits among the approvals, and a yes makes it an order that is awaited', () => {
    const box = open(); writeNight(box); expect(asks(box).map((one) => one.title).sort()).toEqual(['Order from Kiln?', 'Order from Quay?'])
    const id = nightsFor(box).find((one) => one.who === 'Kiln')!.id; expect(yesNight(box, id)).toBeUndefined()
    expect(isAwaited(box.one('buy', id)!)).toBe(true); expect(asks(box)).toHaveLength(1); expect(box.all('letter')).toEqual([])
  })
  it('a no puts it aside, and the same is not asked again for a week', () => {
    const box = open(); writeNight(box); for (const one of nightsFor(box)) expect(noNight(box, one.id)).toBeUndefined()
    vi.setSystemTime(at('2027-04-06', 5)); expect(writeNight(box)).toBe(0); vi.setSystemTime(at('2027-04-07', 5)); expect(writeNight(box)).toBe(2)
  })
  it('is worth nothing that can be said while a price is missing', () => {
    const box = open(); writeNight(box); const one = nightsFor(box)[0]!; expect(worthOfNight(box, one)).toBeUndefined()
    expect(worthOfNight(box, { ...one, lines: [{ id: 'a', stock: 'pan', words: 'pan', count: 3, price: 199 }, { id: 'b', stock: 'pot', words: 'pot', count: 2, price: 50 }] })).toBe(697)
  })
  it('somebody who may not change the shelf is not asked', () => {
    const guest = { id: 'gus', name: 'Gus', access: 'guest' } as unknown as Person, box = open({ people: [guest] }); writeNight(box)
    expect(nightsFor({ me: 'gus', all: box.all.bind(box), one: box.one.bind(box) } as Box)).toEqual([])
  })
})
