// Nobody is asked for money they have paid. An order with two invoices is not paid until both are, but each invoice is: the reminder, the customer's own page,
// the card payment and Money all say the same of the same invoice. Nothing leaves here: the letters go to a stand-in that keeps them, and no address is real.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setLocale } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import type { Bill, ChaseRules, House, Order, Person, Start } from '../workspace/src/base/model.ts'
import { chaseDue, chaseStopReason } from '../workspace/src/debts/chase.ts'
import { onBill, tillOf } from '../workspace/src/order-rules/pay.ts'
import type { Ctx } from '../workspace/src/outside/draw.ts'
import { mine } from '../workspace/src/outside/pages.ts'
import { paperOf } from '../workspace/src/print/papers.ts'
import { USUAL } from '../workspace/src/send/names.ts'
import { hasGone, lineUp, stillWanted } from '../workspace/src/server/due.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { openSend } from '../workspace/src/server/send.ts'
import { payableFor } from '../workspace/src/server/stripe.ts'

const dirs: string[] = [], TODAY = '2026-12-10', NOW = Date.parse(`${TODAY}T10:00:00Z`), MADE = Date.parse('2026-11-01T10:00:00Z')
beforeEach(() => { setLocale('en') })
afterEach(() => { while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true }) })

const CHASE: ChaseRules = { on: true, yes: { by: 'ann', at: MADE }, every: 1, ways: ['email'], steps: [{ id: 'late', days: 1, words: '{number} {sum}' }] }
const HOUSE: House = { id: 'house', name: 'Oak Studio', look: 'slate', mode: 'light', currency: 'USD', zone: 'UTC', lang: 'en', ground: 'plain', places: ['money', 'debts'], me: 'ann', chase: CHASE }
const ANN: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Ops', email: 'ann@oak.test', access: 'owner' }
/** One order of 1,000.00, and what it was invoiced in. Every invoice is past its day. */
async function shopOf(invoices: Record<string, number>, worth = 100_000) {
  const order: Order = { id: 'o1', number: 'S-1', who: 'River Co', row: 'river', lines: [{ id: 'l', words: 'Table', count: 1, price: worth, tax: '0' }], currency: 'USD', state: 'over', steps: [], by: 'ann', at: MADE }
  const bill = Object.entries(invoices).map(([id, cents], n): Bill => ({ id, way: 'in', number: id, who: 'River Co', row: 'river', email: 'pay@river.test', order: 'o1', lines: [{ id: `${id}-l`, words: 'Table', count: 1, price: cents }], tax: '0', currency: 'USD', sent: '2026-11-01', due: `2026-12-0${n + 1}`, state: 'sent', by: 'ann', at: MADE }))
  const start = { house: [HOUSE], person: [ANN], order: [order], bill, thread: [{ id: 't1', wire: 'web', state: 'open', who: { name: 'River Co' }, row: 'river', read: {}, made: 1, at: 1 }] } as unknown as Start
  const box = await Box.open({ read: async () => start, write: async () => {} }, () => start)
  let n = 0
  const paid = (amount: number, on: { bill?: string } = {}) => { box.put('payment', { id: `p${++n}`, dir: 'in', way: 'transfer', for: 'part', amount, currency: 'USD', order: 'o1', ...on, on: '2026-12-02', by: 'ann', at: MADE + n }) }
  return { box, paid }
}
/** What each reminder of today asks for, in its own words. */
const asks = (box: Box) => chaseDue(box, TODAY).map((one) => one.words)
/** What the customer reads on their own page, by invoice. */
const page = (box: Box) => {
  const on: Ctx = { box, now: NOW, zone: 'UTC', key: 'k', href: (to) => `/o/${to}`, pic: () => undefined, file: (id) => `/o/k/f/${id}`, known: () => true, slow: () => false, cardOn: true }
  const html = mine(on, box.one('thread', 't1')!, 'k')
  return Object.fromEntries([...html.matchAll(/<details class="ws-o-bill">.*?<\/details>/gs)].map(([one]) => [/<small>([^<]*)<\/small>/.exec(one)![1], `${/data-state="(\w+)"/.exec(one)![1]}${one.includes('name="bill"') ? ', can be paid' : ''}`]))
}
/** The big figure of the invoice as it is printed, and what stands beside it. */
const print = (box: Box, id: string) => { const big = paperOf(box, { of: 'bill', id, now: NOW })?.blocks.find((one) => one.is === 'big'); return big && [big.value, big.by] }
const card = (box: Box, id: string, all = false) => payableFor(box, 'bill', id, (en) => en, { today: TODAY, all })?.amount ?? 0

describe('an order with two invoices of 500.00', () => {
  it('the paid one gets no reminder and is not overdue; the open one does, and is', async () => {
    const { box, paid } = await shopOf({ A: 50_000, B: 50_000 }); paid(50_000, { bill: 'A' })
    expect(chaseStopReason(box, box.one('bill', 'A')!, TODAY)).toBe('paid'); expect(chaseStopReason(box, box.one('bill', 'B')!, TODAY)).toBeNull()
    expect(asks(box)).toEqual(['B US$500.00']); expect(page(box)).toEqual({ A: 'ok', B: 'late, can be paid' }); expect([card(box, 'A'), card(box, 'B')]).toEqual([0, 50_000]); expect([card(box, 'A', true), card(box, 'B', true)], 'all of it is that invoice too').toEqual([0, 50_000])
    expect(print(box, 'A')![1]).toBe('Paid'); expect(print(box, 'B')![0]).toContain('500'); expect(print(box, 'B')![1]).toMatch(/Dec/)
  })
  it('one that is paid in part is asked for what is left of it', async () => {
    const { box, paid } = await shopOf({ A: 50_000, B: 50_000 }); paid(20_000, { bill: 'A' })
    expect(asks(box)).toEqual(['A US$300.00', 'B US$500.00']); expect(page(box)).toEqual({ A: 'late, can be paid', B: 'late, can be paid' }); expect([card(box, 'A'), card(box, 'B')]).toEqual([30_000, 50_000]); expect(print(box, 'A')![0]).toContain('300')
  })
  it('money that names no invoice pays the one that is due first', async () => {
    const { box, paid } = await shopOf({ A: 50_000, B: 50_000 }); paid(50_000)
    expect(asks(box)).toEqual(['B US$500.00']); expect(page(box)).toEqual({ A: 'ok', B: 'late, can be paid' }); expect([card(box, 'A'), card(box, 'B')]).toEqual([0, 50_000])
    paid(10_000); expect(asks(box)).toEqual(['B US$400.00'])
  })
  it('both open: each asks for its own, so the two come to what the order owes and not to twice that', async () => {
    const { box } = await shopOf({ A: 50_000, B: 50_000 })
    expect(asks(box)).toEqual(['A US$500.00', 'B US$500.00']); expect(card(box, 'A') + card(box, 'B')).toBe(tillOf(box).order(box.one('order', 'o1')!).owes)
  })
  it('never asks for more together than the order still owes, also when some of it was given back', async () => {
    const { box, paid } = await shopOf({ A: 50_000, B: 50_000 }, 70_000); expect(asks(box)).toEqual(['A US$500.00', 'B US$200.00'])
    paid(50_000, { bill: 'B' }); expect(asks(box)).toEqual(['A US$200.00'])
  })
  it('the money that was turned back is asked for again', async () => {
    const { box, paid } = await shopOf({ A: 50_000, B: 50_000 }); paid(50_000, { bill: 'A' })
    box.put('payment', { id: 'turned', dir: 'back', way: 'transfer', for: 'part', amount: 50_000, currency: 'USD', order: 'o1', bill: 'A', turns: 'p1', why: 'It bounced', on: '2026-12-03', by: 'ann', at: MADE + 9 })
    expect(asks(box)).toEqual(['A US$500.00', 'B US$500.00']); expect(page(box).A).toBe('late, can be paid')
  })
})

describe('an order with one invoice', () => {
  it('for a part of it asks for that part, and for nothing once it is paid', async () => {
    const { box, paid } = await shopOf({ A: 30_000 }); expect(asks(box)).toEqual(['A US$300.00']); expect(card(box, 'A')).toBe(30_000)
    paid(30_000); expect(asks(box)).toEqual([]); expect(page(box)).toEqual({ A: 'ok' }); expect(card(box, 'A')).toBe(0)
  })
  it('for all of it asks for what the order owes', async () => {
    const { box, paid } = await shopOf({ A: 100_000 }); paid(25_000); expect(asks(box)).toEqual(['A US$750.00']); expect(onBill(tillOf(box), box.one('bill', 'A')!)).toEqual({ left: 75_000, had: 25_000, paid: false })
  })
})

it('on its way out: what is paid while it waits is never sent, and the other one goes with its own sum', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'reminders-')); dirs.push(dir)
  const keep = sqliteKeep(dir), { box, paid } = await shopOf({ A: 50_000, B: 50_000 }), sent: string[] = []
  const stand: typeof fetch = async (_url, init) => { sent.push(String(init?.body ?? '')); return new Response(JSON.stringify({ id: `m${sent.length}` }), { status: 200, headers: { 'content-type': 'application/json' } }) }
  const send = await openSend({ keep, box, vault: { list: async () => [], get: async (id: string) => (id === 'email' ? { key: 're_test', from: 'billing@oak.test' } : null) }, fetch: stand, wanted: (one) => stillWanted(box, one, NOW), went: (one) => hasGone(box, one, NOW) })
  await send.setRules({ ...USUAL, on: { email: true } }, NOW)
  expect(await lineUp(box, send, { now: NOW })).toBe(2)
  paid(50_000, { bill: 'A' })
  expect(await send.look(() => NOW)).toBe(1)
  expect(sent).toHaveLength(1); expect(sent[0]).toContain('B US$500.00'); expect(sent[0]).not.toContain('1,000')
  expect(box.one('bill', 'A')?.chase?.sent).toBeUndefined(); expect(box.one('bill', 'B')?.chase?.sent).toHaveLength(1)
  await keep.close()
})

describe('what is asked for now, on one of the invoices', () => {
  const sets = (box: Box, id: string, cents: number, on: { order?: string; bill?: string }) => box.put('transit', { id, how: 'transfer', cents, currency: 'USD', ...on, on: '2026-12-01', by: 'ann', at: MADE })
  it('money on its way for one invoice stops the reminder for that one, and the other still asks for its own', async () => {
    const { box } = await shopOf({ A: 50_000, B: 50_000 }); sets(box, 't1', 50_000, { bill: 'A' })
    expect(chaseStopReason(box, box.one('bill', 'A')!, TODAY)).toBe('promised'); expect(asks(box)).toEqual(['B US$500.00']); expect([card(box, 'A'), card(box, 'B')]).toEqual([0, 50_000])
  })
  it('money on its way that names no invoice counts for the one that is due first, as it will once it is here', async () => {
    const { box, paid } = await shopOf({ A: 50_000, B: 50_000 }); sets(box, 't1', 30_000, { order: 'o1' })
    expect(asks(box)).toEqual(['A US$200.00', 'B US$500.00']); expect([card(box, 'A'), card(box, 'B')]).toEqual([20_000, 50_000])
    paid(30_000); expect(asks(box), 'the same once it came').toEqual(['A US$200.00', 'B US$500.00'])
  })
  it('the deposit is asked for on the only invoice, and never more than that invoice is for', async () => {
    const before = (box: Box) => box.patch('order', 'o1', { state: 'confirmed', deposit: 30_000 })
    const one = (await shopOf({ A: 100_000 })).box; before(one); expect([card(one, 'A'), card(one, 'A', true)]).toEqual([30_000, 100_000])
    const small = (await shopOf({ A: 20_000 })).box; before(small); expect([card(small, 'A'), card(small, 'A', true)]).toEqual([20_000, 20_000])
  })
  it('an agreed part whose day has come is asked for on the only invoice; two invoices are parts themselves', async () => {
    const parts = [{ on: '2026-12-01', cents: 60_000 }, { on: '2027-01-15', cents: 40_000 }]
    const one = (await shopOf({ A: 100_000 })).box; one.patch('order', 'o1', { parts }); expect(asks(one)).toEqual(['A US$600.00']); expect([card(one, 'A'), card(one, 'A', true)]).toEqual([60_000, 100_000])
    const two = (await shopOf({ A: 30_000, B: 70_000 })).box; two.patch('order', 'o1', { parts }); expect([card(two, 'A'), card(two, 'B')]).toEqual([30_000, 70_000]); expect([card(two, 'A', true), card(two, 'B', true)]).toEqual([30_000, 70_000])
  })
})

describe('a deposit that was here before the invoices were written', () => {
  const day = (on: string) => Date.parse(`${on}T09:00:00Z`)
  /** 1,000.00 with money that came before the first invoice went out on 1 November, and names none. */
  const after = async (deposit: number, invoices: Record<string, number>) => { const { box, paid } = await shopOf(invoices); box.put('payment', { id: 'early', dir: 'in', way: 'transfer', for: 'deposit', amount: deposit, currency: 'USD', order: 'o1', on: '2026-10-20', by: 'ann', at: day('2026-10-20') }); return { box, paid } }
  it('is taken off the one that is due first where the invoices are for the whole order', async () => {
    const { box } = await after(30_000, { A: 50_000, B: 50_000 }); expect([card(box, 'A'), card(box, 'B')]).toEqual([20_000, 50_000]); expect(asks(box)).toEqual(['A US$200.00', 'B US$500.00'])
  })
  it('is not taken off a second time where the invoices are for the rest', async () => {
    const { box } = await after(30_000, { A: 35_000, B: 35_000 }); expect([card(box, 'A'), card(box, 'B')]).toEqual([35_000, 35_000]); expect(asks(box)).toEqual(['A US$350.00', 'B US$350.00'])
    const one = (await after(50_000, { A: 50_000 })).box; expect(asks(one)).toEqual(['A US$500.00']); expect(card(one, 'A')).toBe(50_000); expect(page(one)).toEqual({ A: 'late, can be paid' }); expect(print(one, 'A')![1]).not.toBe('Paid')
  })
  it('and money that comes later pays those invoices, the earliest due first', async () => {
    const { box, paid } = await after(30_000, { A: 35_000, B: 35_000 }); paid(35_000); expect([card(box, 'A'), card(box, 'B')]).toEqual([0, 35_000]); expect(page(box)).toEqual({ A: 'ok', B: 'late, can be paid' })
    paid(35_000); expect([card(box, 'A'), card(box, 'B')]).toEqual([0, 0]); expect(asks(box)).toEqual([])
  })
  it('an invoice that is paid stays paid when the next one goes out, and that one asks for the rest of the order', async () => {
    // Of 1,000: 300 before, a first invoice of 500, which is paid, and then one for the other half, which wants its money even sooner.
    const { box, paid } = await after(30_000, { A: 50_000 }); expect(card(box, 'A'), 'the other half is on no invoice yet').toBe(50_000); paid(50_000); expect(card(box, 'A')).toBe(0)
    box.put('bill', { ...box.one('bill', 'A')!, id: 'B', number: 'B', sent: '2026-12-05', due: '2026-11-28', at: day('2026-12-05') }); expect([card(box, 'A'), card(box, 'B')]).toEqual([0, 20_000]); expect(asks(box)).toEqual(['B US$200.00']); expect(page(box)).toMatchObject({ A: 'ok' })
  })
  it('money given back without the name of an invoice opens the one that is due last, though both were paid by name', async () => {
    const { box, paid } = await shopOf({ A: 50_000, B: 50_000 }); paid(50_000, { bill: 'A' }); paid(50_000, { bill: 'B' }); expect(asks(box)).toEqual([])
    box.put('payment', { id: 'back', dir: 'back', way: 'transfer', for: 'part', amount: 20_000, currency: 'USD', order: 'o1', on: '2026-12-04', by: 'ann', at: day('2026-12-04') }); expect([card(box, 'A'), card(box, 'B')]).toEqual([0, 20_000]); expect(asks(box)).toEqual(['B US$200.00'])
  })
})
