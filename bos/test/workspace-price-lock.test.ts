// A role whose product lot reads the amounts (`money: 'read'`) changes no price column of a product: not by one edit, not by a bulk of edits, not by a file that brings new
// products, not through the assistant that works for them. Their own work goes on: a sale with a discount and the payment for it. Made-up goods and people.
import { afterEach, describe, expect, it } from 'vitest'
import { mayWrite } from '../workspace/src/server/sight.ts'
import type { Kinds, Order, Payment, Role, Row } from '../workspace/src/base/model.ts'
import { came, edit, open, shutAll } from './workspace-ways-kit.ts'

afterEach(shutAll)
const WORK = { sees: 'all', add: true, change: true } as const, READ = { sees: 'all' } as const
async function shop() {
  const os = await open(), currency = os.box.one('house', 'house')!.currency
  os.box.put('table', { id: 't_goods', name: 'Goods', one: 'Thing', icon: 'Box', order: 2, by: 'ann', at: 1, views: [], stock: { field: 'here', cost: 'cost', moves: [] }, sell: { price: 'price' },
    fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'Here', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency }, { id: 'deal', name: 'Dealer price', type: 'money', currency }, { id: 'cost', name: 'Cost', type: 'money', currency }] } as unknown as Kinds['table'])
  os.box.put('row', { id: 'lamp', table: 't_goods', order: 1, values: { name: 'Lamp', here: 4, cost: 731, price: 5000, deal: 4500 }, by: 'ann', at: 1, made: 1 } as Row)
  // The lot of a seller, a product teammate and the warehouse: the work of a product, the cost hidden and the amounts to look at.
  const seller: Role = { id: 'seller', name: 'Seller', icon: 'Handshake', order: 1, by: 'ann', at: 1, cuts: true, opens: ['till', 'orders'], parts: { orders: WORK, customers: WORK, owed: WORK, bills: READ }, tables: { t_goods: { ...WORK, money: 'read', columns: { cost: 'hidden' } } }, rest: { ...READ, money: 'hidden' } } as Role
  os.box.put('role', seller); os.box.patch('person', 'bob', { roles: ['seller'] }); os.box.patch('person', 'scout', { boss: 'bob' }); await os.box.settled()
  return { os, currency }
}
const lamp = (os: Awaited<ReturnType<typeof shop>>['os']) => os.box.one('row', 'lamp')!
/** The row as they are told it: without the cost. */
const told = async (by: Awaited<ReturnType<typeof came>>) => ((await (await by.ask('GET', '/api/all')).json()) as { held: { row: Row[] } }).held.row.find((one) => one.id === 'lamp')!

describe('the price lock of a role that reads amounts', () => {
  it('refuses every price column, one edit or a bulk, and allows a name', async () => {
    const { os } = await shop(), bob = await came(os, 'bob'), seen = await told(bob)
    const set = (values: Row['values']) => edit('row', seen, { ...seen, values: { ...seen.values, ...values } })
    for (const [id, value] of [['price', 1], ['deal', 1]] as const) {
      expect((await bob.put(set({ [id]: value }))).status, id).toBe(403); expect(lamp(os).values[id]).toBe(seen.values[id])
    }
    // Two changes in one go: the name is fine, the price is not, and the whole of it stays out.
    expect((await bob.put(set({ name: 'Lamp, tall' }), set({ price: 1 }))).status).toBe(403); expect(lamp(os).values).toMatchObject({ name: 'Lamp', price: 5000 })
    expect((await bob.put(set({ name: 'Lamp, tall' }))).status).toBe(200); expect(lamp(os).values).toMatchObject({ name: 'Lamp, tall', price: 5000, cost: 731 })
  })

  it('refuses a file of new products that brings a price, and takes one that does not', async () => {
    const { os } = await shop(), bob = await came(os, 'bob')
    const made = (id: string, values: Row['values']) => edit('row', null, { id, table: 't_goods', order: 9, values, by: 'bob', at: 2, made: 2 } as Row)
    expect((await bob.put(made('new-a', { name: 'Vase', price: 1 }))).status).toBe(403); expect(os.box.one('row', 'new-a')).toBeUndefined()
    expect((await bob.put(made('new-b', { name: 'Vase' }))).status).toBe(200)
  })

  it('holds the assistant that works for them, and not the one that works for an owner', async () => {
    const { os } = await shop(), seen = lamp(os), change = { of: 'row' as const, was: seen, now: { ...seen, values: { ...seen.values, price: 1 } } }
    expect(mayWrite(os.box, 'scout', change)).not.toBe(true)
    os.box.patch('person', 'scout', { boss: 'ann' }); await os.box.settled(); expect(mayWrite(os.box, 'scout', change)).toBe(true)
  })

  it('still sells with a discount and takes the payment', async () => {
    const { os, currency } = await shop(), bob = await came(os, 'bob')
    const sale = { id: 'o', number: 'O1', who: 'Walk-in', currency, state: 'confirmed', by: 'bob', at: 2, steps: [{ id: 's', to: 'confirmed', by: 'bob', at: 2 }], lines: [{ id: 'ol', stock: 'lamp', words: 'Lamp', count: 1, price: 450000, tax: '0' }] } as unknown as Order
    const one = await bob.put(edit('order', null, sale)); expect(one, JSON.stringify(one)).toMatchObject({ status: 200 })
    const pay = { id: 'p', order: 'o', dir: 'in', way: 'cash', for: 'rest', amount: 450000, currency, by: 'bob', at: 3 } as unknown as Payment
    expect((await bob.put(edit('payment', null, pay))).status).toBe(200); expect(os.box.one('payment', 'p')).toBeTruthy(); expect(lamp(os).values.price).toBe(5000)
  })
})
