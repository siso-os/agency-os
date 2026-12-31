// @vitest-environment jsdom
// A container or a pallet from a supplier with a long way: what a thing measures, how many last until the next one, how full it is, and what to add or leave out.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Load, Row, Table } from '../workspace/src/base/model.ts'
import { changesFor, fullOf, loadOf, sayLoad, shortOf, takesOf, untilNext, volumeIn, weightIn, wishOf, type LoadLine } from '../workspace/src/stock/load.ts'
import { sayTerm, type Plan } from '../workspace/src/stock/plan.ts'

describe('what a thing takes', () => {
  it('reads three sides with what they are measured in, and nothing else', () => {
    expect(volumeIn('220 × 95 × 85 cm')).toBeCloseTo(1.7765, 9); expect(volumeIn('2,2 m x 0,95 m x 0,85 m')).toBeCloseTo(1.7765, 9); expect(volumeIn('400x300x200 mm')).toBeCloseTo(0.024, 9)
    for (const said of ['220 × 95 × 85', '220 × 95 cm', 'Large', '', '0 × 95 × 85 cm']) expect(volumeIn(said)).toBeUndefined()
  })
  it('reads kilos and grams', () => { expect([weightIn('32 kg'), weightIn('1,5 kg'), weightIn('450 g'), weightIn('32'), weightIn('heavy'), weightIn('0 kg')]).toEqual([32, 1.5, 0.45, undefined, undefined, undefined]) })
})

const field = (id: string, name: string, type = 'text') => ({ id, name, type })
const GOODS = { id: 'goods', name: 'Goods', one: 'Thing', icon: 'Table2', order: 1, by: 'me', at: 0, views: [], fields: [field('name', 'Name'), field('here', 'In stock', 'number'), field('size', 'Size'), field('weight', 'Weight')], stock: { field: 'here', moves: [] } } as unknown as Table
const row = (id: string, values: Row['values']): Row => ({ id, table: 'goods', order: 1, by: 'me', at: 0, values: { name: id, ...values } }) as unknown as Row
const plan = (more: Partial<Plan> & { pack?: number; least?: number } = {}): Plan => { const { pack, least, ...rest } = more; return { row: row('Sofa', { size: '200 × 100 × 100 cm', weight: '50 kg' }), table: GOODS, item: { pack, least }, stage: 'order', lead: { days: 36 }, have: 20, rate: 1, cushion: 6, from: 'mill', who: 'Mill', ...rest } as unknown as Plan }
beforeEach(() => { vi.useRealTimers(); setLocale('en') })

describe('how many', () => {
  it('lasts for the way of this one and the days to the next, and what is kept back grows with it', () => {
    expect(untilNext(plan(), 108)).toBeCloseTo(144 + 6 * 2, 9) // 36 + 108 days at one a day; four times the days, twice the cushion
    expect(wishOf(plan(), 108)).toBe(136); expect(wishOf(plan({ pack: 24 }), 108)).toBe(144); expect(wishOf(plan({ pack: 24, least: 150 }), 108)).toBe(168)
  })
  it('is more often, so fewer', () => { expect(wishOf(plan(), 13)).toBeLessThan(wishOf(plan(), 60)); expect(wishOf(plan({ have: 900 }), 60)).toBe(0) })
  it('asks nothing for what does not sell, and says no number where nobody knows', () => {
    expect(wishOf(plan({ stage: 'slow' }), 60)).toBe(0); const none = plan(); delete (none as { rate?: number }).rate; delete (none as { upTo?: number }).upTo; expect(wishOf(none, 60)).toBe(0)
  })
})

const PALLET: Load = { size: 'pallet', every: 30 } // 1.5 m³, 700 kg
const line = (id: string, n: number, more: Partial<LoadLine> = {}): LoadLine => ({ id, n, step: 1, m3: 0.1, kg: 10, rate: 1, have: 0, ...more })
const after = (lines: LoadLine[], load = PALLET, lead = 30) => { const by = new Map(changesFor(lines, load, lead).map((one) => [one.id, one.by])); return lines.map((one) => ({ ...one, n: one.n + (by.get(one.id) ?? 0) })) }
describe('how full', () => {
  it('counts room and weight apart, and says what nobody measured', () => {
    const { m3: _m3, ...flat } = line('b', 2); const full = fullOf([line('a', 6), flat, line('c', 0, { m3: 9 })], PALLET)
    expect(full.room).toBeCloseTo(0.4, 9); expect(full.weight).toBeCloseTo(80 / 700, 9); expect([full.noM3, full.noKg]).toEqual([1, 0])
  })
  it('leaves out what lasts longest, box by box, until it fits', () => {
    const lines = [line('fast', 10, { rate: 5 }), line('slow', 10, { rate: 0.1, step: 4 })], left = after(lines)
    expect(left.map((one) => one.n)).toEqual([10, 2]); expect(fullOf(left, PALLET).room).toBeLessThanOrEqual(1) // 20 are 2 m³; two boxes of four go
  })
  it('leaves out for the weight alone too', () => { const left = after([line('iron', 10, { m3: 0.01, kg: 100 })]); expect(left[0]!.n).toBe(7) })
  it('adds what runs out first, whole boxes, never past full', () => {
    const lines = [line('fast', 4, { rate: 1, step: 2 }), line('slow', 4, { rate: 0.1 })], more = after(lines)
    expect(more[0]!.n).toBe(10); expect(more[1]!.n - 4).toBeLessThanOrEqual(1); expect(fullOf(more, PALLET).room).toBeLessThanOrEqual(1 + 1e-9)
  })
  it('says how many run out before the next one', () => { expect(shortOf([line('a', 60), line('b', 59), line('c', 0, { rate: undefined })], 30, 30)).toBe(1) })
  it('does not add more than lasts another round, nor what is not measured or not wanted', () => {
    expect(changesFor([line('a', 80, { m3: 0.001, kg: 0.1 })], PALLET, 30)).toEqual([{ id: 'a', by: 10 }]) // 30 on the way and two rounds of 30
    const { kg: _kg, ...light } = line('b', 2); expect(changesFor([light, line('c', 0)], PALLET, 30)).toEqual([])
  })
})

describe('said on the box', () => {
  const made = () => new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), table: [GOODS], row: [row('Sofa', { size: '200 × 100 × 100 cm', weight: '50 kg' }), row('Lamp', {})] })
  const here = (box: Box, id: string) => { const table = box.one('table', 'goods')!, one = box.one('row', id)!; return { table, one, takes: takesOf(table, one) } }
  it('finds the columns for size and weight by their names', () => { const box = made(); expect(here(box, 'Sofa').takes).toEqual({ m3: 2, kg: 50 }); expect(here(box, 'Lamp').takes).toEqual({}) })
  it('keeps a number somebody types in a column of its own and leaves the words alone', () => {
    const box = made(); let { table, one } = here(box, 'Sofa'); sayTerm(box, { table, row: one }, 'm3', 'm³ a piece', 1.25)
    expect(here(box, 'Sofa').takes).toEqual({ m3: 1.25, kg: 50 }); expect(box.one('row', 'Sofa')!.values.size).toBe('200 × 100 × 100 cm')
    box.patch('table', 'goods', { stock: { ...box.one('table', 'goods')!.stock!, kg: 'weight' } }); ({ table, one } = here(box, 'Sofa')); sayTerm(box, { table, row: one }, 'kg', 'kg a piece', 44)
    expect(here(box, 'Sofa').takes.kg).toBe(44); expect(box.one('row', 'Sofa')!.values.weight).toBe('50 kg')
  })
  it('keeps who sends one, and lets it go', () => {
    const box = made(), of = () => loadOf({ table: box.one('table', 'goods')!, from: 'mill' }); sayLoad(box, box.one('table', 'goods')!, 'mill', { size: 'c40', every: 44.6 }); expect(of()).toEqual({ size: 'c40', every: 45 })
    sayLoad(box, box.one('table', 'goods')!, 'mill', undefined); expect(of()).toBeUndefined()
  })
})
