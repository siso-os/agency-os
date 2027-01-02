// A colleague's phone number and e-mail, where the owner keeps them to themselves: in all that the server sends, now and after an edit, and whatever somebody's role is.
import { afterEach, describe, expect, it } from 'vitest'
import type { Held, Person, Role } from '../workspace/src/base/model.ts'
import { came, edit, open, shutAll, type Browser } from './workspace-ways-kit.ts'

afterEach(() => shutAll())
const PHONE = '0900 731 731', MAIL = 'eve.trial@shop.example', WORK = { sees: 'all', add: true, change: true, drop: true } as const
const ROLES: Record<string, Partial<Role>> = { deputy: { deputy: true, parts: { orders: WORK, customers: WORK, bills: WORK, hours: WORK } }, wholesale: { parts: { orders: WORK, customers: WORK } }, retail: { parts: { orders: WORK } }, product: {}, marketing: { parts: { marketing: WORK } }, accountant: { parts: { bills: WORK, wages: WORK } }, warehouse: {} }
const all = async (by: Browser) => JSON.stringify((await (await by.ask('GET', '/api/all')).json() as { held: Held }).held)
const shop = async (contactsFor?: 'owner' | 'all') => {
  const os = await open()
  for (const [id, one] of Object.entries(ROLES)) os.box.put('role', { id, name: id, icon: 'User', order: 9, by: 'ann', at: 1, opens: ['home', 'people'], parts: {}, tables: {}, rest: WORK, ...one } as Role)
  os.box.put('person', { ...os.box.one('person', 'bob')!, id: 'eve', name: 'Eve', email: MAIL, phone: PHONE } as Person)
  if (contactsFor) os.box.patch('house', 'house', { contactsFor })
  await os.box.settled(); return os
}

describe('the phone number and e-mail of a colleague', () => {
  it.each([...Object.keys(ROLES), 'deputy wholesale', ''])('are not told to anybody but the owner: %s', async (roles) => {
    const os = await shop('owner'); os.box.patch('person', 'bob', { roles: roles ? roles.split(' ') : [], phone: '0900 222 222' }); await os.box.settled()
    const bob = await came(os, 'bob'), said = await all(bob)
    expect(said).toContain('"Eve"'); expect(said).not.toContain(PHONE); expect(said).not.toContain(MAIL)
    expect(said).toContain('0900 222 222')
    os.box.patch('person', 'eve', { phone: `${PHONE} 9`, about: 'Came back' }); await os.box.settled()
    const news = await (await bob.ask('GET', '/api/newest?first=1')).text(), again = await all(bob)
    expect(again).toContain('Came back'); expect(news + again).not.toContain(PHONE)
  })
  it('are told to the owner, and to everybody where nobody said otherwise', async () => {
    const os = await shop('owner'); expect(await all(await came(os, 'ann'))).toContain(PHONE)
    for (const one of [undefined, 'all'] as const) { const other = await shop(one), said = await all(await came(other, 'bob')); expect(said).toContain(PHONE); expect(said).toContain(MAIL) }
  })
  it('are for the owner to open, and for nobody else', async () => {
    const os = await shop('owner'), bob = await came(os, 'bob'), house = os.box.one('house', 'house')!
    expect((await bob.put(edit('house', house, { ...house, contactsFor: 'all' }))).status).toBe(403)
  })
})
