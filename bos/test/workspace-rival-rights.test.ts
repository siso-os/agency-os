// Who does what with the prices of other shops, once the house has closed them. One rule for what the server tells, what it takes in, the page and the assistant:
// to see (`see`), to say a match is right or wrong and to keep a shop's link (`edit`), to take a shop away and to change how they are read (`keep`, and a deputy's role).
// A house that has not closed them shows them to everybody who works here, as before. Made-up goods, shops and people.
import { afterEach, describe, expect, it } from 'vitest'
import { mayRival, rivalLevel } from '../workspace/src/roles/rival.ts'
import { canAskSearch, canManageSearch, canSeeSearch } from '../workspace/src/prices/search-board.ts'
import { seesRivals } from '../workspace/src/goods-stalls/api.ts'
import type { Kinds, Rival, Role, Row } from '../workspace/src/base/model.ts'
import { came, edit, open, shutAll } from './workspace-ways-kit.ts'

afterEach(shutAll)
const READ = { sees: 'all' } as const, WORK = { sees: 'all', add: true, change: true } as const
const role = (id: string, more: Partial<Role> = {}): Role => ({ id, name: id, icon: 'User', order: 1, by: 'ann', at: 1, opens: ['goods', 'till'], parts: {}, tables: { t_goods: WORK }, rest: READ, ...more }) as Role
const ROLES = { seeing: role('seeing', { rivals: 'see' }), editing: role('editing', { rivals: 'edit' }), deputy: role('deputy', { deputy: true }), none: role('none') }

async function shop(closed = true) {
  const os = await open(), currency = os.box.one('house', 'house')!.currency
  os.box.put('table', { id: 't_goods', name: 'Goods', one: 'Thing', icon: 'Box', order: 2, by: 'ann', at: 1, views: [], stock: { field: 'here', moves: [] }, sell: { price: 'price' },
    fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'Here', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency }] } as unknown as Kinds['table'])
  os.box.put('row', { id: 'lamp', table: 't_goods', order: 1, values: { name: 'Lamp', price: 5000 }, by: 'ann', at: 1, made: 1 } as Row)
  os.box.put('rival', { id: 'rv', row: 'lamp', shop: 'Other Lamps', url: 'https://other.example/lamp', seen: [{ cents: 450000, currency, at: 1, by: 'ann' }], by: 'ann', at: 1 } as Rival)
  for (const one of Object.values(ROLES)) os.box.put('role', one)
  // Somebody who has no say in it, and four who do, each in their own degree.
  os.box.patch('person', 'bob', { roles: ['none'] }); os.box.patch('person', 'cy', { roles: ['seeing'] })
  if (closed) os.box.patch('house', 'house', { rivalsClosed: true })
  await os.box.settled()
  return os
}
const told = async (os: Awaited<ReturnType<typeof shop>>, who: string) => ((await (await (await came(os, who)).ask('GET', '/api/all')).json()) as { held: { rival?: Rival[] } }).held.rival ?? []
const give = async (os: Awaited<ReturnType<typeof shop>>, who: string, id: string) => { os.box.patch('person', who, { roles: [id] }); await os.box.settled() }

describe('the prices of other shops, in the house that closed them', () => {
  it('tells them only to the roles that see them, and to no other', async () => {
    const os = await shop()
    expect((await told(os, 'bob')).map((one) => one.id)).toEqual([])
    for (const id of ['seeing', 'editing', 'deputy']) { await give(os, 'bob', id); expect((await told(os, 'bob')).map((one) => one.id), id).toEqual(['rv']) }
    expect((await told(os, 'ann')).map((one) => one.id)).toEqual(['rv'])
  })

  it('takes a said match and a link from those who edit, and a shop taken away only from those who keep them', async () => {
    const os = await shop(), currency = os.box.one('house', 'house')!.currency
    const say = (same: boolean) => { const was = os.box.one('rival', 'rv')!; return edit('rival', was, { ...was, said: { same, by: 'bob', at: 5 } }) }
    const link = (id: string) => edit('rival', null, { id, row: 'lamp', shop: 'Lamps Too', url: 'https://too.example/lamp', seen: [{ cents: 400000, currency, at: 2, by: 'bob', newLink: true }], by: 'bob', at: 2 } as Rival)
    await give(os, 'bob', 'seeing'); const looking = await came(os, 'bob')
    expect((await looking.put(say(true))).status).toBe(403); expect((await looking.put(link('rv2'))).status).toBe(403); expect(os.box.one('rival', 'rv2')).toBeUndefined()
    await give(os, 'bob', 'editing'); const editing = await came(os, 'bob')
    expect((await editing.put(say(true))).status).toBe(200); expect(os.box.one('rival', 'rv')!.said?.same).toBe(true)
    expect((await editing.put(link('rv2'))).status).toBe(200); expect(os.box.one('rival', 'rv2')).toBeTruthy()
    expect((await editing.put(edit('rival', os.box.one('rival', 'rv2')!, null))).status).toBe(403); expect(os.box.one('rival', 'rv2')).toBeTruthy()
    await give(os, 'bob', 'deputy'); const keeping = await came(os, 'bob')
    expect((await keeping.put(edit('rival', os.box.one('rival', 'rv2')!, null))).status).toBe(200); expect(os.box.one('rival', 'rv2')).toBeUndefined()
  })

  it('leaves how they are read to those who keep them', async () => {
    const os = await shop(), house = () => os.box.one('house', 'house')!
    // As a colleague is told the house: the page changes that, and nothing kept for the owners.
    const set = async (who: string, on: boolean) => { const by = await came(os, who), seen = ((await (await by.ask('GET', '/api/all')).json()) as { held: { house: Kinds['house'][] } }).held.house[0]!; return by.put(edit('house', seen, { ...seen, rivalSearch: { on } })) }
    await give(os, 'bob', 'editing'); expect((await set('bob', true)).status).toBe(403); expect(house().rivalSearch?.on).not.toBe(true)
    await give(os, 'bob', 'deputy'); const sent = await set('bob', true); expect(sent, JSON.stringify(sent)).toMatchObject({ status: 200 }); expect(house().rivalSearch?.on).toBe(true)
  })

  it('is the same to the page and the assistant: what they count and the board they open follow the degree, and an assistant has that of whoever it works for', async () => {
    const os = await shop(), person = (id: string) => os.box.one('person', id)!
    const degrees = { none: ['bob', 'none', 'none'], see: ['bob', 'seeing', 'see'], edit: ['bob', 'editing', 'edit'], keep: ['bob', 'deputy', 'keep'] } as const
    for (const [, [who, id, level]] of Object.entries(degrees)) {
      await give(os, who, id); const me = person(who)
      expect(rivalLevel(os.box, me), id).toBe(level)
      expect(canSeeSearch(os.box, me), id).toBe(level !== 'none'); if (level === 'none' || level === 'see') expect(canAskSearch(os.box, me), id).toBe(false)
      if (level !== 'keep') expect(canManageSearch(os.box, me), id).toBe(false)
    }
    await give(os, 'bob', 'editing'); os.box.patch('person', 'scout', { boss: 'bob' }); await os.box.settled(); expect(rivalLevel(os.box, person('scout'))).toBe('edit')
    await give(os, 'bob', 'none'); expect(rivalLevel(os.box, person('scout'))).toBe('none'); expect(mayRival(os.box, person('scout'), 'see')).toBe(false)
    os.box.patch('person', 'scout', { boss: 'ann' }); await os.box.settled(); expect(rivalLevel(os.box, person('scout'))).toBe('keep')
    // The count of the page and of the assistant (`seesRivals`) is not given to somebody who may not look.
    const asked = (who: string) => { const box = os.box as typeof os.box & { me: string }; const was = box.me; box.me = who; try { return seesRivals(box) } finally { box.me = was } }
    await give(os, 'bob', 'none'); expect(asked('bob')).toBe(false); await give(os, 'bob', 'seeing'); expect(asked('bob')).toBe(true)
  })
})

describe('the prices of other shops, in a house that has not closed them', () => {
  it('shows them to everybody who works here and takes what they do, as before', async () => {
    const os = await shop(false)
    expect((await told(os, 'bob')).map((one) => one.id)).toEqual(['rv'])
    const was = os.box.one('rival', 'rv')!, bob = await came(os, 'bob')
    expect((await bob.put(edit('rival', was, { ...was, said: { same: true, by: 'bob', at: 5 } }))).status).toBe(200)
    expect(rivalLevel(os.box, os.box.one('person', 'bob'))).toBe('keep')
  })
})

describe('how they are read', () => {
  it('is no more open to a colleague in a house that has not closed them', async () => {
    const os = await shop(false), by = await came(os, 'bob'), seen = ((await (await by.ask('GET', '/api/all')).json()) as { held: { house: Kinds['house'][] } }).held.house[0]!
    expect((await by.put(edit('house', seen, { ...seen, rivalSearch: { on: true } }))).status).toBe(403)
  })
})
