// @vitest-environment jsdom
// Two unpaid invoices of one order: whoever pays one of them is asked for that one, wherever they pay. Its page, the paper, the card payment and the transfer
// code say the same sum, the code carries the number of the invoice, and the money is found again on the bank's side: for that invoice, and the other stays
// open. One order of 10,000,000 ₫, two invoices of 5,000,000 ₫. The server's side is `workspace-figures-transfer-server.test.ts`. No bank and no address in here is real.
import { act, createElement as h, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createVietnamCountryPack } from '../workspace/packages/vietnam/country-pack.ts'
import { bare } from '../workspace/src/bare.ts'
import { FEED_ACTOR, settleFeed } from '../workspace/src/bank/auto.ts'
import { book, cannot, takeBack, waiting, worldOf } from '../workspace/src/bank/books.ts'
import type { Act } from '../workspace/src/bank/match.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Account, Bill, Entry, Held, Order } from '../workspace/src/base/model.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { Paper } from '../workspace/src/money/paper.tsx'
import { onBill, tillOf } from '../workspace/src/order-rules/pay.ts'
import { Take } from '../workspace/src/orders/take.tsx'
import { paperOf } from '../workspace/src/print/papers.ts'
import { payableFor } from '../workspace/src/server/stripe.ts'

const HALF = 5_000_000, NOW = Date.parse('2026-12-10T10:00:00Z')
let root: Root | null = null, host: HTMLElement | null = null
beforeEach(() => { setLocale('en') })
afterEach(() => { act(() => { root?.unmount() }); host?.remove(); root = null; host = null })

const by = { by: 'me', at: 1, currency: 'VND' }, account: Account = { ...by, id: 'a', name: 'Main', autoFeed: true }
const invoice = (id: string, due: string, price = HALF): Bill => ({ ...by, id, way: 'in', number: `INV-209${id}`, who: 'Quán Mộc', row: 'moc', email: 'moc@shop.test', order: 'o', lines: [{ id: `${id}-l`, words: 'Bàn gỗ', count: 1, price }], tax: '0', sent: '2026-11-20', due, state: 'sent' })
const line = (cents: number, words: string, id = 'x'): Entry => ({ ...by, id, n: 1, cents, words, account: 'a', statement: 's', fed: id, mark: id, on: '2026-12-08' })
const held = (more: Held = {}, price = 2 * HALF): Held => {
  const base = bare({ name: 'Tiệm Gốm Nam', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'me', name: 'Minh' })
  const order: Order = { ...by, id: 'o', number: 'SO-1049', who: 'Quán Mộc', row: 'moc', state: 'over', lines: [{ id: 'l', words: 'Bàn gỗ', count: 1, price, tax: '0' }], steps: [{ id: 's', to: 'over', by: 'me', at: 1 }] }
  return { ...base, house: [{ ...base.house![0]!, lang: 'en', payto: { holder: 'TIEM GOM NAM', number: '0011001234567', bank: 'VCB' } }], order: [order], bill: [invoice('1', '2026-12-05'), invoice('2', '2026-12-20')], account: [account], ...more }
}
const boxOf = (more?: Held, price?: number) => { const data = held(more, price); return new Box({ ...memorySource(data), countryPack: createVietnamCountryPack() }, data) }
async function draw(box: Box, node: ReactNode) {
  host = document.body.appendChild(document.createElement('div')); root = createRoot(host)
  await act(async () => { root!.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [] }, node)))) })
  const seen = { text: host.textContent ?? '', code: host.querySelector('[data-pack-qr]')?.textContent ?? '', inputs: [...host.querySelectorAll('input')].map((one) => one.value) }
  await act(async () => { root!.unmount() }); host.remove(); root = null; host = null
  return seen
}
const digits = (text: string) => text.replace(/\D/g, '')
const left = (box: Box) => ['1', '2'].map((id) => onBill(tillOf(box), box.one('bill', id)!).left)
/** What one line of the bank is offered first: for which invoices, and how much for each. */
const offered = (box: Box, id = 'x') => { const top = waiting(box).find((one) => one.entry.id === id)?.guesses[0]; return top && { sure: top.sure, acts: top.acts.map((one) => ('id' in one ? `${one.id}: ${one.cents}` : `${one.do}: ${one.cents}`)) } }

it('two unpaid invoices of one order: the page, the paper, the card payment and the transfer code say the same sum', async () => {
  const box = boxOf()
  for (const id of ['1', '2']) {
    const bill = box.one('bill', id)!, page = await draw(box, h(Paper, { bill })), big = paperOf(box, { of: 'bill', id, now: NOW })!.blocks.find((one) => one.is === 'big')!
    expect(onBill(tillOf(box), bill).left).toBe(HALF)
    expect(digits(big.value)).toBe(String(HALF)); expect(payableFor(box, 'bill', id, (en) => en, { today: '2026-12-10' })?.amount).toBe(HALF)
    expect(page.code).toContain('5,000,000'); expect(page.code).not.toContain('10,000,000'); expect(page.code).toContain(bill.number); expect(page.code).not.toContain('SO-1049')
    // Somebody writes the payment down on the same invoice: that sum stands there already.
    const sheet = await draw(box, h(Take, { on: { bill: id } }))
    expect(digits(sheet.inputs[0]!)).toBe(String(HALF)); expect(sheet.text).toContain(bill.number)
  }
  // The code of a whole order asks for all of it, as before.
  expect(digits((await draw(box, h(Take, { on: { order: 'o' } }))).inputs[0]!)).toBe(String(2 * HALF))
})

describe('the same transfer on the side of the bank', () => {
  it('a line with the number of an invoice is offered for that one, and the other stays open', async () => {
    for (const id of ['1', '2']) {
      const box = boxOf({ entry: [line(HALF, `QUAN MOC CK INV-209${id}`)] }), top = waiting(box)[0]!.guesses[0]!
      expect(offered(box)).toEqual({ sure: true, acts: [`${id}: ${HALF}`] })
      expect(book(box, box.one('entry', 'x')!, top.acts)).toBeUndefined()
      expect(left(box)).toEqual(id === '1' ? [0, HALF] : [HALF, 0])
      expect(worldOf(box).dues.map((one) => [one.number, one.cents])).toEqual([[id === '1' ? 'INV-2092' : 'INV-2091', HALF]])
      expect(takeBack(box, 'x', 'Wrong line')).toBeUndefined(); expect(left(box)).toEqual([HALF, HALF])
    }
  })
  it('one transfer for both pays each its own, whether it names them, the order or only the customer', async () => {
    for (const words of ['INV-2091 INV-2092', 'CK SO-1049', 'QUAN MOC thanh toan']) {
      const box = boxOf({ entry: [line(2 * HALF, words)] })
      expect(offered(box), words).toEqual({ sure: true, acts: [`1: ${HALF}`, `2: ${HALF}`] })
      expect(book(box, box.one('entry', 'x')!, waiting(box)[0]!.guesses[0]!.acts), words).toBeUndefined()
      expect([...left(box), box.one('bill', '1')!.state, box.one('bill', '2')!.state], words).toEqual([0, 0, 'paid', 'paid'])
    }
  })
  it('a part of the whole goes to the one that is due first, and is never sure', async () => {
    const box = boxOf({ entry: [line(7_000_000, 'CK SO-1049')] })
    expect(offered(box)).toEqual({ sure: false, acts: [`1: ${HALF}`, '2: 2000000'] })
  })
  it('two lines of one day are for the two invoices, not both for the same one', async () => {
    const box = boxOf({ entry: [line(HALF, 'INV-2092 QUAN MOC', 'x'), line(HALF, 'CK SO-1049 QUAN MOC', 'y')] })
    expect(offered(box, 'x')!.acts).toEqual([`2: ${HALF}`]); expect(offered(box, 'y')!.acts).toEqual([`1: ${HALF}`])
  })
  it('one invoice for a part of the order asks for that part, and all of the order can still be paid', async () => {
    const more = { bill: [invoice('1', '2026-12-05')] }
    expect(offered(boxOf({ ...more, entry: [line(HALF, 'INV-2091')] }))).toEqual({ sure: true, acts: [`1: ${HALF}`] })
    expect(offered(boxOf({ ...more, entry: [line(2 * HALF, 'CK SO-1049')] }))).toEqual({ sure: true, acts: [`1: ${2 * HALF}`] })
    // Its invoice is paid, the rest was never asked for: that is the order's.
    const box = boxOf({ ...more, payment: [{ ...by, id: 'p', dir: 'in', way: 'transfer', for: 'part', amount: HALF, order: 'o', bill: '1' }], entry: [line(HALF, 'CK SO-1049')] })
    expect(waiting(box)[0]!.guesses[0]).toMatchObject({ sure: true, acts: [{ do: 'pay', of: 'order', id: 'o', cents: HALF }] })
  })
  it('two orders in one transfer: each is paid with all it owes, also what no invoice asks for yet', async () => {
    const other: Order = { ...held().order![0]!, id: 'q', number: 'SO-2000', lines: [{ id: 'l', words: 'Ghế', count: 1, price: 3_000_000, tax: '0' }] }
    const box = boxOf({ order: [held().order![0]!, other], bill: [invoice('1', '2026-12-05'), { ...invoice('3', '2026-12-09', 2_000_000), order: 'q' }], entry: [line(2 * HALF + 3_000_000, 'SO-1049 SO-2000')] })
    expect(offered(box)).toEqual({ sure: true, acts: [`1: ${2 * HALF}`, '3: 3000000'] })
  })
  it('what is made to order is never paid too much by two payments of one line', async () => {
    const box = boxOf({ commission: [{ ...by, id: 'c', order: 'o' }] as never, entry: [line(12_000_000, 'x')] }), pay = (id: string, cents: number): Act => ({ do: 'pay', of: 'bill', id, cents })
    expect(cannot(box, box.one('entry', 'x')!, [pay('1', 6_000_000), pay('2', 6_000_000)])).toBe('over')
    const right = boxOf({ commission: [{ ...by, id: 'c', order: 'o' }] as never, entry: [line(2 * HALF, 'x')] })
    expect(cannot(right, right.one('entry', 'x')!, [pay('1', HALF), pay('2', HALF)])).toBeUndefined()
  })
  it('one act twice is still refused, and so is an order beside its own invoice', async () => {
    const box = boxOf({ entry: [line(2 * HALF, 'x')] }), entry = box.one('entry', 'x')!, on = (of: 'bill' | 'order', id: string): Act => ({ do: 'pay', of, id, cents: HALF })
    expect(cannot(box, entry, [on('bill', '1'), on('bill', '1')])).toBe('twice')
    expect(cannot(box, entry, [on('order', 'o'), on('bill', '1')])).toBe('twice'); expect(cannot(box, entry, [on('bill', '1'), on('order', 'o')])).toBe('twice')
    expect(cannot(box, entry, [on('bill', '1'), on('bill', '2')])).toBeUndefined()
  })
  it('what comes over the feed is booked by itself for the invoice it names', async () => {
    const lines = [line(HALF + 1_000_000, 'INV-2092')], box = boxOf({ bill: [invoice('1', '2026-12-05', HALF - 1_000_000), invoice('2', '2026-12-20', HALF + 1_000_000)], entry: lines })
    await settleFeed(box, account, lines, NOW)
    expect(box.one('entry', 'x')?.did).toMatchObject({ by: FEED_ACTOR }); expect(left(box)).toEqual([HALF - 1_000_000, 0])
  })
})

it('the statement of account does not call a paid invoice open because another one of the order is', () => {
  const box = boxOf({ payment: [{ ...by, id: 'p', dir: 'in', way: 'transfer', for: 'part', amount: HALF, order: 'o', bill: '1' }] })
  // The first one is due on 5 December and paid, the second one on 20 December: on 10 December nothing is late.
  const head = (now: number) => paperOf(box, { of: 'bill', id: '1', kind: 'statement', now })!.blocks.find((one) => one.is === 'big')!
  expect(head(NOW).by).toMatch(/20 Dec|Dec 20/); expect(head(NOW).by).not.toMatch(/late|overdue/i)
  expect(digits(/[\d.,]{5,}/.exec(head(Date.parse('2026-12-24T10:00:00Z')).by!)![0])).toBe(String(HALF))
})
