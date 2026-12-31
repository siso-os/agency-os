// Real-server tests for debts: cancelling a promise, expected bank arrival day on transfers,
// printable customer statements (PDF & JSON), opening debt as its own counted row (never a dated invoice),
// and the invariant that customer debt is always derived from invoices/orders/openings across sale, cancel, return and join.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Bill, type Call, type Change, type Held, type Order, type Payment, type Person, type Row, type Table, type Transit } from '../workspace/src/base/model.ts'
import { join as joinCustomers } from '../workspace/src/customers/join.ts'
import { arrived, cancelPromise, reached, setExpected, setOut, took, writeOld } from '../workspace/src/debts/acts.ts'
import { owedBy } from '../workspace/src/debts/limit.ts'
import { debtors, toCall } from '../workspace/src/debts/owed.ts'
import { statementSheet } from '../workspace/src/debts/statement.ts'
import { onTheWay } from '../workspace/src/debts/way.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { earnedOf } from '../workspace/src/profit/earned.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { secondYes } from './second-yes.ts'

const AT = 'http://shop.test'
const TODAY = '2026-06-16'
const atDay = (day: string, hour = 10) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00Z`).getTime()

const folders: string[] = []
const opened: Served[] = []
afterEach(async () => {
  for (const os of opened.splice(0)) await os.close().catch(() => {})
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const person = (id: string, part: Partial<Person> = {}): Person => ({
  id, name: id, role: '', team: '', email: `${id}@shop.test`, access: 'member', ...part,
})

const custTable: Table = {
  id: 'customers', name: 'Customers', one: 'Customer', icon: 'Users', order: 1, by: 'ann', at: 1, views: [],
  fields: [
    { id: 'name', name: 'Name', type: 'text' },
    { id: 'phone', name: 'Phone', type: 'phone' },
    { id: 'email', name: 'Email', type: 'email' },
    { id: 'debt', name: 'Typed debt (ignored)', type: 'number' },
  ],
}

const row = (id: string, name: string, values: Row['values'] = {}): Row => ({
  id, table: 'customers', order: 1, by: 'ann', at: 1, made: 1, values: { name, ...values },
})

const bill = (id: string, rowId: string, who: string, cents: number, sent: string, due: string, more: Partial<Bill> = {}): Bill => ({
  id, way: 'in', number: id.toUpperCase(), who, row: rowId,
  lines: [{ id: 'l1', words: 'Goods', count: 1, price: cents }],
  tax: '0', currency: 'VND', sent, due, state: 'sent', by: 'ann', at: atDay(sent), ...more,
})

const order = (id: string, rowId: string, who: string, cents: number, day: string, more: Partial<Order> = {}): Order => ({
  id, number: id.toUpperCase(), who, row: rowId,
  lines: [{ id: 'l1', words: 'Cabinet', count: 2, price: Math.round(cents / 2), tax: '0' }],
  currency: 'VND', state: 'over',
  steps: [{ id: 's1', to: 'over', by: 'ann', at: atDay(day) }],
  by: 'ann', at: atDay(day), ...more,
})

const payment = (id: string, on: { bill?: string; order?: string }, amount: number, day: string, more: Partial<Payment> = {}): Payment => ({
  id, dir: 'in', way: 'transfer', for: 'part', amount, currency: 'VND', by: 'ann', at: atDay(day), on: day, ...on, ...more,
})

class Client {
  cookie = ''
  readonly os: Served
  constructor(os: Served) { this.os = os }
  async ask(method: string, path: string, body?: unknown): Promise<Response> {
    const res = await this.os.fetch(new Request(AT + path, {
      method,
      headers: {
        ...(method === 'GET' ? {} : { origin: AT }),
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), '10.0.0.1')
    const set = res.headers.get('set-cookie')
    if (set) this.cookie = set.split(';')[0]!
    return res
  }
  async login(who: string) {
    const link = (await this.os.link(who)).split('/').at(-1)
    const res = await this.ask('POST', '/api/door', { link })
    expect(res.status).toBe(200)
  }
  async all() {
    const res = await this.ask('GET', '/api/all')
    expect(res.status).toBe(200)
    return (await res.json()) as { held: Held; at: number }
  }
  async put(...changes: Array<Pick<Change, 'of' | 'item' | 'was' | 'now'>>) {
    const full: Change[] = changes.map((one) => ({ id: newId(), by: 'whoever', at: Date.now(), ...one }))
    const res = await this.ask('POST', '/api/changes', { changes: full })
    return { status: res.status, ...((await res.json()) as { why?: string; at?: number; held?: boolean }) }
  }
}

async function startServer(seed: Partial<Held> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'os-debts-'))
  folders.push(dir)
  const base = bare({ name: 'Harbour Supply', currency: 'VND', lang: 'en' }, { id: 'ann', name: 'Ann' })
  const first = (): Held => ({
    ...base,
    house: base.house!.map((h) => ({ ...h, payto: 'cash' as const, places: ['home', 'customers', 'orders', 'money', 'debts', 'print'] })),
    person: [...base.person!, person('olga', { access: 'owner' }), person('bob'), person('cy')],
    table: [...base.table!, custTable],
    account: [{ id: 'acc1', name: 'Main Bank', number: '0011223344', currency: 'VND', by: 'ann', at: 1 }],
    row: [
      row('alder', 'Alder Lodge', { phone: '+84901234567', email: 'pay@alder.example' }),
      row('birch', 'Birch Inn', { phone: '+84909876543', email: 'pay@birch.example' }),
    ],
    ...seed,
  })
  const os = await serve({ keep: sqliteKeep(dir), first })
  opened.push(os)
  return os
}

describe('debts through real server: promise cancel, transfer expected day, statement, opening debt & derivation invariant', () => {
  it('cancels an open promise with a reason, returns the debtor to the call list, and blocks missing reason or second cancel', async () => {
    const os = await startServer({
      bill: [bill('b1', 'alder', 'Alder Lodge', 500_000, '2026-05-01', '2026-05-15', { by: 'bob' })],
    })
    const bob = new Client(os), cy = new Client(os)
    await bob.login('bob')
    await cy.login('cy')

    // Bob records a future promise to pay through the real server.
    const futureDay = dayKey(Date.now() + 7 * 86_400_000)
    const call: Call = {
      id: 'p1', to: 'alder', name: 'Alder Lodge', why: 'late', how: 'spoke',
      by: 'bob', at: Date.now() - 1000, again: futureDay, word: true,
      owed: { went: 'promised', promised: 500_000, currency: 'VND' },
    }
    expect((await bob.put({ of: 'call', item: call.id, was: null, now: call })).status).toBe(200)

    const beforeCancel = debtors(new Box(memorySource(), (await bob.all()).held), dayKey(Date.now()))
    expect(beforeCancel[0]!.word).toMatchObject({ on: futureDay, is: 'waits' })
    expect(toCall(beforeCancel[0]!, dayKey(Date.now()))).toBe(false)

    // Missing reason is refused by the server.
    const emptyWhy = await cy.put({ of: 'call', item: call.id, was: call, now: { ...call, off: { by: 'cy', at: Date.now(), why: '   ' } } })
    expect(emptyWhy.status).toBeGreaterThanOrEqual(400)
    expect(emptyWhy.why).toBeTruthy()

    // Spoofing another person's id in off.by is refused.
    const wrongBy = await cy.put({ of: 'call', item: call.id, was: call, now: { ...call, off: { by: 'bob', at: Date.now(), why: 'Customer rescheduled' } } })
    expect(wrongBy.status).toBeGreaterThanOrEqual(400)
    expect(wrongBy.why).toBeTruthy()

    // Cy cancels the open promise with a real reason.
    const cancelled: Call = { ...call, off: { by: 'cy', at: Date.now(), why: 'Customer asked to reschedule' } }
    expect((await cy.put({ of: 'call', item: call.id, was: call, now: cancelled })).status).toBe(200)

    // Active promise is gone, history records it as 'off', and debtor is back on the call list the next day.
    const afterHeld = (await bob.all()).held
    const nextDay = dayKey(Date.now() + 86_400_000)
    const afterCancel = debtors(new Box(memorySource(), afterHeld), nextDay)
    expect(afterCancel[0]!.word).toBeUndefined()
    expect(afterCancel[0]!.kept.get(call.id)).toBe('off')
    expect(toCall(afterCancel[0]!, nextDay)).toBe(true)

    // Cancelling an already-cancelled promise is refused by the server.
    const twice = await cy.put({ of: 'call', item: call.id, was: cancelled, now: { ...cancelled, off: { by: 'cy', at: Date.now(), why: 'Second try' } } })
    expect(twice.status).toBeGreaterThanOrEqual(400)
    expect(twice.why).toBeTruthy()
  })

  it('sets expected bank arrival day on a pending transfer through the server, updates overdue status, and blocks invalid dates or carrier transits', async () => {
    const os = await startServer({
      bill: [bill('b1', 'alder', 'Alder Lodge', 900_000, '2026-06-01', '2026-06-05', { by: 'bob' })],
    })
    const bob = new Client(os), ann = new Client(os)
    await bob.login('bob')
    await ann.login('ann')

    const tr: Transit = {
      id: 't1', how: 'transfer', cents: 400_000, currency: 'VND',
      bill: 'b1', on: '2026-06-10', by: 'bob', at: atDay('2026-06-10'),
    }
    const carrierTr: Transit = {
      id: 't2', how: 'carrier', cents: 200_000, currency: 'VND',
      bill: 'b1', holder: 'Swift', on: '2026-06-10', by: 'bob', at: atDay('2026-06-10', 11),
    }
    expect((await bob.put(
      { of: 'transit', item: tr.id, was: null, now: tr },
      { of: 'transit', item: carrierTr.id, was: null, now: carrierTr },
    )).status).toBe(200)

    // Without expected day: 6 days after 2026-06-10 (> default 3) is late on TODAY (2026-06-16).
    const before = onTheWay(new Box(memorySource(), (await bob.all()).held), TODAY)
    expect(before.find((w) => w.transit.id === 't1')!.late).toBe(true)

    // Expected day before transit.on is refused by server.
    const badDate = await bob.put({ of: 'transit', item: tr.id, was: tr, now: { ...tr, expected: '2026-06-09' } })
    expect(badDate.status).toBeGreaterThanOrEqual(400)
    expect(badDate.why).toBeTruthy()

    // Setting expected day on a carrier transit is refused by server.
    const badCarrier = await bob.put({ of: 'transit', item: carrierTr.id, was: carrierTr, now: { ...carrierTr, expected: '2026-06-20' } })
    expect(badCarrier.status).toBeGreaterThanOrEqual(400)
    expect(badCarrier.why).toBeTruthy()

    // Setting expected bank day to 2026-06-18 succeeds through server.
    const withExpected: Transit = { ...tr, expected: '2026-06-18' }
    expect((await bob.put({ of: 'transit', item: tr.id, was: tr, now: withExpected })).status).toBe(200)

    const held = (await bob.all()).held
    const box = new Box(memorySource(), held)
    // Not late on 2026-06-16 or on the expected day 2026-06-18; becomes late on 2026-06-19.
    expect(onTheWay(box, '2026-06-16').find((w) => w.transit.id === 't1')!.late).toBe(false)
    expect(onTheWay(box, '2026-06-18').find((w) => w.transit.id === 't1')!.late).toBe(false)
    expect(onTheWay(box, '2026-06-19').find((w) => w.transit.id === 't1')!.late).toBe(true)

    // Owner setting house.transferWaitDays = 7 applies when expected is cleared.
    expect((await bob.put({ of: 'transit', item: tr.id, was: withExpected, now: { ...tr, expected: undefined } })).status).toBe(200)
    const h = (await ann.all()).held.house![0]!
    expect((await ann.put({ of: 'house', item: 'house', was: h, now: { ...h, transferWaitDays: 7 } })).status).toBe(200)
    const updatedBox = new Box(memorySource(), (await bob.all()).held)
    expect(onTheWay(updatedBox, '2026-06-16').find((w) => w.transit.id === 't1')!.late).toBe(false)
    expect(onTheWay(updatedBox, '2026-06-18').find((w) => w.transit.id === 't1')!.late).toBe(true)
  })

  it('serves a printable per-customer debt statement (JSON & real PDF bytes) with opening balance, invoices, payments, returns and aging', async () => {
    const os = await startServer({
      openingDebt: [{
        id: 'ob1', number: 'OB-0001', who: 'Alder Lodge', row: 'alder', cents: 300_000, currency: 'VND',
        on: '2026-04-01', due: '2026-04-15', words: 'Carried forward',
        paid: [{ id: 'op1', amount: 100_000, way: 'cash', on: '2026-04-20', by: 'ann', at: atDay('2026-04-20') }],
        by: 'ann', at: atDay('2026-04-01'),
      }],
      bill: [bill('b1', 'alder', 'Alder Lodge', 500_000, '2026-05-01', '2026-05-20')],
      payment: [payment('pay1', { bill: 'b1' }, 150_000, '2026-05-10')],
      order: [order('o1', 'alder', 'Alder Lodge', 200_000, '2026-06-05')],
      transit: [{ id: 'tr1', how: 'transfer', cents: 50_000, currency: 'VND', bill: 'b1', on: '2026-06-15', by: 'ann', at: atDay('2026-06-15') }],
    })
    const ann = new Client(os)
    await ann.login('ann')

    // JSON sheet via real module route
    const jsonRes = await ann.ask('GET', '/api/modules/debts/statement?id=alder&format=json')
    expect(jsonRes.status).toBe(200)
    const sheet = (await jsonRes.json()) as NonNullable<ReturnType<typeof statementSheet>>
    expect(sheet.kind).toBe('statement')
    expect(sheet.title).toContain('Alder Lodge')
    const serialized = JSON.stringify(sheet)
    expect(serialized).toContain('OB-0001')
    expect(serialized).toContain('B1')
    expect(serialized).toContain('O1')
    expect(serialized).toContain('0011223344') // house bank account
    // Charged = 300k + 500k + 200k = 1,000,000; Paid = 100k + 150k = 250,000; Transit = 50,000; Still owed = 700,000
    expect(serialized).toContain('700,000')

    // Real PDF via real module route
    const pdfRes = await ann.ask('GET', '/api/modules/debts/statement?id=alder')
    expect(pdfRes.status).toBe(200)
    expect(pdfRes.headers.get('content-type')).toBe('application/pdf')
    const bytes = new Uint8Array(await pdfRes.arrayBuffer())
    expect(new TextDecoder().decode(bytes.subarray(0, 5))).toBe('%PDF-')
    expect(bytes.length).toBeGreaterThan(1_000)

    // Unknown customer returns 404
    const missing = await ann.ask('GET', '/api/modules/debts/statement?id=nonexistent')
    expect(missing.status).toBe(404)
  })

  it('proves debt is never typed in, opening debt is its own counted row (never a dated invoice or revenue), and debt tracks sale, cancel, return and customer join', async () => {
    const os = await startServer()
    const ann = new Client(os), olga = new Client(os)
    await ann.login('ann')
    await olga.login('olga')

    const readBox = async () => new Box(memorySource(), (await ann.all()).held)

    // 1. Typing a number into a customer's row field never creates debt.
    const initialRow = (await ann.all()).held.row!.find((r) => r.id === 'alder')!
    expect((await ann.put({
      of: 'row', item: 'alder', was: initialRow,
      now: { ...initialRow, values: { ...initialRow.values, debt: 9_999_999 }, at: Date.now() },
    })).status).toBe(200)
    expect(debtors(await readBox(), TODAY)).toEqual([])

    // 2. Opening debt is recorded as its own `opening` row — NEVER a dated invoice (Bill) and NEVER counted as sales revenue.
    const opening = writeOld(await readBox(), {
      who: 'Alder Lodge', row: 'alder', cents: 400_000, on: '2026-04-01', due: '2026-04-30', words: 'Balance before go-live',
    })
    expect((await ann.put({ of: 'openingDebt', item: opening.id, was: null, now: opening })).status).toBe(200)
    const afterOpening = await readBox()
    expect(afterOpening.all('bill')).toHaveLength(0)
    expect(earnedOf(afterOpening).facts).toHaveLength(0)
    expect(debtors(afterOpening, TODAY)[0]).toMatchObject({ owes: 400_000, over: 400_000, pieces: [{ of: 'opening', number: 'OB-0001', owes: 400_000 }] })
    expect(owedBy(afterOpening, 'alder', 'VND')).toBe(400_000)

    // Server refuses overpaying an opening balance.
    const badPay = await ann.put({
      of: 'openingDebt', item: opening.id, was: opening,
      now: { ...opening, paid: [{ id: newId(), amount: 400_001, way: 'cash', by: 'ann', at: Date.now() }] },
    })
    expect(badPay.status).toBeGreaterThanOrEqual(400)

    // Paying 150,000 against opening balance lowers debt to 250,000.
    const paidOpening = { ...opening, paid: [{ id: 'op-1', amount: 150_000, way: 'transfer' as const, on: TODAY, by: 'ann', at: atDay(TODAY) }] }
    expect((await ann.put({ of: 'openingDebt', item: opening.id, was: opening, now: paidOpening })).status).toBe(200)
    expect(debtors(await readBox(), TODAY)[0]!.owes).toBe(250_000)

    // 3. Sale (invoice + handed-over order): debt increases by the exact unpaid amount.
    const inv1 = bill('inv-1', 'alder', 'Alder Lodge', 600_000, '2026-06-01', '2026-06-10')
    const ordDraft = order('ord-1', 'alder', 'Alder Lodge', 300_000, '2026-06-11', { state: 'draft', steps: [] })
    const ordConf: Order = { ...ordDraft, state: 'confirmed', steps: [{ id: 's0', to: 'confirmed', by: 'ann', at: atDay('2026-06-11') }] }
    const ordReady: Order = { ...ordConf, state: 'ready', steps: [...ordConf.steps, { id: 's1', to: 'ready', by: 'ann', at: atDay('2026-06-11', 12) }] }
    const ord1: Order = { ...ordReady, state: 'over', steps: [...ordReady.steps, { id: 's2', to: 'over', by: 'ann', at: atDay('2026-06-12') }] }
    const putSale = await ann.put(
      { of: 'bill', item: inv1.id, was: null, now: inv1 },
      { of: 'order', item: ordDraft.id, was: null, now: ordDraft },
    )
    expect(putSale.why).toBeUndefined()
    expect(putSale.status).toBe(200)
    expect((await ann.put({ of: 'order', item: ordConf.id, was: ordDraft, now: ordConf })).status).toBe(200)
    expect((await ann.put({ of: 'order', item: ordReady.id, was: ordConf, now: ordReady })).status).toBe(200)
    expect((await ann.put({ of: 'order', item: ord1.id, was: ordReady, now: ord1 })).status).toBe(200)
    // 250,000 (opening) + 600,000 (inv-1) + 300,000 (ord-1) = 1,150,000
    expect(debtors(await readBox(), TODAY)[0]!.owes).toBe(1_150_000)

    // 4. Return on ord-1 (1 of 2 units = 150,000): debt drops by 150,000 -> 1,000,000.
    const returnedOrd: Order = { ...ord1, back: [{ id: 'ret1', by: 'ann', at: atDay(TODAY), lines: [{ line: 'l1', count: 1 }] }] }
    expect((await ann.put({ of: 'order', item: ord1.id, was: ord1, now: returnedOrd })).status).toBe(202)
    expect(debtors(await readBox(), TODAY)[0]!.owes).toBe(1_150_000)
    await secondYes(os, 'olga')
    expect(debtors(await readBox(), TODAY)[0]!.owes).toBe(1_000_000)

    // 5. Cancel inv-1 (void): debt drops by 600,000 -> 400,000 (250k opening + 150k remaining on ord-1).
    const voidInv: Bill = { ...inv1, state: 'void' }
    expect((await ann.put({ of: 'bill', item: inv1.id, was: inv1, now: voidInv })).status).toBe(200)
    expect(debtors(await readBox(), TODAY)[0]!.owes).toBe(400_000)

    // 6. Customer join: Birch Inn has an invoice (500,000) AND an opening balance (200,000) = 700,000.
    // Joining Birch Inn into Alder Lodge moves BOTH onto Alder Lodge (with owner approval) -> Alder owes 1,100,000, Birch owes 0!
    const birchBill = bill('inv-b', 'birch', 'Birch Inn', 500_000, '2026-06-05', '2026-06-10')
    const birchOpen = {
      id: 'ob-b', number: 'OB-0002', who: 'Birch Inn', row: 'birch', cents: 200_000, currency: 'VND',
      on: '2026-04-05', due: '2026-04-20', words: 'Prior balance', by: 'ann', at: atDay('2026-04-05'),
    }
    expect((await ann.put(
      { of: 'bill', item: birchBill.id, was: null, now: birchBill },
      { of: 'openingDebt', item: birchOpen.id, was: null, now: birchOpen },
    )).status).toBe(200)

    // Build the real join changes using customers/join.ts and send them through the real server!
    const preJoinHeld = (await ann.all()).held
    const recorded: Change[] = []
    const stagedBox = new Box({
      read: async () => preJoinHeld,
      write: async (changes) => { recorded.push(...changes) },
    }, preJoinHeld)
    const keepRow = stagedBox.one('row', 'alder')!
    const goneRow = stagedBox.one('row', 'birch')!
    expect(joinCustomers(stagedBox, custTable, keepRow, goneRow, true)).toBe(true)
    await stagedBox.settled()
    expect(recorded.some((c) => c.of === 'openingDebt' && c.item === 'ob-b')).toBe(true)
    expect(recorded.some((c) => c.of === 'bill' && c.item === 'inv-b')).toBe(true)

    const proposed = await ann.put(...recorded)
    // Financial join (with opening debt + bill) waits for a second owner's yes (HTTP 202): Olga approves it through the server.
    expect(proposed.status).toBe(202)
    {
      const heldNow = (await olga.all()).held
      const deed = heldNow.deed!.find((d) => d.state === 'asks')!
      expect(deed).toBeTruthy()
      const approvedChanges: Change[] = []
      const olgaBox = new Box({
        read: async () => heldNow,
        write: async (changes) => { approvedChanges.push(...changes) },
      }, { ...heldNow, house: heldNow.house!.map((h) => ({ ...h, me: 'olga' })) })
      expect(agree(olgaBox, deed)).toBe('done')
      await olgaBox.settled()
      expect((await olga.put(...approvedChanges)).status).toBe(200)
    }

    const postJoin = debtors(await readBox(), TODAY)
    expect(postJoin).toHaveLength(1)
    expect(postJoin[0]).toMatchObject({ to: 'alder', owes: 1_100_000 })
    expect(postJoin[0]!.pieces.map((p) => [p.of, p.number, p.owes])).toEqual([
      ['opening', 'OB-0001', 250_000],
      ['opening', 'OB-0002', 200_000],
      ['bill', 'INV-B', 500_000],
      ['order', 'ORD-1', 150_000],
    ])
    // Sanity check acts helpers also work cleanly on the combined pieces (took, cancelPromise, setExpected, arrived).
    const liveBox = await readBox()
    const [alder] = debtors(liveBox, TODAY)
    expect(took(liveBox, alder!.pieces, 300_000, 'cash')).toBeUndefined()
    expect(debtors(liveBox, TODAY)[0]!.owes).toBe(800_000) // cleared OB-0001 (250k) + took 50k off OB-0002
    const trOpen = setOut(liveBox, { how: 'transfer', cents: 150_000, currency: 'VND', opening: 'ob-b', on: TODAY })
    expect(setExpected(liveBox, trOpen.id, '2026-06-19')).toBeUndefined()
    const [wayOpen] = onTheWay(liveBox, TODAY)
    expect(arrived(liveBox, wayOpen!, 'transfer')).toBeUndefined()
    expect(debtors(liveBox, TODAY)[0]!.owes).toBe(650_000)
    reached(liveBox, debtors(liveBox, TODAY)[0]!, { went: 'promised', by: '2026-06-25', cents: 650_000 })
    const promiseCall = debtors(liveBox, TODAY)[0]!.word!.call
    expect(cancelPromise(liveBox, promiseCall.id, 'Paid early')).toBeUndefined()
    expect(debtors(liveBox, TODAY)[0]!.word).toBeUndefined()
  })
})
