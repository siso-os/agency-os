// @vitest-environment jsdom
// Any sheet into any table: what a column holds is read from its cells, what is doubtful is asked, a line that cannot come in is named and the others go,
// and the file with only those lines doubles nothing when it is brought again.
import { beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Field, Row, Table } from '../workspace/src/base/model.ts'
import { linesIn, takeBack } from '../workspace/src/goods/file.ts'
import { cellsOf } from '../workspace/src/sheets-in/bring.ts'
import { answersOf } from '../workspace/src/tables/doubts.tsx'
import { doing, keyOf, leftFile, matched, planInto, rawToCents, runInto, tableFor, type Into } from '../workspace/src/sheets-in/into.ts'
import { guess, study, type Studied } from '../workspace/src/sheets-in/study.ts'

beforeEach(() => { setLocale('en') })
const field = (id: string, type: Field['type'], more: Partial<Field> = {}): Field => ({ id, name: id[0]!.toUpperCase() + id.slice(1), type, ...more })
const table = (id: string, fields: Field[], more: Partial<Table> = {}): Table => ({ id, name: id, icon: 'Table2', one: 'Row', order: 1, fields, views: [], by: 'me', at: 0, ...more })
const PEOPLE = table('people', [field('name', 'text'), field('email', 'email'), field('phone', 'phone'), field('since', 'date'), field('kind', 'choice', { options: [{ id: 'a', label: 'Shop', tone: 'info' }] }), field('owes', 'money', { currency: 'EUR' }), field('town', 'link', { to: 'towns' })]), TOWNS = table('towns', [field('name', 'text')])
const row = (id: string, of: string, values: Row['values']): Row => ({ id, table: of, order: 1, values, by: 'me', at: 1, made: 1 })
const open = (rows: Row[] = [], tables = [PEOPLE, TOWNS]) => new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), table: tables, row: [row('t1', 'towns', { name: 'Harrowby' }), ...rows] })
const sheet = (box: Box, text: string): Studied => study(box, { name: 's', cells: cellsOf(text) })!
const plan = (box: Box, found: Studied, more: Partial<Into> = {}, into = 'people') => { const at = box.one('table', into)!, to = matched(at, found.columns), key = keyOf(at, found, to); return planInto(box, at, found, { to, ...(key === undefined ? {} : { key }), grow: true, ...more }) }
const count = (box: Box, of = 'people') => box.all('row').filter((one) => one.table === of && !one.bin).length

describe('what a column holds', () => {
  it.each<[string, string[], string]>([
    ['pictures by where they stand', ['https://a.example/1.jpg', 'https://a.example/2.PNG?w=2', 'https://a.example/3.webp'], 'picture'], ['pages are no pictures', ['https://a.example/1', 'https://a.example/2.html'], 'url'],
    ['a phone without a heading', ['0912 345 678', '+44 20 7946 0401', '(020) 7946 0402'], 'phone'], ['money of any place', ['1.234,50 €', '12,00 €'], 'money'], ['days among each other', ['03/04/2026', '28/04/2026'], 'date'],
  ])('%s', (_, values, is) => { expect(guess(values)).toBe(is) })
  it('a day that is in no calendar makes no phone of the column', () => { expect(guess(['03/04/2026', '05/06/2026', '30/02/2026', '07/08/2026'])).toBe('text'); expect(doubt(['03/04/2026', '05/06/2026', '30/02/2026', '07/08/2026']).doubt).toEqual({ of: 'kind', or: 'date', n: 3, all: 4 }) })
  const doubt = (values: string[], head = 'X') => sheet(open(), [`Name;${head}`, ...values.map((one, n) => `P${n};${one}`)].join('\n')).columns[1]!
  it('asks about 03/04 only when no other day settles it', () => {
    expect(doubt(['03/04/2026', '05/06/2026']).doubt).toEqual({ of: 'order', said: '03/04/2026' }); expect(doubt(['03/04/2026', '05/28/2026'])).toMatchObject({ order: 'mdy' }); expect(doubt(['03/04/2026', '05/28/2026']).doubt).toBeUndefined(); expect(doubt(['04/04/2026', '05/05/2026']).doubt).toBeUndefined(); expect(doubt(['2026-03-04', '2026-05-06']).doubt).toBeUndefined()
  })
  it('asks whether 1.234 is more than a thousand, unless another figure says so', () => { expect(doubt(['1.234', '2.500']).doubt).toMatchObject({ of: 'point' }); expect(doubt(['1.234', '2.500,75']).doubt).toBeUndefined(); expect(doubt(['12', '40']).doubt).toBeUndefined() })
  it('asks what a column is that is nearly all of one kind, and what noughts and ones mean', () => {
    expect(doubt(['12', '15', '19', 'soon'])).toMatchObject({ type: 'text', doubt: { of: 'kind', or: 'number', n: 3, all: 4 } }); expect(doubt(['1', '0', '1'])).toMatchObject({ type: 'number', doubt: { or: 'check' } }); expect(doubt(['red', 'blue', '3'])!.doubt).toBeUndefined()
    expect(answersOf(doubt(['12', '15', '19', 'soon'])).map((one) => one.id)).toEqual(['number', 'text'])
  })
})
describe('a sheet into a table that is there', () => {
  it('each column finds its field, also by another word for it, and one that has none stays behind', () => {
    const box = open(), found = sheet(box, 'Full name,E-mail,Mobile,Shoe size\nAnn,ann@x.example,+44 20 7946 0401,38\nBo,bo@x.example,+44 20 7946 0402,40\n'); expect(matched(PEOPLE, found.columns)).toEqual(['name', 'email', 'phone', undefined])
    expect(tableFor([TOWNS, PEOPLE], found)).toBeUndefined(); expect(tableFor([TOWNS, PEOPLE], sheet(box, 'Name,Email\nAnn,a@x.example\n'))?.id).toBe('people')
  })
  it('makes what is new, changes what is there and leaves alone what says the same', () => {
    const box = open([row('ann', 'people', { name: 'Ann', email: 'ann@x.example', owes: 5 }), row('bo', 'people', { name: 'Bo', email: 'bo@x.example', owes: 7 })]), now = plan(box, sheet(box, 'Name,Email,Owes\nAnn,ANN@x.example,12.50\nBo,bo@x.example,7\nCy,cy@x.example,\n'))
    expect(now.lines.map((one) => [one.name, one.does])).toEqual([['Ann', 'change'], ['Bo', 'same'], ['Cy', 'make']])
  })
  it('names a line that cannot come in, with every reason, and the others go', () => {
    const box = open(), found = sheet(box, 'Name,Email,Since,Kind,Owes,Town\nAnn,ann@x.example,28/04/2026,Shop,5,Harrowby\nBo,not a mail,30/02/2026,Shop,much,Nowhere\n,cy@x.example,01/05/2026,Shop,1,\nDee,dee@x.example,02/05/2026,Friend,2,Harrowby\n'), now = plan(box, found, { grow: false })
    expect(now.lines.map((one) => [one.does, one.out.map((each) => [each.why, each.column])])).toEqual([['make', []], ['out', [['kind', 'Email'], ['kind', 'Since'], ['kind', 'Owes'], ['link', 'Town']]], ['out', [['nameless', undefined]]], ['out', [['choice', 'Kind']]]])
    runInto(box, now, 's.csv', { why: 'The others are asked about' }); expect(count(box)).toBe(1); expect(box.all('row').find((one) => one.table === 'people')!.values).toMatchObject({ name: 'Ann', since: '2026-04-28', kind: 'a', owes: 5, town: ['t1'] })
  })
  it('the file with only those lines is mended, brought again and doubles nothing', () => {
    const box = open(), text = 'Name,Email,Owes\nAnn,ann@x.example,5\n"Bo, junior",bo@x.example,much\nCy,cy@x.example,3\n', found = sheet(box, text), now = plan(box, found); expect(runInto(box, now, 's.csv')).toBeUndefined(); expect(count(box)).toBe(0); runInto(box, now, 's.csv', { why: 'Bo comes later' }); expect(count(box)).toBe(2)
    const back = leftFile(found.columns.map((one) => one.name), found.lines, now.lines.filter((one) => one.does === 'out').map(({ n }) => ({ n, why: 'Owes: “much” is not an amount' })), false); expect(back).toContain('"Bo, junior",bo@x.example,much,'); expect(back.trim().split('\r\n')).toHaveLength(2)
    const again = sheet(box, back.replace('much', '4')); expect(again.columns.map((one) => one.name)).toEqual(['Name', 'Email', 'Owes']); expect(tableFor([PEOPLE, TOWNS], again)?.id).toBe('people'); runInto(box, plan(box, again), 'left.csv'); expect(count(box)).toBe(3)
    // The whole first file, brought once more by mistake: Bo is still wrong in it, and nobody is there twice.
    const twice = plan(box, sheet(box, text)); expect(doing(twice)).toHaveLength(0); expect(twice.lines.map((one) => one.does)).toEqual(['same', 'out', 'same'])
  })
  it('without a name or a code of its own a line is there already when a row says all of it, once for each', () => {
    const LOG = table('log', [field('what', 'text'), field('hours', 'number')]), box = open([], [LOG]), found = sheet(box, 'What,Hours\nDug,2\nPainted,3\nDug,4\nDug,1\n'), now = plan(box, found, {}, 'log'); expect(keyOf(LOG, found, ['what', 'hours'])).toBeUndefined(); runInto(box, now, 'a'); expect(count(box, 'log')).toBe(4)
    expect(plan(box, found, {}, 'log').lines.every((one) => one.does === 'same')).toBe(true); expect(plan(box, sheet(box, 'What,Hours\nDug,2\nDug,5\n'), {}, 'log').lines.map((one) => one.does)).toEqual(['same', 'make'])
  })
  it('two lines that say they are one row stay out, and so does one that two rows answer to', () => {
    const box = open([row('a1', 'people', { name: 'Ann', email: 'ann@x.example' }), row('a2', 'people', { name: 'Ann B', email: 'ann@x.example' })]), found = sheet(box, 'Name,Email\nAnn,ann@x.example\nBo,bo@x.example\nBob,bo@x.example\n'); expect(plan(box, found, { key: 1 }).lines.map((one) => one.out[0]?.why)).toEqual(['shared', 'twice', 'twice'])
  })
  it('new choices are added for the lines that come in, and what somebody said of a day holds', () => {
    const box = open(), found = sheet(box, 'Name,Email,Since,Kind\nAnn,ann@x.example,03/04/2026,Friend\nBo,nobody,05/06/2026,Enemy\n'), now = plan(box, found, { said: new Map([[2, { order: 'mdy' as const }]]) }); expect(now.columns[2]!.doubt).toBeUndefined(); expect([...now.fresh.values()].flat().map((one) => one.label)).toEqual(['Friend']); runInto(box, now, 's')
    expect(box.one('table', 'people')!.fields.find((one) => one.id === 'kind')!.options!.map((one) => one.label)).toEqual(['Shop', 'Friend']); expect(box.all('row').find((one) => one.table === 'people')!.values.since).toBe('2026-03-04')
    expect(plan(box, sheet(box, 'Name,Since\nCy,03/04/2026\n')).columns[1]!.doubt).toMatchObject({ of: 'order' })
  })
  it('is taken back as a whole, and what was changed since stays', () => {
    const box = open([row('ann', 'people', { name: 'Ann', email: 'ann@x.example', owes: 5 })]), haul = runInto(box, plan(box, sheet(box, 'Name,Email,Owes\nAnn,ann@x.example,9\nBo,bo@x.example,1\nCy,cy@x.example,2\n')), 's')!; expect(count(box)).toBe(3)
    const bo = box.all('row').find((one) => one.values.name === 'Bo')!; box.patch('row', bo.id, { values: { ...bo.values, owes: 77 } }); expect(takeBack(box, haul.id)).toBe(2); expect(box.one('row', 'ann')!.values.owes).toBe(5); expect(count(box)).toBe(2)
  })
  it('new goods with a number on the shelf go back as well', () => {
    const SHELF = table('shelf', [field('name', 'text'), field('here', 'number')], { stock: { field: 'here', moves: [] } }), box = open([], [SHELF]), haul = runInto(box, plan(box, sheet(box, 'Name,Here\nPan,7\nPot,2\n'), {}, 'shelf'), 's')!; expect(count(box, 'shelf')).toBe(2); expect(takeBack(box, haul.id)).toBe(2); expect(count(box, 'shelf')).toBe(0)
  })
  it('how many rows there are is right while they are on their way, and again when they are refused', async () => {
    const quiet = memorySource(), waits: ((no?: Error) => void)[] = [], box = new Box({ ...quiet, write: () => new Promise((ok, no) => { waits.push((why) => (why ? no(why) : (ok as (value?: unknown) => void)())) }) } as typeof quiet, { ...bare({ name: 'Shop', currency: 'EUR' }), table: [PEOPLE, TOWNS], row: [row('ann', 'people', { name: 'Ann', email: 'ann@x.example' })] })
    runInto(box, plan(box, sheet(box, 'Name,Email\nBo,bo@x.example\nCy,cy@x.example\n')), 's'); expect(count(box)).toBe(3); box.patch('row', 'ann', { bin: 1 }); expect(count(box)).toBe(2)
    await new Promise((ok) => setTimeout(ok, 0)); expect(box.saving.state).toBe('saving'); waits.shift()?.(new Error('no')); await new Promise((ok) => setTimeout(ok, 20)); expect(count(box)).toBeLessThanOrEqual(1)
  })
  it('on re-import with keepLocal, local edits win, untouched rows follow, and vanished rows are proposals only', () => {
    const box = open()
    runInto(box, plan(box, sheet(box, 'Name,Email,Owes\nAnn,ann@x.example,10\nBo,bo@x.example,20\nCy,cy@x.example,30\n')), 'first.csv')
    const ann = box.all('row').find((one) => one.values.name === 'Ann')!
    // Edit Ann locally; leave Bo and Cy untouched.
    box.patch('row', ann.id, { values: { ...ann.values, owes: 99 } })
    // Second import changes Ann and Bo, and drops Cy.
    const next = plan(box, sheet(box, 'Name,Email,Owes\nAnn,ann@x.example,15\nBo,bo@x.example,25\n'), { keepLocal: true })
    expect(next.lines.find((one) => one.name === 'Ann')?.does).toBe('kept')
    expect(next.lines.find((one) => one.name === 'Bo')?.does).toBe('change')
    expect(next.gone.map((one) => one.name)).toEqual(['Cy'])
    runInto(box, next, 'second.csv')
    expect(box.one('row', ann.id)!.values.owes).toBe(99)
    expect(box.all('row').find((one) => one.values.name === 'Bo')!.values.owes).toBe(25)
    // Cy is NOT deleted automatically.
    expect(box.all('row').filter((one) => one.table === 'people' && !one.bin)).toHaveLength(3)
    const third = plan(box, sheet(box, 'Name,Email,Owes\nAnn,ann@x.example,15\nBo,bo@x.example,25\n'), { keepLocal: true }), leave = runInto(box, third, 'third.csv', { drop: third.gone.map((one) => one.row) })!
    expect(linesIn(box, leave)).toBe(1)
    expect(box.all('row').filter((one) => one.table === 'people' && !one.bin)).toHaveLength(2)
  })
  it('records money conversion proof, exact cents without flooring, named unmapped columns, and fraction-percent warnings', () => {
    const DEALS = table('deals', [field('name', 'text'), { ...field('amount', 'money'), currency: 'USD' }, field('tax', 'percent')])
    const box = open([], [DEALS])
    const found = sheet(box, 'Name,Amount,Tax,Extra\nOne,$12.34,0.08,ignore1\nTwo,$56.78,0.10,ignore2\n')
    const p = plan(box, found, {}, 'deals')
    expect(p.leftColumns).toEqual(['Extra'])
    expect(p.unitWarnings).toEqual([{ column: 'Tax', field: 'tax', kind: 'fraction_percent' }])
    expect(p.moneyProof).toMatchObject({ sourceCents: 6912, landedCents: 6912, diffCents: 0, ok: true })
    expect(p.moneyProof.columns[0]!.lines.map((one) => ({ raw: one.raw, sourceCents: one.sourceCents, landedCents: one.landedCents }))).toEqual([
      { raw: '$12.34', sourceCents: 1234, landedCents: 1234 },
      { raw: '$56.78', sourceCents: 5678, landedCents: 5678 },
    ])
    expect(rawToCents('12.34', 'USD')).toBe(1234)
    expect(rawToCents('19.99', 'USD')).toBe(1999)
    expect(runInto(box, p, 'deals.csv')).toBeUndefined()
    const haul = runInto(box, plan(box, found, { said: new Map([[2, { share: 'part' as const }]]) }, 'deals'), 'deals.csv')!
    expect(box.all('row').filter((one) => one.table === 'deals').map((one) => one.values.tax)).toEqual([8, 10])
    expect(haul.proof).toMatchObject({ leftColumns: ['Extra'], money: [{ field: 'amount', currency: 'USD', sourceCents: 6912, landedCents: 6912, diffCents: 0 }] })
  })
})
