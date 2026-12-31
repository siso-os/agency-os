// @vitest-environment jsdom
// A business moves in from its old system while that is still in use: 3,000 customers, 800 products and 6,000 orders with everything real files have. In once,
// then again after 40 lines were changed here and 60 there, then taken back, and the box is as it was.
import { beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Field, Haul, Person, Row, Table } from '../workspace/src/base/model.ts'
import { readNumber } from '../workspace/src/base/number.ts'
import { backOf, linesIn, stepOf, takeBack } from '../workspace/src/goods/file.ts'
import { lastFrom, placesOf, sourceName, wentTo } from '../workspace/src/sheets-in/again.ts'
import { cellsOf } from '../workspace/src/sheets-in/bring.ts'
import { doing, keyOf, matched, ownOf, newProof, planInto, rawToCents, runInto, runNew, stops, type How, type Into, type IntoPlan } from '../workspace/src/sheets-in/into.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { undoMove } from '../workspace/src/tables/moving.ts'
import { fieldOf, readCell, study, type Studied } from '../workspace/src/sheets-in/study.ts'

beforeEach(() => { setLocale('en') })
const field = (id: string, type: Field['type'], more: Partial<Field> = {}): Field => ({ id, name: id[0]!.toUpperCase() + id.slice(1), type, ...more })
const table = (id: string, fields: Field[], more: Partial<Table> = {}): Table => ({ id, name: id, icon: 'Table2', one: 'Row', order: 1, fields, views: [], by: 'me', at: 0, ...more })
const TABLES = [
  table('people', [field('name', 'text'), field('phone', 'phone'), field('email', 'email'), field('since', 'date'), field('owes', 'money', { currency: 'EUR' }), field('kind', 'choice', { options: [{ id: 'shop', label: 'Shop', tone: 'info' }] })]),
  table('goods', [field('name', 'text'), field('code', 'text'), field('price', 'money', { currency: 'EUR' }), field('vat', 'percent')]),
  table('orders', [field('number', 'text', { name: 'Order no' }), field('day', 'date'), field('customer', 'link', { to: 'people' }), field('total', 'money', { currency: 'EUR' })]),
]
const open = (more: Row[] = [], tables = TABLES) => { const start = bare({ name: 'Shop', currency: 'EUR' }); return new Box(memorySource(), { ...start, table: structuredClone(tables), row: more }) }
const PEOPLE = 3000, GOODS = 800, ORDERS = 6000
const two = (n: number) => String(n).padStart(2, '0'), comma = (cents: number) => `${String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+$)/g, '.')},${two(cents % 100)}`, dot = (cents: number) => `${String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+$)/g, ',')}.${two(cents % 100)}`
const phone = (n: number) => { const all = String(100_000_000 + n * 7919).slice(0, 9); return [`0${all}`, `+84 ${all.slice(0, 2)} ${all.slice(2, 5)} ${all.slice(5)}`, `0${all.slice(0, 3)}.${all.slice(3, 6)}.${all.slice(6)}`][n % 3]! }
interface Client { id: string; name: string; phone: string; mail: string; since: string; owes: number; kind: string }
const clients = (): Client[] => Array.from({ length: PEOPLE }, (_, n) => ({ id: `C-${String(n + 1).padStart(5, '0')}`, name: `Client ${n + 1}`, phone: phone(n), mail: `client${n + 1}@mail.example`, since: `${two(n % 28 + 1)}/${two(n % 12 + 1)}/2024`, owes: (n * 137_731) % 900_000 + 1, kind: n % 5 ? 'Shop' : 'Restaurant' }))
/** The cents as one country writes them on every line, and as the other does on every seventh. */
const peopleFile = (all: Client[], phoneHead = 'Phone') => [`Customer no;Name;${phoneHead};Email;Since;Owes;Kind;Fax`, ...all.map((one, n) => [one.id, one.name, one.phone, one.mail, one.since, n % 7 ? comma(one.owes) : dot(one.owes), one.kind, n % 900 ? '' : '555 1234'].join(';'))].join('\n')
const goodsFile = () => ['Code\tName\tPrice\tVAT', ...Array.from({ length: GOODS }, (_, n) => `P-${n + 1}\tThing ${n + 1}\t${dot(n * 1311 % 700_000 + 95)}\t${n % 2 ? '0.2' : '20'}`)].join('\n')
const orderSum = (n: number) => (n * 7_919) % 400_000 + 100
const ordersFile = () => ['Order no;Day;Customer;Total', ...Array.from({ length: ORDERS }, (_, n) => `O-${n + 1};${n % 2 ? `${n % 28 + 1}.${n % 12 + 1}.2025` : `2025-${two(n % 12 + 1)}-${two(n % 28 + 1)}`};C-${String(n * 13 % PEOPLE + 1).padStart(5, '0')};${comma(orderSum(n))}`)].join('\n')

const read = (box: Box, text: string): Studied => study(box, { name: 's', cells: cellsOf(text) })!
/** As the page does it: what was settled the last time comes first. */
function look(box: Box, of: string, text: string, file: string, more: Partial<Into> = {}): IntoPlan {
  const one = box.one('table', of)!, found = read(box, text), places = placesOf(box, one, found, matched(one, found.columns)), number = places.own ?? ownOf(one, found, places.to), key = keyOf(one, found, places.to, number !== undefined), own = number ?? key, again = !!lastFrom(box, of, found.columns.map((each) => each.name))
  return planInto(box, one, found, { to: places.to, ...(key === undefined ? {} : { key }), ...(own === undefined ? {} : { own }), source: places.source ?? sourceName(file), grow: true, keepLocal: again, ...more })
}
const rows = (box: Box, of: string) => box.all('row').filter((one) => one.table === of && !one.bin), cents = (box: Box, of: string, id: string) => rows(box, of).reduce((sum, one) => sum + Math.round(Number(one.values[id] ?? 0) * 100), 0), tally = (plan: IntoPlan) => Object.fromEntries((['make', 'change', 'same', 'kept', 'out'] as const).map((does) => [does, plan.lines.filter((one) => one.does === does).length]))
const go = (box: Box, plan: IntoPlan, file: string, how?: How): Haul => { const haul = runInto(box, plan, file, how); if (!haul) throw new Error(`nothing came in: ${stops(plan, how?.why) ?? 'nothing new'}`); return haul }
/** The box word for word, without what is written down about the imports. */
const print = (box: Box) => { const sorted = (value: unknown): unknown => (Array.isArray(value) ? value.map(sorted) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([, one]) => one !== undefined).sort(([a], [z]) => (a < z ? -1 : 1)).map(([key, one]) => [key, sorted(one)])) : value); return JSON.stringify([box.all('table'), [...box.all('row')].sort((a, z) => (a.id < z.id ? -1 : 1))].map(sorted)) }
const edit = (box: Box, row: Row, values: Row['values']) => box.patch('row', row.id, { values: { ...row.values, ...values }, at: Date.now() + 5, by: box.me })
const byNumber = (box: Box, of: string): Map<string, string> => new Map(box.all('haul').filter((one) => one.table === of && !one.back).flatMap((haul) => haul.lines.flatMap((line) => (line.key ? [[line.key, line.row] as const] : []))))

describe('a business moves in, and nothing gets lost on the way', () => {
  it('3,000 customers, 800 products and 6,000 orders come in, again after 100 changes, and go back', () => {
    const mine: Row = { id: 'mine', table: 'people', order: 1, values: { name: 'Client 7', email: 'client7@mail.example', kind: 'shop' }, by: '', at: 5, made: 5 }, box = open([mine]); box.patch('row', 'mine', { by: box.me })
    const before = print(box), all = clients(), start = process.cpuUsage()
    // An empty name and a customer that stands there twice stay out; their money is said, and stops it until somebody says why.
    all[41]!.name = ''; const text = `${peopleFile(all)}\n${['C-00010', 'Client 10 again', '', '', '', '1,00', 'Shop', ''].join(';')}`, first = look(box, 'people', text, 'customers 2026-12-01.csv')
    expect(tally(first)).toEqual({ make: PEOPLE - 3, change: 1, same: 0, kept: 0, out: 3 }); expect(first.lines.filter((one) => one.does === 'out').map((one) => [one.out[0]!.why, one.n])).toEqual([['twice', 9], ['nameless', 41], ['twice', PEOPLE]]); expect(first.leftColumns).toEqual(['Fax'])
    const owed = all.reduce((sum, one) => sum + one.owes, 0) + 100, stays = all[9]!.owes + all[41]!.owes + 100, [owes] = first.moneyProof.columns; expect(owes).toMatchObject({ sourceCents: owed, landedCents: owed - stays, outCents: stays, diffCents: -stays, unread: 0, ok: false })
    expect(stops(first)).toBe('sums'); expect(runInto(box, first, 'x')).toBeUndefined(); expect(print(box)).toBe(before)
    const one = go(box, first, 'customers 2026-12-01.csv', { why: 'Those three are asked about' }); expect(cents(box, 'people', 'owes')).toBe(owed - stays); expect(one.proof).toMatchObject({ why: 'Those three are asked about', out: 3, money: [{ sourceCents: owed, landedCents: owed - stays, outCents: stays }] }); expect(one).toMatchObject({ source: 'customers', own: 'Customer no' })
    // A share is asked about, never guessed.
    const asks = look(box, 'goods', goodsFile(), 'goods.tsv'); expect(asks.asks.map((each) => each.doubt)).toEqual([{ of: 'unit', said: '0.2' }]); expect(stops(asks, 'whatever')).toBe('asks')
    const goods = go(box, look(box, 'goods', goodsFile(), 'goods.tsv', { said: new Map([[3, { share: 'part' as const }]]) }), 'goods.tsv'); expect(new Set(rows(box, 'goods').map((each) => each.values.vat))).toEqual(new Set([20])); expect(cents(box, 'goods', 'price')).toBe(Array.from({ length: GOODS }, (_, n) => n * 1311 % 700_000 + 95).reduce((a, z) => a + z, 0))
    // The orders know their customers by the numbers of the old system.
    const orders = look(box, 'orders', ordersFile(), 'orders.csv'), lost = orders.lines.filter((each) => each.does === 'out'); expect(new Set(lost.map((each) => each.out[0]!.why))).toEqual(new Set(['link'])); expect(lost).toHaveLength(4)
    const sold = go(box, orders, 'orders.csv', { why: 'Of the two who stayed out' }), whose = byNumber(box, 'people'), fifth = rows(box, 'orders').find((each) => each.values.number === 'O-5')!; expect(cents(box, 'orders', 'total')).toBe(Array.from({ length: ORDERS }, (_, n) => orderSum(n)).reduce((a, z) => a + z, 0) - lost.reduce((sum, each) => sum + orderSum(each.n), 0)); expect(fifth.values).toMatchObject({ day: '2025-05-05', customer: [whose.get('c-00053')] })
    // The same file once more: nothing.
    const twice = look(box, 'people', text, 'customers 2026-12-02.csv'); expect(doing(twice)).toEqual([]); const still = print(box), hauls = box.all('haul').length; expect(runInto(box, twice, 'x', { why: 'again' })).toBeUndefined(); expect(print(box)).toBe(still); expect(box.all('haul')).toHaveLength(hauls)

    // 40 changed here (the first ten of them a field the old system changes too), 60 there; one is gone there, one was thrown away here, and a column has another name.
    const here = Array.from({ length: 40 }, (_, n) => 100 + n), there = [...Array.from({ length: 10 }, (_, n) => 100 + n), ...Array.from({ length: 50 }, (_, n) => 1000 + n)], idAt = (n: number) => whose.get(all[n]!.id.toLowerCase())!
    for (const n of here) edit(box, box.one('row', idAt(n))!, { owes: n + .25 }); box.patch('row', idAt(500), { bin: 9 })
    const middle = print(box), next = clients(); next[41]!.name = 'Client 42'; for (const n of there) next[n]!.owes += 10_000; next[1049]!.phone = '0999 888 777'; const later = next.filter((_, n) => n !== 700), textTwo = peopleFile(later, 'How to reach them')
    const second = look(box, 'people', textTwo, 'customers 2026-12-15.csv'); expect(second.to[2]).toBe('phone'); expect(tally(second)).toEqual({ make: 2, change: 50, same: PEOPLE - 1 - 2 - 50 - 41, kept: 41, out: 0 })
    const differs = second.lines.flatMap((each) => each.differs); expect(differs).toHaveLength(40); expect(differs.filter((each) => each.both)).toHaveLength(10); expect(second.lines.filter((each) => each.away).map((each) => each.row)).toEqual([idAt(500)]); expect(second.gone.map((each) => each.name)).toEqual(['Client 701']); expect(second.moneyProof.ok).toBe(true)
    const two2 = go(box, second, 'customers 2026-12-15.csv')
    for (const n of here) expect(box.one('row', idAt(n))!.values.owes, String(n)).toBe(n + .25)
    for (const n of there.slice(10)) expect(Math.round(Number(box.one('row', idAt(n))!.values.owes) * 100), String(n)).toBe(next[n]!.owes)
    expect(box.one('row', idAt(1049))!.values.phone).toBe('0999 888 777'); expect(box.one('row', idAt(700))!.bin).toBeUndefined(); expect(box.one('row', idAt(500))!.bin).toBe(9)
    expect(cents(box, 'people', 'owes')).toBe(later.reduce((sum, each) => sum + each.owes, 0) - next[500]!.owes + here.reduce((sum, n) => sum + n * 100 + 25 - next[n]!.owes, 0) + all[700]!.owes)
    // What was decided is not asked as new again, and nothing changes.
    const third = look(box, 'people', textTwo, 'customers 2026-12-16.csv'); expect(doing(third)).toEqual([]); expect(third.lines.flatMap((each) => each.differs).filter((each) => each.both)).toEqual([]); expect(runInto(box, third, 'x')).toBeUndefined()

    // Back out. The first one is held by what came after it; from the last to the first everything goes, and the box is as it was.
    expect(undoMove(box, one)).toBe(0); expect(new Set(stepOf(box, one).flatMap((haul) => backOf(box, haul)).flatMap((each) => each.stays ?? []))).toEqual(new Set(['later', 'moved', 'used', 'gone']))
    expect(undoMove(box, two2)).toBe(52); expect(print(box)).toBe(middle)
    for (const n of here) edit(box, box.one('row', idAt(n))!, { owes: all[n]!.owes / 100 }); for (const n of here) box.patch('row', idAt(n), { at: box.one('row', idAt(n))!.made }); box.patch('row', idAt(500), { bin: undefined })
    const held = stepOf(box, one).flatMap((haul) => backOf(box, haul)).filter((each) => each.stays); expect(held.length).toBeGreaterThan(2900); expect(held[0]).toMatchObject({ stays: 'used', by: { of: 'row', table: 'orders' } })
    expect(undoMove(box, sold)).toBe(ORDERS - 4); expect(undoMove(box, one)).toBe(PEOPLE - 2); expect(undoMove(box, goods)).toBe(GOODS); expect(print(box)).toBe(before)
    const used = process.cpuUsage(start), took = (used.user + used.system) / 1000; console.log(`took ${Math.round(took)} ms`); expect(took).toBeLessThan(20_000)
  }, 40_000)
  const SMALL = 'No;Name;Phone;Owes\n1;Ann;0901234567;10,00\n2;Bo;0902234567;20,00\n3;Cy;0903234567;30,00\n4;Di;0904234567;40,00\n'
  it('a difference is decided for either side, field by field', () => {
    const box = open(), haul = go(box, look(box, 'people', SMALL, 'a.csv'), 'a.csv'), ann = haul.lines[0]!.row; edit(box, box.one('row', ann)!, { owes: 11, name: 'Ann Lee' })
    const text = SMALL.replace('Ann;0901234567;10,00', 'Anne;0901234567;12,00'), plan = look(box, 'people', text, 'a.csv', { take: new Set([`${ann} owes`]) }); expect(plan.lines[0]!.differs.map((one) => [one.field, one.taken])).toEqual([['name', false], ['owes', true]])
    go(box, plan, 'a.csv'); expect(box.one('row', ann)!.values).toMatchObject({ name: 'Ann Lee', owes: 12 }); expect(doing(look(box, 'people', text, 'a.csv'))).toEqual([])
  })
  it('the same number written another way is no difference', () => { const box = open(); go(box, look(box, 'people', SMALL, 'a.csv'), 'a.csv'); expect(tally(look(box, 'people', SMALL.replace('0901234567', '+84 90 123 45 67'), 'a.csv'))).toMatchObject({ same: 4, change: 0 }) })
  it('what was emptied there is emptied here, unless it was touched here', () => {
    const box = open(), haul = go(box, look(box, 'people', SMALL, 'a.csv'), 'a.csv'), bo = haul.lines[1]!.row; edit(box, box.one('row', bo)!, { phone: '0999999999' }); const text = SMALL.replace('0901234567', '').replace('0902234567', '')
    go(box, look(box, 'people', text, 'a.csv'), 'a.csv'); expect(box.one('row', haul.lines[0]!.row)!.values.phone).toBeUndefined(); expect(box.one('row', bo)!.values.phone).toBe('0999999999')
  })
  it('a file with a few of them proposes nothing to be removed, and what leaves is a yes that can be taken back', () => {
    const lines = Array.from({ length: 20 }, (_, n) => `${n};Client ${n};${n},00`), box = open(); go(box, look(box, 'people', ['No;Name;Owes', ...lines].join('\n'), 'a.csv'), 'a.csv')
    expect(look(box, 'people', ['No;Name;Owes', ...lines.slice(0, 4)].join('\n'), 'a.csv')).toMatchObject({ gone: [], part: 16 }); const plan = look(box, 'people', ['No;Name;Owes', ...lines.slice(1)].join('\n'), 'a.csv'); expect(plan.gone).toHaveLength(1); expect(runInto(box, plan, 'a.csv')).toBeUndefined()
    const was = print(box), haul = go(box, plan, 'a.csv', { drop: [plan.gone[0]!.row] }); expect(rows(box, 'people')).toHaveLength(19); expect(linesIn(box, haul)).toBe(1); expect(undoMove(box, haul)).toBe(1); expect(print(box)).toBe(was)
  })
  it('lines without a number of their own are known by all they say, also after they were changed here', () => {
    const box = open([], [table('log', [field('what', 'text'), field('hours', 'number')])]), text = 'What,Hours\nDug,2\nDug,2.5\nPainted,3\nDug,4\n', haul = go(box, look(box, 'log', text, 'log.csv'), 'log.csv'); edit(box, box.one('row', haul.lines[0]!.row)!, { hours: 9 })
    expect(tally(look(box, 'log', text, 'log.csv'))).toMatchObject({ make: 0, kept: 1, same: 3 })
  })
  it('the sum the file says of itself has to agree', () => {
    const box = open(), wrong = look(box, 'people', `${SMALL}Total;;;101,00\n`, 'a.csv'); expect(wrong.moneyProof.columns[0]).toMatchObject({ toldCents: 10_100, sourceCents: 10_000, ok: false }); expect(stops(wrong)).toBe('sums'); expect(stops(look(box, 'people', `${SMALL}Total;;;100,00\n`, 'a.csv'))).toBeUndefined()
  })
  it('an amount that cannot be read stops it too', () => { const plan = look(open(), 'people', SMALL.replace('30,00', 'thirty'), 'a.csv'); expect(plan.moneyProof.columns[0]).toMatchObject({ unread: 1, ok: false }); expect(stops(plan)).toBe('sums') })
  it('an order on an imported customer holds that one, and the rest goes only when somebody asks', () => {
    const box = open(), haul = go(box, look(box, 'people', SMALL, 'a.csv'), 'a.csv'); box.put('row', { id: 'o', table: 'orders', order: 1, values: { number: 'O-1', customer: [haul.lines[1]!.row] }, by: 'me', at: 1, made: 1 })
    expect(backOf(box, haul).filter((one) => one.stays)).toEqual([{ row: haul.lines[1]!.row, name: 'Bo', stays: 'used', by: { of: 'row', id: 'o', table: 'orders' } }]); expect(undoMove(box, haul)).toBe(0); expect(rows(box, 'people')).toHaveLength(4); expect(undoMove(box, haul, true)).toBe(3); expect(rows(box, 'people').map((one) => one.values.name)).toEqual(['Bo'])
  })
  it('whoever does not see everything puts them in the bin, where they can be found again', () => { const box = open(), me = box.one('person', box.me) as Person; box.put('person', { ...me, access: 'member' } as Person); const haul = go(box, look(box, 'people', SMALL, 'a.csv'), 'a.csv'); expect(takeBack(box, haul.id)).toBe(4); expect(box.all('row').filter((one) => one.bin)).toHaveLength(4) })
  it('both ways to write an amount in one column are read right, by two readers', () => { for (const point of ['.', ',', undefined] as const) for (const [said, is] of [['1.234,56', 1234.56], ['1,234.56', 1234.56], ['12,50', 12.5], ['12.50', 12.5], ['1.234.567', 1_234_567], ['(12,50)', -12.5]] as const) { expect(readNumber(said, 'en', point), `${said} ${point}`).toBe(is); expect(rawToCents(said, 'EUR', point), `${said} ${point}`).toBe(Math.round(is * 100)) } expect(readNumber('1.234', 'en', ',')).toBe(1234); expect(readNumber('1.234', 'en', '.')).toBe(1.234) })
  it('days in both orders in one column are asked about, and one that reads only one way is read so', () => { const box = open(), found = read(box, 'Name,Since\nAnn,25/12/2024\nBo,12/25/2024\nCy,03/04/2024\nDi,30/11/2024\nEd,11/30/2024'), plan = planInto(box, box.one('table', 'people')!, found, { to: ['name', 'since'], said: new Map([[1, { order: 'mdy' as const }]]) }); expect(planInto(box, box.one('table', 'people')!, found, { to: ['name', 'since'] }).asks[0]?.doubt).toEqual({ of: 'order', said: '03/04/2024' }); expect(plan.lines.map((one) => one.values.since)).toEqual(['2024-12-25', '2024-12-25', '2024-03-04', '2024-11-30', '2024-11-30']) })
  it('an agent brings a sheet in the same way: the sums are said, a person says yes, and it cannot wave a wrong sum through', () => {
    const box = open(), me = box.one('person', box.me) as Person; box.put('person', { ...me, id: 'bot', name: 'Bot', agent: true, boss: me.id, access: 'member' } as unknown as Person)
    const sheet = 'No,Name,Owes\n1,Ann,10.00\n2,Bo,20.00\n3,Cy,30.00', give = (text: string, more = {}) => act(box, 'bot', 'put_rows', { table: 'people', sheet: text, why: 'Asked to.', ...more })
    const dry = give(sheet, { dry_run: true }); expect(dry.wrong, dry.text).toBeFalsy(); expect(dry.text).toContain('3 rows are new'); expect(dry.text).toContain('60.00 in the sheet, 60.00 here, difference 0.00 EUR'); expect(rows(box, 'people')).toHaveLength(0)
    const asked = give(sheet); expect(asked.wrong, asked.text).toBeFalsy(); expect(box.one('deed', asked.deed)?.state).toBe('asks'); expect(rows(box, 'people')).toHaveLength(0)
    const wrong = give(sheet.replace('30.00', 'thirty')); expect(wrong.wrong).toBeTruthy(); expect(wrong.text).toContain('The sums do not agree'); expect(wrong.text).toContain('1 amounts cannot be read')
  })
  it('a sheet finds the table its last one went into by the names of its columns, and another sheet does not', () => {
    const box = open(), tables = box.all('table'); go(box, look(box, 'people', SMALL, 'a.csv'), 'a.csv'); const heads = SMALL.split('\n')[0]!.split(';')
    expect(wentTo(box, tables, heads)?.id).toBe('people'); expect(wentTo(box, tables, ['Plate', 'Colour', 'Doors'])).toBeUndefined()
    undoMove(box, box.all('haul').find((one) => one.table === 'people')!, true); expect(wentTo(box, tables, heads)).toBeUndefined()
  })
  it('a sheet that becomes a table of its own is a run as well: the next one finds its lines, and it goes back with its table', () => {
    const box = open(), text = SMALL.replaceAll(',00', ',00 €'), before = print(box), found = read(box, text), fields = found.columns.map((one, n) => fieldOf(one, found.lines.map((line) => line[n]!))), values = found.lines.map((line) => found.columns.map((one, n) => readCell(box, one, fields[n]!, line[n]!))), plan = { name: 'Clients', columns: found.columns, lines: found.lines }, says = { view: 'All', one: 'Client' }
    expect(runNew(box, plan, says, 'clients.csv', { ...newProof(box, found, found.columns, fields, values, new Set([0])) })).toBeUndefined()
    const made = runNew(box, plan, says, 'clients 1.csv', newProof(box, found, found.columns, fields, values, new Set()))!; expect(made.haul).toMatchObject({ fresh: true, own: 'No', source: 'clients' }); expect(rows(box, made.table.id)).toHaveLength(4)
    const again = look(box, made.table.id, text.replace('Bo', 'Bob'), 'clients 2.csv'); expect(tally(again)).toMatchObject({ make: 0, change: 1, same: 3 }); expect(undoMove(box, made.haul)).toBe(4); expect(print(box)).toBe(before)
  })
})
