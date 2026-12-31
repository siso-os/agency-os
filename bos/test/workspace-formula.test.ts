// What a worked-out field can say: figures, days, words, linked rows both ways, and what it says when it cannot be read.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Field, Table } from '../workspace/src/base/model.ts'
import { bare } from '../workspace/src/bare.ts'
import { FUNCTIONS, faultOf, workOut, type Value } from '../workspace/src/fields/formula.ts'
import { kindOf, makeRow, namesFor, read, rename, rowsOf, say, setValue } from '../workspace/src/fields/values.ts'

beforeEach(() => setLocale('en'))
const held: Record<string, Value> = { Price: 12.5, Count: 4, Name: 'Northline', From: '2026-02-01', Until: '2026-03-03', Paid: true, Nothing: null, Hours: [2, 3.5, null, 4], State: ['Done', 'Open', 'Open', 'done'], Days: ['2026-03-01', '2026-01-15'] }
const on = (text: string) => workOut(text, (path) => held[path])

describe('a formula', () => {
  it.each([
    ['{Price} * ({Count} + 1) - 2', 60.5], ['-{Count} + 10', 6], ['2 + 3 * 4', 14], ['10 - 4 - 3', 3], ['20 / 4 / 5', 1], ['{Price} * 20%', 2.5], ['.5 * 2', 1],
    ['"Room " & {Count}', 'Room 4'], ['{Name} & ", " & {Price}', 'Northline, 12.5'], ['.1 + .2 & ""', '0.3'], ['{Name} & " from " & {From}', 'Northline from 1 Feb 2026'], ['LEFT({From}, 4)', '2026'],
    ['IF({Price} > 10, "dear", "cheap")', 'dear'], ['if({Nothing}, 1, 2)', 2], ['IF({Count} = 0, 0, {Price} / {Count})', 3.125], ['IF({Nothing} = "", "none")', 'none'], ['{Nothing} = 0', false], ['AND({Paid}, {Count} >= 4)', true], ['NOT({Paid})', false], ['{Name} = "NORTHLINE"', true], ['{Name} <> "x"', true], ['1 < 2 = TRUE', true],
    ['SUM({Hours})', 9.5], ['SUM({Hours}, {State} = "Done")', 6], ['COUNT({State}, {State} = "open") / COUNT({State})', .5], ['AVG({Hours})', 9.5 / 3], ['MAX({Hours})', 4], ['MIN({Days})', '2026-01-15'], ['MAX({Days})', '2026-03-01'], ['JOIN({State}, " + ")', 'Done + Open + Open + done'], ['{Hours} * 2', 19],
    ['{Until} - {From}', 30], ['{From} + 30', '2026-03-03'], ['{Until} - 2', '2026-03-01'], ['DAYS({From}, {Until})', 30], ['WORKDAYS({From}, {Until})', 22], ['MONTHS("2026-01-31", 1)', '2026-02-28'], ['MONTHS({From}, -2)', '2025-12-01'], ['YEAR({From}) * 100 + MONTH({From})', 202602], ['WEEKDAY("2026-12-23")', 3], ['{From} < {Until}', true], ['{Until} - {Nothing}', null],
    ['ROUND(2.675, 2)', 2.68], ['ROUND(-2.5)', -3], ['ROUND(1234, -2)', 1200], ['UP(9 / 8)', 2], ['DOWN(-1.5)', -2], ['REST(135, 60)', 15], ['LEFT({Name}, 5)', 'North'], ['RIGHT({Name}, 4)', 'line'], ['UPPER("việt")', 'VIỆT'], ['LENGTH("é")', 1], ['HAS({Name}, "NORTH")', true], ['COUNT({State}, HAS({State}, "do"))', 2], ['EMPTY({Nothing})', true], ['EMPTY(0)', false], ['COUNT({State}, OR({State} = "open", {Hours} > 3))', 3],
  ] as [string, Value][])('%s', (text, wanted) => { const got = on(text); if (typeof wanted === 'number') expect(got).toBeCloseTo(wanted, 9); else expect(got).toBe(wanted) })
  it('comes to nothing, and never to a wrong figure, when it cannot be worked out', () => { for (const wrong of ['{Price} *', '1 / 0', '(2 + 3', 'alert(1)', '{Gone} + 1', '{Name} * 2', '', '1 2', 'SUM()', '{Price} ** 2', 'constructor(1)', '__proto__']) expect(on(wrong), wrong).toBeNull() })
  it('says what is wrong, and what was probably meant', () => {
    const names = ['Price', 'Count', 'Lines.Amount']
    expect(faultOf('{Pric} * 2', names)).toEqual({ why: 'field', at: 'Pric', near: 'Price' }); expect(faultOf('SUN({Count})', names)).toEqual({ why: 'function', at: 'SUN', near: 'SUM' }); expect(faultOf('Price * 2', names)?.why).toBe('field')
    expect(faultOf('{Count} +', names)?.why).toBe('end'); expect(faultOf('(1 + 2', names)?.why).toBe('bracket'); expect(faultOf('1 + 2)', names)?.why).toBe('bracket'); expect(faultOf('IF({Count})', names)).toMatchObject({ why: 'few', at: 'IF' }); expect(faultOf('{Count} ~ 2', names)?.why).toBe('sign'); expect(faultOf('SUM({lines.amount}) * 2', names)).toBeNull()
  })
  it('shows an example for every function that it can read itself', () => { for (const [name, one] of Object.entries(FUNCTIONS)) { expect(one.how.startsWith(`${name}(`), name).toBe(true); expect(faultOf(one.how.replace(/\{[^}]+\}/g, '{Count}'), ['Count']), one.how).toBeNull() } })
  it('knows today', () => { vi.useFakeTimers({ now: new Date(2026, 1, 28, 23, 30) }); expect(on('TODAY() + 1')).toBe('2026-03-01'); vi.useRealTimers() })
})

describe('a formula in a table', () => {
  const field = (id: string, name: string, type: Field['type'], part: Partial<Field> = {}): Field => ({ id, name, type, ...part })
  async function shop() {
    const box = await Box.open(memorySource(), () => bare()), table = (id: string, name: string, fields: Field[]): Table => box.put('table', { id, name, icon: 'Table2:info', one: name, order: 1, by: 'me', at: 0, fields, views: [{ id: 'all', name: 'All', kind: 'grid', tests: [], sort: [], hidden: [] }] })
    table('orders', 'Orders', [field('no', 'Number', 'text'), field('all', 'Total', 'sum', { sum: 'SUM({Lines.Amount})', currency: 'USD' }), field('open', 'To pack', 'sum', { sum: 'COUNT({Lines}, NOT({Lines.Packed}))' }), field('last', 'Last day', 'sum', { sum: 'MAX({Lines.Day})' }), field('says', 'Says', 'sum', { sum: 'IF({To pack} > 0, {To pack} & " left", "ready")' })])
    table('lines', 'Lines', [field('what', 'What', 'text'), field('of', 'Order', 'link', { to: 'orders' }), field('n', 'Count', 'number'), field('each', 'Each', 'money'), field('sum', 'Amount', 'sum', { sum: '{Count} * {Each}' }), field('packed', 'Packed', 'check'), field('day', 'Day', 'date'), field('share', 'Share', 'sum', { sum: '{Amount} / SUM({Order.Total})' })])
    const orders = () => box.one('table', 'orders')!, lines = () => box.one('table', 'lines')!, order = makeRow(box, orders(), { no: 'A-1' }), one = makeRow(box, lines(), { what: 'Lamp', of: [order.id], n: 2, each: 30, packed: true, day: '2026-03-01' }); makeRow(box, lines(), { what: 'Desk', of: [order.id], n: 1, each: 40, day: '2026-03-09' }); makeRow(box, lines(), { what: 'Loose', n: 9, each: 9 })
    return { box, orders, lines, order, one, at: (id: string) => read(box, orders(), box.one('row', order.id)!, orders().fields.find((f) => f.id === id)!) }
  }
  it('adds up the rows that point here, and reads through a link the other way', async () => {
    const { box, at, lines, one, orders, order } = await shop()
    expect([at('all'), at('open'), at('last'), at('says')]).toEqual([100, 1, '2026-03-09', '1 left']); expect(read(box, lines(), one, lines().fields.at(-1)!)).toBeCloseTo(.6)
    setValue(box, box.one('row', one.id)!, 'n', 4); expect(at('all')).toBe(160); box.patch('row', one.id, { bin: 1 }); expect(at('all')).toBe(40); expect(say(box, orders(), box.one('row', order.id)!, orders().fields[1]!)).toBe('$40')
    expect(orders().fields.map((f) => kindOf(box, orders(), f))).toEqual(['words', 'figure', 'figure', 'day', 'words'])
  })
  it('goes with its names when a field or a table is called something else', async () => {
    const { box, at, orders, lines } = await shop()
    rename(box, lines(), 'Amount due', lines().fields[4]); expect(orders().fields[1]!.sum).toBe('SUM({Lines.Amount due})'); expect(lines().fields.at(-1)!.sum).toBe('{Amount due} / SUM({Order.Total})')
    rename(box, orders(), 'All of it', orders().fields[1]); expect(lines().fields.at(-1)!.sum).toBe('{Amount due} / SUM({Order.All of it})'); rename(box, lines(), 'Items'); expect(orders().fields[2]!.sum).toBe('COUNT({Items}, NOT({Items.Packed}))'); expect(at('all')).toBe(100); expect(at('says')).toBe('1 left')
    box.undo(); expect(lines().name).toBe('Lines'); expect(at('open')).toBe(1)
  })
  it('ends in nothing when formulas go round in a circle, and offers only names that are there', async () => {
    const { box, orders, order } = await shop(), round = [...orders().fields, field('x', 'X', 'sum', { sum: '{Y} + 1' }), field('y', 'Y', 'sum', { sum: '{X} + 1' })]
    box.patch('table', 'orders', { fields: round }); expect(() => read(box, orders(), box.one('row', order.id)!, round.at(-1)!)).not.toThrow()
    expect(namesFor(box, orders(), 'all')).toEqual(expect.arrayContaining(['Number', 'To pack', 'Lines', 'Lines.Amount', 'Lines.Order'])); expect(namesFor(box, orders(), 'all')).not.toContain('Total')
  })
  it('sorts by what it comes to', async () => { const { box, lines } = await shop(); expect(rowsOf(box, lines(), { ...lines().views[0]!, sort: [{ field: 'sum', down: true }] }, box.all('row')).map((row) => row.values.what)).toEqual(['Loose', 'Lamp', 'Desk']) })
})
