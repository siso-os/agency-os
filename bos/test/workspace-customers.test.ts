// The customers: one row each, what they owe and bought from what is kept anyway, money from them, and what they asked for by step.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import type { Order, Person, Row, Table } from '../workspace/src/base/model.ts'
import { HOUSE } from '../workspace/src/bare.ts'
import { collect, knownOf, likes, nearOf, placesOf, settles } from '../workspace/src/customers/book.ts'
import { addBuyer, buyersOf, faceOf, peopleTables } from '../workspace/src/customers/who.ts'
import { peopleTables as inboxPeopleTables } from '../workspace/src/inbox/who.tsx'
import { changed, mayWith } from '../workspace/src/customers/use.ts'
import { needOf } from '../workspace/src/order-rules/heaps.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { ask, isAsked, isOut, step, stepOf, yesRate } from '../workspace/src/order-rules/quotes.ts'
import { moneyBack, paidOf, salesOf, takeAll, takeBack, worthOfLine } from '../workspace/src/order-rules/sales.ts'
import { tillOf } from '../workspace/src/order-rules/pay.ts'

const base = { by: 'ann', at: 1 }
const PEOPLE: Table = { ...base, id: 'people', name: 'Customers', one: 'Customer', icon: 'Users', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }, { id: 'email', name: 'Email', type: 'email' }, { id: 'kind', name: 'Kind', type: 'choice', options: [{ id: 'trade', label: 'Trade', tone: 'info' }] }, { id: 'town', name: 'Town', type: 'text' }, { id: 'address', name: 'Address', type: 'text' }, { id: 'note', name: 'Note', type: 'long' }] }
const STAFF: Table = { ...base, id: 'staff', name: 'Their people', one: 'Person', icon: 'Users', order: 2, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }, { id: 'of', name: 'Works at', type: 'link', to: 'people' }] }
const row = (id: string, name: string, table = 'people', values: Row['values'] = {}): Row => ({ ...base, id, table, order: 1, made: 1, values: { name, ...values } })
const ANN: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Shop', email: '', access: 'owner', presence: 'here' }
const start = () => { const box = new Box({ read: async () => ({}), write: async () => {} }, { house: [{ ...HOUSE, currency: 'EUR', me: 'ann' }], person: [ANN] }); box.put('table', PEOPLE); box.put('table', STAFF); box.put('row', row('kay', 'Kay', 'people', { phone: '+44 1' })); box.put('row', row('mia', 'Mia')); box.put('row', row('jo', 'Jo', 'staff', { of: ['kay'] })); return box }
const sold = (box: Box, id: string, who: string, cents: number, at: number, part: Partial<Order> = {}): Order => box.put('order', newOrder(box, { id, who, row: who, at, state: 'over', lines: [newLine({ id: `${id}-1`, words: 'Chair', count: 2, price: cents / 2, stock: 'chair' })], ...part }))

describe('what is known of a customer', () => {
  it('adds up orders and bills once each, and leaves out what was not bought', () => {
    const box = start(); sold(box, 'a', 'kay', 1000, 10); sold(box, 'b', 'kay', 500, 20, { state: 'confirmed' }); sold(box, 'c', 'kay', 9000, 30, { state: 'draft' }); sold(box, 'd', 'kay', 9000, 40, { state: 'cancelled' })
    const bill = { way: 'in' as const, who: 'Kay', row: 'kay', tax: '0', currency: 'EUR', sent: '2026-12-01', due: '2026-12-10', by: 'ann', at: 1 }
    box.put('bill', { ...bill, id: 'of-a', number: '1', order: 'a', state: 'sent', lines: [{ id: 'l', words: 'Chair', count: 2, price: 500 }] }); box.put('bill', { ...bill, id: 'alone', number: '2', state: 'sent', lines: [{ id: 'l', words: 'Repair', count: 1, price: 250 }] })
    const kay = knownOf(box).get('kay')!
    expect(kay.owes.get('EUR')).toBe(1750); expect(kay.spent.get('EUR')).toBe(1750); expect(kay.times).toBe(3); expect(kay.deals.find((one) => one.id === 'a')?.due).toBe('2026-12-10'); expect(knownOf(box).has('mia')).toBe(false)
  })
  it('takes money for the oldest first, never more than is owed, and writes nothing when it is', () => {
    const box = start(); sold(box, 'new', 'kay', 1000, 20); sold(box, 'old', 'kay', 600, 10); const owes = () => knownOf(box).get('kay')!.owes.get('EUR') ?? 0
    expect(collect(box, 'kay', { amount: 1601, way: 'cash', currency: 'EUR' })).toBe('more'); expect(collect(box, 'kay', { amount: 0, way: 'cash', currency: 'EUR' })).toBe('amount'); expect(collect(box, 'mia', { amount: 1, way: 'cash', currency: 'EUR' })).toBe('more'); expect(box.all('payment')).toHaveLength(0)
    expect(collect(box, 'kay', { amount: 700, way: 'transfer', currency: 'EUR' })).toMatchObject([{ order: 'old', amount: 600 }, { order: 'new', amount: 100 }]); expect(owes()).toBe(900)
    expect(settles(box, 'kay', 400, 'EUR').map((one) => [one.on.id, one.amount, one.left])).toEqual([['new', 400, 500]]); expect(box.all('payment')).toHaveLength(2)
    collect(box, 'kay', { amount: 900, way: 'cash', currency: 'EUR' }); expect(knownOf(box).get('kay')!.owes.size).toBe(0)
  })
  it('knows what they like, less what came back, where it went and who works there', () => {
    const box = start(); sold(box, 'a', 'kay', 1000, 10, { place: '1 Mill Lane', back: [{ id: 'x', by: 'ann', at: 11, lines: [{ line: 'a-1', count: 1 }] }] }); sold(box, 'b', 'kay', 1000, 20, { place: '2 Hill Road' }); sold(box, 'c', 'mia', 1000, 30, { place: 'Elsewhere' })
    expect(likes(box.all('order'), 'kay')).toEqual([{ words: 'Chair', count: 3, stock: 'chair' }]); expect(placesOf(box.all('order'), 'kay', '1 mill lane')).toEqual(['2 Hill Road']); expect(nearOf(box, box.one('row', 'kay')!).map((one) => one.id)).toEqual(['jo'])
  })
})
describe('who a customer is', () => {
  it('is a row of the table the orders point at, and one that is thrown away is gone', () => {
    const box = start(); sold(box, 'a', 'kay', 100, 1); expect(peopleTables(box)[0]?.id).toBe('people'); box.patch('row', 'mia', { bin: 5 }); expect(buyersOf(box).filter((one) => one.row.table === 'people').map((one) => one.name)).toEqual(['Kay'])
    expect(addBuyer(box, { name: ' Lee ', phone: '07' })).toMatchObject({ table: 'people', values: { name: 'Lee', phone: '07' } }); expect(addBuyer(box, { name: ' ' })).toBeUndefined()
  })
  it('honours tables marked as customers over earlier staff or mill tables, and falls back when none are marked', () => {
    const box = start()
    expect(peopleTables(box).map((one) => one.id)).toEqual(['people', 'staff'])
    expect(inboxPeopleTables(box.all('table')).map((one) => one.id)).toEqual(['people', 'staff'])
    box.put('table', { ...base, id: 'mills', name: 'Fabrics', one: 'Fabric', icon: 'Layers', order: 0, views: [], fields: [{ id: 'name', name: 'Fabric', type: 'text' }, { id: 'email', name: 'Mill email', type: 'email' }] })
    box.patch('table', 'people', { use: 'customers' })
    expect(peopleTables(box).map((one) => one.id)).toEqual(['people'])
    expect(inboxPeopleTables(box.all('table')).map((one) => one.id)).toEqual(['people'])
    expect(buyersOf(box).map((one) => one.name)).toEqual(['Kay', 'Mia'])
  })
  it('puts every field of the table on their page once', () => {
    const face = faceOf(PEOPLE); expect([face.name, face.phone, face.kind, face.address, face.note].map((one) => one?.id)).toEqual(['name', 'phone', 'kind', 'address', 'note']); expect(face.rest.map((one) => one.id)).toEqual(['email', 'town'])
  })
  it('writes only what changed, and only for whoever may', () => {
    const box = start(), kay = box.one('row', 'kay')!; expect(changed(kay, { ...kay.values, email: '' })).toEqual([]); expect(changed(kay, { ...kay.values, phone: '2' })).toEqual(['phone'])
    expect(mayWith(box, PEOPLE)).toEqual({ write: true, sell: true, take: true, speak: true, join: true }); box.patch('person', 'ann', { access: 'guest' }); expect(mayWith(box, PEOPLE)).toEqual({ write: false, sell: false, take: false, speak: false, join: false })
  })
})
describe('what somebody asked for', () => {
  it('goes step by step, says why it came to nothing, and is no order until they say yes', () => {
    const box = start(), one = ask(box, { who: 'Kay', row: 'kay', title: 'A sofa', from: 'chat' }) as Order, now = () => box.one('order', one.id)!
    expect(ask(box, { who: ' ' })).toBe('empty'); expect(isAsked(now())).toBe(true); expect(needOf(now(), tillOf(box).order(now()))).toBeUndefined()
    expect(step(box, one.id, 'no')).toBe('why'); expect(step(box, one.id, 'yes')).toBe('empty'); expect(step(box, one.id, 'talk')).toBeUndefined(); expect(step(box, one.id, 'no', 'Too dear')).toBeUndefined(); expect(now().quote).toMatchObject({ step: 'no', why: 'Too dear' })
    box.patch('order', one.id, { lines: [newLine({ words: 'Sofa', price: 500 })] }); expect(step(box, one.id, 'sent')).toBeUndefined(); expect(now().quote?.why).toBeUndefined(); expect(step(box, one.id, 'yes')).toBeUndefined()
    expect(now().state).toBe('confirmed'); expect(stepOf(now())).toBe('yes'); expect(step(box, one.id, 'no', 'Late')).toBe('closed'); expect(needOf(now(), tillOf(box).order(now()))).toBe('make')
  })
  it('runs out after its day while nobody has answered', () => { const box = start(), one = ask(box, { who: 'Kay' }) as Order; box.patch('order', one.id, { quote: { ...one.quote!, until: '2026-12-23' } }); const at = box.one('order', one.id)!; expect(isOut(at, '2026-12-23')).toBe(false); expect(isOut(at, '2026-12-24')).toBe(true); expect(stepOf({ ...at, state: 'cancelled' })).toBe('no') })
})
describe('the bills', () => {
  const first = (box: Box, id = 'a') => salesOf(box).find((one) => one.id === id)!
  it('lists what was sold once, the newest first, with the way it came in', () => {
    const box = start(); sold(box, 'a', 'kay', 1000, 10, { from: 'chat' }); sold(box, 'b', 'mia', 500, 20, { from: 'web' }); sold(box, 'c', 'mia', 500, 30, { state: 'draft' }); sold(box, 'd', 'mia', 500, 15)
    expect(salesOf(box).map((one) => [one.id, one.channel, paidOf(one.pot)])).toEqual([['b', 'web', 'none'], ['d', 'direct', 'none'], ['a', 'chat', 'none']])
  })
  it('is paid in several ways at once, or not at all when one of them is wrong', () => {
    const box = start(); sold(box, 'a', 'kay', 1000, 10)
    expect(takeAll(box, { order: 'a' }, [])).toBeTruthy(); expect(takeAll(box, { order: 'a' }, [{ way: 'cash', amount: 600 }, { way: 'card', amount: 401 }])).toBeTruthy(); expect(takeAll(box, { order: 'gone' }, [{ way: 'cash', amount: 1 }])).toBe('gone'); expect(box.all('payment')).toHaveLength(0)
    expect(takeAll(box, { order: 'a' }, [{ way: 'cash', amount: 300 }])).toBeUndefined(); expect(paidOf(first(box).pot)).toBe('part'); expect(takeAll(box, { order: 'a' }, [{ way: 'cash', amount: 300 }, { way: 'card', amount: 400 }])).toBeUndefined(); expect(paidOf(first(box).pot)).toBe('all')
  })
  it('takes things back with a reason, gives back only what was paid too much, and never the same thing twice', () => {
    const box = start(); sold(box, 'a', 'kay', 1000, 10); takeAll(box, { order: 'a' }, [{ way: 'transfer', amount: 700 }]); const one = [{ line: 'a-1', count: 1 }], how = { why: 'Broken', way: 'cash' as const, shelf: false }
    expect(moneyBack(box, 'a', one)).toBe(200); expect(takeBack(box, 'a', one, { ...how, why: ' ' })).toBe('why'); expect(box.one('order', 'a')!.back).toBeUndefined()
    expect(takeBack(box, 'a', one, how)).toBeUndefined(); expect(first(box).pot).toMatchObject({ worth: 500, paid: 500, owes: 0, spare: 0 })
    expect(takeBack(box, 'a', [{ line: 'a-1', count: 2 }], how)).toBeTruthy(); expect(box.all('payment')).toHaveLength(2); expect(moneyBack(box, 'a', one)).toBe(500); expect(takeBack(box, 'a', one, how)).toBeUndefined(); expect(takeBack(box, 'a', one, how)).toBeTruthy()
  })
  it('says what one line comes to by itself, and how many of the quotes were agreed', () => {
    expect(worthOfLine({ id: 'x', count: 3, price: 200, off: { percent: '10' } })).toBe(540)
    const box = start(), now = Date.now(), quoted = (id: string, step: 'yes' | 'no' | 'sent', at: number) => sold(box, id, 'kay', 100, at, { state: step === 'yes' ? 'confirmed' : 'draft', quote: { step, at } })
    expect(yesRate([], now)).toBeUndefined(); expect(yesRate([quoted('a', 'yes', now), quoted('b', 'no', now), quoted('c', 'sent', now), quoted('d', 'no', now - 40 * 86_400_000)], now)).toBe(.5)
  })
})
