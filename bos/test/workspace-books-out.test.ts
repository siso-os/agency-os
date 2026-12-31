// What leaves the books: the tax of a period with the papers under it, the files for the accountant and his package, and the plan beside what came.
import { beforeAll, describe, expect, it } from 'vitest'
import type { Bill, Handed, Held, House, Kind, Order, SalesPlan } from '../workspace/src/base/model.ts'
import type { World } from '../workspace/src/base/line.ts'
import { balancesAt, entriesOf, nextRuns, type Entry } from '../workspace/src/books/journal.ts'
import { changed, filesOf, handOut, opened } from '../workspace/src/books/out.ts'
import { pairsOf, sortOf } from '../workspace/src/books/out-misa.ts'
import { xlsxOf } from '../workspace/src/books/xlsx.ts'
import { planId, planLike, planOf, splitOf } from '../workspace/src/books/plan.ts'
import { taxOf } from '../workspace/src/books/tax.ts'
import { earnedOf } from '../workspace/src/profit/earned.ts'
import { periodOf } from '../workspace/src/profit/period.ts'

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00`).getTime(), TODAY = '2026-12-24', JULY = periodOf('2026-07')!
const world = (held: Held): World => ({ all: (of: Kind) => (held[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never })
const house = { id: 'house', currency: 'USD', lang: 'en', book: { on: '2026-06-30', cash: 0, bank: 1000_00 }, ledger: { on: true } } as unknown as House
const paid = (id: string, heap: string, cents: number, day: string, more: Partial<Bill> = {}): Bill => ({ id, way: 'out', number: id, who: 'Alder Yard', heap, lines: [{ id: 'l', words: heap, count: 1, price: cents }], tax: '0', currency: 'USD', sent: day, due: day, paid: day, state: 'paid', by: 'ann', at: at(day), ...more })
const work = (id: string, price: number, day: string, count = 1, more: Partial<Order> = {}): Order => ({ id, number: id.toUpperCase(), who: 'Mary Birch', lines: [{ id: 'l1', words: 'Work', count, price, tax: '10' }], currency: 'USD', state: 'over', steps: [{ id: 's', to: 'over', by: 'ann', at: at(day) }], by: 'ann', at: at(day), ...more })
const held: Held = { house: [house], order: [work('a', 100_00, '2026-07-02')], bill: [paid('r', 'Rent', 25_00, '2026-07-01', { tax: '20' }), paid('s', 'Power', 10_00, '2026-07-09', { tax: '20', number: '' }), paid('q', 'Tax', 5_00, '2026-07-20')], payment: [{ id: 'p', dir: 'in', way: 'cash', for: 'rest', amount: 110_00, currency: 'USD', order: 'a', by: 'ann', at: at('2026-07-03') }] }
const WORDS = { head: ['Day', 'No', 'Paper', 'Paper day', 'Account', 'Name', 'Debit', 'Credit'], what: (paper: string) => paper.split('/')[0]!, file: 'Journal July' }, text = (bytes: Uint8Array) => new TextDecoder().decode(bytes)

describe('tax of a period', () => {
  const here = world(held), entries = entriesOf(here, TODAY), tax = taxOf(here, entries, JULY)
  it('what was taken, what was paid, and what is left between them', () => { expect([tax.took, tax.paid, tax.left, tax.sent]).toEqual([10_00, 7_00, 3_00, 5_00]); expect(tax.sold.map((one) => [one.paper, one.net, one.tax])).toEqual([['sale/a', 100_00, 10_00]]); expect(tax.bought.map((one) => [one.paper, one.net, one.tax])).toEqual([['bill/r', 25_00, 5_00], ['bill/s', 10_00, 2_00]]) })
  it('is what stands on the accounts', () => { const all = balancesAt(entries, JULY.until); expect(all.get('taxIn')).toBe(tax.paid); expect(-all.get('tax')!).toBe(tax.took - tax.sent) })
  it('says which paper lacks a number', () => { expect(tax.bare).toBe(1); expect(tax.bought.filter((one) => one.bare).map((one) => one.paper)).toEqual(['bill/s']) })
  it('routes an undone tax-settlement bill into settled, not sold', () => {
    const undoneTax: Bill = paid('q2', 'Tax', 5_00, '2026-07-20', { state: 'sent', paid: undefined, undone: [{ id: 'uq2', paid: '2026-07-20', why: 'Entered twice', by: 'ann', at: at('2026-07-21') }] })
    const h = world({ ...held, bill: [...held.bill!, undoneTax] }), e = entriesOf(h, TODAY), t = taxOf(h, e, JULY)
    expect(t.sold.map((one) => one.paper)).toEqual(['sale/a'])
    expect(t.took).toBe(10_00)
    expect(t.sent).toBe(5_00)
    expect(t.settled.map((one) => [one.paper, one.tax])).toEqual([['bill/q', 5_00], ['undone/uq2', 5_00], ['undone/uq2/back', -5_00]])
  })
  it('finds the bill number for an undone purchase bill with input tax', () => {
    const undoneRent: Bill = paid('r2', 'Rent', 10_00, '2026-07-15', { number: 'INV-R2', tax: '20', state: 'sent', paid: undefined, undone: [{ id: 'ur2', paid: '2026-07-15', why: 'Mistake', by: 'ann', at: at('2026-07-16') }] })
    const h = world({ ...held, bill: [...held.bill!, undoneRent] }), e = entriesOf(h, TODAY), t = taxOf(h, e, JULY)
    expect(t.bought.filter((one) => one.paper.startsWith('undone/ur2')).every((one) => !one.bare)).toBe(true)
  })
})

describe('out to the accountant', () => {
  const here = world(held), entries = entriesOf(here, TODAY)
  it('every line of the journal, both sides the same, and no customer by name', () => {
    const [file] = filesOf(here, entries, JULY, 'csv', WORDS, 0), sum = (n: number) => file!.rows.reduce((all, one) => all + Math.round(Number(one[n] ?? 0) * 100), 0)
    expect(file!.name).toBe('Journal July.csv'); expect(sum(6)).toBe(sum(7)); expect(sum(6)).toBeGreaterThan(0); expect(text(file!.bytes)).toContain('sale A'); expect(text(file!.bytes)).toContain('110.00'); expect(text(file!.bytes)).not.toMatch(/Birch|Alder/)
  })
  it('formats CSV amounts directly from integer minor units without float64 toFixed drift (0, 2, and 3 minor digits)', () => {
    const big = 9_007_199_254_740_901 // safe integer where (big / 100).toFixed(2) drifts to .02
    const [usd] = filesOf(here, [{ paper: 'sale/big', day: '2026-07-05', lines: [['customers', big], ['sales', -big]] }], JULY, 'csv', WORDS, 0)
    expect(text(usd!.bytes)).toContain('90071992547409.01')
    expect(text(usd!.bytes)).not.toContain('90071992547409.02')
    const bhd = world({ house: [{ ...house, currency: 'BHD' } as House] })
    const [bhdFile] = filesOf(bhd, [{ paper: 'sale/b', day: '2026-07-05', lines: [['customers', 12_345], ['sales', -12_345]] }], JULY, 'csv', WORDS, 0)
    expect(text(bhdFile!.bytes)).toContain('12.345')
    const vnd = world({ house: [{ ...house, currency: 'VND' } as House] })
    const [vndFile] = filesOf(vnd, [{ paper: 'sale/v', day: '2026-07-05', lines: [['customers', 10_000], ['sales', -10_000]] }], JULY, 'csv', WORDS, 0)
    expect(text(vndFile!.bytes)).toContain(',10000,')
  })
  it('for the package one file for each sort of paper, and all of the journal is in them', () => {
    const vn = world({ ...held, house: [{ ...house, currency: 'VND', lang: 'vi', ledger: { on: true, list: 'vn' } } as House], order: held.order!.map((one) => ({ ...one, currency: 'VND' })), bill: held.bill!.map((one) => ({ ...one, currency: 'VND' })), payment: held.payment!.map((one) => ({ ...one, currency: 'VND' })) }), all = entriesOf(vn, TODAY), files = filesOf(vn, all, JULY, 'misa', WORDS, 0)
    expect(files.map((one) => one.name)).toEqual(['Bán hàng.xlsx', 'Phiếu thu.xlsx', 'Chi tiền gửi.xlsx']); expect(files[0]!.rows[0]).toEqual(['02/07/2026', '02/07/2026', 'A', 'sale A', 'Chưa thanh toán', 'Không', 'Không', 'HANGHOA', 'Hàng hoá, gộp theo chứng từ', '131', '5111', 1, 10000, 10000, 1000, '33311'])
    const debits = all.filter((one) => one.day >= JULY.from && one.day <= JULY.until).flatMap((one) => one.lines).reduce((n, [, cents]) => n + Math.max(0, cents), 0), sales = files[0]!.rows.reduce((n, one) => n + Number(one[13]) + Number(one[14] ?? 0), 0), rest = files.slice(1).flatMap((one) => one.rows).reduce((n, one) => n + Number(one.at(-1)), 0); expect(sales + rest).toBe(debits)
    expect(text(files[0]!.bytes)).toContain('<v>10000</v>')
  })
  it('what was put right later is a general entry, and a paper of three sides is several pairs', () => { expect(sortOf('sale/a', [['customers', -5], ['sales', 5]], false)).toBe('rest'); expect(sortOf('sale/a', [['customers', 5], ['sales', -5]], true)).toBe('sales'); expect(pairsOf([['bank', -30], ['c:rent', 25], ['taxIn', 5]])).toEqual([{ debit: 'c:rent', credit: 'bank', cents: 25 }, { debit: 'taxIn', credit: 'bank', cents: 5 }]) })
  it('omits non-finite numbers (NaN, Infinity) from xlsx cells instead of writing corrupt XML', () => {
    const raw = text(xlsxOf('Sheet', ['A', 'B', 'C', 'D'], [[42, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]], 0))
    expect(raw).toContain('<c><v>42</v></c>')
    expect(raw).not.toContain('NaN')
    expect(raw).not.toContain('Infinity')
  })
  it('routes a VAT purchase entry into Mua hàng with VAT columns instead of rest', () => {
    expect(sortOf('bought/b1', [['stock', 1000], ['taxIn', 100], ['suppliers', -1100]], true)).toBe('buys')
    expect(sortOf('bought/b2', [['stock', 1000], ['suppliers', -1000]], true)).toBe('buys')
    expect(sortOf('bought/b3', [['stock', 1000], ['unshelved', 50], ['suppliers', -1050]], true)).toBe('rest')
    const vnBuy = world({
      house: [{ ...house, currency: 'VND', lang: 'vi', ledger: { on: true, list: 'vn' } } as House],
      buy: [{ id: 'b1', number: 'PN1', who: 'Nha cung cap', state: 'in', day: '2026-07-05', currency: 'VND', vat: 100, lines: [{ id: 'l1', stock: 's1', words: 'Flour', count: 10, price: 100, batch: 'ba1' }], steps: [], by: 'ann', at: at('2026-07-05') }],
    })
    const buyEntry: Entry = { paper: 'bought/b1', day: '2026-07-05', lines: [['stock', 1000], ['taxIn', 100], ['suppliers', -1100]] }
    const files = filesOf(vnBuy, [buyEntry], JULY, 'misa', WORDS, 0)
    const buys = files.find((f) => f.name === 'Mua hàng.xlsx')
    expect(buys).toBeDefined()
    expect(buys!.rows).toHaveLength(1)
    expect(buys!.rows[0]!.slice(8)).toEqual(['1561', '331', 1, 1000, 1000, 100, '1331'])
  })
  it('a file is kept as it went, and says when its days are not what they were', async () => {
    const box = { ...here, me: 'ann', put: (_of: Kind, one: Handed) => one } as never, one = (await handOut(box, entries, JULY, 'csv', WORDS, 1))!, [file] = filesOf(here, entries, JULY, 'csv', WORDS, 1)
    expect(await opened(one)).toEqual(new Uint8Array(file!.bytes)); expect(one.sum).toMatch(/^[0-9a-f]{64}$/); expect(await opened({ ...one, sum: 'x' })).toBeUndefined(); for (const packed of ['AAAA', 'é']) expect(await opened({ ...one, packed })).toBeUndefined()
    // The night writes the entries down: they are the same entries.
    const night = { ...held, journal: nextRuns(here, TODAY, 'ann', 1) }; expect(changed(entriesOf(world(night), TODAY), one)).toBe(false)
    expect(changed(entriesOf(world({ ...night, bill: [...held.bill!, paid('n', 'Travel', 1_00, '2026-07-21')] }), TODAY), one)).toBe(true); expect(changed(entriesOf(world({ ...night, bill: [...held.bill!, paid('n', 'Travel', 1_00, '2026-08-21')] }), TODAY), one)).toBe(false)
  })
})

describe('the plan', () => {
  const orders = [work('a', 90_00, '2026-07-02', 6, { drawer: 'd' } as Partial<Order>), work('b', 220_00, '2026-07-05', 2, { from: 'web' } as Partial<Order>), work('c', 70_00, '2026-07-06', 1, { from: 'trade' } as Partial<Order>)], plan = (channel: string | undefined, cents: number, n?: number): SalesPlan => ({ id: planId('2026-07', channel), month: '2026-07', ...(channel ? { channel } : {}), cents, ...(n ? { n } : {}), by: 'ann', at: 1 })
  const see = (plans: SalesPlan[], today = TODAY) => { const here = world({ house: [house], order: orders, plan: plans }); return planOf(here, earnedOf(here).facts, '2026-07', today) }
  it('beside each way of selling stands what came, and the difference in its three parts to the cent', () => {
    const all = see([plan('shop', 800_00, 8), plan('web', 200_00, 1)]); expect(all.all).toMatchObject({ plan: 1000_00, cents: 1050_00, diff: 50_00, n: 9, many: 9, added: true }); expect(all.rows.map((one) => [one.channel, one.plan, one.cents])).toEqual([['shop', 800_00, 540_00], ['web', 200_00, 440_00], ['trade', undefined, 70_00]])
    const { number, mix, price } = all.split!; expect(number).toBe(0); expect(mix).toBe(600_00 + 400_00 + 111_11 - 1000_00); expect(number + mix + price).toBe(all.all.diff)
  })
  it('a plan of the whole has no mix; one without a count has no parts', () => { const { split } = see([plan(undefined, 1000_00, 10)]); expect(split).toEqual({ number: -100_00, mix: 0, price: 150_00 }); expect(see([plan(undefined, 1000_00)]).split).toBeUndefined() })
  it('adds up whatever the numbers are', () => { for (let n = 1; n < 300; n += 1) { const rows = [0, 1, 2].map((k) => ({ plan: (n * 7919 * (k + 3)) % 99_991, n: ((n * 31 * (k + 1)) % 17) + 1, cents: (n * 6151 * (k + 2)) % 88_883, many: ((n * 13 * (k + 5)) % 23) / 4 })), split = splitOf(rows)!; expect(split.number + split.mix + split.price).toBe(rows.reduce((sum, one) => sum + one.cents - one.plan, 0)) } })
  it('a month that runs is held against its days so far, and one ahead against nothing', () => { expect(see([plan(undefined, 3100_00, 10)], '2026-07-10')).toMatchObject({ is: 'runs', all: { due: 1000_00, diff: 50_00 } }); expect(see([plan(undefined, 3100_00, 10)], '2026-07-10').split).toBeUndefined(); expect(see([plan(undefined, 3100_00)], '2026-06-10').all.diff).toBeUndefined() })
  it('begins with what sold a year ago, else last month', () => { const here = world({ house: [house], order: orders }), { facts } = earnedOf(here); expect(planLike(facts, '2026-08')).toEqual([{ channel: 'shop', cents: 540_00, n: 6 }, { channel: 'web', cents: 440_00, n: 2 }, { channel: 'trade', cents: 70_00, n: 1 }]); expect(planLike(facts, '2027-07')).toHaveLength(3); expect(planLike(facts, '2027-01')).toEqual([]) })
})

describe('the made-up shop', () => {
  let here: World, entries: Entry[]
  beforeAll(async () => { const { shop } = await import('../workspace/src/sample/shop/open.ts'); here = world(await shop({ now: at(TODAY, 15) }) as Held); entries = entriesOf(here, TODAY) }, 90_000)
  it('its tax and its files agree with its accounts, in every month', () => {
    for (const month of ['2026-08', '2026-11', '2026-12']) {
      const span = periodOf(month)!, inIt = entries.filter((one) => one.day >= span.from && one.day <= span.until), sum = (to: string) => inIt.flatMap((one) => one.lines).reduce((n, [on, cents]) => n + (on === to ? cents : 0), 0), tax = taxOf(here, entries, span), [file] = filesOf(here, entries, span, 'csv', WORDS, 0)
      expect(tax.took, month).toBeGreaterThan(0); expect(sum('taxIn')).toBe(tax.paid); expect(-sum('tax')).toBe(tax.took - tax.sent)
      expect(file!.rows.reduce((n, one) => n + Math.round(Number(one[6] ?? 0) * 100), 0)).toBe(inIt.flatMap((one) => one.lines).reduce((n, [, cents]) => n + Math.max(0, cents), 0))
    }
  })
})
