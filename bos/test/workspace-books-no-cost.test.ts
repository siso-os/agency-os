// Goods sold with no known cost: the profit page, the balance sheet and the cash flow say one and the same result, the sheet names the amount, and the journal keeps the sale as it was.
import { describe, expect, it } from 'vitest'
import type { Held, Kind } from '../workspace/src/base/model.ts'
import type { World } from '../workspace/src/base/line.ts'
import { entriesOf, nextRuns } from '../workspace/src/books/journal.ts'
import { useB } from '../workspace/src/books/say.ts'
import { flowOf, sheetOf } from '../workspace/src/books/sheet.ts'
import { flowParts, haveOf } from '../workspace/src/books/told.ts'
import { periodOf } from '../workspace/src/profit/period.ts'
import { during, piecesOf, totalsOf } from '../workspace/src/profit/statement.ts'

type B = ReturnType<typeof useB>
const at = (day: string) => new Date(`${day}T12:00`).getTime(), TODAY = '2026-12-31', words = new Proxy({}, { get: (_all, key) => String(key) }) as B
const world = (held: Held): World => ({ all: (of: Kind) => (held[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never })
/** One bottle for 100 and a tenth of tax, and a rent of 20. `one`: what 1 is in the smallest coin. */
function shop(currency: string, one: number, more: object = {}, line: object = {}): Held {
  const sold = '2026-12-20'
  return {
    house: [{ id: 'house', currency, lang: 'en', book: { on: '2025-12-31', cash: 0, bank: 0 }, ledger: { on: true } }],
    table: [{ id: 't', name: 'Wine', order: 1, views: [], fields: [{ id: 'n', name: 'N', type: 'text' }, { id: 's', name: 'S', type: 'number' }, { id: 'c', name: 'C', type: 'money' }], stock: { field: 's', cost: 'c', moves: [] } }],
    row: [{ id: 'w', table: 't', values: { n: 'Bottle' }, order: 1, by: 'me', made: at('2026-12-01') }],
    order: [{ id: 'o', number: '1', who: 'Guest', state: 'over', steps: [{ to: 'over', at: at(sold), by: 'me' }], lines: [{ id: 'l', words: 'Bottle', count: 1, price: 110 * one, tax: '10', stock: 'w', ...line }], taxIn: true, currency, by: 'me', at: at(sold) }],
    bill: [{ id: 'r', way: 'out', number: 'R', who: 'Landlord', heap: 'Rent', lines: [{ id: 'x', words: 'Rent', count: 1, price: 20 * one }], tax: '0', currency, sent: sold, due: sold, state: 'paid', paid: sold, by: 'me', at: at(sold) }],
    ...more,
  } as unknown as Held
}
const read = (held: Held, day = TODAY) => { const here = world(held), entries = entriesOf(here, day), pieces = piecesOf(here, undefined, undefined, undefined, day).pieces; return { here, entries, pieces, sheet: sheetOf(here, entries, day), profit: totalsOf(pieces.filter((one) => one.day <= day)).profit } }

describe.each([['VND', 100_000], ['EUR', 100]])('sold with no known cost, in %s', (currency, one) => {
  it('is not earned on either page, and the sheet names it', () => {
    const { sheet, profit } = read(shop(currency, one))
    expect(profit).toBe(-20 * one); expect(sheet.year).toBe(profit); expect(sheet.result).toBe(profit); expect(sheet.blind).toBe(100 * one)
    // What is ours is what we have less what we owe, whatever it is called.
    expect(sheet.own).toBe(80 * one); expect(sheet.has).toBe(sheet.owes + sheet.own); expect(sheet.off).toBe(0)
    const own = haveOf(words, [sheet]).find((part) => part.id === 'own')!.rows; expect(own.find((row) => row.id === 'blind')).toMatchObject({ name: 'blind', all: [100 * one], path: ['profit', 'profit', 'blind'] })
    expect(own.filter((row) => !row.sum).reduce((n, row) => n + row.all[0]!, 0)).toBe(own.find((row) => row.sum)!.all[0])
  })
  it('the way from the profit to the money says the same profit, and still adds up', () => {
    const { here, entries, pieces } = read(shop(currency, one)), month = periodOf('2026-12')!, flow = flowOf(here, entries, month)
    expect(flow.why.slice(0, 2)).toEqual([{ id: 'profit', name: '', cents: totalsOf(during(pieces, month)).profit }, { id: 'blind', name: '', cents: 100 * one }]); expect(flow.first + flow.why.reduce((n, each) => n + each.cents, 0)).toBe(flow.last)
    expect(flowParts(words, [flow])[1]!.rows.find((row) => row.id === 'blind')).toMatchObject({ name: 'blind', all: [100 * one] })
  })
  it('the journal, and so what the accountant is given, keeps the whole sale and names no cost', () => {
    const { entries } = read(shop(currency, one)); expect(entries.find((each) => each.paper === 'sale/o')!.lines).toEqual([['customers', 110 * one], ['sales', -100 * one], ['tax', -10 * one]]); expect(entries.some((each) => each.paper.startsWith('cost/'))).toBe(false)
  })
  /** One bottle that came on the 1st, and left with the order. `cents`: what it cost, once somebody says so. */
  const shelf = (cents?: number) => ({ row: [{ id: 'w', table: 't', values: { n: 'Bottle' }, order: 1, by: 'me', made: 1, lots: { by: 'first', at: 0, on: '2025-12-31' } }], batch: [{ id: 'b', row: 'w', code: 'B', came: '2026-12-01', ...(cents === undefined ? {} : { cents }), by: 'me', at: at('2026-12-01') }], trip: [{ id: 'in', row: 'w', batch: 'b', do: 'in', n: 1, on: '2026-12-01', at: at('2026-12-01'), by: 'me' }, { id: 'out', row: 'w', batch: 'b', do: 'out', n: 1, on: '2026-12-20', at: at('2026-12-20'), by: 'me', order: 'o', line: 'l' }] })
  it('once the cost is said the line is gone, and the sale is earned less its cost', () => {
    expect(read(shop(currency, one, shelf())).sheet.blind).toBe(100 * one)
    const { sheet, profit } = read(shop(currency, one, shelf(60 * one))); expect(sheet.blind).toBe(0); expect(profit).toBe(20 * one); expect(sheet.year).toBe(profit); expect(sheet.off).toBe(0); expect(haveOf(words, [sheet]).flatMap((part) => part.rows).some((row) => row.id === 'blind')).toBe(false)
  })
  it('sold last year it is in no year: not in this one, nor in those before', () => {
    const { sheet, profit } = read(shop(currency, one), '2027-01-05'); expect([sheet.earlier, sheet.year, sheet.blind]).toEqual([-20 * one, 0, 100 * one]); expect(profit).toBe(-20 * one); expect(sheet.off).toBe(0)
  })
  it('written down at night it says the same', () => {
    const held = shop(currency, one), kept = { ...held, journal: nextRuns(world(held), TODAY, 'me', 1) } as Held; expect(read(kept).sheet).toEqual(read(held).sheet)
  })
  it('work has no cost to know: it is earned', () => { const { sheet, profit } = read(shop(currency, one, {}, { stock: undefined })); expect([sheet.year, sheet.blind]).toEqual([80 * one, 0]); expect(profit).toBe(80 * one) })
})
