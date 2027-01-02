// A role made after the switch starts without what things cost, whatever way it was made: in what the server answers, in what the page is told and in what the
// assistant reads. A deputy's role, a role that opens the cost column itself, an owner's word for one person and for everybody still show it. Made-up goods and people.
import { afterEach, describe, expect, it } from 'vitest'
import { seesCosts } from '../workspace/src/profit/earned.ts'
import { limitsOf, seesCell } from '../workspace/src/roles/api.ts'
import type { Kinds, Role, Row } from '../workspace/src/base/model.ts'
import { came, edit, open, shutAll, type Browser } from './workspace-ways-kit.ts'

afterEach(shutAll)
type All = { held: { [K in keyof Kinds]?: Kinds[K][] } }
const READ = { sees: 'all' } as const, FULL = { sees: 'all', add: true, change: true, drop: true } as const
async function shop() {
  const os = await open(), currency = os.box.one('house', 'house')!.currency
  os.box.put('table', { id: 't_goods', name: 'Goods', one: 'Thing', icon: 'Box', order: 2, by: 'ann', at: 1, views: [], stock: { field: 'here', cost: 'cost', moves: [] }, sell: { price: 'price' },
    fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'Here', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency }, { id: 'cost', name: 'Cost', type: 'money', currency }, { id: 'left', name: 'Earned', type: 'sum', sum: '{Price} - {Cost}', currency }] } as unknown as Kinds['table'])
  os.box.put('row', { id: 'lamp', table: 't_goods', order: 1, values: { name: 'Lamp', cost: 731, price: 5000 }, by: 'ann', at: 1, made: 1 } as Row)
  await os.box.settled()
  return os
}
const role = (id: string, more: Partial<Role>): Role => ({ id, name: id, icon: 'User', order: 1, by: 'ann', at: 1, opens: ['goods'], parts: {}, tables: {}, ...more }) as Role
const all = async (by: Browser) => (await (await by.ask('GET', '/api/all')).json()) as All
const told = async (by: Browser) => JSON.stringify((await all(by)).held)
/** The made-up accountant of the old shop: all the books, the goods to look at. */
const accountant = role('accountant', { tables: { t_goods: READ }, rest: FULL })

async function give(os: Awaited<ReturnType<typeof shop>>, roles: Role[], who = 'bob') {
  for (const one of roles) os.box.put('role', one)
  os.box.patch('person', who, { roles: roles.map((one) => one.id) }); await os.box.settled()
}

describe('a role made after the switch', () => {
  it('shows the cost as before while the house has not closed it', async () => {
    const os = await shop(); await give(os, [accountant])
    expect(await told(await came(os, 'bob'))).toContain('731')
  })

  it('does not show it once the house has closed it: not to the page, not to the server, not to the assistant, and not the margin', async () => {
    const os = await shop(); await give(os, [accountant]); os.box.patch('house', 'house', { costClosed: true }); await os.box.settled()
    const bob = await came(os, 'bob'), held = (await all(bob)).held, lamp = held.row!.find((one) => one.id === 'lamp')!
    expect(JSON.stringify(held)).not.toContain('731'); expect(lamp.values).toMatchObject({ name: 'Lamp', price: 5000 }); expect(lamp.values).not.toHaveProperty('cost')
    // The page asks the same rule as the server.
    const limits = limitsOf(os.box, os.box.one('person', 'bob')); expect(seesCell(os.box, limits, 't_goods', 'cost')).toBe(false); expect(seesCell(os.box, limits, 't_goods', 'left')).toBe(false); expect(seesCell(os.box, limits, 't_goods', 'price')).toBe(true)
    // The assistant reads what they may read.
    expect(seesCosts(os.box, 'bob')).toBe(false)
    expect((await bob.put(edit('row', lamp, { ...lamp, values: { ...lamp.values, cost: 1 } }))).status).toBe(403); expect(os.box.one('row', 'lamp')!.values.cost).toBe(731)
  })

  it('is shown to a deputy, to a role that opens the column by hand, to one person an owner opens it for, and to everybody once an owner says so', async () => {
    const os = await shop(); os.box.patch('house', 'house', { costClosed: true }); await os.box.settled()
    await give(os, [role('deputy', { deputy: true, rest: FULL })]); expect(await told(await came(os, 'bob'))).toContain('731')
    await give(os, [role('buyer', { tables: { t_goods: { ...READ, columns: { cost: 'free' } } }, rest: FULL })]); expect(await told(await came(os, 'bob'))).toContain('731')
    await give(os, [accountant]); expect(await told(await came(os, 'bob'))).not.toContain('731')
    os.box.patch('person', 'bob', { exception: { read: ['t_goods.cost'] } }); await os.box.settled(); expect(await told(await came(os, 'bob'))).toContain('731')
    os.box.patch('person', 'bob', { exception: undefined }); await os.box.settled(); expect(await told(await came(os, 'bob'))).not.toContain('731')
    os.box.patch('house', 'house', { costsSeen: true }); await os.box.settled(); expect(await told(await came(os, 'bob'))).toContain('731')
  })

  it('is closed at once for a role that was open a moment ago, and opened again when the house is opened', async () => {
    const os = await shop(); await give(os, [accountant]); const bob = await came(os, 'bob')
    expect(await told(bob)).toContain('731')
    os.box.patch('house', 'house', { costClosed: true }); await os.box.settled(); expect(await told(bob)).not.toContain('731')
    os.box.patch('house', 'house', { costClosed: undefined }); await os.box.settled(); expect(await told(bob)).toContain('731')
  })
})
