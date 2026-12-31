// @vitest-environment jsdom
// What somebody who comes from a spreadsheet tries on the first day: in and out, filling, another kind of field, sorting, messy files,
// what happened to a row, and who may see it.
import { beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Change, Field, Held, Person, Row, Shift, Table, View } from '../workspace/src/base/model.ts'
import { readNumber } from '../workspace/src/base/number.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { bare } from '../workspace/src/bare.ts'
import { sample } from '../workspace/src/sample.ts'
import { mayWrite, seenPast, told } from '../workspace/src/server/sight.ts'
import { bring, takeOut } from '../workspace/src/sheets-in/bring.ts'
import { keepTurned, lay, pull, turn } from '../workspace/src/tables/carry.ts'
import { goOn } from '../workspace/src/tables/fill.ts'
import { living } from '../workspace/src/fields/live.ts'
import { momentsOf, putBack, valuesAt } from '../workspace/src/tables/past.ts'
import { fromTable, fromWords, pasted, toWords } from '../workspace/src/tables/sheet.ts'
import { guess, makeFrom, study } from '../workspace/src/sheets-in/study.ts'
import { faultIn, groupsOf, readDay, rowsOf, say, setValue, tintOf, viewsOf } from '../workspace/src/fields/values.ts'

beforeEach(() => setLocale('en'))
const field = (id: string, type: Field['type'], part: Partial<Field> = {}): Field => ({ id, name: id, type, ...part })
const VIEW: View = { id: 'v', name: 'Everything', kind: 'grid', tests: [], sort: [], hidden: [] }
const TABLE = (...fields: Field[]): Table => ({ id: 't', name: 'T', one: 'Row', icon: 'Table2', order: 1, by: 'ann', at: 0, views: [VIEW], fields: [field('name', 'text'), ...fields] })
const ROW = (n: number, values: Record<string, unknown>, table = 't'): Row => ({ id: `r${n}`, table, order: n, values: { name: `n${n}`, ...values }, by: 'ann', at: 1, made: 1 })
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const open = (table: Table, rows: Record<string, unknown>[], more: Held = {}) => { const held = bare({ name: 'Team', currency: 'USD' }, { id: 'ann', name: 'Ann' }); const all: Held = { ...held, ...more, person: [...held.person!, PERSON('bob'), PERSON('gus', { access: 'guest' }), PERSON('scout', { agent: true })], table: [...held.table!, table], row: [...(held.row ?? []), ...rows.map((one, n) => ROW(n + 1, one))] }, box = new Box(memorySource(all), all); return { box, table, rows: () => box.all('row').filter((one) => one.table === 't' && !one.bin).sort((a, z) => a.order - z.order) } }
const OPTIONS = [{ id: 'o1', label: 'Open', tone: 'info' as const }, { id: 'o2', label: 'Done', tone: 'ok' as const }]

describe('in and out of a spreadsheet', () => {
  it.each([
    ['1<br>1.1', '1\n1.1'], ['a &amp; b', 'a & b'], ['<p><font face="Helvetica">With a<br>\nnewline and such</font></p>', 'With a\nnewline and such'], ['<b>bold</b> words', 'bold words'],
  ])('a cell of a copied table: %s', (html, is) => { expect(fromTable(`<table><tbody><tr><td>${html}</td><td>2</td></tr><tr><td>3</td><td>4</td></tr></tbody></table>`)).toEqual([[is, '2'], ['3', '4']]) })
  it('words that are no table are read as words', () => { expect(fromTable('<div>Not a table</div>')).toBeNull(); expect(pasted((type) => (type === 'text/html' ? '<div>x</div>' : type === 'text/plain' ? 'a\tb' : '')).cells).toEqual([['a', 'b']]) })
  it.each([
    ['"he""llo"\t"wo""rld"', [['he"llo', 'wo"rld']]], ['"hello\tworld"\tfoo', [['hello\tworld', 'foo']]], ['"start"\t"middle\npart"\t"end"', [['start', 'middle\npart', 'end']]],
    ['"\nnewline first"\tx', [['\nnewline first', 'x']]], ['5" pipe\t2', [['5" pipe', '2']]], ['a\tb\r\nc\td\r\n', [['a', 'b'], ['c', 'd']]], ['"never closed\tx', [['"never closed', 'x']]],
  ])('copied words: %j', (words, is) => { expect(fromWords(words)).toEqual(is) })
  it('what goes out comes back the same', () => { const cells = [['plain', 'tab\tin', 'line\nbreak'], ['"quoted"', '', ' space ']]; expect(fromWords(toWords(cells))).toEqual(cells) })
  it('one value into many cells, and a block past the last row makes rows; one undo takes it all back', () => {
    const { box, table, rows } = open(TABLE(field('n', 'number'), field('state', 'choice', { options: OPTIONS })), [{ n: 1 }, { n: 2 }, { n: 3 }])
    lay(box, table, table.fields, rows(), { top: 0, left: 1, end: 2, right: 1 }, [['1.250,50']], undefined, {}); expect(rows().map((one) => one.values.n)).toEqual([1250.5, 1250.5, 1250.5])
    box.undo(); expect(rows().map((one) => one.values.n)).toEqual([1, 2, 3])
    const laid = lay(box, table, table.fields, rows(), { top: 2, left: 0, end: 2, right: 0 }, [['a', '7', 'done'], ['b', '8', 'Waiting'], ['c', '9', 'waiting']], undefined, { state: 'o1' })
    expect(laid.added).toBe(2); expect(rows().map((one) => one.values.name)).toEqual(['n1', 'n2', 'a', 'b', 'c']); expect(rows()[2]!.values.state).toBe('o2')
    const now = box.one('table', 't')!; expect(rows().map((one) => say(box, now, one, now.fields[2]!)).slice(3)).toEqual(['Waiting', 'Waiting']); expect(now.fields[2]!.options).toHaveLength(3)
    box.undo(); expect(rows()).toHaveLength(3); expect(box.one('table', 't')!.fields[2]!.options).toHaveLength(2)
  })
})

describe('pulling the small square', () => {
  it.each([
    [[1, 2], 3, [3, 4, 5]], [[5], 2, [5, 5]], [[10, 8], 2, [6, 4]], [['Mon', 'Tue'], 3, ['Wed', 'Thu', 'Fri']], [['2026-01-31'], 2, ['2026-02-01', '2026-02-02']], [['2026-01-05', '2026-01-12'], 2, ['2026-01-19', '2026-01-26']], [['a', 'b'], 3, ['a', 'b', 'a']], [['Room 1'], 2, ['Room 2', 'Room 3']],
  ])('%j goes on', (from, n, is) => { expect(goOn(from, n)).toEqual(is) })
  it('fills a block, once undone', () => { const { box, table, rows } = open(TABLE(field('n', 'number')), [{ n: 1 }, { n: 2 }, {}, {}]); pull(box, table, table.fields, rows(), { top: 0, left: 1, end: 1, right: 1 }, { top: 0, left: 1, end: 3, right: 1 }, false); expect(rows().map((one) => one.values.n)).toEqual([1, 2, 3, 4]); box.undo(); expect(rows()[3]!.values.n).toBeUndefined() })
})

describe('another kind of field', () => {
  it('says what cannot come along before it does anything, and undo brings all of it back', () => {
    const { box, table, rows } = open(TABLE(field('x', 'text')), [{ x: '$1,200' }, { x: 'about 5' }, { x: '(30)' }, {}]), was = table.fields[1]!, turned = turn(box, table, was, { ...was, type: 'money' })
    expect(turned.lost).toBe(1); expect(turned.many).toBe(3); expect(rows()[0]!.values.x).toBe('$1,200')
    keepTurned(box, table, was, turned); expect(rows().map((one) => one.values.x)).toEqual([1200, undefined, -30, undefined]); expect(box.one('table', 't')!.fields[1]!.type).toBe('money')
    box.undo(); expect(rows().map((one) => one.values.x)).toEqual(['$1,200', 'about 5', '(30)', undefined]); expect(box.one('table', 't')!.fields[1]!.type).toBe('text')
  })
  it('words become choices, and choices words again', () => { const { box, table, rows } = open(TABLE(field('x', 'text')), [{ x: 'Red' }, { x: 'red' }, { x: 'Blue' }]), was = table.fields[1]!; keepTurned(box, table, was, turn(box, table, was, { ...was, type: 'choice' })); const now = box.one('table', 't')!, one = now.fields[1]!; expect(one.options).toHaveLength(2); keepTurned(box, now, one, turn(box, now, one, { ...one, type: 'text', options: undefined })); expect(rows().map((row) => row.values.x)).toEqual(['Red', 'Red', 'Blue']) })
})

describe('order', () => {
  const order = (type: Field['type'], all: unknown[], sort: View['sort'][number]) => { const { box, table, rows } = open(TABLE(field('x', type)), all.map((x) => (x === null ? {} : { x }))); return rowsOf(box, table, { ...VIEW, sort: [sort] }, rows()).map((one) => one.values.x ?? null) }
  it('nothing stands last both ways, or first when asked', () => { const all = [300, null, 100, 200]; expect(order('number', all, { field: 'x' })).toEqual([100, 200, 300, null]); expect(order('number', all, { field: 'x', down: true })).toEqual([300, 200, 100, null]); expect(order('number', all, { field: 'x', empty: 'first' })).toEqual([null, 100, 200, 300]); expect(order('number', all, { field: 'x', down: true, empty: 'first' })).toEqual([null, 300, 200, 100]) })
  it('words with figures in them stand as a person would count, and nought is not nothing', () => { expect(order('text', ['Room 10', 'Room 2', '', 'room 1'], { field: 'x' })).toEqual(['room 1', 'Room 2', 'Room 10', '']); expect(order('number', [2, 0, -10, null, 10.5], { field: 'x' })).toEqual([-10, 0, 2, 10.5, null]) })
  it('mixed values have one order, whichever way they came', () => { const all = ['b', 10, null, 'a', 2, '10', -1], once = order('text', all, { field: 'x' }); expect(order('text', [...all].reverse(), { field: 'x' }).map(String)).toEqual(once.map(String)) })
  it('groups by any field and colours by a rule', () => { const { box, table, rows } = open(TABLE(field('d', 'date'), field('n', 'number')), [{ d: '2026-01-04', n: 5 }, { d: '2026-01-20', n: 50 }, { d: '2026-03-01' }, {}]), groups = groupsOf(box, table, table.fields[1], rows(), 'None', false); expect(groups.map((one) => one.rows.length)).toEqual([2, 1, 1]); expect(rows().map((one) => tintOf(box, table, { ...VIEW, tints: [{ id: 'x', tests: [{ field: 'n', is: 'over', value: 10 }], tone: 'crit' }] }, one))).toEqual([undefined, 'crit', undefined, undefined]) })
})

describe('a messy file', () => {
  const nine = (odd: string) => [...Array.from({ length: 9 }, (_, n) => `${n + 11}`), odd]
  it.each([
    ['1 and 0 are figures', ['1', '0'], 'number'], ['one odd cell in ten', nine('foo'), 'number'], ['one in nine is too many', nine('foo').slice(1), 'text'], ['money in one writing', ['$1', '$1.00', '$2,000'], 'money'], ['yes and no', ['yes', 'no', 'yes', 'no'], 'check'], ['days', ['18/11/2026', '1/2/2026', '3/2/2026'], 'date'], ['postcodes keep their nought', ['01234', '02345', '03456'], 'text'],
  ])('%s', (_, values, is) => { expect(guess(values)).toBe(is) })
  it.each([['($1.23)', -1.23], ['($ 1.23)', -1.23], ['12,34,56', 123456], ['1.234.567,89', 1234567.89], ['1 234,5', 1234.5], ["1'234.50", 1234.5], ['€ -1,00', -1], ['USD 1,250', 1250], ['12.5 m', 12.5]])('an amount: %s', (said, is) => { expect(readNumber(said)).toBeCloseTo(is) })
  it.each([[''], ['()'], ['$'], ['NaN'], ['5 to 7'], ['3 or 4 days']])('no amount: %j', (said) => { expect(readNumber(said)).toBeNaN() })
  it('a day is read the way its whole column is written', () => { expect(readDay('12/11/94', 'dmy')).toBe('1994-11-12'); expect(readDay('12/11/94', 'mdy')).toBe('1994-12-11'); expect(readDay('31/02/2026')).toBeUndefined() })
  it('finds what is there twice and what only adds up; keeps odd cells beside', () => {
    const { box } = open(TABLE(), []), file = `Name,Amount\n${Array.from({ length: 10 }, (_, n) => `P${n},${n === 4 ? 'later' : `$${n}.50`}`).join('\n')}\nP1,$1.50\nTotal,$41`, found = study(box, { name: 'f', cells: file.split('\n').map((one) => one.split(',')) })!
    expect(found.columns.map((one) => one.type)).toEqual(['text', 'money']); expect(found.twins).toEqual([10]); expect(found.sums).toEqual([11])
    const table = bring(box, 'Money', file)!, rows = box.all('row').filter((one) => one.table === table.id); expect(rows).toHaveLength(11); expect(Object.values(rows.find((one) => Object.values(one.values).includes('P4'))!.values)).toContain('later'); expect(takeOut(box, table, rows)).toContain('later')
    box.undo(); expect(box.one('table', table.id)).toBeUndefined()
  })
  it('an Excel file with figures and typed amounts in one column', () => { const { box } = open(TABLE(), []), cells = [['A', 'B'], ...Array.from({ length: 11 }, (_, n) => [`x${n}`, n % 2 ? `${n + 1}000.125` : `${n + 1}.234,50 €`])], found = study(box, { name: 'f', cells, exact: true })!, table = makeFrom(box, { ...found, aside: '…' }), of = box.all('row').filter((one) => one.table === table.id).map((one) => one.values[table.fields[1]!.id]); expect(of.slice(0, 4)).toEqual([1234.5, 2000.125, 3234.5, 4000.125]); expect(table.fields).toHaveLength(2) })
  it('an agent brings one in with its own tool', () => {
    const box = new Box(memorySource(), sample()), said = act(box, 'scout', 'put_rows', { table: 'Harbour dues', sheet: 'Name,Owed,Since\nQuay,"1.200,50",3/2/2026\nMill,"80,00",28/2/2026', why: 'Asked to.' }); expect(said.wrong, said.text).toBeFalsy(); expect(said.text).toContain('with 2 rows'); expect(said.text).toContain('Since (date)')
    const more = act(box, 'scout', 'put_rows', { table: 'Tasks', sheet: 'Task\tState\tDue\nCall the quay\tdone\t2027-01-04\nCall the mill\tnever heard of\t', why: 'Asked to.' }); expect(more.wrong, more.text).toBeFalsy(); expect(more.text).toContain('2 rows in Tasks'); expect(more.text).toContain('row 2, State: “never heard of”')
  })
})

const step = (id: string, by: string, at: number, was: object | null, now: object | null): Change => ({ id, of: 'row', item: 'r1', by, at, was: was as Row | null, now: now as Row | null })
describe('what happened to a row', () => {
  const table = TABLE(field('n', 'number'), field('to', 'link', { to: 't' })), MINUTE = 60_000
  const log = [step('c1', 'ann', 1, null, { values: { n: 1 } }), step('c2', 'ann', 60 * MINUTE, { values: { n: 1 } }, { values: { n: 2 } }), step('c3', 'ann', 62 * MINUTE, { values: { n: 2 } }, { values: { n: 3 } }), step('c4', 'bob', 63 * MINUTE, { values: { n: 3, gone: 'secret' } }, { values: { n: 4 } }), step('c5', 'ann', 200 * MINUTE, { values: { n: 4 } }, { values: { n: 5 } }), step('c6', 'ann', 201 * MINUTE, { values: { n: 5 } }, { values: { n: 4 } })]
  it('one person in a few minutes is one moment, there and back is nothing', () => { const all = momentsOf(table, log); expect(all.map((one) => [one.by, one.how, one.bits.map((bit) => [bit.was, bit.now])])).toEqual([['bob', undefined, [[3, 4]]], ['ann', undefined, [[1, 3]]], ['ann', 'made', []]]); expect(valuesAt(ROW(1, { n: 4 }), all, all[1]!.id).n).toBe(3) })
  it('puts back one value and leaves the rest', () => { const { box, rows } = open(table, [{ n: 4 }]); setValue(box, rows()[0]!, 'name', 'Now'); putBack(box, rows()[0]!, { n: 3 }); expect(rows()[0]!.values).toMatchObject({ n: 3, name: 'Now' }) })
  it('never tells of a field that is gone, a linked row somebody may not see, or a row that is not theirs', () => {
    const { box } = open(table, [{ n: 4 }]), sales: Table = { ...TABLE(field('price', 'money')), id: 'sales' }
    box.put('table', sales); box.put('row', { ...ROW(9, {}, 'sales') }); const linked = [...log, step('c7', 'ann', 9e6, { values: { to: ['r9'] } }, { values: { to: ['r9', 'r1'] } })]
    expect(JSON.stringify(seenPast(box, 'bob', 'r1', linked))).not.toContain('secret'); expect(JSON.stringify(seenPast(box, 'ann', 'r1', linked))).toContain('r9'); expect(JSON.stringify(seenPast(box, 'gus', 'r1', linked))).not.toContain('r9'); expect(seenPast(box, 'gus', 'r9', linked)).toEqual([]); expect(seenPast(box, 'nobody', 'r1', linked)).toEqual([])
  })
  it('a browser keeps it, and an agent that opens the row reads it', async () => {
    const { box, rows } = open(table, [{ n: 1 }]); setValue(box, rows()[0]!, 'n', 2); await box.settled(); expect(await box.source.steps!('r1')).toHaveLength(1)
    const answer = await hands(new Request('http://x.test', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'open', arguments: { what: 'row/r1' } } }) }), 'scout', box); expect(await answer.text()).toContain('n from 1 to 2')
  })
})

describe('views of one’s own', () => {
  const mine: View = { ...VIEW, id: 'm', own: 'ann' }, table = { ...TABLE(), views: [VIEW, mine] }
  it('nobody else is shown it or changes it', () => {
    const { box } = open(table, []); expect(viewsOf(table, 'bob')).toEqual([VIEW]); expect(told(box, 'bob', 'table', table, table).views).toEqual([VIEW]); expect(told(box, 'ann', 'table', table, table).views).toHaveLength(2)
    const by = (who: string, views: View[]) => mayWrite(box, who, { of: 'table', was: table, now: { ...table, by: who, at: 9, views } })
    expect(by('bob', [VIEW])).not.toBe(true); expect(by('bob', [VIEW, { ...mine, name: 'Mine now' }])).not.toBe(true); expect(by('ann', [VIEW])).toBe(true); expect(by('bob', [{ ...VIEW, name: 'All' }, mine])).toBe(true); expect(by('ann', [mine])).not.toBe(true)
  })
})

describe('fields that live, and faults', () => {
  const shift = (id: string, start: number, end?: number): Shift => ({ id, who: 'ann', start, end, on: 'r1' }), bill = (id: string, state: Bill['state'], price: number): Bill => ({ id, way: 'in', number: id, who: 'Quay', lines: [{ id: 'l', words: 'x', count: 1, price }], tax: '0', currency: 'USD', sent: '2026-01-01', due: '2026-01-02', state, by: 'ann', at: 1, row: 'r1' })
  const HOUR = 3_600_000, on = (live: Field['live'], more: Partial<Field> = {}) => field('live', 'live', { live, ...more })
  it('hours move with a clock that runs; money comes from what was sent and paid', () => {
    const { box, rows } = open(TABLE(field('budget', 'money')), [{ budget: 1000 }], { shift: [shift('a', 0, 2 * HOUR), shift('b', 3 * HOUR)], bill: [bill('1', 'sent', 30000), bill('2', 'paid', 10000), bill('3', 'draft', 99900)] }), row = rows()[0]!
    expect(living(box, row, on('hours'), 4 * HOUR).value).toBeCloseTo(3); expect(living(box, row, on('hours'), 5 * HOUR).value).toBeCloseTo(4); expect(living(box, row, on('cost', { rate: 50, of: 'budget' }), 4 * HOUR)).toMatchObject({ value: 150, of: 1000, part: .15 }); expect(living(box, row, on('left', { rate: 50, of: 'budget' }), 4 * HOUR).value).toBe(850); expect(living(box, row, on('invoiced')).value).toBe(400); expect(living(box, row, on('paid')).value).toBe(100)
  })
  it('its money is for whoever sees all money', () => { const { box, rows } = open(TABLE(), [{}], { bill: [bill('1', 'sent', 30000)] }), bob = { me: 'bob', one: box.one.bind(box), all: box.all.bind(box) } as unknown as Box; expect(living(box, rows()[0]!, on('invoiced')).value).toBe(300); expect(living(bob, rows()[0]!, on('invoiced')).value).toBeUndefined() })
  it('a sum that cannot be worked out says why', () => { const { box, table, rows } = open(TABLE(field('a', 'number'), field('s', 'sum', { sum: '{a} / 0' }), field('u', 'sum', { sum: '{Nope} + 1' }), field('ok', 'sum', { sum: '{a} + 1' })), [{ a: 2 }]), why = (n: number) => faultIn(box, table, rows()[0]!, table.fields[n]!)?.why; expect(why(2)).toBe('nought'); expect(why(3)).toBeTruthy(); expect(why(4)).toBeUndefined() })
  it('the first and the last of words', () => { const { box, table, rows } = open(TABLE(field('a', 'text'), field('s', 'sum', { sum: 'MIN({a})' })), [{ a: 'kg' }]); expect(say(box, table, rows()[0]!, table.fields[2]!)).toBe('kg') })
})
