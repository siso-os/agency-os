// Who sells may see what customers owe and take the money in, and is told nothing of what we owe a supplier. A shop with one supplier whose name, bill and sums
// stand nowhere else, so whatever comes through is found by looking for them in everything the server answers.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Kind, Payment, Person, Role, Row } from '../workspace/src/base/model.ts'
import { took } from '../workspace/src/debts/acts.ts'
import { debtors } from '../workspace/src/debts/owed.ts'
import { paperOf } from '../workspace/src/print/papers.ts'
import { rightsOf } from '../workspace/src/roles/really.ts'
import { closedTo, knowsOpen, OWED, seesOf } from '../workspace/src/roles/sees.ts'
import { gatheredRequests } from '../workspace/src/server-kinds.ts'
import { came, edit, open, shutAll, type Browser, type Os } from './workspace-ways-kit.ts'

const FIRM = 'Zorblat', IBAN = '55511122233', WE_OWE = 8181818, SPENT = 7272727, OWES_US = 9393939
const SAYS: Record<string, RegExp> = { name: /zorblat/i, iban: /55511122233/, owed: /81[ ,.]?818[ ,.]?18|8181818/, spent: /72[ ,.]?727[ ,.]?27|7272727/, back: /93[ ,.]?939[ ,.]?39|9393939/, bill: /out-(1|2|3)|NCC-77/ }
const said = (text: string) => Object.entries(SAYS).flatMap(([what, is]) => (is.test(text) ? [what] : []))
const READ = { sees: 'all' } as const, WORK = { sees: 'all', add: true, change: true } as const
const sells = { icon: 'Handshake', order: 1, opens: ['orders', 'customers', 'debts'], parts: { orders: WORK, customers: WORK, days: WORK }, tables: { t_who: WORK, t_goods: { ...READ, money: 'hidden' } }, rest: { ...READ, money: 'hidden' }, cuts: true, by: 'ann', at: 1 } as const
const ROLES = [
  { id: 'r-before', name: 'Sales as they were', ...sells },
  { id: 'r-retail', name: 'Retail', ...sells, parts: { ...sells.parts, owed: WORK }, tables: { ...sells.tables, t_firms: { sees: 'none' } }, hideSuppliers: true },
  { id: 'r-whole', name: 'Wholesale', ...sells, parts: { ...sells.parts, owed: WORK } },
  { id: 'r-looks', name: 'Looks', ...sells, parts: { ...sells.parts, owed: READ } },
  { id: 'r-books', name: 'Books', ...sells, parts: { ...sells.parts, bills: { ...WORK, drop: true } }, gives: true },
] as unknown as Role[]
let os: Os
const held = async (by: Browser) => ((await (await by.ask('GET', '/api/all')).json()) as { held: Held }).held
const boxOf = (some: Held, me: string) => { const all = { ...some, house: [{ ...some.house![0]!, me }] }; return new Box(memorySource(all), all) }
const owes = (box: Box) => Object.fromEntries(debtors(box, '2026-12-31').map((one) => [one.name, one.owes]))
/** Everything the server says to them: all of it, the newest of it, and every question a module answers. */
const everything = async (by: Browser) => { const out: string[] = []; for (const path of ['/all', '/newest?first=1', ...gatheredRequests().filter((one) => one.method === 'GET').map((one) => one.path)]) { const got = await by.ask('GET', `/api${path}`), text = await got.text(); if (path === '/all') expect(got.status).toBe(200); if (got.ok) out.push(text) } return out.join('\n') }

beforeAll(async () => {
  os = await open(); const { box } = os, currency = box.one('house', 'house')!.currency, put = (of: string, one: object) => box.put(of as 'row', { by: 'ann', at: 1, ...one } as unknown as Row)
  const bill = (id: string, way: 'in' | 'out', who: string, price: number, more: object = {}) => put('bill', { id, way, number: id, who, lines: [{ id: `${id}-1`, words: way === 'in' ? 'Lamps' : `Goods of ${FIRM}`, count: 1, price }], tax: '0', currency, sent: '2026-12-01', due: '2026-12-10', state: 'sent', ...more })
  put('table', { id: 't_firms', name: 'Suppliers', one: 'Supplier', icon: 'Box', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }] })
  put('table', { id: 't_who', name: 'Customers', one: 'Customer', icon: 'Users', order: 2, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }] })
  put('table', { id: 't_goods', name: 'Goods', one: 'Good', icon: 'Box', order: 3, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money', currency }] })
  box.patch('house', 'house', { sellers: 'own' })
  put('row', { id: 'firm', table: 't_firms', order: 1, values: { name: FIRM } })
  for (const [id, name] of [['hoa', 'Hoa'], ['minh', 'Minh'], ['lan', 'Lan']]) put('row', { id, table: 't_who', order: 1, values: { name } })
  bill('in-1', 'in', 'Hoa', 500_000, { row: 'hoa' }); bill('in-2', 'in', 'Minh', 300_000, { row: 'minh' })
  bill('out-1', 'out', FIRM, WE_OWE, { number: 'NCC-77', row: 'firm' }); bill('out-2', 'out', FIRM, SPENT, { row: 'firm', state: 'paid', paid: '2026-12-02' })
  put('payment', { id: 'p1', dir: 'in', way: 'cash', for: 'part', amount: 100_000, currency, bill: 'in-1' })
  put('openingDebt', { id: 'old-1', number: 'OB-0001', who: 'Lan', row: 'lan', cents: 250_000, currency, on: '2026-01-01', words: 'From before' })
  // What a supplier owes us, as a move from another app files it: under a customer who never bought a thing.
  put('row', { id: 'back', table: 't_who', order: 1, values: { name: `${FIRM} (owes us)` } }); put('buyer', { id: 'back', code: 'K-9', seller: 'firm' })
  put('openingDebt', { id: 'old-2', number: 'OB-0002', who: `${FIRM} (owes us)`, row: 'back', cents: OWES_US, currency, on: '2026-01-01', words: 'Sent back to them' })
  put('order', { id: 'o1', number: 'O-1', who: 'Minh', row: 'minh', currency, state: 'over', whose: 'cy', steps: [{ id: 's1', to: 'over', by: 'cy', at: 2 }], lines: [{ id: 'l1', words: 'Lamp', count: 1, price: 120_000, tax: '0' }] })
  bill('in-3', 'in', 'Minh', 120_000, { row: 'minh', order: 'o1' })
  put('transit', { id: 'w1', how: 'transfer', cents: 50_000, currency, bill: 'in-2', on: '2026-12-30' })
  put('transit', { id: 'w2', how: 'carrier', collector: 'supplier', holder: FIRM, code: 'COD-5', cents: 60_000, currency, bill: 'in-2', on: '2026-12-30' })
  put('payee', { id: 'firm', of: 'row', accounts: [{ id: 'ac1', holder: FIRM, number: IBAN, by: 'ann', at: 1 }] })
  put('account', { id: 'acc', name: 'Main', currency })
  put('statement', { id: 'st', account: 'acc', name: 'dec.csv', format: 'csv', from: '2026-12-01', until: '2026-12-31', many: 1, twice: 0 })
  put('entry', { id: 'e1', account: 'acc', statement: 'st', n: 1, on: '2026-12-05', cents: -SPENT, words: `PAY ${FIRM}`, who: FIRM })
  put('deed', { id: 'd1', told: `Paid ${FIRM}`, changes: [{ id: 'c1', of: 'bill', item: 'out-2', was: null, now: box.one('bill', 'out-2'), by: 'ann', at: 1 }] })
  for (const one of ROLES) box.put('role', one)
  await box.settled()
})
afterAll(shutAll)
const as = async (role: string, who = 'bob') => { os.box.patch('person', who, { roles: [role] } as Partial<Person>); await os.box.settled(); return came(os, who) }

describe('what customers owe, as a right of its own', () => {
  it('shows the sums of the debts page to whoever sells, the same ones the owner has', async () => {
    const { [`${FIRM} (owes us)`]: back, ...all } = owes(boxOf(await held(await came(os, 'ann')), 'ann')); expect([all, back]).toEqual([{ Hoa: 400_000, Minh: 310_000, Lan: 250_000 }, OWES_US])
    for (const role of ['r-retail', 'r-whole', 'r-looks']) {
      const box = boxOf(await held(await as(role)), 'bob')
      expect(owes(box), role).toEqual(all)
      expect([closedTo(box, 'bob', OWED, true), knowsOpen(box, box.one('person', 'bob'))], role).toEqual([null, true])
    }
    const before = boxOf(await held(await as('r-before')), 'bob')
    expect(before.all('bill')).toEqual([]); expect(closedTo(before, 'bob', OWED, true)?.is).toBe('closed')
  })
  it('says nothing of a supplier: no bill, no sum, no name', async () => {
    for (const [role, knows] of [['r-retail', false], ['r-whole', true]] as const) {
      const by = await as(role), text = await everything(by), some = await held(by)
      // Wholesale may know who the suppliers are, and still not what is owed to them.
      expect(said(text).filter((one) => !(knows && one === 'name')), role).toEqual([])
      expect([some.bill!, some.openingDebt!].map((all) => all.map((one) => one.id).sort()), role).toEqual([['in-1', 'in-2', 'in-3'], ['old-1']])
      for (const of of ['payee', 'entry', 'statement', 'account', 'odd', 'offset'] as Kind[]) expect((some as Record<string, unknown[]>)[of] ?? [], `${role} ${of}`).toEqual([])
      const box = boxOf(some, 'bob'); expect(seesOf(box, box.one('person', 'bob'), ['bill']), role).toBe('none'); expect(closedTo(box, 'bob', ['order', 'bill'], true)?.is, role).toBe('closed')
    }
  })
  it('prints a bill of a supplier without the name for whoever keeps the books and may not know it', async () => {
    const role = os.box.one('role', 'r-books')!; os.box.patch('role', role.id, { hideSuppliers: true }); await os.box.settled()
    try {
      const box = boxOf(await held(await as('r-books')), 'bob'), bill = box.one('bill', 'out-1')!; expect(bill.who).toBeUndefined()
      const facts = paperOf(box, { of: 'bill', id: 'out-1', kind: 'invoice', now: 1 })!.blocks.find((one) => one.is === 'facts')
      expect(facts).toBeDefined(); expect(JSON.stringify(facts)).not.toMatch(SAYS.name!)
    } finally { os.box.patch('role', role.id, { hideSuppliers: undefined }); await os.box.settled() }
  })
  it('finds a leak when there is one', async () => {
    const role = os.box.one('role', 'r-retail')!; os.box.patch('role', role.id, { parts: { ...role.parts, bills: READ } }); await os.box.settled()
    try { expect(said(await everything(await as('r-retail')))).not.toEqual([]) } finally { os.box.patch('role', role.id, { parts: role.parts }); await os.box.settled() }
  })
  it('lets them take the money in, and an invoice that is covered says so', async () => {
    for (const role of ['r-retail', 'r-whole']) {
      const by = await as(role), box = boxOf(await held(by), 'bob'), one = debtors(box, '2026-12-31').find((each) => each.name === 'Hoa')!, before = os.box.one('bill', 'in-1')!, paid = new Set(os.box.all('payment').map((each) => each.id))
      expect(took(box, one.pieces, one.owes, 'transfer')).toBeUndefined()
      const payment = box.all('payment').find((each) => !paid.has(each.id))!, bill = box.one('bill', 'in-1')!; expect(bill.state).toBe('paid')
      const got = await by.ask('POST', '/api/changes', { changes: [edit('payment', null, payment), { ...edit('bill', before, bill), was: { state: before.state }, now: { state: bill.state, paid: bill.paid } }] }); expect([role, got.status, got.ok ? '' : await got.text()]).toEqual([role, 200, ''])
      expect(os.box.one('bill', 'in-1')!.state).toBe('paid')
      os.box.drop('payment', payment.id); os.box.patch('bill', 'in-1', { state: 'sent', paid: undefined }); await os.box.settled()
    }
  })
  it('lets them do that and no more', async () => {
    const currency = os.box.one('house', 'house')!.currency, pay = (more: object) => edit('payment', null, { id: `x${Math.random()}`, dir: 'in', way: 'cash', for: 'part', amount: 1000, currency, by: 'bob', at: Date.now(), ...more } as Payment)
    const part = (of: Kind, id: string, was: object, now: object) => ({ ...edit(of, os.box.one(of, id)! as never, null), was, now }), old = os.box.one('openingDebt', 'old-1')!
    const save = async (by: Browser, ...changes: object[]) => (await by.ask('POST', '/api/changes', { changes })).status, sales = await as('r-whole')
    expect(await save(sales, pay({ bill: 'out-1' })), 'a payment for a bill of a supplier').toBe(403)
    expect(await save(sales, pay({ bill: 'in-1', dir: 'back', turns: 'p1', why: 'x' })), 'money that goes back').toBe(403)
    expect(await save(sales, part('bill', 'in-1', { state: 'sent' }, { state: 'paid', paid: '2026-12-31' })), 'paid, and no money came').toBe(403)
    expect(await save(sales, part('bill', 'in-1', { due: '2026-12-10' }, { due: '2027-12-10' })), 'another day on an invoice').toBe(403)
    expect(await save(sales, part('bill', 'out-1', { state: 'sent' }, { state: 'paid', paid: '2026-12-31' })), 'a bill of a supplier is not there for them').toBe(404)
    expect(await save(sales, edit('bill', null, { ...os.box.one('bill', 'in-1')!, id: 'in-9', number: 'in-9', by: 'bob' })), 'a new invoice').toBe(403)
    expect(await save(sales, part('openingDebt', 'old-1', {}, { off: { by: 'bob', at: 1, why: 'x' } })), 'an old debt written off').toBe(403)
    expect(await save(sales, part('openingDebt', 'old-1', {}, { paid: [{ id: 'op1', amount: 1000, way: 'cash', by: 'bob', at: Date.now() }] })), 'money for an old debt').toBe(200)
    expect(await save(sales, edit('transit', null, { id: 'w9', how: 'transfer', cents: 1000, currency, bill: 'in-2', on: '2026-12-31', by: 'bob', at: Date.now() })), 'they say they sent it').toBe(200)
    os.box.drop('transit', 'w9'); os.box.patch('openingDebt', 'old-1', { paid: old.paid }); await os.box.settled()
    const looks = await as('r-looks'); expect(await save(looks, pay({ bill: 'in-1' })), 'whoever only looks').toBe(403)
    expect(await save(await as('r-before'), pay({ bill: 'in-1' })), 'whoever is not shown it').toBe(403)
  })
  it('says that a debt is less, and not that it was set against what we owed', async () => {
    const put = (id: string, offset?: string) => os.box.put('payment', { id, dir: 'in', way: 'other', for: 'part', amount: 40_000, currency: os.box.one('house', 'house')!.currency, bill: 'in-1', by: 'ann', at: 2, ...(offset ? { offset } : {}) } as Payment)
    put('p-set', 'set-zorblat'); await os.box.settled()
    try {
      const some = await held(await as('r-whole')), one = some.payment!.find((each) => each.id === 'p-set')!
      expect(one).toMatchObject({ amount: 40_000, instead: 'three' }); expect('offset' in one).toBe(false); expect(owes(boxOf(some, 'bob')).Hoa).toBe(360_000)
      const retail = (await held(await as('r-retail'))).transit!.find((each) => each.id === 'w2')!; expect(retail.cents).toBe(60_000); expect(Object.keys(retail)).not.toEqual(expect.arrayContaining(['holder']))
    } finally { os.box.drop('payment', 'p-set'); await os.box.settled() }
  })
  it('goes with the customer: who has their own customers has their debts, and nobody else\'s', async () => {
    os.box.put('role', { ...ROLES[2]!, id: 'r-few', name: 'Their own', tables: { ...ROLES[2]!.tables, t_who: { sees: 'own' } } } as Role); os.box.patch('row', 'hoa', { maker: 'bob' }); await os.box.settled()
    const some = await held(await as('r-few')); expect(some.bill!.map((one) => one.id)).toEqual(['in-1']); expect(some.openingDebt ?? []).toEqual([])
    os.box.patch('row', 'hoa', { maker: undefined }); await os.box.settled()
  })
  it('is said on the page about roles as the server does it', async () => {
    const says = (role: string) => { os.box.patch('person', 'bob', { roles: [role] }); return Object.fromEntries(rightsOf(os.box, os.box.one('person', 'bob')!).filter((one) => one.id === 'part owed' || one.id === 'part bills' || one.id === 'also bank').map((one) => [one.id, `${one.sees}${one.add ? ' +' : ''}`])) }
    expect(says('r-retail')).toEqual({ 'part owed': 'all +', 'part bills': 'none', 'also bank': 'none' }); expect(says('r-before')).toMatchObject({ 'part owed': 'none' })
    expect(says('r-books')).toMatchObject({ 'part owed': 'all +', 'part bills': 'all +', 'also bank': 'all' }); await os.box.settled()
  })
})
