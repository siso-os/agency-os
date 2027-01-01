// What things cost is not for whoever works here without a role: in what the server answers, not only in the menu. Over HTTP, synthetic goods and people.
import { afterEach, describe, expect, it } from 'vitest'
import { seesCosts } from '../workspace/src/profit/earned.ts'
import type { Batch, Buy, Kinds, Order, Row, Trip } from '../workspace/src/base/model.ts'
import { came, edit, open, shutAll, type Browser } from './workspace-ways-kit.ts'

afterEach(shutAll)
type All = { held: { [K in keyof Kinds]?: Kinds[K][] } }
async function shop() {
  const os = await open(), currency = os.box.one('house', 'house')!.currency
  os.box.put('table', { id: 't_goods', name: 'Goods', one: 'Thing', icon: 'Box', order: 2, by: 'ann', at: 1, views: [], stock: { field: 'here', cost: 'cost', moves: [] }, sell: { price: 'price' },
    fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'Here', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency }, { id: 'cost', name: 'Cost', type: 'money', currency }, { id: 'left', name: 'Earned', type: 'sum', sum: '{Price} - {Cost}', currency }] } as unknown as Kinds['table'])
  os.box.put('row', { id: 'lamp', table: 't_goods', order: 1, values: { name: 'Lamp', cost: 7319427, price: 5000 }, by: 'ann', at: 1, made: 1 } as Row)
  os.box.put('batch', { id: 'lot', row: 'lamp', code: 'L1', came: '2026-12-01', cents: 731942700, by: 'ann', at: 1 } as Batch)
  os.box.put('trip', { id: 'lot-in', row: 'lamp', batch: 'lot', do: 'in', n: 5, on: '2026-12-01', at: 1, by: 'ann' } as Trip)
  os.box.put('buy', { id: 'b', number: 'P1', who: 'Kiln', state: 'draft', day: '2026-12-30', currency, by: 'ann', at: 2, steps: [{ to: 'draft', by: 'ann', at: 2 }], lines: [{ id: 'l', stock: 'lamp', words: 'Lamp', count: 2, price: 731942700 }] } as Buy)
  os.box.put('order', { id: 'o', number: 'O1', who: 'Walk-in', currency, state: 'confirmed', by: 'bob', at: 2, steps: [{ id: 's', to: 'confirmed', by: 'bob', at: 2 }], lines: [{ id: 'ol', stock: 'lamp', words: 'Lamp', count: 1, price: 500000, tax: '0' }] } as unknown as Order)
  await os.box.settled()
  return os
}
const all = async (by: Browser) => (await (await by.ask('GET', '/api/all')).json()) as All
/** Their own words about themselves are left out: only the shop's things. */
const told = async (by: Browser) => JSON.stringify((await all(by)).held)

describe('what things cost', () => {
  it('is not told to somebody without a role, who still sees the things, their price and the orders', async () => {
    const os = await shop(), bob = await came(os, 'bob'), held = (await all(bob)).held
    expect(JSON.stringify(held)).not.toContain('7319427'); expect(seesCosts(os.box, 'bob')).toBe(false)
    const lamp = held.row!.find((one) => one.id === 'lamp')!; expect(lamp.values).toMatchObject({ name: 'Lamp', price: 5000 }); expect(held.buy!.find((one) => one.id === 'b')!.lines[0]).toMatchObject({ count: 2 }); expect(held.order!.some((one) => one.id === 'o')).toBe(true)
    // An owner is told, and so is their helper.
    expect(await told(await came(os, 'ann'))).toContain('7319427'); os.box.patch('person', 'scout', { boss: 'ann' }); expect(seesCosts(os.box, 'scout')).toBe(true); os.box.patch('person', 'scout', { boss: 'bob' }); expect(seesCosts(os.box, 'scout')).toBe(false)
  })

  it('cannot be written by them either, while the rest of their work goes on', async () => {
    const os = await shop(), bob = await came(os, 'bob'), lamp = () => os.box.one('row', 'lamp')!, seen = (await all(bob)).held.row!.find((one) => one.id === 'lamp')!
    expect((await bob.put(edit('row', seen, { ...seen, values: { ...seen.values, cost: 1 } }))).status).toBe(403); expect(lamp().values.cost).toBe(7319427)
    expect((await bob.put(edit('row', seen, { ...seen, values: { ...seen.values, name: 'Lamp, tall' } }))).status).toBe(200); expect(lamp().values).toMatchObject({ name: 'Lamp, tall', cost: 7319427 })
    expect((await bob.put(edit('house', os.box.one('house', 'house')!, { ...os.box.one('house', 'house')!, costsSeen: true }))).status).toBe(403)
  })

  it('is told once an owner opens it, for everybody or by a role', async () => {
    const os = await shop(), bob = await came(os, 'bob')
    os.box.patch('house', 'house', { costsSeen: true }); await os.box.settled(); expect(await told(bob)).toContain('7319427')
    os.box.patch('house', 'house', { costsSeen: undefined }); const lot = { sees: 'all', add: true, change: true } as const
    os.box.put('role', { id: 'buyer', name: 'Buyer', icon: 'Truck', order: 1, by: 'ann', at: 1, opens: ['buying'], parts: {}, tables: {}, rest: lot }); os.box.patch('person', 'bob', { roles: ['buyer'] }); await os.box.settled(); expect(await told(bob)).toContain('7319427')
  })

  it('and what somebody owed before the book began is only for whoever looks after them, where a role shows its own bills', async () => {
    const os = await shop(), debt = (id: string, by: string) => ({ id, number: id, who: id, cents: 5, currency: 'USD', on: '2026-12-01', due: '2026-12-30', words: '', by, at: 1 }) as Kinds['openingDebt']
    os.box.put('openingDebt', debt('theirs', 'ann')); os.box.put('openingDebt', debt('mine', 'bob'))
    os.box.put('role', { id: 'seller', name: 'Seller', icon: 'User', order: 1, by: 'ann', at: 1, opens: ['till', 'debts'], parts: { bills: { sees: 'own' }, orders: { sees: 'own' } }, tables: {} }); os.box.patch('person', 'bob', { roles: ['seller'] }); await os.box.settled()
    expect(((await all(await came(os, 'bob'))).held.openingDebt ?? []).map((one) => one.id)).toEqual(['mine'])
  })
})
