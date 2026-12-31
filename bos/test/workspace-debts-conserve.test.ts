// Synthetic. Opening + new − paid or returned = closing, for customers and suppliers: one unit off is named on the page and stops every way of writing on it.
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Buy, Held, Kind, Kinds, Order, Payment } from '../workspace/src/base/model.ts'
import { askFor, cancel, putRight } from '../workspace/src/buying/acts.ts'
import type { SupplierCredit } from '../workspace/src/buying/kinds.ts'
import { staleIn } from '../workspace/src/buying/owed.ts'
import { unevenBuys } from '../workspace/src/buying/uneven.ts'
import { payables } from '../workspace/src/cash/payables.ts'
import { chaseDue } from '../workspace/src/debts/chase.ts'
import { setOut, took } from '../workspace/src/debts/acts.ts'
import type { OpeningDebt } from '../workspace/src/debts/kinds.ts'
import { debtors } from '../workspace/src/debts/owed.ts'
import { unevenDebts } from '../workspace/src/debts/uneven.ts'
import { onTheWay } from '../workspace/src/debts/way.ts'
import { turnBack } from '../workspace/src/order-rules/acts.ts'
import { sample } from '../workspace/src/sample.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { came, edit, folder, open, shutAll, team, type Os } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

const DAY = '2026-12-01', base = { by: 'ann', at: 1 }
const opening = (more: Partial<OpeningDebt> = {}): OpeningDebt => ({ ...base, id: 'old', number: 'OB-0001', who: 'Mill Lane Cafe', cents: 1000, currency: 'VND', on: DAY, due: DAY, words: 'Before', ...more })
const pay = (id: string, amount: number, more = {}) => ({ id, amount, way: 'cash' as const, by: 'ann', at: 2, ...more })
/** 500 came and was taken back, but only 499 of it: one unit is still here that the row does not show. */
const oneOff = opening({ paid: [pay('p1', 500), pay('p2', 499, { turns: 'p1', why: 'Typed twice' })] })
const bill = (id: string, cents: number, more: Partial<Bill> = {}): Bill => ({ ...base, id, way: 'in', number: id.toUpperCase(), who: 'Mill Lane Cafe', lines: [{ id: 'l', words: 'Cups', count: 1, price: cents }], tax: '0', currency: 'VND', sent: DAY, due: DAY, state: 'sent', ...more } as Bill)
const paid = (id: string, amount: number, more: Partial<Payment> = {}): Payment => ({ ...base, id, dir: 'in', way: 'cash', for: 'part', amount, currency: 'VND', ...more } as Payment)
const buy = (id: string, cents: number, more: Partial<Buy> = {}): Buy => ({ ...base, id, number: `P-${id}`, from: 'maker', who: 'Clay Works', state: 'in', day: DAY, currency: 'VND', lines: [{ id: 'l', stock: 'cup', words: 'Cup', count: 1, price: cents }], steps: [{ to: 'in', by: 'ann', at: 1 }], ...more })
const credit = (cents: number, more: Partial<SupplierCredit> = {}): SupplierCredit => ({ ...base, id: 'note', number: 'CN000001', kind: 'credit_note', from: 'maker', who: 'Clay Works', currency: 'VND', day: DAY, cents: 5000, settlements: [{ id: 's1', buy: 'a', buyNumber: 'P-a', cents, day: DAY, by: 'ann', at: 1 }], ...more })
const copy = (cents: number) => [{ id: 's1', credit: 'note', creditNumber: 'CN000001', kind: 'credit_note' as const, cents, day: DAY, by: 'ann', at: 1 }]
const box = (more: Partial<Held>) => new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'VND' }), ...more })
const server = async (more: Partial<Held>) => { const os = await open(folder(), { first: () => { const held = team(); return { ...held, house: [{ ...held.house![0]!, currency: 'VND' }], ...more } } }); return { os, ann: await came(os, 'ann') } }
const writes = <K extends Kind>(of: K, os: Os, id: string, now: Partial<Kinds[K]>) => { const was = os.box.one(of, id)!; return edit(of, was, { ...was, ...now }) }

describe('nothing is named that does add up', () => {
  it.each<[string, () => Partial<Held> | Promise<Partial<Held>>]>([['Common', () => sample() as Partial<Held>], ['the shop', async () => await shop() as Partial<Held>], ['the agency', async () => await agency() as Partial<Held>]])('%s', async (_name, first) => {
    const here = new Box(memorySource(), await first() as Held), ways = onTheWay(here), all = debtors(here, undefined, ways)
    expect([...unevenBuys(here).values()]).toEqual([]); expect(unevenDebts(here, { closing: { all, ways } })).toEqual([])
  })
  it('part payments, money given back, one taken back, too much, a deposit, and two currencies side by side', () => {
    const order = { ...base, id: 'o', number: 'O1', who: 'Mill Lane Cafe', lines: [{ id: 'l', words: 'Cups', count: 2, price: 500 }], tax: '0', currency: 'VND', state: 'over', steps: [] } as unknown as Order
    const here = box({ order: [order], openingDebt: [opening({ paid: [pay('p1', 400), pay('p2', 400, { turns: 'p1', why: 'No' }), pay('p3', 1000)] }), opening({ id: 'usd', number: 'OB-2', currency: 'USD', cents: 70 })], bill: [bill('b1', 900), bill('b2', 300, { state: 'paid' }), bill('b3', 70, { currency: 'USD' }), bill('b4', 100, { order: 'o' })],
      payment: [paid('1', 400, { bill: 'b1' }), paid('2', 400, { bill: 'b1', dir: 'back', turns: '1', why: 'No' }), paid('3', 500, { bill: 'b1' }), paid('4', 100, { bill: 'b1', dir: 'back' }), paid('5', 80, { bill: 'b3', currency: 'USD', over: true }), paid('6', 600, { order: 'o' })],
      buy: [buy('a', 1000, { paid: { cents: 100, way: 'cash' }, credits: copy(200) }), buy('b', 1000, { currency: 'USD', paid: { cents: 1200, way: 'cash' } })], supplierCredit: [credit(200)] }), all = debtors(here)
    expect(unevenDebts(here, { closing: { all, ways: [] } })).toEqual([]); expect(unevenBuys(here).size).toBe(0)
    expect(all.map((one) => [one.currency, one.owes])).toEqual(expect.arrayContaining([['VND', 900], ['USD', 70]]))
  })
})

it('whatever is done on the pages, in any order, adds up', () => {
  let seed = 7; const roll = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n }, names = ['Mill Lane Cafe', 'Harbour Inn', ''], tried = { took: 0, back: 0, out: 0 }
  for (let book = 0; book < 60; book += 1) {
    const here = box({ bill: Array.from({ length: 6 }, (_, k) => bill(`b${k}`, 100 + roll(900), { who: names[roll(3)]!, currency: roll(4) ? 'VND' : 'USD', ...(k === 5 ? { order: 'o1' } : {}) })), openingDebt: [opening({ who: names[roll(2)]! })],
      order: ['o1', 'o2'].map((id, k) => ({ ...base, id, number: id, who: names[roll(3)]!, lines: [{ id: 'l', words: 'Cups', count: 3, price: 100 + roll(300) }], tax: '0', currency: 'VND', state: k ? 'over' : 'confirmed', steps: [] }) as unknown as Order) })
    for (let step = 0; step < 12; step += 1) {
      const all = debtors(here), one = all[roll(all.length || 1)]; if (!one) break
      const piece = one.pieces[roll(one.pieces.length)]!, what = roll(4), had = here.all('payment').filter((each) => !each.turns)[roll(5)]
      if (what === 3 && had) { if (typeof turnBack(here, had.id, 'Typed twice') !== 'string') tried.back += 1 } else if (what === 2) { setOut(here, { how: 'transfer', cents: 1 + roll(piece.owes), currency: one.currency, ...(piece.of === 'bill' ? { bill: piece.id } : piece.of === 'order' ? { order: piece.id } : { opening: piece.id }) }); tried.out += 1 } else if (!took(here, one.pieces, 1 + roll(one.owes), 'cash')) tried.took += 1
      const ways = onTheWay(here); expect(unevenDebts(here, { closing: { all: debtors(here, undefined, ways), ways } }), `book ${book}, step ${step}`).toEqual([])
    }
  }
  expect(Math.min(...Object.values(tried))).toBeGreaterThan(20)
})

describe('a customer, one unit off', () => {
  it('is named with both sums, and no money is written down on it', () => {
    const here = box({ openingDebt: [oneOff], bill: [bill('b1', 700)] }), [one] = debtors(here)
    expect(one!.owes).toBe(1700)
    expect(unevenDebts(here)).toMatchObject([{ id: 'old', to: one!.to, number: 'OB-0001', uneven: { shown: 1000, counted: 999 } }])
    expect(took(here, one!.pieces, 1700, 'cash')).toBe('uneven'); expect(here.all('payment')).toEqual([]); expect(here.one('openingDebt', 'old')).toEqual(oneOff)
  })
  it('is stopped by the server as well, and no statement goes out', async () => {
    const { os, ann } = await server({ openingDebt: [oneOff, opening({ id: 'well', number: 'OB-2', who: 'Harbour Inn' })] }), more = (id: string) => writes('openingDebt', os, id, { paid: [...os.box.one('openingDebt', id)!.paid ?? [], pay('p9', 100)] })
    expect((await ann.put(more('old'))).status).toBeGreaterThanOrEqual(400); expect((await ann.put(more('well'))).status).toBe(200)
    const [bad, well] = ['old', 'well'].map((id) => debtors(os.box).find((one) => one.pieces.some((piece) => piece.id === id))!), ask = (id: string) => ann.ask('GET', `/api/modules/debts/statement?format=json&id=${encodeURIComponent(id)}`)
    expect((await ask(bad!.id)).status).toBe(409); expect((await ask(well!.id)).status).toBe(200)
  })
  it('a payment in another money, one that takes back more than came, or on two papers at once is no quiet balance', () => {
    const odd = (payment: Payment[], more: Bill[] = []) => unevenDebts(box({ bill: [bill('b1', 1000), ...more], payment })).map(({ id, uneven }) => [id, uneven.currency, uneven.shown, uneven.counted])
    expect(odd([paid('1', 1, { bill: 'b1', currency: 'USD' })])).toEqual([['b1', 'USD', 0, -1]])
    expect(odd([paid('1', 500, { bill: 'b1' }), paid('2', 501, { bill: 'b1', dir: 'back', turns: '1' })])).toEqual([['b1', 'VND', 1001, undefined]])
    expect(odd([paid('1', .5, { bill: 'b1' })])).toEqual([['b1', 'VND', 1000, undefined]])
  })
  it('what a customer owes in all is held against their papers too, and one with a wrong sum is not reminded', () => {
    const here = box({ bill: [bill('b1', 1000), bill('b2', 500)] }), all = debtors(here), lied = all.map((one) => ({ ...one, owes: one.owes - 1 }))
    expect(unevenDebts(here, { closing: { all, ways: [] } })).toEqual([]); expect(unevenDebts(here, { closing: { all: lied, ways: [] } })).toMatchObject([{ id: all[0]!.id, uneven: { shown: 1499, counted: 1500 } }])
    const due = (payment: Payment[]) => chaseDue(box({ bill: [bill('b1', 1000, { email: 'cafe@example.test' })], payment }), DAY, { preview: true }).length
    expect([due([]), due([paid('1', 1, { bill: 'b1', currency: 'USD' })])]).toEqual([1, 0])
  })
})

describe('a supplier, one unit off', () => {
  const wrong = (): Partial<Held> => ({ buy: [buy('a', 1000, { credits: copy(499) }), buy('b', 1000)], supplierCredit: [credit(500)] })
  it('is named where suppliers are paid, and nothing is asked, agreed, put right or called off', () => {
    const here = box(wrong()), ask = bill('q', 501, { way: 'out', who: 'Clay Works', row: 'maker', lines: [{ id: 'l', words: 'P-a', count: 1, price: 501, buy: 'a' }] })
    expect(payables(here, DAY).map(({ id, owes, free, uneven }) => [id, owes, free, uneven?.shown, uneven?.counted])).toEqual([['a', 501, false, 501, 500], ['b', 1000, true, undefined, undefined]])
    expect(askFor(here, [{ id: 'a', amount: 501 }])).toEqual([]); expect(askFor(here, [{ id: 'b', amount: 1000 }, { id: 'a', amount: 1 }])).toEqual([]); expect(here.all('bill')).toEqual([])
    expect(staleIn(here, ask)).toBe('a')
    expect(putRight(here, 'a', { note: 'x' }, 'Typing')).toEqual({ why: 'uneven' }); expect(askFor(here, [{ id: 'b', amount: 1000 }])).toHaveLength(1)
    const gone = box({ buy: [buy('a', 1000)], supplierCredit: [credit(1)] }); expect(cancel(gone, 'a')).toEqual({ why: 'uneven' })
  })
  it('is stopped by the server: no request for it, and no credit set against it', async () => {
    const { os, ann } = await server(wrong()), ask = (id: string, cents: number) => edit('bill', null, bill(`q${id}`, cents, { way: 'out', who: 'Clay Works', row: 'maker', lines: [{ id: 'l', words: `P-${id}`, count: 1, price: cents, buy: id }] }))
    expect((await ann.put(ask('a', 501))).status).toBeGreaterThanOrEqual(400); expect((await ann.put(ask('b', 1000))).status).toBe(200)
    const set = (what: object) => ann.say<{ error?: string }>('POST', '/api/modules/buying/credits', { id: 'note', ...what })
    expect(await set({ action: 'settle', buy: 'a', cents: 1 })).toMatchObject({ status: 409, error: 'uneven' }); expect(await set({ action: 'reverse', settlementId: 's1', why: 'Wrong one' })).toMatchObject({ status: 409, error: 'uneven' })
    expect(os.box.one('buy', 'a')!.credits).toHaveLength(1)
  })
  it('a request paid in another money or for one more than its lines is no quiet balance, and too much paid is said', () => {
    const request = (more: Partial<Bill>) => bill('q', 400, { way: 'out', state: 'paid', lines: [{ id: 'l', words: 'P-a', count: 1, price: 400, buy: 'a' }], ...more }), odd = (more: Partial<Bill>) => [...unevenBuys(box({ buy: [buy('a', 1000)], bill: [request(more)] })).values()].map(({ currency, shown, counted }) => [currency, shown, counted])
    expect(odd({})).toEqual([]); expect(odd({ currency: 'USD' })).toEqual([['USD', 0, -400]]); expect(odd({ tax: '0.25' })).toEqual([['VND', 600, 599]])
  })
})

it('a long book is walked once: ten times the papers is nowhere near a hundred times the work', () => {
  const time = (n: number) => { const here = box({ buy: Array.from({ length: n }, (_, k) => buy(`b${k}`, 1000)), bill: Array.from({ length: n }, (_, k) => bill(`i${k}`, 1000)), payment: Array.from({ length: n }, (_, k) => paid(`p${k}`, 300, { bill: `i${k}` })) }), from = performance.now(); expect(unevenBuys(here).size + unevenDebts(here).length).toBe(0); return performance.now() - from }
  time(500); const small = Math.max(time(1000), 20), large = time(10_000); expect(large).toBeLessThan(small * 60)
}, 60_000)
