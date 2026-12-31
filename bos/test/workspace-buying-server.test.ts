// Server-level test for cost-blind warehouse receiving a priced purchase:
// hidden prices must be preserved on the purchase, landed unit costs stamped onto created batches,
// cost-blind users must still see zero prices/costs, and forged prices must be rejected.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Buy, Held, Row, Table } from '../workspace/src/base/model.ts'
import { receive } from '../workspace/src/buying/acts.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'

const base = { by: 'boss', at: 0, views: [], icon: 'Table2' }
const GOODS = {
  ...base,
  id: 'goods',
  name: 'Goods',
  one: 'Thing',
  order: 1,
  fields: [
    { id: 'name', name: 'Name', type: 'text' },
    { id: 'here', name: 'In stock', type: 'number' },
    { id: 'price', name: 'Price', type: 'money', currency: 'EUR' },
    { id: 'cost', name: 'Cost', type: 'money', currency: 'EUR' },
    { id: 'from', name: 'From', type: 'link', to: 'sellers' },
  ],
  stock: { field: 'here', cost: 'cost', from: 'from', moves: [] },
  sell: { price: 'price' },
} as unknown as Table
const SELLERS = {
  ...base,
  id: 'sellers',
  name: 'Suppliers',
  one: 'Supplier',
  order: 2,
  fields: [{ id: 'name', name: 'Name', type: 'text' }],
} as unknown as Table
const row = (id: string, table: string, values: Row['values']): Row => ({
  id,
  table,
  order: 1,
  values: { name: id, ...values },
  by: 'boss',
  at: 1,
  made: 1,
})

describe('cost-blind warehouse receiving', () => {
  it('receives a priced purchase while keeping prices, stamping batch costs, and blocking forged prices', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bos-buy-blind-'))
    const held: Held = {
      ...bare({ name: 'Shop', currency: 'EUR' }, { id: 'boss', name: 'Boss' }),
      person: [
        { id: 'boss', name: 'Boss', role: 'Owner', team: '', email: '', access: 'owner', presence: 'here' },
        { id: 'wh', name: 'Warehouse', role: 'Warehouse', team: '', email: '', access: 'member', presence: 'here', roles: ['r-wh'] },
      ],
      role: [
        {
          id: 'r-wh',
          name: 'Warehouse',
          icon: 'Warehouse',
          order: 1,
          by: 'boss',
          at: 1,
          opens: ['buying', 'stock'],
          parts: {},
          tables: {
            goods: { sees: 'all', add: false, change: true, columns: { cost: 'hidden' } },
            sellers: { sees: 'all', add: false, change: false },
          },
        },
      ],
      table: [GOODS, SELLERS],
      row: [row('Mug', 'goods', { cost: 5, from: ['Kiln'] }), row('Kiln', 'sellers', {})],
      buy: [
        {
          id: 'b-1',
          number: 'P000001',
          from: 'Kiln',
          who: 'Kiln',
          state: 'draft',
          day: '2027-03-03',
          currency: 'EUR',
          extra: 100,
          freightRuleVersion: 2,
          lines: [{ id: 'l-1', stock: 'Mug', words: 'Mug', count: 2, price: 500 }],
          steps: [{ to: 'draft', by: 'boss', at: 1 }],
          by: 'boss',
          at: 1,
        },
      ],
    }
    const AT = 'http://test'
    const os = await serve({
      keep: sqliteKeep(dir),
      first: () => held,
    })
    const signIn = async (person: string) => {
      const link = (await os.link(person)).split('/').at(-1)
      const res = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT, 'content-type': 'application/json' }, body: JSON.stringify({ link }) }), '10.0.0.1')
      expect(res.status).toBe(200)
      return res.headers.get('set-cookie')!.split(';')[0]!
    }
    try {
      const whCookie = await signIn('wh')
      const bossCookie = await signIn('boss')

      const whView = await (await os.fetch(new Request(`${AT}/api/all`, { headers: { cookie: whCookie } }), '10.0.0.1')).json()
      const whBuy = whView.held.buy.find((b: Buy) => b.id === 'b-1')
      expect(whBuy.lines[0].price).toBeUndefined()
      expect(whBuy.extra).toBeUndefined()

      // Capture the exact changes `receive()` produces on a cost-blind client box
      const sent: unknown[] = []
      const whBox = new Box(
        {
          read: async () => whView.held,
          write: async (changes) => {
            sent.push(...changes)
          },
          follow: () => () => {},
        },
        whView.held,
      )
      expect(receive(whBox, 'b-1')).toBeUndefined()
      await whBox.settled()
      expect(sent.length).toBeGreaterThan(0)

      // Receiving on the real server succeeds
      const res = await os.fetch(
        new Request(`${AT}/api/changes`, {
          method: 'POST',
          headers: { origin: AT, cookie: whCookie, 'content-type': 'application/json' },
          body: JSON.stringify({ changes: sent }),
        }),
        '10.0.0.1',
      )
      expect(res.status).toBe(200)

      // Owner sees preserved PO price AND server-stamped landed batch cost (500 + 100/2 = 550)
      const bossView = await (await os.fetch(new Request(`${AT}/api/all`, { headers: { cookie: bossCookie } }), '10.0.0.1')).json()
      const postedBuy = bossView.held.buy.find((b: Buy) => b.id === 'b-1')
      expect(postedBuy.state).toBe('in')
      expect(postedBuy.lines[0].price).toBe(500)
      expect(postedBuy.extra).toBe(100)
      const batch = bossView.held.batch.find((b: { id: string }) => b.id === postedBuy.lines[0].batch)
      expect(batch.cents).toBe(550)

      // Warehouse user STILL sees neither PO price nor batch cost
      const whAfter = await (await os.fetch(new Request(`${AT}/api/all`, { headers: { cookie: whCookie } }), '10.0.0.1')).json()
      expect(whAfter.held.buy.find((b: Buy) => b.id === 'b-1').lines[0].price).toBeUndefined()
      expect(whAfter.held.batch.find((b: { id: string }) => b.id === postedBuy.lines[0].batch).cents).toBeUndefined()

      // Forging a price as a cost-blind user is still rejected
      const forge = await os.fetch(
        new Request(`${AT}/api/changes`, {
          method: 'POST',
          headers: { origin: AT, cookie: whCookie, 'content-type': 'application/json' },
          body: JSON.stringify({
            changes: [
              {
                id: 'forge-1',
                of: 'buy',
                item: 'b-1',
                by: 'wh',
                at: Date.now(),
                was: { lines: whAfter.held.buy[0].lines },
                now: { lines: [{ ...whAfter.held.buy[0].lines[0], price: 1 }] },
              },
            ],
          }),
        }),
        '10.0.0.1',
      )
      expect(forge.status).toBe(403)
    } finally {
      await os.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
