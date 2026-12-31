// A cost that moves by more than 30% waits for somebody else, on every way in: a purchase, a lot, a lot put right, the column of the table.
// Over HTTP to a running server, as different people. Synthetic goods and people.
import { afterEach, describe, expect, it } from 'vitest'
import type { Box } from '../workspace/src/base/box.ts'
import { newId, type Batch, type Buy, type Kinds, type Person, type Row, type Trip } from '../workspace/src/base/model.ts'
import { trial } from '../workspace/src/hands/trial.ts'
import { swingsIn } from '../workspace/src/prices/swing.ts'
import { COST, needsYes } from '../workspace/src/yes/gate.ts'
import { came, edit, open, shutAll, type Browser, type Os } from './workspace-ways-kit.ts'

afterEach(shutAll)
/** Ann and Olga own it. A lamp costs 10.00: its newest lot says so, and so does the column. */
async function shop() {
  const os = await open(), currency = os.box.one('house', 'house')!.currency
  os.box.put('table', { id: 't_sup', name: 'Suppliers', one: 'Supplier', icon: 'Truck', order: 1, by: 'ann', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Kinds['table'])
  os.box.put('table', { id: 't_goods', name: 'Goods', one: 'Thing', icon: 'Box', order: 2, by: 'ann', at: 1, views: [], stock: { field: 'here', cost: 'cost', from: 'from', moves: [] }, sell: { price: 'price' },
    fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'Here', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency }, { id: 'cost', name: 'Cost', type: 'money', currency }, { id: 'from', name: 'From', type: 'link', to: 't_sup' }] } as unknown as Kinds['table'])
  const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'ann', at: 1, made: 1 })
  os.box.put('row', row('kiln', 't_sup', {})); os.box.put('row', row('lamp', 't_goods', { cost: 10, price: 50 })); os.box.put('row', row('new', 't_goods', { price: 50 }))
  os.box.put('batch', { id: 'lot', row: 'lamp', code: 'L1', came: '2026-12-01', cents: 1000, by: 'ann', at: 1 } as Batch)
  os.box.put('trip', { id: 'lot-in', row: 'lamp', batch: 'lot', do: 'in', n: 5, on: '2026-12-01', at: 1, by: 'ann' } as Trip)
  await os.box.settled()
  const buy = (price: number, part: Partial<Buy> = {}): Buy => ({ id: 'b', number: 'P1', from: 'kiln', who: 'Kiln', state: 'draft', day: '2026-12-30', currency, by: 'ann', at: 2, steps: [{ to: 'draft', by: 'ann', at: 2 }], lines: [{ id: 'l', stock: 'lamp', words: 'Lamp', count: 2, price }], ...part } as Buy)
  return { os, currency, buy }
}
const PLACED = { placed: { at: 3, by: 'ann' } } as Partial<Buy>
const only = (os: Os) => { for (const one of os.box.all('person')) if (one.id !== 'ann') os.box.patch('person', one.id, { left: 1 } as Partial<Person>) }
async function does(os: Os, who: string, by: Browser, run: (box: Box) => unknown) { const { on, step } = trial(os.box, who); run(on); return by.put(...step()) }

describe('a cost that moves by more than one person may move it', () => {
  it('is seen on every way in', async () => {
    const { os, buy } = await shop(), is = (now: number, was = 1000) => [{ row: 'lamp', was, now }], see = (...step: ReturnType<typeof edit>[]) => swingsIn(os.box, step, 'ann')
    // A purchase: when it is ordered or comes in, never while it is typed.
    expect(see(edit('buy', null, buy(500)))).toEqual([]); expect(see(edit('buy', buy(500), buy(500, PLACED)))).toEqual(is(500)); expect(see(edit('buy', null, buy(1301, { state: 'in' })))).toEqual(is(1301))
    expect(see(edit('buy', null, buy(1300, { state: 'in' })))).toEqual([]); expect(see(edit('buy', null, buy(700, { state: 'in' })))).toEqual([])
    // The van counts too: 1200 and 400 shared by two is 1400.
    expect(see(edit('buy', null, buy(1200, { state: 'in', extra: 400 })))).toEqual(is(1400))
    // Agreed to when it was ordered, it is not asked again when it comes; a cost put right after that is.
    expect(see(edit('buy', buy(500, PLACED), buy(500, { ...PLACED, state: 'in' })))).toEqual([]); expect(see(edit('buy', buy(1000, { state: 'in' }), buy(500, { state: 'in' })))).toEqual(is(500))
    // What did not come yet goes on in a purchase of its own, on the terms that were agreed to.
    expect(see(edit('buy', null, buy(500, { ...PLACED, id: 'rest', rest: 'b' })), edit('buy', buy(500, PLACED), buy(500, { ...PLACED, state: 'in' })))).toEqual([])
    // A lot, a lot put right, and the column.
    const lot = os.box.one('batch', 'lot')!, lamp = os.box.one('row', 'lamp')!, fresh = { ...lot, id: 'two', cents: 100 }
    expect(see(edit('batch', null, fresh))).toEqual(is(100)); expect(see(edit('batch', lot, { ...lot, cents: 100 }))).toEqual(is(100))
    expect(see(edit('trip', null, { id: 'x', row: 'lamp', batch: 'lot', do: 'cost', n: 0, on: '2026-12-30', at: 4, by: 'ann', cents: 100 } as Trip))).toEqual(is(100))
    expect(see(edit('row', lamp, { ...lamp, values: { ...lamp.values, cost: 1 } }))).toEqual(is(100)); expect(see(edit('row', lamp, { ...lamp, values: { ...lamp.values, price: 1 } }))).toEqual([])
    // The first cost of a thing has nothing to stand beside.
    const first = os.box.one('row', 'new')!; expect(see(edit('row', first, { ...first, values: { ...first.values, cost: 1 } }))).toEqual([])
  })

  it('stops a colleague who changes the purchase of an owner, and not the one who only books it in', async () => {
    const { os, buy } = await shop(), had = buy(500)
    expect(swingsIn(os.box, [edit('buy', had, { ...had, state: 'in' })], 'olga')).toEqual([])
    expect(swingsIn(os.box, [edit('buy', buy(1000), had)], 'olga')).toHaveLength(1)
    os.box.patch('person', 'ann', { access: 'member' }); expect(swingsIn(os.box, [edit('buy', had, { ...had, state: 'in' })], 'olga')).toHaveLength(1)
  })

  it('believes the list of a supplier that somebody already let through', async () => {
    const { os, buy, currency } = await shop()
    os.box.put('pair', { id: 'p', seller: 'kiln', code: 'K1', by: 'ann', at: 1, steps: [{ id: 's', to: 'held', row: 'lamp', by: 'ann', at: 1 }] })
    os.box.put('supply', { id: 'list', name: 'Kiln', seller: 'kiln', way: 'file', currency, lines: [{ code: 'K1', name: 'Lamp', price: 2000 }], reads: [], by: 'ann', at: 1 } as unknown as Kinds['supply'])
    expect(swingsIn(os.box, [edit('buy', null, buy(2000, { state: 'in' }))], 'ann')).toEqual([]); expect(swingsIn(os.box, [edit('buy', null, buy(4000, { state: 'in' }))], 'ann')).toHaveLength(1)
  })

  it('waits on the server until another owner says yes, whoever wrote it; who works alone goes on', async () => {
    const { os } = await shop(), ann = await came(os, 'ann'), olga = await came(os, 'olga'), cost = () => os.box.one('row', 'lamp')!.values.cost
    const cheap = (to: number) => (box: Box) => box.patch('row', 'lamp', { values: { ...box.one('row', 'lamp')!.values, cost: to } })
    expect((await does(os, 'ann', ann, cheap(9))).status).toBe(200); expect(cost()).toBe(9)
    expect((await does(os, 'ann', ann, cheap(1))).status).toBe(202); expect(cost()).toBe(9)
    const deed = os.box.all('deed').find((one) => one.state === 'asks')!; expect(deed.gates).toEqual([COST])
    const yes = (by: Browser, who: string) => by.put(...deed.changes.map((one) => edit(one.of, os.box.one(one.of, one.item) ?? null, one.now)), edit('deed', deed, { ...deed, state: 'done', said: { by: who, at: Date.now() } }))
    expect((await yes(ann, 'ann')).status).not.toBe(200); expect(cost()).toBe(9)
    expect((await yes(olga, 'olga')).status).toBe(200); expect(cost()).toBe(1)
    only(os); await os.box.settled()
    expect((await does(os, 'ann', ann, cheap(9))).status).toBe(200); expect(cost()).toBe(9)
    expect(needsYes(os.box, 'ann', [edit('trip', null, { id: newId(), row: 'lamp', batch: 'lot', do: 'cost', n: 0, on: '2026-12-30', at: 4, by: 'ann', cents: 1 } as Trip)])).toBeNull()
  })
})
