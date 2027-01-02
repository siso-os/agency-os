// @vitest-environment jsdom
// Who changed stock by hand stands with the change on the page of the product, for every role that opens it. A sale or a delivery is told by its paper.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { KINDS, type Kind, type Order, type Person, type Role, type Row, type Table, type Trip } from '../workspace/src/base/model.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'
import { Life } from '../workspace/src/store/life.tsx'
import { useStock } from '../workspace/src/store/use.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-03-03T10:00:00') }) })
afterAll(() => { vi.useRealTimers() })
const READ = { sees: 'all' } as const, WORK = { ...READ, add: true, change: true } as const, goods = { ...WORK, columns: { cost: 'hidden' } } as const
const ROLES: Record<string, Partial<Role>> = {
  deputy: { deputy: true, tables: { goods } }, wholesale: { parts: { orders: WORK }, tables: { goods } }, retail: { parts: { orders: WORK }, hideSuppliers: true, tables: { goods } }, product: { tables: { goods } },
  marketing: { hideSuppliers: true, tables: { goods } }, accountant: { parts: { bills: WORK }, tables: { goods: READ } }, warehouse: { parts: { orders: { ...READ, change: true } }, tables: { goods } },
}
const DAY = (on: string) => Date.parse(`${on}T10:00:00`), since = DAY('2027-01-01')
const table = { id: 'goods', name: 'Goods', one: 'Thing', icon: 'Table2', order: 1, by: 'ann', at: 1, views: [], sell: { price: 'price' }, stock: { field: 'n', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'n', name: 'Here', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money' }] } as unknown as Table
const row = (id: string, values: Row['values'], more: Partial<Row> = {}): Row => ({ id, table: 'goods', order: 1, values: { name: id, price: 20, ...values }, by: 'ann', at: 1, made: since, ...more })
const trip = (id: string, what: Trip['do'], n: number, on: string, more: Partial<Trip> = {}): Trip => ({ id, row: 'pan', batch: 'b', do: what, n, on, at: DAY(on), by: 'kim', ...more })
const person = (id: string, name: string, more: Partial<Person> = {}): Person => ({ id, name, role: '', team: '', email: `${id}@team.test`, access: 'member', ...more })
const held = () => ({ ...bare({}, { id: 'ann', name: 'Ann' }), table: [table], role: Object.entries(ROLES).map(([id, one]) => ({ id, name: id, icon: 'User', order: 1, by: 'ann', at: 1, opens: ['goods', 'stock', 'orders'], parts: {}, tables: {}, ...one }) as Role),
  person: [person('ann', 'Ann', { access: 'owner' }), person('kim', 'Kim Reed'), person('lou', 'Lou Park'), person('sal', 'Sal Moss'), ...Object.keys(ROLES).map((id) => person(`is-${id}`, id, { roles: [id] }))],
  row: [row('pan', { cost: 8 }, { lots: { by: 'first', at: since - 1, on: '2027-01-01' } }), row('pot', { n: { n: 5, on: '2027-02-20', at: DAY('2027-02-20'), by: 'lou' } }, { slips: [{ id: 's', n: 4, at: DAY('2027-02-25'), by: 'kim', why: 'Found a box' }] })],
  batch: [{ id: 'b', row: 'pan', code: 'B', came: '2027-01-02', by: 'ann', at: since }], order: [{ id: 'o', number: 'O-7', who: 'Eve', state: 'over', currency: 'EUR', lines: [{ id: 'l', words: 'pan', count: 1, price: 2000, tax: '', stock: 'pan' }], steps: [], by: 'sal', seller: 'sal', at: DAY('2027-02-01') } as unknown as Order],
  trip: [trip('t1', 'in', 10, '2027-01-02'), trip('t2', 'out', 2, '2027-01-20', { why: 'Broken' }), trip('t3', 'out', 1, '2027-02-01', { order: 'o', by: 'sal' })],
})
const seat = (role: string) => {
  const whole = new Box(memorySource(), held()); if (!role) return whole
  const me = whole.one('person', `is-${role}`)!, mine = Object.fromEntries(KINDS.map((kind) => [kind, whole.all(kind).filter((one) => sees(whole, me.id, kind as Kind, one as never)).map((one) => asSeen(whole, me.id, kind as Kind, one as never))]))
  const box = new Box(memorySource(), mine as never); box.me = me.id; return box
}
function Page({ id }: { id: string }) { const stock = useStock(), one = stock.byId.get(id); return one ? h(Life, { one, stock }) : null }
const lines = async (role: string, id: string) => {
  const at = document.createElement('div'), root = createRoot(at); await act(async () => { root.render(h(BoxContext.Provider, { value: seat(role) }, h(Page, { id }))) })
  const out = [...at.querySelectorAll('li')].map((one) => one.textContent ?? ''); await act(async () => root.unmount()); return out
}

describe('a change of stock by hand', () => {
  it.each(['', ...Object.keys(ROLES)])('says who did it to: %s', async (role) => {
    const pan = await lines(role, 'pan'), pot = await lines(role, 'pot')
    expect(pan.find((one) => one.includes('Broken'))).toMatch(/Kim/); expect(pot.find((one) => one.includes('Found a box'))).toMatch(/Kim/); expect(pot.some((one) => /Lou/.test(one))).toBe(true)
    expect(pan.join()).not.toMatch(/Sal/)
  })
})
