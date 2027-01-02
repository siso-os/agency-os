// What a deputy adds to the list of goods without the right to build it, who adds a supplier, and whose yes a price takes that somebody else asked for.
// Everybody sends what the server really gave them, so a column they do not see is not in it.
import { afterEach, describe, expect, it } from 'vitest'
import type { Deed, Field, Held, Role, Row, Table } from '../workspace/src/base/model.ts'
import { deedWaits } from '../workspace/src/hands/answer.ts'
import { came, edit, open, shutAll, type Browser } from './workspace-ways-kit.ts'

afterEach(() => shutAll())
const READ = { sees: 'all' } as const, ADD = { ...READ, add: true } as const, WORK = { ...ADD, change: true } as const, goods = { ...WORK, columns: { cost: 'hidden' } } as const, sells = { orders: WORK, customers: WORK } as const
const ROLES: Record<string, Partial<Role>> = {
  deputy: { deputy: true, parts: sells, tables: { goods, sellers: WORK } }, wholesale: { parts: sells, tables: { goods, sellers: ADD } }, retail: { parts: sells, tables: { goods, sellers: { sees: 'none' } } },
  product: { tables: { goods, sellers: WORK } }, marketing: { tables: { goods, sellers: { sees: 'none' } } }, accountant: { parts: { orders: WORK, bills: WORK }, tables: { goods: READ, sellers: READ } }, warehouse: { parts: { orders: READ }, tables: { goods, sellers: READ } },
}
const base = { by: 'ann', at: 1, views: [], icon: 'Table2' }
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [
  { id: 'name', name: 'Name', type: 'text' }, { id: 'group', name: 'Group', type: 'choice', options: [{ id: 'big', label: 'Large', tone: 'info' }] }, { id: 'cost', name: 'Cost', type: 'money' },
  { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'from', name: 'From', type: 'link', to: 'sellers' }, { id: 'least', name: 'Floor price', type: 'money' },
], stock: { field: 'here', from: 'from', cost: 'cost', moves: [] }, sell: { price: 'price', group: 'group' } } as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }] } as unknown as Table
const PEOPLE = { ...SELLERS, id: 'people', name: 'Customers', one: 'Customer', order: 3, sell: undefined } as unknown as Table
const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'ann', at: 1, made: 1 })
const shop = async (roles: string) => {
  const os = await open()
  os.box.patch('house', 'house', { currency: 'EUR', ownAi: { on: true, deputyRoles: ['deputy'], contentRoles: [], productCap: 9, priceBandPct: 10 } } as never)
  for (const [id, one] of Object.entries(ROLES)) os.box.put('role', { id, name: id, icon: 'User', order: 9, by: 'ann', at: 1, opens: ['home', 'goods', 'tables', 'customers'], parts: {}, tables: {}, rest: READ, ...one } as Role)
  for (const one of [GOODS, SELLERS, PEOPLE]) os.box.put('table', one)
  os.box.put('row', row('pot', 'goods', { group: 'big', price: 100, cost: 95, here: 3 })); os.box.put('row', row('pan', 'goods', { group: 'big', price: 100, here: 3 })); os.box.put('row', row('lid', 'goods', { group: 'big', price: 100, cost: 50, least: 98 }))
  os.box.patch('person', 'bob', { roles: roles.split(' ') }); os.box.patch('person', 'cy', { roles: ['product'] })
  await os.box.settled(); return { os, bob: await came(os, 'bob') }
}
const seen = async (by: Browser) => ((await (await by.ask('GET', '/api/all')).json()) as { held: Held }).held
const list = async (by: Browser) => (await seen(by)).table!.find((one) => one.id === 'goods')!
const all = Object.keys(ROLES), but = (...some: string[]) => all.filter((one) => !some.includes(one))

describe('a new supplier', () => {
  const add = async (roles: string, table = 'sellers') => { const { bob } = await shop(roles); return (await bob.put(edit('row', null, { ...row('north', table, { phone: '0900 731 731' }), by: 'bob' }))).status }
  it.each(['deputy', 'wholesale', 'product', 'product wholesale'])('is added by %s', async (roles) => { expect(await add(roles)).toBe(200) })
  it.each(['retail', 'marketing', 'accountant', 'warehouse'])('is not added by %s', async (roles) => { expect(await add(roles)).toBe(403) })
  it('leaves the question how a customer found us where it was', async () => {
    const { os, bob } = await shop('deputy'); os.box.patch('role', 'deputy', { tables: { ...ROLES.deputy!.tables, people: WORK } as never }); await os.box.settled()
    expect((await bob.put(edit('row', null, { ...row('eve', 'people', { phone: '0900 731 732' }), by: 'bob' }))).status).not.toBe(200)
  })
})

describe('the list of goods', () => {
  const group = (was: Table): Table => ({ ...was, fields: was.fields.map((one) => (one.id === 'group' ? { ...one, options: [...one.options!, { id: 'small', label: 'Small', tone: 'info' as const }] } : one)) })
  const column = (was: Table, more: Partial<Field> = {}): Table => ({ ...was, fields: [...was.fields, { id: 'load', name: 'Load', type: 'text', ...more }] })
  it('gets a new group and a new column from a deputy, and keeps the cost they do not see', async () => {
    const { os, bob } = await shop('deputy'), was = await list(bob)
    expect(was.fields.some((one) => one.id === 'cost')).toBe(false)
    expect((await bob.put(edit('table', was, group(was)))).status).toBe(200)
    const now = await list(bob); expect((await bob.put(edit('table', now, column(now)))).status).toBe(200)
    const kept = os.box.one('table', 'goods')!
    expect(kept.fields.map((one) => one.id).sort()).toEqual([...GOODS.fields.map((one) => one.id), 'load'].sort())
    expect(kept.fields.find((one) => one.id === 'group')!.options!.map((one) => one.label)).toEqual(['Large', 'Small'])
  })
  it.each(but('deputy'))('gets neither from %s', async (roles) => {
    const { bob } = await shop(roles), was = await list(bob)
    for (const make of [group, column]) expect((await bob.put(edit('table', was, make(was)))).status).toBe(403)
  })
  it.each<[string, (was: Table) => Table | null]>([
    ['its name', (was) => ({ ...was, name: 'Other' })], ['a column taken out', (was) => ({ ...was, fields: was.fields.filter((one) => one.id !== 'here') })],
    ['a column renamed', (was) => ({ ...was, fields: was.fields.map((one) => (one.id === 'here' ? { ...one, name: 'Left' } : one)) })], ['a group renamed', (was) => ({ ...was, fields: was.fields.map((one) => (one.id === 'group' ? { ...one, options: [{ ...one.options![0]!, label: 'Huge' }] } : one)) })],
    ['a group taken out', (was) => ({ ...was, fields: was.fields.map((one) => (one.id === 'group' ? { ...one, options: [] } : one)) })], ['a column with money', (was) => column(was, { type: 'money' })], ['a column worked out', (was) => column(was, { type: 'sum', sum: '{Price}' })],
    ['a column for some', (was) => column(was, { seenBy: [] })], ['which column is the price', (was) => ({ ...was, sell: { ...was.sell!, price: 'here' } })], ['all of it', () => null],
  ])('is not changed by a deputy in %s', async (_, make) => {
    const { bob } = await shop('deputy'), was = await list(bob); expect((await bob.put(edit('table', was, make(was)))).status).toBe(403)
  })
})

describe('a price somebody else asked for', () => {
  const asks = async (roles: string, { of = 'pot', price = 105, by = 'cy', also = {} as Row['values'] } = {}) => {
    const { os, bob } = await shop(roles), was = os.box.one('row', of)!, deed = { id: 'ask', by, at: Date.now(), tool: 'price.change', state: 'asks', to: 'owner', told: 'Price', app: { id: 'a', name: 'Helper' }, changes: [{ id: 'c1', of: 'row', item: of, by, at: 1, was, now: { ...was, values: { ...was.values, price, ...also } } }] } as unknown as Deed
    os.box.put('deed', deed); await os.box.settled()
    const yes = async (who = bob) => (await who.say('POST', '/api/deeds/approve', { deed: 'ask', seen: true })).status
    return { os, bob, deed, yes, price: () => os.box.one('row', of)!.values.price }
  }
  it('takes a deputy\'s yes, and stands before them', async () => {
    const one = await asks('deputy'); expect(deedWaits(one.os.box, one.deed)).toEqual(['ann', 'olga', 'bob'])
    expect((await seen(one.bob)).deed!.some(({ id }) => id === 'ask')).toBe(true)
    expect(await one.yes()).toBe(200); expect(one.price()).toBe(105); expect(one.os.box.one('deed', 'ask')!.said!.by).toBe('bob')
  })
  it.each(but('deputy'))('does not take the yes of %s', async (roles) => { const one = await asks(roles); expect(await one.yes()).toBe(403); expect(one.price()).toBe(100) })
  it.each<[string, Parameters<typeof asks>[1]]>([
    ['is their own question', { by: 'bob' }], ['is further off than the owner allows', { price: 111 }], ['is not above cost', { price: 95 }], ['has no known cost', { of: 'pan' }], ['is under the floor', { of: 'lid', price: 97 }], ['brings something else along', { also: { here: 9 } }],
  ])('stays the owner\'s when it %s', async (_, more) => {
    const one = await asks('deputy', more); expect(await one.yes()).toBe(403)
    const was = one.os.box.one('deed', 'ask')!; expect((await one.bob.put(edit('deed', was, { ...was, state: 'done', said: { by: 'bob', at: Date.now() } }))).status).toBe(403)
    expect(one.price()).toBe(100); expect(await one.yes(await came(one.os, 'ann'))).toBe(200)
  })
})
