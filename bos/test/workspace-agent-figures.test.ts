import { expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import type { Person, Role, Table } from '../workspace/src/base/model.ts'
import { NOWHERE } from '../workspace/src/hands/trial.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { openDoor } from '../workspace/src/masks/door.ts'
import { toolFigures } from '../workspace/src/agents/figures.ts'

const hidden = 'hidden for your position'
const role = (id: string, show: boolean): Role => ({ id, name: id, icon: 'Boxes', order: 0, opens: ['tables'], parts: {}, tables: { goods: { sees: 'all', columns: { cost: show ? 'read' : 'hidden' } } }, by: 'owner', at: 1 })
const person = (id: string, part: Partial<Person>): Person => ({ id, name: id, email: '', team: '', role: '', access: 'member', ...part })
const goods: Table = { id: 'goods', name: 'Goods', one: 'item', by: 'owner', at: 1, order: 0, icon: 'Boxes', views: [], sell: { price: 'sell' }, fields: [
  { id: 'name', type: 'text', name: 'Name' }, { id: 'sell', type: 'money', name: 'Sell' }, { id: 'cost', type: 'money', name: 'Cost' }, { id: 'x', type: 'money', name: 'Secret bonus amount' },
] }
const box = new Box(NOWHERE, { person: [person('owner', { access: 'owner' }), person('sales', { roles: ['limited'] }), person('both', { roles: ['limited', 'buyer'] }), person('agent', { agent: true, boss: 'sales' })], role: [role('limited', false), role('buyer', true)], table: [goods],
  row: [{ id: 'tea', table: 'goods', by: 'owner', at: 1, made: 1, order: 1, values: { name: 'Tea', cost: 871, sell: 991, x: 827 } }] })
const figures = (who: string) => toolFigures(box, who, 'product.compare_supplier')
const input = { sell: 120, cost: 80, supplier_price: 75, marginSummary: 'margin down 40', cashBalance: 90, offers: [{ price: 75 }], note: 'SKU 800', vat_pct: 10, total_rows: 4 }
it('uses screen permissions for the agent and its boss without altering the original', () => {
  for (const who of ['sales', 'agent']) expect(figures(who).filter(input)).toEqual({ ...input, cost: hidden, supplier_price: hidden, marginSummary: hidden, cashBalance: hidden, offers: [{ price: hidden }] })
  expect(figures('both').filter(input)).toMatchObject({ cost: 80, supplier_price: 75, cashBalance: hidden })
  expect(input.cost).toBe(80)
})
it('refuses new figures, money in strings and anything deeper than 14 for the owner too', () => {
  const tree = Array.from({ length: 15 }).reduce<object>(a => ({ a }), { sku: 'too deep' })
  expect(figures('owner').filter({ ...input, secret_bonus_amount: 90, secretPayout: '7' })).toEqual({ ...input, secret_bonus_amount: hidden, secretPayout: hidden })
  expect(JSON.stringify(figures('owner').filter(tree))).toEqual('{"a":'.repeat(15) + JSON.stringify(hidden) + '}'.repeat(15))
})
it('checks structured and JSON text blocks at the MCP exit', async () => {
  const door = await openDoor({ box, keep: { secrets: { get: async () => null, put: async () => {}, list: async () => [], take: async () => null } } })
  const call = await door.agent('sales', new Request('http://local/mcp', { method: 'POST', body: JSON.stringify({ method: 'tools/call', params: { name: 'product.compare_supplier' } }) }))
  const out = await call.told(Response.json({ result: { structuredContent: input, content: [{ type: 'text', text: JSON.stringify(input) }] } }))
  const { result } = await out.json()
  expect(result.structuredContent.cost).toBe(hidden)
  expect(JSON.parse(result.content[0].text).cost).toBe(hidden)
})
it('filters actual table prose and sums, including an unregistered field', () => {
  const read = (extra = {}) => act(box, 'agent', 'rows', { table: 'Goods', ...extra }).text
  expect(read()).toContain('991 | ' + hidden + ' | ' + hidden)
  expect(read({ where: [{ field: 'Secret bonus amount', is: 'over', value: 10 }] })).toBe(hidden)
  expect(read({ add_up: 'Secret bonus amount' })).toBe(hidden)
})
