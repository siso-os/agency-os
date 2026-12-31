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
import type { Change, Order } from '../workspace/src/base/model.ts'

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
  expect(saveSale(box, was, changed(was, 1.5))).toBe('amount')
  expect(saveSale(box, was, next)).toBeUndefined()
  expect(box.one('bill', bill.id)?.lines[0]).toMatchObject({ price: 99000, count: 3 })
  expect(saveSale(box, was, next)).toBe('twice')
  const level = () => levelOf(box, box.one('table', 'goods')!, box.one('row', 'pot')!)
  expect(level()).toBe(10)
  expect(saveSale(box, next, was)).toBeUndefined()
  expect(level()).toBe(12)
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
    expect(saveSale(box, was, next)).toBe('issued')
    expect(judge(box, 'me', { of: 'bill', was: bill, now: null })).not.toBe(true)
    expect(judge(box, 'me', { of: 'bill', was: bill, now: { ...bill, state: 'draft' } })).not.toBe(true)
  }
})
