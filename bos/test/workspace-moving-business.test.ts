// A whole business coming in, going out again, and going back. Everything in it is made up.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { works } from '../workspace/src/base/line.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Change, Held, Kind, Order, Role } from '../workspace/src/base/model.ts'
import { standing } from '../workspace/src/customers/tiers.ts'
import { moveIn as productStep } from '../workspace/src/goods-way/way.ts'
import { faultsIn } from '../workspace/src/server/sound.ts'
import { writeBack } from '../workspace/src/moving/back.ts'
import { headOf, recordsOf, writer, type Head, type Line, type Rights } from '../workspace/src/moving/format.ts'
import { madeUp } from '../workspace/src/moving/made-up.ts'
import { Refused, markOf, newIdOf, type Report } from '../workspace/src/moving/move.ts'
import { change, look, moveIn } from '../workspace/src/moving/run.ts'
import { onlyOwn, sellersFor } from '../workspace/src/profit/sellers.ts'
import { dailyFor } from '../workspace/src/shell/job-menu.ts'
import { Stays, undo } from '../workspace/src/moving/undo.ts'
import { owedOf } from '../workspace/src/order-rules/pay.ts'
import { allows, cut, hiddenSupplier, knowsNoSuppliers, limitsOf, seesCell } from '../workspace/src/roles/rights.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { lotsOf } from '../workspace/src/stock/stock.ts'

const made: string[] = [], folder = () => { const one = mkdtempSync(join(tmpdir(), 'moving-')); made.push(one); return one }
afterAll(() => { for (const one of made) rmSync(one, { recursive: true, force: true }) })
const SOURCE = 'made-up/shop', mark = markOf(SOURCE), T0 = Date.UTC(2026, 11, 20), id = (area: Parameters<typeof newIdOf>[1], old: string) => newIdOf(mark, area, old)
let n = 0
const step = <T extends { id: string }>(of: Kind, now: T, was: object | null = null, by = 'me'): Change => ({ id: `t${(n += 1)}`, of, item: now.id, by, at: T0 + n, was, now, whole: now }) as unknown as Change
/** A new house with nobody but its owner. */
async function house(): Promise<string> {
  const data = folder(), held = bare({ name: 'Made-up shop', currency: 'VND', lang: 'en' }, { id: 'me', name: 'Owner' })
  await put(data, ...Object.entries(held).flatMap(([of, all]) => (all as { id: string }[]).map((one) => step(of as Kind, one)))); return data
}
const all = async (data: string): Promise<Held> => { const keep = sqliteKeep(data); try { return (await keep.all()).held } finally { await keep.close() } }
const put = async (data: string, ...steps: Change[]) => { const keep = sqliteKeep(data); try { const { at } = await keep.all(); await keep.write(steps.map((one, k) => ({ ...one, n: at + k + 1 })) as never) } finally { await keep.close() } }
const chain = async (data: string) => { const keep = sqliteKeep(data); try { return (await keep.checkLog()).ok } finally { await keep.close() } }
const refused = async (work: Promise<unknown>): Promise<Report> => { const said = await work.then(() => undefined, (error: unknown) => error); if (!(said instanceof Refused)) throw said ?? new Error('It was not refused.'); return said.report }
const boxOf = (held: Held) => new Box(memorySource(), held)
const things = (held: Held) => JSON.stringify(Object.entries(held).filter(([of, some]) => of !== 'past' && some?.length).sort(([a], [b]) => (a < b ? -1 : 1)).map(([of, some]) => [of, [...(some as { id: string }[])].sort((a, b) => (a.id < b.id ? -1 : 1))]))

/** Two products, two customers, one order paid in part and one opening debt each way. */
const LINES: Line[] = [
  { area: 'role', id: 'r', name: 'Counter', like: 'sales' }, { area: 'staff', id: 's', name: 'Invented Person', role: 'r', email: 'one@shop.example' }, { area: 'supplier', id: 'v', name: 'Invented Supply' },
  { area: 'product', id: 'p1', name: 'Pan', code: 'PAN-1', brand: 'Nobrand', price: 500_000, cost: 300_000, specs: { Width: '28 cm' }, supplier: 'v' }, { area: 'product', id: 'p2', name: 'Kettle', code: 'KET-1', price: 900_001, cost: 600_000 },
  { area: 'offer', id: 'o1', supplier: 'v', code: 'V-PAN', name: 'Pan 28', price: 300_000, product: 'p1' }, { area: 'batch', id: 'b1', product: 'p1', left: 10, day: '2026-11-01', code: 'L1', cost: 300_000 },
  { area: 'customer', id: 'c1', name: 'Invented Buyer', phone: '0000000001' }, { area: 'customer', id: 'c2', name: 'Invented Firm', is: 'firm', firm: { name: 'Firm', tax: '000', place: 'Nowhere' }, contacts: [{ id: 'k', name: 'Contact', yes: T0 - 9e9 }] },
  { area: 'order', id: '1', number: 'DH1', customer: 'c1', who: 'Invented Buyer', at: T0 - 5e8, by: 's', state: 'done', taxIn: true, lines: [{ id: 'a', words: 'Pan', count: 2, price: 500_000, tax: '10', product: 'p1' }], total: 1_000_000 },
  { area: 'invoice', id: '1', number: 'HD1', order: '1', customer: 'c1', who: 'Invented Buyer', at: T0 - 5e8, sent: '2026-12-14', due: '2026-12-28', state: 'sent', taxIn: true, lines: [{ id: 'a', words: 'Pan', count: 2, price: 500_000, tax: '10', product: 'p1' }], total: 1_000_000 },
  { area: 'payment', id: '1', order: '1', invoice: '1', at: T0 - 4e8, dir: 'in', way: 'cash', amount: 400_000 },
  { area: 'debt', id: 't', side: 'theirs', customer: 'c2', number: 'OLD-1', day: '2026-10-01', amount: 70_001 }, { area: 'debt', id: 'u', side: 'ours', supplier: 'v', number: 'SUP-1', day: '2026-10-01', amount: 30_003 },
  { area: 'account', id: 'a1', kind: 'cash', name: 'Box', day: '2026-12-19', amount: 5_000 }, { area: 'account', id: 'a2', kind: 'bank', name: 'Invented Bank', day: '2026-12-19', amount: 7_000 },
]
const OWED = { theirs: 670_001, ours: 30_003 }
function file(lines: readonly Line[], { head = {}, now, owed = OWED }: { head?: Partial<Head>; now?: readonly Line[]; owed?: typeof OWED } = {}): string {
  const path = join(folder(), 'b.ndjson'), whole = now && writer(join(folder(), 'n'), { ...HEAD, ...head }); for (const one of now ?? []) whole!.line(one); const sums = whole?.end(owed).sums
  const out = writer(path, { ...HEAD, ...head }); for (const one of lines) out.line(one); out.end(owed, sums); return path
}
const HEAD: Head = { format: 'business-records', version: 1, source: SOURCE, made: T0, kind: 'whole', name: 'Made-up shop', currency: 'VND', digits: 0 }
const having = (change: (line: Line) => Line | undefined) => LINES.flatMap((one) => change(one) ?? [])
/** An order made here after the switch, of something that came in, and its payment. */
const sale = (more: Partial<Order> = {}): Order => ({ id: 'new-1', number: 'T1', who: 'Invented Buyer', row: id('customer', 'c1'), lines: [{ id: 'x', words: 'Pan', count: 3, price: 500_000, tax: '10', stock: id('product', 'p1') }], taxIn: true, currency: 'VND', state: 'over', steps: [{ id: 'x1', to: 'over', by: 'me', at: T0 }], by: 'me', at: T0, ...more }) as Order
const pays = { id: 'pay-1', dir: 'in', way: 'cash', for: 'rest', amount: 1_500_000, currency: 'VND', order: 'new-1', by: 'me', at: T0 }
/** What customers owe, by the app's own sums: on orders and invoices, and from before. */
const owes = (held: Held) => owedOf(boxOf(held), 'VND').total + (held.openingDebt ?? []).reduce((sum, one) => sum + one.cents, 0)
const left = (held: Held, product: string) => { const box = boxOf(held), row = box.one('row', id('product', product))!; return lotsOf(box, box.one('table', row.table), row)?.level }

let data = ''
beforeEach(async () => { data = await house() })

describe('coming in', () => {
  it('writes nothing on a dry run, and says the same as the run after it', async () => {
    const before = readFileSync(join(data, 'business.db')), dry = await moveIn(data, file(LINES), { dry: true })
    expect(readFileSync(join(data, 'business.db')).equals(before)).toBe(true); expect(dry.stops).toEqual([]); expect(dry.outs).toBe(0)
    const real = await moveIn(data, file(LINES)); expect(real.areas).toEqual(dry.areas); expect(real.owed.here).toEqual(OWED); expect(dry.owed.here).toEqual(OWED)
  })
  it('is a business the app itself finds nothing wrong with, and counts the same', async () => {
    await moveIn(data, file(LINES)); const held = await all(data)
    expect(faultsIn(held)).toEqual([]); expect(owes(held)).toBe(OWED.theirs); expect(await chain(data)).toBe(true)
    // The old order says two pans went: today's ten are counted after that, and stay ten.
    expect(left(held, 'p1')).toBe(10); expect(held.order!.find((one) => one.id === id('order', '1'))).toMatchObject({ number: 'DH1', at: T0 - 5e8, by: id('staff', 's') })
    expect(held.person!.filter((one) => one.access === 'owner').map((one) => one.id)).toEqual(['me'])
  })
  it('puts people into the roles this shop has already, all of them, and keeps out who left', async () => {
    const till: Role = { id: 'till', name: 'Till here', icon: 'Users', opens: ['orders'], parts: {}, tables: {}, order: 1, by: 'me', at: T0 }; await put(data, step('role', till))
    const lines: Line[] = [{ area: 'role', id: 'ban', name: 'BAN', here: 'till' }, { area: 'role', id: 'kho', name: 'KHO', here: 'not-there' }, ...having((one) => one.area === 'role' ? one : undefined),
      ...having((one) => one.area === 'staff' ? { ...one, role: 'ban', also: ['kho', 'ban'] } : undefined), { area: 'staff', id: 'gone', name: 'Invented Leaver', role: 'ban', left: '2026-11-03' }, ...having((one) => one.area === 'role' || one.area === 'staff' ? undefined : one)]
    const said = await moveIn(data, file(lines)), held = await all(data); expect(said.stops).toEqual([])
    expect(held.role!.filter((one) => one.name === 'BAN')).toEqual([]); expect(held.role!.find((one) => one.id === 'till')).toEqual(till)
    expect(held.role!.find((one) => one.id === 'not-there')).toMatchObject({ name: 'KHO', opens: [] })
    expect(held.person!.find((one) => one.id === id('staff', 's'))!.roles).toEqual(['till', 'not-there'])
    const gone = held.person!.find((one) => one.id === id('staff', 'gone'))!; expect(gone.left).toBe(Date.UTC(2026, 10, 3)); expect(works(gone)).toBe(false)
    // Again, as changes that name no role line: the person still lands there. Back out again: his own role stays.
    const later = await moveIn(data, file(having((one) => one.area === 'staff' ? { ...one, role: 'ban' } : undefined), { head: { kind: 'changes', after: T0, made: T0 + 1 }, now: lines.map((one) => one.area === 'staff' && one.id === 's' ? { ...one, also: undefined } : one) })); expect(later.stops).toEqual([])
    expect((await all(data)).person!.find((one) => one.id === id('staff', 's'))!.roles).toEqual(['till'])
    await change(data, (run) => undo(run)); await change(data, (run) => undo(run)); expect((await all(data)).role).toEqual([till])
  })
  it('lays a role this shop does not have, with the rights the file gives it, and leaves one it has as it is', async () => {
    const rights = { icon: 'Store', opens: ['goods', 'supply'], parts: { files: { sees: 'all' } }, tables: { product: { sees: 'all', change: true, columns: { cost: 'hidden' } }, customer: { sees: 'none' } }, rest: { sees: 'all', money: 'hidden' }, hideSuppliers: true, builds: true, gives: true }
    const lines = (more: object = {}): Line[] => [{ area: 'role', id: 'ban', name: 'Counter two', here: 'r-two', rights: { ...rights, ...more } as Rights }, ...having((one) => one.area === 'staff' ? { ...one, role: 'ban' } : one)]
    // Who reads a word nobody knows as a right would give more, or less, than was meant.
    expect((await refused(moveIn(data, file(lines({ rest: { sees: 'everything' } }))))).out[0]).toMatchObject({ id: 'ban', why: 'rights' })
    await moveIn(data, file(lines())); const held = await all(data), role = held.role!.find((one) => one.id === 'r-two')!, goods = held.table!.find((one) => one.sell)!, me = held.person!.find((one) => one.id === id('staff', 's'))!
    expect(role).toMatchObject({ name: 'Counter two', icon: 'Store', opens: ['goods', 'supply'], hideSuppliers: true }); expect(role.tables[goods.id]!.columns).toEqual({ [goods.stock!.cost!]: 'hidden' })
    // Nobody makes tables or hands out roles by a file.
    expect([role.builds, role.gives]).toEqual([undefined, undefined]); expect(me.roles).toEqual(['r-two'])
    const box = boxOf(held), limits = limitsOf(box, me), pan = id('product', 'p1'); expect([seesCell(box, limits, goods.id, goods.stock!.cost!), seesCell(box, limits, goods.id, goods.sell!.price), hiddenSupplier(limits)]).toEqual([false, true, true]); expect(box.one('row', pan)).toBeTruthy()
    await put(data, step('role', { ...role, opens: ['goods'] }, role)); await moveIn(data, file(lines())); expect((await all(data)).role!.find((one) => one.id === 'r-two')!.opens).toEqual(['goods'])
  })
  it('brings the menu a role knows and that a seller sees their own sales, once, and leaves what this shop chose', async () => {
    const daily = ['orders', 'till', 'goods'], ban = (more: object = {}): Line => ({ area: 'role', id: 'ban', name: 'Counter two', here: 'r-two', ownSales: true, rights: { opens: daily, daily, ...more } as Rights }), lines = (more?: object): Line[] => [ban(more), ...having((one) => one.area === 'staff' ? { ...one, role: 'ban' } : one)]
    for (const wrong of [{ daily: 'orders' }, { daily: [1] }, { daily: Array.from({ length: 8 }, (_, k) => `p${k}`) }]) expect((await refused(moveIn(data, file(lines(wrong))))).out[0]).toMatchObject({ id: 'ban', why: 'rights' })
    // A role that is here already keeps all it has. A menu is the order of its pages and gives nothing, so one without a menu gets it.
    const two = { id: 'r-two', name: 'Mine', icon: 'Store', order: 3, opens: ['orders'], parts: {}, tables: {}, by: 'me', at: 5 } satisfies Role; await put(data, step('role', two))
    const before = things(await all(data)); await moveIn(data, file(lines())); const held = await all(data), box = boxOf(held), role = held.role!.find((one) => one.id === 'r-two')!, me = box.one('person', id('staff', 's'))!
    expect(role).toEqual({ ...two, daily }); expect(dailyFor(box, me)).toEqual(daily); expect(held.house![0]!.sellers).toBe('own'); expect([...sellersFor(box, me)]).toEqual([me.id])
    // They are not given all that was sold, so the report is their own sales and no refusal. An owner, and whoever is given all of it, has the whole one.
    const all2 = { sees: 'all' } as const, whole = boxOf({ ...held, role: held.role!.map((one) => (one.id === 'r-two' ? { ...one, parts: { orders: all2, bills: all2 } } : one)) }); expect([onlyOwn(box, me), onlyOwn(box, box.one('person', 'me')), onlyOwn(whole, whole.one('person', me.id))]).toEqual([true, false, false])
    // Put away here afterwards, both stay away.
    const at = held.house![0]!; await put(data, step('role', { ...role, daily: undefined }, role), step('house', { ...at, sellers: undefined }, at))
    await moveIn(data, file(lines(), { head: { made: T0 + 1 } })); const later = await all(data); expect([later.role!.find((one) => one.id === 'r-two')!.daily, later.house![0]!.sellers]).toEqual([undefined, undefined])
    // Taken back, all is as it was, with and without a book of money in the file.
    const other = await house(); await put(other, step('role', two)); const was = things(await all(other)); expect(before).toContain('r-two')
    for (const some of [lines(), lines().filter((one) => one.area !== 'account')]) { await moveIn(other, file(some)); expect((await change(other, (run) => undo(run))).stops).toEqual([]); expect(things(await all(other))).toBe(was) }
  })
  it('brings who may not know the suppliers, whatever their roles show, and refuses to let somebody through who is here already', async () => {
    const marked = having((one) => one.area === 'staff' ? undefined : one).flatMap((one): Line[] => one.id !== 'v' || one.area !== 'supplier' ? [one] : [{ area: 'role', id: 'r2', name: 'Books', like: 'books' }, { area: 'role', id: 'r3', name: 'Store', like: 'warehouse' },
      { area: 'staff', id: 's', name: 'Invented Person', role: 'r', also: ['r2', 'r3'], noSuppliers: true }, { area: 'staff', id: 's2', name: 'Invented Other', role: 'r', also: ['r2', 'r3'] }, one])
    const data = await house(); await moveIn(data, file(marked)); const held = await all(data), box = boxOf(held), goods = held.table!.find((one) => one.sell)!, who = (old: string) => box.one('person', id('staff', old))!
    expect(['s', 's2'].map((old) => knowsNoSuppliers(box, who(old)))).toEqual([true, false]); expect(faultsIn(held)).toEqual([])
    expect([goods.stock!.cost!, goods.stock!.from!, goods.sell!.price!].map((field) => seesCell(box, limitsOf(box, who('s')), goods.id, field))).toEqual([false, false, true])
    // It is on the way back out too.
    const back = join(folder(), 'back.ndjson'); await put(data, step('person', { ...who('s'), phone: '1' }, who('s'))); await change(data, (run) => writeBack(run, back))
    expect([...recordsOf(back)].map(({ one }) => one!).find((one) => one.area === 'staff')).toMatchObject({ id: 's', noSuppliers: true })
    // Somebody with that address works here already, and sees prices: their mark is not dropped, the whole file stays out.
    const other = await house(), mail = marked.map((one) => one.area === 'staff' && one.id === 's' ? { ...one, email: 'one@shop.example' } : one)
    await put(other, step('role', { id: 'here', name: 'Here', icon: 'User', order: 1, opens: [], parts: {}, tables: {}, by: 'me', at: 1 } as Role), step('person', { id: 'there', name: 'Here', role: '', team: '', email: 'one@shop.example', access: 'member', roles: ['here'] }))
    expect(JSON.stringify(await refused(moveIn(other, file(mail))))).toContain('Hide them here first')
  })
  it('keeps what a supplier was paid for whoever sees the prices, and a supplier who owes us out of the customers of who may not know suppliers', async () => {
    const READ = { sees: 'all' } as const, dear = { product: { ...READ, columns: { cost: 'hidden' } }, customer: READ, supplier: READ } as const, history = 'Bought 300 for 11111'
    const lines = having((one) => one.area === 'supplier' ? { ...one, history } : one).flatMap((one): Line[] => one.area === 'supplier' ? [{ area: 'role', id: 'books', name: 'Books', like: 'manager' }, { area: 'role', id: 'store', name: 'Store', rights: { tables: dear } }, { area: 'role', id: 'floor', name: 'Floor', rights: { tables: dear, hideSuppliers: true, parts: { bills: READ, customers: READ } } },
      { area: 'staff', id: 'k', name: 'Books Person', role: 'books' }, { area: 'staff', id: 'w', name: 'Store Person', role: 'store' }, { area: 'staff', id: 'f', name: 'Floor Person', role: 'floor' }, one] : one.area === 'customer' && one.id === 'c1' ? [one, { area: 'customer', id: 'v-owes', name: 'Invented Supply (owes us)', supplier: 'v' }] : one.area === 'debt' && one.id === 't' ? [one, { area: 'debt', id: 'v-debt', side: 'theirs', customer: 'v-owes', number: 'V-1', day: '2026-10-01', undated: true, amount: 700 }] : [one])
    const owed = { owed: { ...OWED, theirs: OWED.theirs + 700 } }, data = await house(); await moveIn(data, file(lines, owed)); const held = await all(data), box = boxOf(held); expect(faultsIn(held)).toEqual([])
    const told = (old: string) => { const me = box.one('person', id('staff', old))!, limits = limitsOf(box, me), sees = (of: Kind, item: object) => allows(box, limits, of, item as never, sees); return JSON.stringify((['row', 'buyer', 'openingDebt'] as const).flatMap((of) => box.all(of).filter((one) => sees(of, one)).map((one) => cut(box, limits, of, one, one, sees)))) }
    expect(['k', 'w', 'f'].map((old) => told(old).includes('11111'))).toEqual([true, false, false])
    expect(['k', 'w', 'f'].map((old) => told(old).includes('Invented Supply'))).toEqual([true, true, false]); expect(['w', 'f'].map((old) => told(old).includes('Invented Buyer'))).toEqual([true, true]); expect(told('f')).not.toContain('V-1')
    // The same once more is no change, and both are on the way back out.
    expect((await moveIn(data, file(lines, { ...owed, head: { made: T0 + 1 } }))).areas.supplier).toMatchObject({ make: 0, change: 0 })
    const back = join(folder(), 'back.ndjson'), rows = held.row!.filter((one) => [id('supplier', 'v'), id('customer', 'v-owes')].includes(one.id)); await put(data, ...rows.map((was) => step('row', { ...was, values: { ...was.values, extra: 1 } }, was))); await change(data, (run) => writeBack(run, back))
    const out = [...recordsOf(back)].map(({ one }) => one!); expect(out.find((one) => one.area === 'supplier')).toMatchObject({ id: 'v', history }); expect(out.find((one) => one.area === 'customer' && one.id === 'v-owes')).toMatchObject({ supplier: 'v' })
  })
  it('writes every role of a person into the file for the way back', async () => {
    const lines: Line[] = [{ area: 'role', id: 'kho', name: 'KHO' }, ...having((one) => one.area === 'staff' ? { ...one, also: ['kho'] } : one)]; await moveIn(data, file(lines))
    const was = (await all(data)).person!.find((one) => one.id === id('staff', 's'))!; await put(data, step('person', { ...was, name: 'Invented Again' }, was))
    const path = join(folder(), 'back.ndjson'); await change(data, (run) => writeBack(run, path)); const staff = readFileSync(path, 'utf8').split('\n').filter(Boolean).map((one) => JSON.parse(one)).find((one) => one.area === 'staff')
    expect(staff).toMatchObject({ name: 'Invented Again', role: 'r', also: ['kho'] })
  })
  it('keeps a debt nobody agreed a day for without one, and says so on the way back', async () => {
    const debts: Line[] = [{ area: 'debt', id: 'none', side: 'theirs', customer: 'c2', number: 'N-1', day: '2026-10-01', undated: true, amount: 900 }, { area: 'debt', id: 'own', side: 'theirs', customer: 'c2', number: 'N-2', day: '2026-10-01', due: '2026-10-31', amount: 70 }]
    const lines = LINES.flatMap((one) => (one.area === 'debt' && one.id === 't' ? [one, ...debts] : [one])); expect((await moveIn(data, file(lines, { owed: { ...OWED, theirs: OWED.theirs + 970 } }))).stops).toEqual([])
    const here = (await all(data)).openingDebt!; expect(Object.fromEntries(here.map((one) => [one.number, one.due]))).toEqual({ 'OLD-1': '2026-10-01', 'N-1': undefined, 'N-2': '2026-10-31' })
    await put(data, ...here.map((was) => step('openingDebt', { ...was, words: 'Looked at' }, was)))
    const path = join(folder(), 'back.ndjson'); await change(data, (run) => writeBack(run, path)); const back = readFileSync(path, 'utf8').split('\n').filter(Boolean).map((one) => JSON.parse(one)).filter((one) => one.area === 'debt' && one.side === 'theirs')
    expect(Object.fromEntries(back.map((one) => [one.id, [one.due, one.undated]]))).toEqual({ t: ['2026-10-01', undefined], none: [undefined, true], own: ['2026-10-31', undefined] })
  })
  it('comes twice without doubling anything', async () => {
    await moveIn(data, file(LINES)); const once = things(await all(data)), again = await moveIn(data, file(LINES))
    expect(things(await all(data))).toBe(once); expect(Object.values(again.areas).every((one) => !one!.make && !one!.change && !one!.gone)).toBe(true)
  })
  it('refuses all of it when one đồng is off, and leaves everything as it was', async () => {
    const before = things(await all(data)), off = file(LINES, { now: having((one) => (one.area === 'payment' ? { ...one, amount: one.amount + 1 } : one)) }), said = await refused(moveIn(data, off))
    expect(said.stops.join()).toContain('400001'); expect(things(await all(data))).toBe(before)
    expect((await refused(moveIn(data, file(LINES, { owed: { ...OWED, theirs: OWED.theirs - 1 } })))).stops.join()).toContain('Customers owe 670000'); expect(things(await all(data))).toBe(before)
  })
  it('refuses a file that was cut short or changed on the way', async () => {
    const path = file(LINES), text = readFileSync(path, 'utf8'); writeFileSync(path, text.slice(0, text.length / 2)); await expect(moveIn(data, path)).rejects.toThrow()
    writeFileSync(path, text.replace('"amount":400000', '"amount":400001')); await expect(moveIn(data, path)).rejects.toThrow()
  })
  it('says in words which lines cannot come, and lets them out only by name', async () => {
    const bad = file(having((one) => (one.area === 'order' ? { ...one, total: 999_999 } : one)), { owed: { ...OWED } }), said = await refused(moveIn(data, bad))
    expect(said.out.map((one) => one.id && `${one.area}/${one.id}`)).toEqual(['order/1', 'invoice/1', 'payment/1']); expect(said.out[0]!.words).toBe('The old system says it came to 999,999, and its lines add up to 1,000,000.'); expect(said.out[1]!.words).toContain('stays out itself')
    const some = await moveIn(data, bad, { leave: ['order/1', 'invoice/1', 'payment/1'] }); expect(some.outs).toBe(3); expect((await all(data)).order ?? []).toEqual([]); expect(some.left.order).toMatchObject({ n: 1, total: 999_999 })
    expect((await refused(moveIn(await house(), bad, { vi: true }))).out[0]!.words).toContain('Hệ thống cũ')
  })
  it('does not come in while the app has the business open', async () => { const keep = sqliteKeep(data); await keep.all(); try { await expect(moveIn(data, file(LINES))).rejects.toThrow('running') } finally { await keep.close() } })
})

describe('only what changed', () => {
  const next = having((one) => (one.area === 'product' && one.id === 'p2' ? { ...one, price: 950_000 } : one)), HEAD2 = { kind: 'changes' as const, after: T0, made: T0 + 1000 }
  it('brings the change alone, and counts the whole again', async () => {
    await moveIn(data, file(LINES)); const said = await moveIn(data, file(next.filter((one) => one.id === 'p2'), { head: HEAD2, now: next }))
    expect(said.areas).toEqual({ product: { make: 0, there: 0, change: 1, kept: 0, gone: 0, out: 0 } }); expect(boxOf(await all(data)).one('row', id('product', 'p2'))!.values).toMatchObject({ price: 950_000 })
  })
  it('refuses when a file of changes is missing in between, and when nothing came before', async () => {
    const path = file([next.find((one) => one.id === 'p2')!], { head: { ...HEAD2, after: T0 + 1 }, now: next }); expect((await refused(moveIn(data, path))).stops.join()).toContain('whole file first')
    await moveIn(data, file(LINES)); expect((await refused(moveIn(data, path))).stops.join()).toContain('missing between')
  })
  it('keeps what was changed here, and asks when both sides changed it', async () => {
    await moveIn(data, file(LINES)); const row = boxOf(await all(data)).one('row', id('product', 'p2'))!, own = { ...row, values: { ...row.values, name: 'Kettle, ours' } }; await put(data, step('row', own, row))
    expect((await moveIn(data, file(LINES))).areas.product).toMatchObject({ kept: 1, there: 1 }); const both = file(next, { head: { made: T0 + 1000 } }), said = await refused(moveIn(data, both)); expect(said.out).toMatchObject([{ id: 'p2', why: 'both' }])
    await moveIn(data, both, { leave: ['product/p2'] }); expect(boxOf(await all(data)).one('row', id('product', 'p2'))).toEqual(own)
  })
  it('takes out what is gone over there', async () => {
    await moveIn(data, file(LINES)); const less = having((one) => (one.id === 'p2' ? undefined : one)); expect((await moveIn(data, file([{ area: 'gone', id: 'p2', of: 'product' }], { head: HEAD2, now: less }))).areas.product).toMatchObject({ gone: 1 })
    expect(boxOf(await all(data)).one('row', id('product', 'p2'))).toBeUndefined()
  })
})

describe('what the server writes by itself', () => {
  // The step a product stands at and the tier of a customer come on it within a minute, with nobody there.
  const NOW = T0 + 8 * 86_400_000
  const alone = async () => {
    const box = boxOf(await all(data)), at = productStep(box, NOW), rows = box.all('row'), plan = { id: 'tiers' as const, currency: 'VND', months: 12, reviewMonth: 1, days: 14, policy: 'immediate' as const, levels: [{ id: 'one', name: 'One', min: 0 }, { id: 'two', name: 'Two', min: 9e12 }], by: 'me', at: NOW }
    const marked = rows.flatMap((row) => { const next = at(row); return next?.way ? [step('row', { ...row, way: next.way }, row)] : [] }); expect(marked.length).toBeGreaterThan(0)
    await put(data, ...marked, step('memberTier', standing(plan, id('customer', 'c1'), 0, '2026-12-28')))
  }
  it('is nobody’s work: a second file still brings its change, and the changes for the old system name nothing', async () => {
    await moveIn(data, file(LINES)); await alone(); const next = having((one) => (one.area === 'product' && one.id === 'p2' ? { ...one, price: 950_000 } : one))
    expect(look(data, (run) => writeBack(run, join(folder(), 'back.jsonl'))).areas).toEqual({})
    expect((await moveIn(data, file(next, { head: { made: T0 + 1000 } }))).areas.product).toMatchObject({ change: 1, kept: 0 })
  })
  it('does not stand in the way of taking it back, and goes with it', async () => {
    const before = things(await all(data)); await moveIn(data, file(LINES)); await alone()
    expect((await change(data, (run) => undo(run))).stops).toEqual([]); expect(things(await all(data))).toBe(before); expect(await chain(data)).toBe(true)
  })
})

describe('taking it back', () => {
  it('leaves the house as it was, and the history whole', async () => { const before = things(await all(data)); await moveIn(data, file(LINES)); const said = await change(data, (run) => undo(run)); expect(said.stops).toEqual([]); expect(things(await all(data))).toBe(before); expect(await chain(data)).toBe(true); await moveIn(data, file(LINES)); expect(await chain(data)).toBe(true) })
  it('takes back only the last run', async () => {
    await moveIn(data, file(LINES)); const once = things(await all(data)); await moveIn(data, file(having((one) => (one.id === 'p2' ? undefined : one.area === 'product' ? { ...one, price: 1 } : one)), { head: { made: T0 + 5 } })); expect(things(await all(data))).not.toBe(once)
    await change(data, (run) => undo(run)); expect(things(await all(data))).toBe(once); await moveIn(data, file(LINES)); expect(things(await all(data))).toBe(once)
  })
  it('throws nobody’s work away: it refuses, or keeps what was sold with all that belongs to it', async () => {
    await moveIn(data, file(LINES)); await put(data, step('order', sale()), step('payment', pays)); const before = things(await all(data)), said = await change(data, (run) => undo(run)).catch((error: unknown) => error)
    expect(said).toBeInstanceOf(Stays); expect((said as Stays).message).toContain('1 orders'); expect(things(await all(data))).toBe(before)
    await change(data, (run) => undo(run, { keep: true })); const held = await all(data), box = boxOf(held)
    expect(held.order!.map((one) => one.id)).toEqual(['new-1']); expect(box.one('row', id('customer', 'c1'))).toBeTruthy(); expect(box.one('row', id('product', 'p1'))).toBeTruthy(); expect(box.one('row', id('customer', 'c2'))).toBeUndefined(); expect(faultsIn(held)).toEqual([]); expect(await chain(data)).toBe(true)
  })
})

describe('going back', () => {
  it('loses no sale: what was made here comes into another house with the same money and the same shelf', async () => {
    const first = file(LINES), other = await house(); await moveIn(data, first); await moveIn(other, first)
    const row = boxOf(await all(data)).one('row', id('customer', 'c1'))!, trip = { id: 'trip-1', row: id('product', 'p1'), batch: id('batch', 'b1'), do: 'out', n: 3, on: '2026-12-20', at: T0 + 50, by: 'me', order: 'new-1' }
    await put(data, step('order', sale({ off: { percent: '10' } })), step('payment', { ...pays, amount: 1_350_000 }), step('trip', trip), step('row', { ...row, values: { ...row.values, town: 'Elsewhere' } }, row))
    const path = join(folder(), 'back.ndjson'), said = look(data, (run) => writeBack(run, path, { now: T0 + 9e7 }))
    expect(headOf(path)).toMatchObject({ kind: 'changes', after: T0, source: SOURCE }); expect(said.areas).toEqual({ batch: { new: 0, changed: 1, gone: 0 }, customer: { new: 0, changed: 1, gone: 0 }, order: { new: 1, changed: 0, gone: 0 }, payment: { new: 1, changed: 0, gone: 0 } })
    expect(said.evened).toEqual(['order/new-1 (T1)']); expect(said.hand).toEqual([]); expect([...recordsOf(path)].map(({ one }) => one!.area)).toEqual(['batch', 'customer', 'order', 'payment'])
    const came = await moveIn(other, path); expect(came.stops).toEqual([]); const held = await all(other); expect(left(held, 'p1')).toBe(7); expect(left(await all(data), 'p1')).toBe(7)
    expect(owes(held)).toBe(owes(await all(data)))
  })
  it('says what it has no line for', async () => { await moveIn(data, file(LINES)); await put(data, step('bill', { id: 'rent', way: 'out', number: 'R1', who: 'Landlord', lines: [{ id: 'l', words: 'Rent', count: 1, price: 5 }], tax: '0', currency: 'VND', sent: '2026-12-20', due: '2026-12-20', state: 'sent', by: 'me', at: T0 } as never)); const said = look(data, (run) => writeBack(run, join(folder(), 'x'), { now: T0 + 9e7 })); expect(said.not).toEqual({ bill: 1 }); expect(said.areas).toEqual({}) })
})

it('makes up a business of any size that comes in to the đồng, goes back to nothing and never names anybody', async () => {
  const path = join(folder(), 'big.ndjson'), size = { products: 120, customers: 200, orders: 600 }; madeUp(path, size); const once = readFileSync(path, 'utf8'); madeUp(path, size); expect(readFileSync(path, 'utf8')).toBe(once)
  const before = things(await all(data)), said = await moveIn(data, path); expect(said.stops).toEqual([]); expect(said.outs).toBe(0); const held = await all(data)
  expect(faultsIn(held)).toEqual([]); expect(owes(held)).toBe(said.owed.said.theirs); expect(once).not.toMatch(/"phone":"(?!0000)/)
  const back = look(data, (run) => writeBack(run, join(folder(), 'none'), { now: Date.UTC(2027, 0, 1) })); expect(back.areas).toEqual({}); await change(data, (run) => undo(run)); expect(things(await all(data))).toBe(before)
})
