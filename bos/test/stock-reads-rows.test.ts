// origin: siso build. How many of a thing there are is asked on every order that is saved. All rows of the business are read for it only where rows of a
// list take from the shelf, and the answer that is kept meanwhile is let go the moment a list begins to.
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Batch, Held, Move, Row, Table, Trip } from '../workspace/src/base/model.ts'
import { flowsOf, lotsOf } from '../workspace/src/stock/stock.ts'

const base = { by: 'me', at: 0, views: [], icon: 'Box', order: 1 }
const TAKES: Move = { id: 'm', table: 'uses', link: 'what', count: 'count' }
const things = (moves?: Move[]) => ({ ...base, id: 'things', name: 'Things', one: 'Thing', fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }], stock: { field: 'here', ...(moves ? { moves } : {}) } }) as unknown as Table
const USES = { ...base, id: 'uses', name: 'Uses', one: 'Use', fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'what', name: 'What', type: 'link', to: 'things' }, { id: 'count', name: 'Count', type: 'number' }] } as unknown as Table
const WHEN = Date.parse('2027-02-10T10:00:00Z')
const use = (id: string, count: number) => ({ id, table: 'uses', order: 1, values: { name: id, what: ['pan'], count }, by: 'me', at: WHEN, made: WHEN }) as unknown as Row
const TODAY = '2027-03-03'
function open(moves?: Move[]) {
  const held = { ...bare({ name: 'Shop', currency: 'EUR' }), table: [things(moves), USES], row: [
    { id: 'pan', table: 'things', order: 1, values: { name: 'pan' }, by: 'me', at: 0, made: 0, lots: { by: 'first', at: 0, on: '2027-01-01' }, slips: [{ id: 's', n: -1, at: Date.parse('2027-02-01T10:00:00Z'), by: 'me' }] } as unknown as Row, use('u1', 3)],
    batch: [{ id: 'b', row: 'pan', code: '', came: '2027-01-01', by: 'me', at: 0 } as Batch], trip: [{ id: 't', row: 'pan', batch: 'b', do: 'in', n: 9, on: '2027-01-01', at: 0, by: 'me' } as Trip] } as Held
  const box = new Box(memorySource(), held), all = box.all.bind(box); let read = 0
  box.all = ((of) => { if (of === 'row') read += 1; return all(of) }) as typeof box.all
  const ask = (row = box.one('row', 'pan')!) => { const table = box.one('table', 'things')!; return { flows: flowsOf(box, table, row, TODAY), shelf: lotsOf(box, table, row, TODAY) } }
  return { box, ask, /** Worked out from nothing: a row nobody asked about yet has no kept answer. */ anew: () => ask({ ...box.one('row', 'pan')! }), read: () => read }
}

describe('how many of a thing there are', () => {
  it('is the same whether all rows were read for it or not, and reads none where no list takes from it', () => {
    // A list that is not there any more takes nothing, but had every row read before.
    const none = open(), empty = open([]), gone = open([{ ...TAKES, table: 'not-there' }])
    expect(none.ask()).toEqual(gone.ask()); expect(empty.ask()).toEqual(gone.ask())
    expect(none.ask().flows.gone.length).toBeGreaterThan(0)
    expect([none.read(), empty.read()]).toEqual([0, 0]); expect(gone.read()).toBeGreaterThan(0)
  })
  it('counts what a list takes from the moment it begins to, and no longer once it stops', () => {
    const { box, ask, anew, read } = open(), before = ask()
    expect(ask()).toEqual(before); expect(read()).toBe(0)
    box.patch('table', 'things', { stock: things([TAKES]).stock! })
    const during = ask()
    expect(during).toEqual(anew()); expect(during).not.toEqual(before)
    expect(during.flows.gone.some((one) => one.row?.id === 'u1' && one.n === -3)).toBe(true)
    box.put('row', use('u2', 2)); expect(ask()).toEqual(anew()); expect(ask().flows.gone.some((one) => one.row?.id === 'u2')).toBe(true)
    box.patch('table', 'things', { stock: things().stock! })
    expect(ask()).toEqual(before)
  })
  it('lets the papers of the whole house go once a write has made them anew, though its answer is kept', async () => {
    setFlagsFromString('--expose_gc'); const collect = runInNewContext('gc') as () => void
    const { box, ask } = open(), says = ask().shelf
    const old = (['trip', 'batch'] as const).map((kind) => new WeakRef<object>(box.all(kind)))
    // Something else is moved, as on every sale. Nobody asks about the pan again: with hundreds of things sold, each kept a list of every move there was.
    box.put('batch', { id: 'b2', row: 'pot', code: '', came: '2027-01-01', by: 'me', at: 0 } as Batch); box.put('trip', { id: 't2', row: 'pot', batch: 'b2', do: 'in', n: 1, on: '2027-01-01', at: 0, by: 'me' } as Trip)
    await box.settled(); box.all('trip'); box.all('batch')
    for (let n = 0; n < 3; n += 1) { await new Promise((done) => setTimeout(done, 0)); collect() }
    expect(old.map((one) => one.deref())).toEqual([undefined, undefined])
    expect(ask().shelf).toBe(says)
  })
})
