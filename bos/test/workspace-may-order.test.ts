// Nobody is offered an order their job may not make: one rule, asked by every button that begins one.
import { expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Person, Role } from '../workspace/src/base/model.ts'
import { startsHere } from '../workspace/src/find-open.ts'
import { modulesFor } from '../workspace/src/all.tsx'
import { mayOrder } from '../workspace/src/order-rules/door.ts'
import { mayWith } from '../workspace/src/customers/use.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

const start = await shop(), role = (id: string, orders: Role['parts']['orders']): Role => ({ id, name: id, icon: 'Users', order: 1, by: 'nora', at: 1, opens: ['orders'], tables: {}, parts: { orders } })
const person = (id: string, more: Partial<Person>): Person => ({ id, name: id, access: 'member', ...more }) as Person
const box = new Box(memorySource(), { ...start, role: [role('sells', { sees: 'all', add: true, change: true }), role('packs', { sees: 'all', change: true })], person: [...start.person!, person('boss', { access: 'owner' }), person('seller', { roles: ['sells'] }), person('packer', { roles: ['packs'] }), person('both', { roles: ['sells', 'packs'] }), person('guest', { access: 'guest' })] })

it('is for an owner and whoever has a job that adds to the orders', () => {
  expect(['boss', 'seller', 'both', 'packer', 'guest', 'nobody'].map((id) => mayOrder(box, id))).toEqual([true, true, true, false, false, false])
})
it('keeps New order out of the search of whoever may not make one', () => {
  const orders = modulesFor('en').filter((one) => one.id === 'orders'), as = (id: string) => { box.me = id; return startsHere(box, orders, []).map((one) => one.id) }
  expect(as('seller')).toEqual(['start order']); expect(as('packer')).toEqual([])
})
it('keeps making an order, taking money in and writing down what was said apart on the customer pages', () => {
  const owed = { ...role('collects', undefined), parts: { owed: { sees: 'all' as const, add: true } } }, reads = { ...role('reads', undefined), parts: { owed: { sees: 'all' as const } } }
  for (const one of [owed, reads]) { box.put('role', one); box.put('person', person(one.id, { roles: [one.id] })) }
  const may = (id: string) => { box.me = id; const { sell, take, speak } = mayWith(box, undefined); return { sell, take, speak } }
  expect(may('boss')).toEqual({ sell: true, take: true, speak: true })
  expect(may('seller')).toEqual({ sell: true, take: true, speak: true })
  expect(may('collects')).toEqual({ sell: false, take: true, speak: true })
  expect(may('reads')).toEqual({ sell: false, take: false, speak: true })
  expect(may('packer')).toEqual({ sell: false, take: false, speak: true })
  expect(may('guest')).toEqual({ sell: false, take: false, speak: false })
})
