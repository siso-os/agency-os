// What a role may do with an order that is there, and with a bank account once its number and opening sum are in. The warehouse hands over and changes nothing else;
// the books change an order and never call one off. Of several roles the widest counts, as everywhere.
import { afterEach, describe, expect, it } from 'vitest'
import type { Account, Entry, Order, Role } from '../workspace/src/base/model.ts'
import { came, edit, open, shutAll, type Browser } from './workspace-ways-kit.ts'

afterEach(() => shutAll())
const READ = { sees: 'all' } as const, WORK = { ...READ, add: true, change: true } as const, sells = { orders: WORK, customers: WORK } as const
const ROLES: Record<string, Partial<Role>> = {
  deputy: { deputy: true, parts: { ...sells, bills: WORK } }, wholesale: { parts: sells }, retail: { parts: sells }, product: { parts: {} }, marketing: { parts: { customers: READ } },
  accountant: { onOrders: 'keeps', keepsAccounts: true, parts: { orders: WORK, bills: WORK } }, warehouse: { onOrders: 'hands', parts: { orders: { ...READ, change: true } } },
}
const ORDER: Order = { id: 'o1', number: 'O-1', who: 'Ann', state: 'confirmed', currency: 'EUR', lines: [{ id: 'l1', words: 'Pot', count: 2, price: 1000, tax: '' }], steps: [{ id: 's0', to: 'confirmed', by: 'ann', at: 1 }], by: 'ann', at: 1 } as unknown as Order
const ACCOUNT: Account = { id: 'acc', name: 'Main', number: '001', bankBin: '970001', currency: 'EUR', opens: { on: '2027-01-01', cents: 500 }, by: 'ann', at: 1 } as Account
const shop = async (roles: string) => {
  const os = await open()
  os.box.patch('house', 'house', { currency: 'EUR' })
  for (const [id, one] of Object.entries(ROLES)) os.box.put('role', { id, name: id, icon: 'User', order: 9, by: 'ann', at: 1, opens: ['home', 'orders', 'bank'], parts: {}, tables: {}, rest: WORK, ...one } as Role)
  os.box.put('order', ORDER); os.box.put('account', ACCOUNT); os.box.put('account', { ...ACCOUNT, id: 'bare', number: undefined, bankBin: undefined, opens: undefined } as Account)
  os.box.patch('person', 'bob', { roles: roles ? roles.split(' ') : [] }); await os.box.settled()
  return { os, bob: await came(os, 'bob') }
}
const to = (state: Order['state'], more: Partial<Order> = {}): Order => ({ ...ORDER, state, steps: [...ORDER.steps, { id: 's1', to: state, by: 'bob', at: Date.now() }], ...more })
const puts = async (by: Browser, now: Order, was = ORDER) => (await by.put(edit('order', was, now))).status
/** They may not, or are not even shown that it is there. */ const NO = [403, 404]
const fewer = { lines: [{ ...ORDER.lines[0]!, count: 1 }] }

describe('an order', () => {
  it.each(['deputy', 'wholesale', 'retail', '', 'warehouse wholesale', 'accountant retail'])('is called off by %s', async (roles) => { const { bob } = await shop(roles); expect(await puts(bob, to('cancelled', { steps: [...ORDER.steps, { id: 's1', to: 'cancelled', by: 'bob', at: Date.now(), why: 'No longer wanted' }] }))).toBe(200) })
  it.each(['accountant', 'warehouse', 'warehouse accountant', 'product', 'marketing'])('is not called off by %s', async (roles) => { const { os, bob } = await shop(roles); expect(NO).toContain(await puts(bob, to('cancelled'))); expect(os.box.one('order', 'o1')!.state).toBe('confirmed') })
  it.each(['warehouse', 'accountant', 'deputy', 'wholesale', 'retail'])('is made ready and handed over by %s', async (roles) => {
    const { os, bob } = await shop(roles), ready = to('ready'); expect(await puts(bob, ready)).toBe(200)
    expect(await puts(bob, { ...ready, state: 'over', steps: [...ready.steps, { id: 's2', to: 'over', by: 'bob', at: Date.now() }] }, ready)).toBe(200)
    expect(os.box.one('order', 'o1')!.state).toBe('over')
  })
  it.each<[string, Order]>([['what is in it', { ...ORDER, ...fewer }], ['what it costs', { ...ORDER, lines: [{ ...ORDER.lines[0]!, price: 1 }] }], ['whom it is for', { ...ORDER, who: 'Bo' }], ['its words', { ...ORDER, note: 'Gate B' } as Order], ['its lines on the way out', to('ready', fewer)], ['whose sale it is', { ...ORDER, seller: 'bob' } as Order], ['its place, back to a draft', to('draft')]])('is not changed by the warehouse in %s', async (_, now) => {
    const { bob } = await shop('warehouse'); expect(await puts(bob, now)).toBe(403)
  })
  it('is changed by the books and the sellers', async () => { for (const roles of ['accountant', 'wholesale', 'retail', 'warehouse wholesale']) { const { bob } = await shop(roles); expect(await puts(bob, { ...ORDER, who: 'Bo' })).toBe(200) } })
})

describe('a bank account', () => {
  const change = async (roles: string, part: Partial<Account>, id = 'acc') => { const { os, bob } = await shop(roles), was = os.box.one('account', id)!; return (await bob.put(edit('account', was, { ...was, ...part }))).status }
  it.each<[string, Partial<Account>]>([['number', { number: '999' }], ['bank', { bankBin: '970999' }], ['opening sum', { opens: { on: '2027-01-01', cents: 9 } }], ['number, taken out', { number: undefined }]])('keeps its %s from accounting', async (_, part) => {
    expect(await change('accountant', part)).toBe(403); expect(await change('accountant wholesale', part)).toBe(403)
  })
  it('keeps them from nobody else who has the bills', async () => { for (const roles of ['deputy', 'accountant deputy']) expect(await change(roles, { number: '999' })).toBe(200) })
  it.each(['wholesale', 'retail', 'product', 'marketing', 'warehouse'])('is not for %s at all', async (roles) => { expect(NO).toContain(await change(roles, { number: '999' })) })
  it('takes its first number and sum, a new name, a new account and its lines from accounting, as before', async () => {
    expect(await change('accountant', { number: '002', opens: { on: '2027-01-01', cents: 7 } }, 'bare')).toBe(200); expect(await change('accountant', { name: 'Shop' })).toBe(200)
    const { bob } = await shop('accountant'); expect((await bob.put(edit('account', null, { ...ACCOUNT, id: 'new', by: 'bob' }))).status).toBe(200)
    expect((await bob.put(edit('entry', null, { id: 'e1', account: 'acc', statement: 'hand', n: 1, on: '2027-01-02', cents: 100, words: 'Came in', by: 'bob', at: Date.now() } as Entry))).status).toBe(200)
  })
})
