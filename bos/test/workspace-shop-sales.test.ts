// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { shop } from './shop-fixture.ts'
import { TOOLS } from '../workspace/src/hands/tools.ts'
import { billFor } from '../workspace/src/order-rules/acts.ts'
import { wrongStep } from '../workspace/src/order-rules/say.ts'
import { saveSale } from '../workspace/src/orders/save-sale.ts'
import { planBuyForSale } from '../workspace/src/orders/buy-for-sale.ts'
import { receive } from '../workspace/src/buying/acts.ts'
import { sameOpen } from '../workspace/src/buying/open.ts'
import { readLine } from '../workspace/src/buying/lines.tsx'
import { typedLines } from '../workspace/src/buying/form.tsx'
import { judge } from '../workspace/src/server/sight.ts'
import { levelOf } from '../workspace/src/stock/stock.ts'
import { pricesOf } from '../workspace/src/goods/list.ts'
import { asksBy, owedOn } from '../workspace/src/buying/owed.ts'
import { bookOf } from '../workspace/src/cash/book.ts'
import { debtors } from '../workspace/src/debts/owed.ts'
import { costsOf } from '../workspace/src/profit/costs.ts'
import { earnedOf } from '../workspace/src/profit/earned.ts'
import { wrongBook } from '../workspace/src/profit/gate.ts'
import { bridgeOf, piecesOf, statementOf } from '../workspace/src/profit/statement.ts'
import type { Buy, Change, Closing, Order, Payment, Row, Table } from '../workspace/src/base/model.ts'

it('looks only at visible codes, ranks exact above partial and bounds ambiguous answers', () => {
  const box = shop(), sku = TOOLS.find(tool => tool.name === 'sku')!
  const lookup = (code: string) => JSON.parse(sku.run(box, { code }))
  expect(sku.writes).toBeFalsy()
  expect(lookup(' noi-đỏ-12 ')).toMatchObject({ match: 'exact', ambiguous: false,
    items: [{ address: 'row/pot', stock: 12, price: 125000, status: 'fine', currency: 'VND' }] })
  expect(lookup('8930000000015').items[0].variants).toHaveLength(4)
  expect(lookup('ĐỎ-1')).toMatchObject({ match: 'partial', ambiguous: true })
  for (const miss of ['Nồi nhỏ', ' ', 'XX', '1'.repeat(101)]) expect(lookup(miss).items).toEqual([])
  const row = box.one('row', 'pot')!
  for (let i = 0; i < 12; i++) box.put('row', { ...row, id: 'duplicate' + i })
  const result = lookup('NOI-ĐỎ-12')
  expect(result.items).toHaveLength(8)
  expect(result.more && result.ambiguous).toBe(true)
  expect(JSON.stringify(result)).not.toContain('81000')
  box.patch('row', 'big', { bin: 2 })
  expect(lookup('NOI-ĐỎ-120').items).toEqual([])
})

it('keeps colour and code through sale, purchase grouping and draft editing', () => {
  const box = shop(), me = box.one('person', 'me')!
  const line = { supplierRow: 'north', stock: 'pot', count: 2, sellPrice: 125000 }
  expect(planBuyForSale(box, me, { who: 'Khách lẻ', lines: [line] })).toMatchObject({ ok: false, stop: 'supplier' })
  const run = planBuyForSale(box, me, { who: 'Khách lẻ', lines: [
    { ...line, supplierCode: 'NX-10-0' }, { ...line, supplierCode: 'NX-10-1' },
    { ...line, supplierCode: 'NX-10-0', supplierRow: 'south' },
  ] })
  if (!run.ok) throw Error(run.stop)
  expect(run.order.lines.map(l => l.colour)).toEqual(['Đỏ', 'Xanh', 'Đỏ'])
  expect(run.buys.map(b => b.from)).toEqual(['north', 'south'])
  const buy = box.put('buy', run.buys[0]!)
  const typed = typedLines(buy)
  expect(sameOpen([buy], { ...buy, id: 'other', lines: buy.lines.map(l => ({ ...l, colour: 'Tím' })) })).toBeUndefined()
  expect(receive(box, buy.id)).toBeUndefined()
  const batches = box.one('buy', buy.id)!.lines.map(l => l.batch)
  expect(batches.every(Boolean)).toBe(true)
  expect(new Set(batches).size).toBe(2)
  expect(typed.map(l => readLine(l, 'VND'))).toMatchObject([
    { supplierCode: 'NX-10-0', colour: 'Đỏ', count: 2 }, { supplierCode: 'NX-10-1', colour: 'Xanh', count: 2 },
  ])
})

it('keeps prices in integer VND and leaves an ordinary shelf alone', () => {
  const box = shop(), table = box.one('table', 'goods')!, row = box.one('row', 'pot')!
  expect(pricesOf(table, row, '', 'VND').map(p => p.cents)).toEqual([125000, 99000])
  expect(pricesOf({ ...table, sell: { price: 'price' } }, row, '', 'VND')).toHaveLength(1)
})

const changed = (was: Order, price: number, count = 1) => ({ ...was, lines: [{ ...was.lines[0]!, count, price }] })
const change = (was: Order, now: Order): Change => ({ id: 'edit', item: was.id, of: 'order', was, now, by: 'me', at: 2 })

it('saves an edited sale and draft together, accounts for stock once and rejects stale or unbalanced writes', () => {
  const box = shop(), was = box.one('order', 'sale')!, bill = box.put('bill', billFor(box, was))
  const next = changed(was, 99000, 3)
  const swapped = { ...was, lines: [{ ...was.lines[0]!, stock: 'big' }] }
  expect(wrongStep(box, [change(was, swapped)])).toBe('entry')
  expect(wrongStep(box, [change(was, next)])).toBe('entry')
  expect(saveSale(box, was, changed(was, 1.5), 'Điều chỉnh giá')).toBe('amount')
  expect(saveSale(box, was, next, 'Khách đặt thêm')).toBeUndefined()
  const saved = box.one('order', was.id)!
  expect(saved.number).toBe(was.number)
  expect(saved.edits).toHaveLength(1)
  expect(saved.edits![0]).toMatchObject({ by: 'me', why: 'Khách đặt thêm' })
  expect(box.one('bill', bill.id)?.lines[0]).toMatchObject({ price: 99000, count: 3 })
  expect(saveSale(box, was, next, 'Lặp lại')).toBe('twice')
  const level = () => levelOf(box, box.one('table', 'goods')!, box.one('row', 'pot')!)
  expect(level()).toBe(10)
  expect(saveSale(box, saved, { ...was, edits: saved.edits }, 'Trả về bản cũ')).toBeUndefined()
  expect(level()).toBe(12)
  expect(box.one('order', was.id)?.edits).toHaveLength(2)
})

it('requires a reason, tracks customer/seller/note/line diffs, honours closed months and rejects forged edit history', () => {
  const box = shop(), was = box.one('order', 'sale')!
  const updated = { ...was, who: 'Khách mới', seller: 'me', note: 'Giao buổi sáng', lines: [{ ...was.lines[0]!, count: 2, price: 100000 }] }
  expect(saveSale(box, was, updated, '   ')).toBe('why')
  expect(saveSale(box, was, updated, 'Sửa sai khách và giá', 1000)).toBeUndefined()
  const after = box.one('order', was.id)!
  expect(after.number).toBe(was.number)
  expect(after.edits).toHaveLength(1)
  expect(after.edits![0]).toMatchObject({ by: 'me', at: 1000, why: 'Sửa sai khách và giá', was: { who: was.who }, now: { who: 'Khách mới', note: 'Giao buổi sáng' } })
  // Direct write without reason/history or changing invoice number or erasing history is refused.
  expect(judge(box, 'me', change(after, { ...after, lines: [{ ...after.lines[0]!, price: 90000 }] }))).not.toBe(true)
  expect(judge(box, 'me', change(after, { ...after, edits: [] }))).not.toBe(true)
  expect(judge(box, 'me', change(after, { ...after, number: '9999' }))).not.toBe(true)
  expect(judge(box, 'me', change(after, { ...after, who: 'Ai đó', edits: [...after.edits!, { ...after.edits![0]!, id: 'forge', by: 'other' }] }))).not.toBe(true)
  // Closed month blocks edits in place.
  const month = new Date(after.at).toISOString().slice(0, 7)
  box.put('closing', { id: month, state: 'closed', by: 'me', at: 1000 } as never)
  expect(saveSale(box, after, { ...after, note: 'Thử sửa tháng khoá' }, 'Sửa muộn')).toBe('closed')
  expect(judge(box, 'me', change(after, { ...after, lines: [{ ...after.lines[0]!, price: 80000 }], edits: [...after.edits!, { ...after.edits![0]!, id: 'closed-direct' }] }))).not.toBe(true)
})

it('locks issued and voided papers, allows append-only corrections and keeps non-shop sales closed', () => {
  const box = shop(), was = box.one('order', 'sale')!, next = changed(was, 1)
  const locked = { ...was, einvoice: 'HDĐT-TEST-11' }
  expect(judge(box, 'me', change(was, locked))).toBe(true)
  expect(judge(box, 'me', change(locked, was))).not.toBe(true)
  expect(wrongStep(box, [change(locked, next)])).toBe('issued')
  expect(wrongStep(box, [change(locked, { ...locked, back: [{ id: 'return', at: 2, by: 'me', why: 'Sai màu', lines: [{ line: 'item', count: 1 }] }] })])).toBeUndefined()
  box.patch('house', 'house', { sellingPolicy: undefined })
  const swapped = { ...was, lines: [{ ...was.lines[0]!, stock: 'big' }] }
  expect(wrongStep(box, [change(was, swapped)])).toBe('closed')
  expect(wrongStep(box, [change(was, next)])).toBe('closed')
  box.patch('house', 'house', { sellingPolicy: { editSoldInvoice: true } })
  for (const state of ['sent', 'paid', 'void'] as const) {
    const bill = box.put('bill', { ...billFor(box, was), id: 'tax', state })
    expect(saveSale(box, was, next, 'Điều chỉnh sau phát hành')).toBe('issued')
    expect(judge(box, 'me', { of: 'bill', was: bill, now: null })).not.toBe(true)
    expect(judge(box, 'me', { of: 'bill', was: bill, now: { ...bill, state: 'draft' } })).not.toBe(true)
  }
})

it('keeps customer debt, supplier debt, cash, bank, profit and bridge balanced across every finished-sale edit, undo and closed month', () => {
  const box = shop()
  const janDay = '2027-01-05', janAt = new Date(`${janDay}T05:00:00Z`).getTime()
  const decDay = '2026-12-15', decAt = new Date(`${decDay}T05:00:00Z`).getTime()
  const janSpan = { from: '2027-01-01', until: '2027-01-31' }, decSpan = { from: '2026-12-01', until: '2026-12-31' }
  box.patch('house', 'house', { book: { on: '2026-12-01', cash: 100_000_000, bank: 200_000_000 } })
  const custTable: Table = {
    id: 'customers', name: 'Khách hàng', one: 'Khách hàng', order: 1, by: 'me', at: 1, views: [], icon: 'Users',
    fields: [{ id: 'name', type: 'text', name: 'Tên' }],
  }
  box.put('table', custTable)
  const makeCust = (id: string, name: string): Row => ({ id, table: 'customers', by: 'me', at: 1, made: 1, order: 0, values: { name } })
  box.put('row', makeCust('cust-1', 'Khách mẫu A'))
  box.put('row', makeCust('cust-2', 'Khách mẫu B'))
  const table = box.one('table', 'goods')!
  box.put('row', { ...box.one('row', 'pot')!, values: { name: 'Nồi nhỏ', sku: 'NOI-ĐỎ-12;8930000000015', price: 125_000, dealer: 99_000, n: 0 } })
  box.put('table', { ...table, stock: { field: 'n', moves: [] } })
  // Received supplier purchase: 10 × 81,000 = 810,000, paid 300,000 by bank → supplier debt = 510,000.
  const buy: Buy = {
    id: 'buy-1', number: 'PN-TEST-01', from: 'north', who: 'Xưởng mẫu Bắc', state: 'draft', day: '2026-12-10', currency: 'VND', by: 'me', at: decAt, steps: [],
    lines: [{ id: 'bl-1', stock: 'pot', words: 'Nồi nhỏ', count: 10, price: 81_000 }],
    paid: { way: 'transfer', cents: 300_000 },
  }
  box.put('buy', buy)
  expect(receive(box, buy.id)).toBeUndefined()
  const batch = box.one('buy', buy.id)!.lines[0]!.batch!
  // Finished sale in Jan (open month): 2 × 125,000 = 250,000, partial cash payment 100,000 → customer debt 150,000.
  const origSale: Order = {
    id: 'sale-jan', number: 'HD-TEST-JAN', currency: 'VND', row: 'cust-1', who: 'Khách mẫu A', state: 'over',
    by: 'me', at: janAt, steps: [{ id: 'st-1', to: 'over', by: 'me', at: janAt }],
    lines: [{ id: 'l-1', stock: 'pot', words: 'Nồi nhỏ', price: 125_000, count: 2, tax: '0' }],
  }
  box.put('order', origSale)
  box.put('trip', { id: 'trip-jan', row: 'pot', batch, do: 'out', n: 2, on: janDay, order: origSale.id, why: 'Xuất bán', by: 'me', at: janAt })
  const draftBill = box.put('bill', billFor(box, origSale))
  const pay: Payment = { id: 'pay-jan', order: origSale.id, dir: 'in', way: 'cash', for: 'part', amount: 100_000, currency: 'VND', on: janDay, by: 'me', at: janAt }
  box.put('payment', pay)

  const snap = () => {
    const book = bookOf(box), earned = earnedOf(box), pcs = piecesOf(box, earned, book, costsOf(box, 'vi'), janDay)
    const st = statementOf(pcs.pieces, janSpan, decSpan, janSpan)
    const bridge = bridgeOf(box, pcs, janDay)!
    const list = debtors(box, janDay)
    const cust1 = list.find(d => d.row?.id === 'cust-1')?.owes ?? 0
    const cust2 = list.find(d => d.row?.id === 'cust-2')?.owes ?? 0
    const supDebt = owedOn(box.one('buy', buy.id)!, asksBy(box.all('bill')).get(buy.id), janDay).owes
    return {
      cash: book.now!.cash, bank: book.now!.bank, cust1, cust2, supDebt,
      net: st.now.net, gross: st.now.gross, profit: st.now.profit, off: bridge.off,
      stock: levelOf(box, box.one('table', 'goods')!, box.one('row', 'pot')!),
    }
  }
  const base = snap()
  expect(base).toEqual({
    cash: 100_100_000, bank: 199_700_000, cust1: 150_000, cust2: 0, supDebt: 510_000,
    net: 250_000, gross: 88_000, profit: 88_000, off: 0, stock: 8,
  })

  // 1. Price change: 125,000 → 150,000 (+50,000 revenue, debt and profit)
  let cur = box.one('order', origSale.id)!
  expect(saveSale(box, cur, { ...cur, lines: [{ ...cur.lines[0]!, price: 150_000 }] }, 'Cập nhật giá')).toBeUndefined()
  expect(snap()).toEqual({ ...base, cust1: 200_000, net: 300_000, gross: 138_000, profit: 138_000 })

  // 2. Quantity change: 2 → 4 (+300,000 revenue, -162,000 cost, -2 stock)
  cur = box.one('order', origSale.id)!
  expect(saveSale(box, cur, { ...cur, lines: [{ ...cur.lines[0]!, count: 4 }] }, 'Khách lấy thêm')).toBeUndefined()
  expect(snap()).toEqual({ ...base, cust1: 500_000, net: 600_000, gross: 276_000, profit: 276_000, stock: 6 })

  // 3. Order discount: -50,000 (revenue, debt and profit drop by 50,000)
  cur = box.one('order', origSale.id)!
  expect(saveSale(box, cur, { ...cur, off: { cents: 50_000 } }, 'Giảm giá đơn')).toBeUndefined()
  expect(snap()).toEqual({ ...base, cust1: 450_000, net: 550_000, gross: 226_000, profit: 226_000, stock: 6 })

  // 4. Buyer change: moves debt from cust-1 to cust-2 and syncs draft bill
  cur = box.one('order', origSale.id)!
  expect(saveSale(box, cur, { ...cur, row: 'cust-2', who: 'Khách mẫu B' }, 'Đổi sang khách B')).toBeUndefined()
  expect(snap()).toEqual({ ...base, cust1: 0, cust2: 450_000, net: 550_000, gross: 226_000, profit: 226_000, stock: 6 })
  expect(box.one('bill', draftBill.id)).toMatchObject({ who: 'Khách mẫu B', row: 'cust-2' })

  // 5. Undo / revert back to original sale (append-only edit history preserved)
  cur = box.one('order', origSale.id)!
  expect(saveSale(box, cur, { ...origSale, edits: cur.edits }, 'Hoàn tác về bản gốc')).toBeUndefined()
  expect(snap()).toEqual(base)
  expect(box.one('bill', draftBill.id)).toMatchObject({ who: 'Khách mẫu A', row: 'cust-1' })
  expect(box.one('order', origSale.id)!.edits).toHaveLength(5)

  // 6. Closed month stays closed (both sale created in Dec and sale with `over` step in Dec)
  const decSale: Order = {
    id: 'sale-dec', number: 'HD-TEST-DEC', currency: 'VND', row: 'cust-1', who: 'Khách mẫu A', state: 'over',
    by: 'me', at: decAt, steps: [{ id: 'sd-1', to: 'over', by: 'me', at: decAt }],
    lines: [{ id: 'ld-1', stock: 'pot', words: 'Nồi nhỏ', price: 125_000, count: 1, tax: '0' }],
  }
  const skewSale: Order = {
    id: 'sale-skew', number: 'HD-TEST-SKEW', currency: 'VND', row: 'cust-1', who: 'Khách mẫu A', state: 'over',
    by: 'me', at: janAt, steps: [{ id: 'ss-1', to: 'over', by: 'me', at: decAt }],
    lines: [{ id: 'ls-1', stock: 'pot', words: 'Nồi nhỏ', price: 125_000, count: 1, tax: '0' }],
  }
  box.put('order', decSale)
  box.put('order', skewSale)
  box.put('closing', { id: '2026-12', state: 'closed', by: 'me', at: janAt, print: 'p', sums: {}, steps: [] } as unknown as Closing)
  const closedSnap = snap()
  expect(closedSnap.off).toBe(0)
  for (const lockedSale of [decSale, skewSale]) {
    const attempt = { ...lockedSale, lines: [{ ...lockedSale.lines[0]!, price: 200_000 }] }
    expect(saveSale(box, lockedSale, attempt, 'Thử sửa tháng đã khoá')).toBe('closed')
    expect(judge(box, 'me', change(lockedSale, attempt))).not.toBe(true)
    expect(wrongBook(box, [change(lockedSale, attempt)], janDay)).toBe('closed')
  }
  expect(snap()).toEqual(closedSnap)
})
