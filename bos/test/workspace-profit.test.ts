// What a sale earned: lot by lot, line by line, with returns, unknown costs and people who may not see them.
import { beforeAll, describe, expect, it } from 'vitest'
import type { Batch, Bill, Held, House, Kind, Order, Row, Table, Trip } from '../workspace/src/base/model.ts'
import type { World } from '../workspace/src/base/line.ts'
import { earnedOf, heapsBy, sumUp, within } from '../workspace/src/profit/earned.ts'

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00`).getTime()
export const world = (held: Held): World => ({ all: (of: Kind) => (held[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never })
const by = { by: 'ann', at: 1 }
const TABLE = { ...by, id: 'goods', name: 'Goods', one: 'thing', icon: 'Box', order: 1, views: [], stock: { field: 'left', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'left', name: 'Left', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money' }] } as unknown as Table
const row = (id: string, lots = true) => ({ ...by, id, table: 'goods', order: 1, made: 1, values: { name: id }, ...(lots ? { lots: { by: 'first', at: 0, on: '2026-01-01' } } : {}) }) as unknown as Row
const batch = (id: string, of: string, cents: number | undefined, came = '2026-01-01'): Batch => ({ ...by, id, row: of, code: '', came, ...(cents === undefined ? {} : { cents }) })
const trip = (id: string, of: string, from: string, what: Trip['do'], n: number, day: string, more: Partial<Trip> = {}): Trip => ({ id, row: of, batch: from, do: what, n, on: day, at: at(day), by: 'ann', ...more })
const order = (id: string, lines: [stock: string | undefined, count: number, price: number][], day: string, more: Partial<Order> = {}): Order => ({ id, number: id.toUpperCase(), who: 'Alder', lines: lines.map(([stock, count, price], n) => ({ id: `l${n + 1}`, words: stock ?? 'Work', count, price, tax: '0', ...(stock ? { stock } : {}) })), currency: 'USD', state: 'over', steps: [{ id: 's', to: 'over', by: 'ann', at: at(day) }], by: 'ann', at: at(day), ...more })
const house = { id: 'house', currency: 'USD' } as House
const see = (held: Held, costs = true) => earnedOf(world({ house: [house], table: [TABLE], ...held }), { costs })

describe('what a sale earned', () => {
  // Two lots: three at 10.00 and five at 14.00. The first line takes the old ones, the second the rest of them and the new ones.
  const lots: Held = { row: [row('lamp')], batch: [batch('old', 'lamp', 1000), batch('new', 'lamp', 1400, '2026-01-05')], trip: [trip('i1', 'lamp', 'old', 'in', 3, '2026-01-01'), trip('i2', 'lamp', 'new', 'in', 5, '2026-01-05'), trip('o1', 'lamp', 'old', 'out', 3, '2026-01-10', { order: 'a' }), trip('o2', 'lamp', 'new', 'out', 1, '2026-01-10', { order: 'a', at: at('2026-01-10') + 1 })] }
  it('two lines of one thing each take the cost of their own lots', () => {
    const { facts, stock, first, came } = see({ ...lots, order: [order('a', [['lamp', 2, 3000], ['lamp', 2, 3000]], '2026-01-10')] })
    expect(facts.map((one) => [one.line, one.net, one.cost])).toEqual([['l1', 6000, 2000], ['l2', 6000, 2400]]); expect(sumUp(facts)).toMatchObject({ net: 12000, cost: 4400, earned: 7600, share: 63 }); expect([stock, first + came]).toEqual([5600, 10000])
  })
  it('tax and a discount on everything are not earned', () => { const [one] = see({ ...lots, order: [order('a', [['lamp', 4, 3000]], '2026-01-10', { off: { percent: '10' }, taxIn: true, lines: [{ id: 'l1', words: 'Lamp', count: 4, price: 3000, tax: '20', stock: 'lamp' }] })] }).facts; expect(one).toMatchObject({ net: 9000, tax: 1800, cost: 4400 }) })
  const back = (shelf: boolean, by = 'mai'): Held => ({ ...lots, trip: [...lots.trip!, ...(shelf ? [trip('b1', 'lamp', 'new', 'in', 1, '2026-02-02', { order: 'a', undoes: 'o2' })] : [])], order: [order('a', [['lamp', 4, 3000]], '2026-01-10', { by: 'tess', back: [{ id: 'r', by, at: at('2026-02-02', 11), lines: [{ line: 'l1', count: 1 }] }] })] })
  it('a return counts on the day it came back, and off whoever sold it', () => {
    const { facts } = see(back(true)); expect(facts.map((one) => [one.day, one.seller, one.n, one.net, one.cost])).toEqual([['2026-01-10', 'tess', 4, 12000, 4400], ['2026-02-02', 'tess', -1, -3000, -1400]])
    expect(sumUp(within(facts, '2026-01-01', '2026-01-31'))).toMatchObject({ net: 12000, earned: 7600 }); expect(sumUp(within(facts, '2026-02-01', '2026-02-28'))).toMatchObject({ sold: 0, back: 3000, net: -3000, earned: -1600 })
    expect(heapsBy(facts, (one) => one.seller).map((one) => [one.id, one.net])).toEqual([['tess', 9000]])
  })
  it('what came back broken still cost us', () => expect(sumUp(see(back(false)).facts)).toMatchObject({ net: 9000, cost: 4400, earned: 4600 }))
  it('an unknown cost earns nothing and is said by itself', () => {
    const { facts } = see({ row: [row('lamp'), row('vase', false)], batch: [batch('old', 'lamp', undefined)], trip: [trip('i', 'lamp', 'old', 'in', 2, '2026-01-01'), trip('o', 'lamp', 'old', 'out', 1, '2026-01-10', { order: 'a' })], order: [order('a', [['lamp', 1, 500], ['vase', 1, 700], [undefined, 1, 900]], '2026-01-10')] })
    expect(facts.map((one) => [one.cost, !!one.blind])).toEqual([[undefined, true], [undefined, true], [0, false]]); expect(sumUp(facts)).toMatchObject({ net: 2100, blind: 1200, cost: 0, earned: 900 })
  })
  it('the keys are absent for whoever may not see them, not zero', () => { const { facts, losses } = see(back(true), false), sums = sumUp(facts, false); expect(facts.some((one) => 'cost' in one || 'blind' in one)).toBe(false); expect(['cost', 'earned', 'share'].filter((key) => key in sums)).toEqual([]); expect(losses).toEqual([]); expect(sums.net).toBe(9000) })
  it('work is not said to keep all of its price: nobody knows what stays of it, and it does not lift what stays of the goods', () => {
    const work = see({ order: [order('w', [[undefined, 1, 90_000]], '2026-01-10')], bill: [{ ...by, id: 'b', way: 'in', number: 'INV-1', who: 'Alder', lines: [{ id: 'l1', words: 'Design', count: 1, price: 50_000 }], tax: '0', currency: 'USD', sent: '2026-01-11', due: '2026-02-11', state: 'sent' } as unknown as Bill] }).facts
    expect(work.map((one) => [one.net, one.cost, one.work])).toEqual([[90_000, 0, true], [50_000, 0, true]])
    expect(sumUp(work)).toMatchObject({ work: 140_000, earned: 140_000 }); expect(sumUp(work).share).toBeUndefined()
    const both = see({ ...lots, order: [order('a', [['lamp', 2, 3000], ['lamp', 2, 3000], [undefined, 1, 90_000]], '2026-01-10')] }).facts
    expect(sumUp(both)).toMatchObject({ net: 102_000, work: 90_000, cost: 4400, earned: 97_600, share: 63 })
    expect(see({ order: [order('w', [[undefined, 1, 90_000]], '2026-01-10')] }, false).facts.some((one) => 'work' in one)).toBe(false)
  })
  it('a set of nothing but work is work, and one with goods in it is not', () => {
    const jobs = { ...TABLE, id: 'jobs', stock: undefined } as unknown as Table, job = (id: string) => ({ ...row(id, false), table: 'jobs' }) as Row, line = (parts: string[]) => ({ id: 'l1', words: 'Set', count: 1, price: 50_000, tax: '0', stock: 'set', parts: parts.map((one) => ({ row: one, n: 1 })) })
    const sold = (parts: string[]) => earnedOf(world({ house: [house], table: [TABLE, jobs], row: [row('lamp'), job('set'), job('fit'), job('wire')], order: [{ ...order('a', [], '2026-01-10'), lines: [line(parts)] } as Order] }), { costs: true }).facts[0]!
    expect(sold(['fit', 'wire'])).toMatchObject({ work: true, cost: 0 }); expect(sold(['fit', 'lamp']).work).toBeUndefined()
  })
  it('a hand-over that was taken back and done again counts once', () => {
    const trips = [...lots.trip!.slice(0, 3), trip('u', 'lamp', 'old', 'in', 3, '2026-01-11', { order: 'a', undoes: 'o1' }), trip('o3', 'lamp', 'old', 'out', 3, '2026-01-12', { order: 'a' })]
    expect(sumUp(see({ ...lots, trip: trips, order: [order('a', [['lamp', 3, 3000]], '2026-01-12')] }).facts)).toMatchObject({ cost: 3000, earned: 6000 })
  })
  it('a cost put right later is a line of its own on its day, and the stock still adds up', () => {
    const { losses, stock, first, came, facts } = see({ ...lots, trip: [...lots.trip!, trip('c', 'lamp', 'old', 'cost', 0, '2026-03-01', { cents: 1200, why: 'freight' }), trip('n', 'lamp', 'new', 'count', -1, '2026-03-02')], order: [order('a', [['lamp', 4, 3000]], '2026-01-10')] })
    expect(losses.map((one) => [one.is, one.day, one.cents])).toEqual([['count', '2026-03-02', 1400], ['fixed', '2026-03-01', 600]]); expect(first + came - sumUp(facts).cost! - losses.reduce((n, one) => n + one.cents, 0)).toBe(stock)
  })
  it('an order that is not handed over has earned nothing yet', () => expect(see({ ...lots, order: [order('a', [['lamp', 1, 3000]], '2026-01-10', { state: 'ready' })] }).facts).toEqual([]))
})

describe('the year of the made-up shop', () => {
  let all: World
  beforeAll(async () => { const { shop } = await import('../workspace/src/sample/shop/open.ts'), start = await shop({ now: at('2026-12-24', 15) }); all = world(((start as { held?: Held }).held ?? start) as Held) }, 60_000)
  it('what came less what was sold and lost is what lies on the shelves, to the cent', () => {
    const { facts, losses, stock, first, came } = earnedOf(all), sums = sumUp(facts)
    expect(facts.length).toBeGreaterThan(1000); expect(sums.blind).toBe(0); expect(first + came - sums.cost! - losses.reduce((n, one) => n + one.cents, 0)).toBe(stock)
    expect(sums.share).toBeGreaterThan(20); expect(sums.share).toBeLessThan(80)
  })
  it('however it is heaped, it is the same money', () => { const { facts } = earnedOf(all), sums = sumUp(facts); for (const of of [(one: { row?: string }) => one.row ?? '', (one: { channel: string }) => one.channel, (one: { seller: string }) => one.seller, (one: { id: string }) => one.id]) expect(heapsBy(facts, of as never).reduce((n, one) => n + one.earned!, 0)).toBe(sums.earned) })
})
