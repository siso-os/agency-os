// Money that lies still: every cent of the stock's value stands in one age and in one only, and each thing has one next step that moves nothing by itself.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Batch, Row, Store, Table, Trip } from '../workspace/src/base/model.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { goOut } from '../workspace/src/stock/goods.ts'
import { lyingIn, sumOf } from '../workspace/src/store/lying.ts'
import { hereIn, writeSlip } from '../workspace/src/store/slips.ts'
import { agesOf, slipFor, stillIn } from '../workspace/src/store/still.ts'
import { storesOf, waysOf } from '../workspace/src/store/stores.ts'

beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2027-03-03T10:00:00') }) })
const BY = Date.parse('2026-01-01T10:00:00'), STORES: Store[] = [{ id: '', name: 'Back', main: true }, { id: 'shop', name: 'Shop' }]
const table: Table = { id: 't', name: 'Things', one: 'Thing', icon: 'Table2', order: 1, by: 'me', at: 1, views: [], sell: { price: 'price' }, stock: { field: 'n', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'n', name: 'Here', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money' }] }
const row = (id: string, values: Row['values'], more: Partial<Row> = {}): Row => ({ id, table: 't', order: 1, values: { name: id, price: 20, ...values }, by: 'me', at: 1, made: BY, ...more })
const batch = (id: string, of: string, came: string, more: Partial<Batch> = {}): Batch => ({ id, row: of, code: id, came, by: 'me', at: BY, ...more })
const trip = (id: string, of: string, at: string, n: number, on: string, more: Partial<Trip> = {}): Trip => ({ id, row: of, batch: at, do: 'in', n, on, at: Date.parse(`${on}T10:00:00`), by: 'me', ...more })
const lots = { by: 'first' as const, at: BY - 1, on: '2026-01-01' }
function open(rows: Row[], batches: Batch[] = [], trips: Trip[] = [], stores: Store[] = STORES) {
  const held = bare({}), box = new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, stores }], table: [table], row: rows, batch: batches, trip: trips }), all = () => lyingIn(box, thingsOf(box), storesOf(box), waysOf(box))
  return { box, all, still: (age?: 0 | 1 | 2 | 3) => stillIn(all(), storesOf(box), age), free: (id: string) => (store: string) => hereIn(box, id, store, true) ?? 0 }
}
const cents = (all: ReturnType<ReturnType<typeof open>['all']>) => agesOf(all).map((one) => one.cents)

describe('what lies in each age', () => {
  it('caps unknown stock newest first and keeps all priced capital in its own age', () => {
    const { all } = open([row('cup', {}, { lots })], [batch('old', 'cup', '2026-06-01'), batch('new', 'cup', '2026-12-20'), batch('priced', 'cup', '2027-03-01', { cents: 700 })],
      [trip('1', 'cup', 'old', 8, '2026-06-01'), trip('2', 'cup', 'new', 2, '2026-12-20'), trip('3', 'cup', 'priced', 5, '2027-03-01'),
        trip('4', 'cup', '', 8, '2027-03-02', { do: 'out', ahead: { order: 'O', supplier: 'S', currency: 'USD', awaiting: true } })])
    expect(all()[0]).toMatchObject({ level: 7, ages: [5, 0, 2, 0], money: [3500, 0, 0, 0], missing: 2, state: 'dead' })
  })
  it('distinguishes a 73-day unsold batch from one that has sold once without guessing speed', () => {
    const { all } = open([row('cup', {}, { lots })], [batch('a', 'cup', '2026-12-20')], [trip('1', 'cup', 'a', 4, '2026-12-20'), trip('2', 'cup', 'a', 1, '2027-02-15', { do: 'out', order: 'O' })])
    expect(all()[0]?.state).toBe('slow')
    expect(all()[0]?.month).toBeUndefined()
  })
  it('adds up to the value of the stock, batch by batch', () => {
    const { all } = open([row('pan', {}, { lots })], [batch('a', 'pan', '2026-06-01', { cents: 333 }), batch('b', 'pan', '2026-12-20', { cents: 701 }), batch('c', 'pan', '2027-03-01', { cents: 99 })], [trip('1', 'pan', 'a', 3, '2026-06-01'), trip('2', 'pan', 'b', 2.5, '2026-12-20'), trip('3', 'pan', 'c', 7, '2027-03-01')])
    expect(cents(all())).toEqual([693, 0, 1753, 999]); expect(sumOf(all()).value).toBe(693 + 1753 + 999)
  })
  it('loses no cent where a counted thing by weight has one cost for all of it', () => {
    const slips = [{ id: 's', n: 0.333, at: Date.parse('2027-02-25T10:00:00'), by: 'me' }, { id: 'u', n: 0.333, at: Date.parse('2027-01-25T10:00:00'), by: 'me' }], { all } = open([row('tea', { cost: 1.01, n: { n: 0.334, on: '2026-06-01', at: BY, by: 'me' } }, { slips })])
    const ages = cents(all()); expect(all()[0]!.level).toBe(1); expect(ages.reduce((n, one) => n + one, 0)).toBe(sumOf(all()).value); expect(ages.filter(Boolean)).toHaveLength(3)
  })
  it('is the same as the value after a sale, and what is sold out or owed holds nothing', () => {
    const { box, all } = open([row('pan', {}, { lots }), row('lid', { cost: 4, n: { n: 0, on: '2026-06-01', at: BY, by: 'me' } }), row('cup', { cost: 4, n: { n: -2, on: '2026-06-01', at: BY, by: 'me' } })], [batch('a', 'pan', '2026-06-01', { cents: 1000 })], [trip('1', 'pan', 'a', 3, '2026-06-01')])
    goOut(box, 'pan', 1); expect(cents(all())).toEqual([0, 0, 0, 2000]); expect(sumOf(all()).value).toBe(2000)
  })
})
describe('what holds most of it', () => {
  const rows = [row('small', { cost: 1, n: { n: 5, on: '2026-06-01', at: BY, by: 'me' } }), row('large', { cost: 50, n: { n: 5, on: '2026-06-01', at: BY, by: 'me' } }), row('blind', { n: { n: 9, on: '2026-06-01', at: BY, by: 'me' } }), row('young', { cost: 90, n: { n: 5, on: '2027-03-01', at: BY, by: 'me' } }, { made: Date.parse('2027-03-01T10:00:00') })]
  it('stands on top, what nobody knows the cost of at the end, and what is new is not in it', () => { const { still } = open(rows); expect(still().map((one) => [one.one.id, one.n, one.cents])).toEqual([['large', 5, 25_000], ['small', 5, 500], ['blind', 9, undefined]]); expect(still(0).map((one) => one.one.id)).toEqual(['young']) })
})
describe('the next step', () => {
  const pan = (more: Partial<Row> = {}) => row('pan', {}, { lots, ...more }), old = batch('a', 'pan', '2026-06-01', { cents: 1000, from: 'Ona' }), came = trip('1', 'pan', 'a', 6, '2026-06-01')
  it('sends back what nobody buys, moves what sells, lowers the price of the rest', () => {
    expect(open([pan()], [old], [came]).still()[0]).toMatchObject({ step: 'back', who: 'Ona', can: ['sale', 'move', 'back'] })
    expect(open([pan()], [old], [came, trip('2', 'pan', 'a', 1, '2027-02-20', { do: 'out' }), trip('3', 'pan', 'a', 1, '2027-02-24', { do: 'out' })]).still()[0]).toMatchObject({ step: 'move', to: { id: 'shop' } })
    expect(open([pan()], [{ ...old, from: undefined }], [came], [STORES[0]!]).still()[0]).toMatchObject({ step: 'sale', can: ['sale'] })
  })
  it('leaves alone what costs less already, and never offers a closed store', () => {
    const deals = [{ id: 'd', field: 'price', cents: 1500, from: Date.parse('2027-03-01'), until: Date.parse('2027-03-09'), why: 'old', by: 'me', at: 1 }], one = open([pan({ deals })], [old], [came], [STORES[0]!, { ...STORES[1]!, off: true }]).still()[0]!
    expect([one.step, one.can, one.deal?.id]).toEqual([undefined, ['back'], 'd'])
  })
  it('writes a draft with all that is free, and the stock stands as it did', () => {
    const { box, still, all, free } = open([pan()], [old], [came, trip('k', 'pan', 'a', 2, '2027-01-01', { do: 'keep', order: 'o' })]), one = still()[0]!, back = slipFor(one, 'back', 'It does not sell', free('pan'))!
    expect(back).toMatchObject({ do: 'out', why: 'back', who: 'Ona', store: '', lines: [{ row: 'pan', n: 4 }] }); expect(slipFor(one, 'move', '', free('pan'))).toMatchObject({ do: 'carry', to: 'shop' })
    const slip = writeSlip(box, back); expect(slip.state).toBe('draft'); expect(all()[0]!.level).toBe(6); expect(sumOf(all()).value).toBe(6000); expect(slipFor(one, 'back', '', () => 0)).toBeUndefined()
  })
})
