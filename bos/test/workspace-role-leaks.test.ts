// Four things somebody could read that their work does not show them. Each signs in as that person and reads what the server answers. Synthetic shop.
import { afterEach, describe, expect, it } from 'vitest'
import type { Bill, Kinds, Notice, Order, Role, Table } from '../workspace/src/base/model.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { came, open, shutAll, type Browser, type Os } from './workspace-ways-kit.ts'

afterEach(shutAll)
type All = { held: { [K in keyof Kinds]?: Kinds[K][] } }
const held = async (by: Browser) => ((await (await by.ask('GET', '/api/all')).json()) as All).held
const role = (os: Os, who: string, part: Partial<Role>) => { os.box.put('role', { id: `r-${who}`, name: `r-${who}`, icon: 'User', order: 1, by: 'ann', at: 1, opens: ['orders', 'till', 'debts'], parts: {}, tables: {}, ...part }); os.box.patch('person', who, { roles: [`r-${who}`] }) }
async function shop() {
  const os = await open(), currency = os.box.one('house', 'house')!.currency
  const order = (id: string, by: string): Order => ({ id, number: id, who: 'Walk-in', currency, state: 'confirmed', by, whose: by, at: 2, steps: [{ id: `s${id}`, to: 'confirmed', by, at: 2 }], lines: [{ id: `l${id}`, words: 'Lamp', count: 1, price: 500000, tax: '0' }] })
  os.box.put('order', order('of-bob', 'bob')); os.box.put('order', order('of-ann', 'ann')); await os.box.settled(); return { os, currency }
}

describe('the sales of the whole shop', () => {
  const REPORT = '/api/modules/orders/sales-report'
  it('are for an owner and whoever keeps the books, never for everybody who works here', async () => {
    const { os } = await shop()
    expect((await (await came(os, 'bob')).ask('GET', REPORT)).status).toBe(403)
    role(os, 'cy', { ...draftOf(os.box, 'warehouse', false) }); await os.box.settled(); expect((await (await came(os, 'cy')).ask('GET', REPORT)).status).toBe(403)
    role(os, 'bob', { ...draftOf(os.box, 'accounts', false) }); await os.box.settled(); const books = await (await came(os, 'bob')).say<{ totals: { orders: number } }>('GET', REPORT); expect([books.status, books.totals?.orders]).toEqual([200, 2])
    const all = await (await came(os, 'ann')).say<{ totals: { orders: number } }>('GET', REPORT); expect([all.status, all.totals.orders]).toEqual([200, 2])
  })
})

describe('an old notice in the bell', () => {
  it('is gone with the right to see what it was about, whatever that is', async () => {
    const { os, currency } = await shop(), note = (id: string, on?: Notice['on']): Notice => ({ id, to: 'bob', by: 'ann', at: 3, words: `secret ${id}`, ...(on ? { on } : {}) })
    os.box.put('bill', { id: 'b', way: 'in', number: 'B1', who: 'Kiln', currency, sent: '2026-12-01', due: '2026-12-30', state: 'sent', tax: '0', lines: [{ id: 'x', words: 'Clay', count: 1, price: 900 }], by: 'ann', at: 1 } as Bill)
    os.box.put('table', { id: 't_sup', name: 'Suppliers', one: 'Supplier', icon: 'Box', order: 9, by: 'ann', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table)
    os.box.put('row', { id: 'kiln', table: 't_sup', order: 1, values: { name: 'Kiln' }, by: 'ann', at: 1, made: 1 })
    os.box.put('notice', note('bill', { of: 'bill', id: 'b' })); os.box.put('notice', note('bank', { of: 'row', id: 'kiln' })); os.box.put('notice', note('order', { of: 'order', id: 'of-bob' })); os.box.put('notice', note('plain')); os.box.put('notice', note('went', { of: 'bill', id: 'thrown-away' }))
    // Bob keeps the books at first.
    role(os, 'bob', { parts: { orders: { sees: 'all' }, bills: { sees: 'all' } }, tables: { t_sup: { sees: 'all' } } }); await os.box.settled()
    const mine = async () => ((await held(await came(os, 'bob'))).notice ?? []).map((one) => one.id).filter((id) => ['bill', 'bank', 'order', 'plain', 'went'].includes(id)).sort()
    expect(await mine()).toEqual(['bank', 'bill', 'order', 'plain', 'went'])
    // Bob works in another job from now on: his own orders, and neither bills nor suppliers.
    role(os, 'bob', { parts: { orders: { sees: 'own' }, bills: { sees: 'none' } }, tables: { t_sup: { sees: 'none' } } }); await os.box.settled()
    expect(await mine()).toEqual(['order', 'plain'])
  })
})

describe('a transfer on its way', () => {
  it('is only for whoever sees what it pays: an opening debt, an order or a bill', async () => {
    const { os, currency } = await shop(), way = (id: string, on: Partial<Kinds['transit']>) => os.box.put('transit', { id, how: 'transfer', cents: 5, currency, on: '2026-12-29', by: 'ann', at: 1, holder: 'Bank', ...on } as Kinds['transit'])
    for (const by of ['ann', 'bob']) { os.box.put('openingDebt', { id: `debt-${by}`, number: by, who: by, cents: 5, currency, on: '2026-12-01', due: '2026-12-30', words: '', by, at: 1 } as Kinds['openingDebt']); way(`debt-of-${by}`, { opening: `debt-${by}` }); way(`order-of-${by}`, { order: `of-${by}` }) }
    role(os, 'bob', { parts: { bills: { sees: 'own' }, orders: { sees: 'own' } } }); await os.box.settled()
    expect(((await held(await came(os, 'bob'))).transit ?? []).map((one) => one.id).sort()).toEqual(['debt-of-bob', 'order-of-bob'])
  })
})

describe('a money column nobody called a selling price', () => {
  it('is hidden from the seller and the front desk, whatever it is called', async () => {
    const { os, currency } = await shop(), money = (id: string, name: string) => ({ id, name, type: 'money' as const, currency })
    os.box.put('table', { id: 't_goods', name: 'Goods', one: 'Thing', icon: 'Box', order: 2, by: 'ann', at: 1, views: [], stock: { field: 'here', moves: [] }, sell: { price: 'price' },
      fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'Here', type: 'number' }, money('price', 'Price'), money('cogs', 'COGS'), money('landed', 'Landed'), money('goc', 'Giá gốc')] } as unknown as Table)
    os.box.put('row', { id: 'lamp', table: 't_goods', order: 1, values: { name: 'Lamp', here: 3, price: 5000, cogs: 731, landed: 732, goc: 733 }, by: 'ann', at: 1, made: 1 })
    for (const id of ['sales', 'desk'] as const) {
      role(os, 'bob', { ...draftOf(os.box, id, false) }); await os.box.settled()
      expect((await held(await came(os, 'bob'))).row?.find((one) => one.id === 'lamp')?.values).toEqual({ name: 'Lamp', here: expect.anything(), price: 5000 })
    }
  })
})
