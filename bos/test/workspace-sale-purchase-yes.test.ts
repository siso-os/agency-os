// A purchase the shop wrote because a sale needs the goods is confirmed by whoever buys: the owner, the deputy, product and wholesale. The warehouse takes in what
// suppliers bring for the shelf, and leaves those alone; marketing and retail have no part in them. Of several roles the widest counts.
import { afterEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import type { Buy, Order, Role, Row, Table } from '../workspace/src/base/model.ts'
import { mayBuy, mayOn } from '../workspace/src/buying/may.ts'
import { nightsFor } from '../workspace/src/buying/night.ts'
import { mayGive } from '../workspace/src/roles/rights.ts'
import { came, edit, open, shutAll } from './workspace-ways-kit.ts'

afterEach(() => shutAll())
const READ = { sees: 'all' } as const, WORK = { ...READ, add: true, change: true } as const, costless = { ...WORK, columns: { cost: 'hidden' } } as const, sells = { orders: WORK, customers: WORK } as const
const ROLES: Record<string, Partial<Role>> = {
  deputy: { deputy: true, parts: { ...sells, bills: WORK }, tables: { pots: WORK } }, wholesale: { parts: sells, tables: { pots: costless } }, product: { parts: {}, tables: { pots: costless } },
  retail: { parts: sells, tables: { pots: costless, makers: { sees: 'none' } }, hideSuppliers: true, noSaleBuys: true }, accountant: { parts: { orders: WORK, bills: WORK }, tables: { pots: READ } },
  marketing: { parts: { customers: READ }, tables: { pots: { ...costless, money: 'read' }, makers: { sees: 'none' } }, hideSuppliers: true, noSaleBuys: true }, warehouse: { parts: { orders: { ...READ, change: true } }, tables: { pots: costless }, noSaleBuys: true },
}
const ORDER = { id: 'o1', number: 'O-1', who: 'Ann', state: 'confirmed', currency: 'EUR', lines: [{ id: 'l1', words: 'Pot', count: 2, price: 1000, tax: '' }], steps: [{ id: 's0', to: 'confirmed', by: 'ann', at: 1 }], by: 'ann', at: 1 } as unknown as Order
const PLAIN = { id: 'plain', number: 'P-1', who: 'Maker', state: 'draft', day: '2027-01-01', currency: 'EUR', lines: [{ id: 'b1', stock: 'pot', words: 'Pot', count: 2 }], steps: [], by: 'ann', at: 1 } as Buy
const SALE = { ...PLAIN, id: 'sale', number: 'P-2', order: 'o1', sells: { by: 'only', of: 1, itself: true } } as unknown as Buy
const shop = async (roles: string) => {
  const os = await open()
  os.box.patch('house', 'house', { currency: 'EUR' })
  os.box.put('table', { id: 'pots', name: 'Pots', icon: 'Box', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'cost', name: 'Cost', type: 'money' }], views: [], stock: { cost: 'cost' }, by: 'ann', at: 1 } as unknown as Table)
  os.box.put('table', { id: 'makers', name: 'Makers', icon: 'Box', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }], views: [], by: 'ann', at: 1 } as unknown as Table)
  os.box.put('row', { id: 'pot', table: 'pots', cells: { name: 'Pot' }, by: 'ann', at: 1 } as unknown as Row)
  for (const [id, one] of Object.entries(ROLES)) os.box.put('role', { id, name: id, icon: 'User', order: 9, by: 'ann', at: 1, opens: ['home', 'buying', 'orders'], rest: { ...READ, money: 'hidden' }, ...one } as Role)
  os.box.put('order', ORDER); os.box.put('buy', PLAIN); os.box.put('buy', SALE)
  const who = roles === 'owner' ? 'olga' : 'bob'
  if (who === 'bob') os.box.patch('person', 'bob', { roles: roles.split(' ') })
  await os.box.settled()
  return { os, who, them: await came(os, who) }
}
const DEEDS: Record<string, (buy: Buy, who: string) => Buy | null> = {
  order: (buy, who) => ({ ...buy, placed: { at: Date.now(), by: who } }), unlink: ({ order: _order, sells: _sells, ...buy }) => buy as Buy,
  off: (buy, who) => ({ ...buy, state: 'off', steps: [{ id: 'x', to: 'off', by: who, at: Date.now() }] as never }), count: (buy) => ({ ...buy, lines: [{ ...buy.lines[0]!, count: 9 }] }), bin: () => null,
}
const tries = async (roles: string, buy: Buy, deed: string) => { const { them, who } = await shop(roles); return (await them.put(edit('buy', buy, DEEDS[deed]!(buy, who)))).status }
const NO = [403, 404]

describe('a purchase written for a sale', () => {
  it.each(['owner', 'deputy', 'product', 'wholesale', 'warehouse product', 'marketing wholesale'])('is confirmed by %s', async (roles) => { expect(await tries(roles, SALE, 'order')).toBe(200) })
  it.each(['warehouse', 'marketing', 'retail', 'accountant', 'warehouse marketing', 'warehouse accountant'])('is not for %s to confirm', async (roles) => { expect(NO).toContain(await tries(roles, SALE, 'order')) })
  it.each(['unlink', 'off', 'count', 'bin'])('is left alone by the warehouse: %s', async (deed) => { expect(NO).toContain(await tries('warehouse', SALE, deed)) })
  it('is not written by the warehouse either', async () => { const { them } = await shop('warehouse'); expect(NO).toContain((await them.put(edit('buy', null, { ...SALE, id: 'new', number: 'P-3', by: 'bob' }))).status) })
})
describe('ordinary goods', () => {
  it.each(['order', 'off', 'count'])('stay with the warehouse: %s', async (deed) => { expect(await tries('warehouse', PLAIN, deed)).toBe(200) })
  it('are still written by the warehouse', async () => { const { them } = await shop('warehouse'); expect((await them.put(edit('buy', null, { ...PLAIN, id: 'new', number: 'P-3', by: 'bob' }))).status).toBe(200) })
})
describe('a role that buys for sales', () => {
  it.each([['warehouse', 'product', false], ['warehouse', 'warehouse', true], ['product', 'product', true], ['wholesale', 'warehouse', true]] as const)('%s hands out %s: %s', async (mine, given, may) => {
    const { os } = await shop(mine); os.box.patch('role', mine, { gives: true }); os.box.patch('person', 'cy', { boss: 'bob', roles: [] }); await os.box.settled()
    if (given === mine) os.box.put('role', { ...os.box.one('role', mine)!, id: 'copy', name: 'copy', gives: undefined } as Role)
    expect(mayGive(os.box, os.box.one('person', 'bob')!, os.box.one('person', 'cy')!, [given === mine ? 'copy' : given])).toBe(may)
  })
})
describe('the page', () => {
  const as = async (roles: string) => { const { os, who } = await shop(roles); return { me: who, all: os.box.all.bind(os.box), one: os.box.one.bind(os.box) } as unknown as Box }
  it.each([['owner', true], ['product', true], ['wholesale', true], ['warehouse', false], ['marketing', false], ['retail', false]] as const)('asks %s for the yes: %s', async (roles, asked) => {
    const box = await as(roles); expect(nightsFor(box).map((one) => one.id)).toEqual(asked ? ['sale'] : []); expect(mayOn(mayBuy(box), SALE).write).toBe(asked)
  })
  it('offers the warehouse its ordinary goods', async () => { expect(mayOn(mayBuy(await as('warehouse')), PLAIN).write).toBe(true) })
})
