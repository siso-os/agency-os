// @vitest-environment jsdom
// Every page that shows what customers owe asks one shared function and reports the same total to the cent.
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Order, Payment, Person, Row, Table } from '../workspace/src/base/model.ts'
import { HOUSE } from '../workspace/src/bare.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { List as OrdersList } from '../workspace/src/orders/list.tsx'
import { Bills as OrdersBills } from '../workspace/src/orders/bills.tsx'
import Customers from '../workspace/src/customers/customers.tsx'
import { Bills as MoneyBills } from '../workspace/src/money/list.tsx'
import { List as DebtsList } from '../workspace/src/debts/list.tsx'
import { debtors } from '../workspace/src/debts/owed.ts'
import { onTheWay } from '../workspace/src/debts/way.ts'
import { ShopMoney } from '../workspace/src/home/shop.tsx'
import { shopMoneyOf } from '../workspace/src/home/today.ts'
import { owedLate, eyesOf } from '../workspace/src/today/board.ts'
import { entriesOf } from '../workspace/src/books/journal.ts'
import { sheetOf } from '../workspace/src/books/sheet.ts'
import { bridgeOf, piecesOf } from '../workspace/src/profit/statement.ts'
import { answerTo } from '../workspace/src/numbers/facts.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { owedOf } from '../workspace/src/order-rules/pay.ts'
import { takeBack } from '../workspace/src/order-rules/sales.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TODAY = '2026-06-16'
const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00Z`).getTime()
const base = { by: 'ann', at: at('2026-05-01') }
const ANN: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Shop', email: 'ann@shop.test', access: 'owner', presence: 'here' }
const CUSTOMERS: Table = {
  ...base, id: 'customers', name: 'Customers', one: 'Customer', icon: 'Users', order: 1, views: [],
  fields: [
    { id: 'name', name: 'Name', type: 'text' },
    { id: 'phone', name: 'Phone', type: 'phone' },
    { id: 'days', name: 'Days to pay', type: 'number' },
  ],
}
const KAY: Row = { ...base, id: 'kay', table: 'customers', order: 1, made: 1, values: { name: 'Kay', phone: '+44 20 7946 0110', days: 14 } }

/**
 * One set of orders for customer Kay (EUR, 14-day payment terms, today = 2026-06-16):
 *
 * 1. Part payment (o1, handed over 2026-05-20, invoiced b1 due 2026-06-03):
 *    Order total = €1,000.00 (100_000c)
 *    Paid on invoice b1 = €300.00 (30_000c)
 *    -> Still owed on o1 = 100_000 - 30_000 = 70_000c (€700.00)
 *
 * 2. Refund (o2, handed over 2026-05-20, no separate invoice -> due 2026-06-03):
 *    Order total = €500.00 (50_000c)
 *    Paid = €400.00 (40_000c), refunded (dir: 'back') = €100.00 (10_000c)
 *    Net paid = 40_000 - 10_000 = 30_000c
 *    -> Still owed on o2 = 50_000 - 30_000 = 20_000c (€200.00)
 *
 * 3. Cancelled order (o3, cancelled 2026-05-22):
 *    Original lines = €800.00 (80_000c), worth = 0c (cancelled)
 *    Deposit paid = €200.00 (20_000c), deposit refunded = €200.00 (20_000c)
 *    -> Still owed on o3 = 0c (€0.00)
 *
 * 4. Credit note (o4, handed over 2026-05-20):
 *    Order total = €400.00 (40_000c), paid in full = €400.00 (40_000c)
 *    Goods returned for €150.00 (15_000c) with way: 'credit' (credit note, no cash out)
 *    New worth = 40_000 - 15_000 = 25_000c; paid = 40_000c -> spare credit = 15_000c (€150.00)
 *    -> Credit note lowers Kay's owed balance by 15_000c (-€150.00)
 *
 * Hand-calculated total owed by customers:
 *   70_000 + 20_000 + 0 - 15_000 = 75_000 cents (€750.00)
 * (And all €750.00 is past its 2026-06-03 due date as of 2026-06-16.)
 */
const EXPECTED_CENTS = 75_000

function makeBox(): Box {
  const box = new Box(memorySource(), {
    house: [{ ...HOUSE, currency: 'EUR', me: 'ann', book: { on: '2026-05-01', cash: 0, bank: 0 } }],
    person: [ANN],
    table: [CUSTOMERS],
    row: [KAY],
  })
  box.me = 'ann'

  const putOrder = (id: string, number: string, lineId: string, count: number, price: number, state: Order['state'], day = '2026-05-20') =>
    box.put('order', newOrder(box, {
      id, number, who: 'Kay', row: 'kay', currency: 'EUR', state, at: at(day, 10),
      steps: state === 'over'
        ? [{ id: `${id}-s1`, to: 'confirmed', by: 'ann', at: at(day, 10) }, { id: `${id}-s2`, to: 'over', by: 'ann', at: at(day, 11) }]
        : state === 'cancelled'
          ? [{ id: `${id}-s1`, to: 'confirmed', by: 'ann', at: at(day, 10) }, { id: `${id}-s2`, to: 'cancelled', by: 'ann', at: at(day, 12) }]
          : [{ id: `${id}-s1`, to: 'confirmed', by: 'ann', at: at(day, 10) }],
      lines: [newLine({ id: lineId, words: 'Chair', count, price })],
    }))

  const putPay = (id: string, on: { order?: string; bill?: string }, amount: number, dir: 'in' | 'back', day: string): Payment =>
    box.put('payment', {
      id, dir, way: 'transfer', for: 'part', amount, currency: 'EUR',
      ...on, on: day, by: 'ann', at: at(day, 14),
    })

  // 1. Part payment: €1,000 order + sent invoice b1, €300 paid against b1
  putOrder('o1', '1001', 'l1', 2, 50_000, 'over')
  const b1: Bill = {
    id: 'b1', way: 'in', number: 'INV-1001', order: 'o1', who: 'Kay', row: 'kay',
    lines: [{ id: 'bl1', words: 'Chair', count: 2, price: 50_000 }],
    tax: '0', currency: 'EUR', sent: '2026-05-20', due: '2026-06-03', state: 'sent', by: 'ann', at: at('2026-05-20', 11),
  }
  box.put('bill', b1)
  putPay('p1', { bill: 'b1' }, 30_000, 'in', '2026-05-25')

  // 2. Refund: €500 order, €400 paid then €100 refunded
  putOrder('o2', '1002', 'l2', 1, 50_000, 'over')
  putPay('p2-in', { order: 'o2' }, 40_000, 'in', '2026-05-21')
  putPay('p2-back', { order: 'o2' }, 10_000, 'back', '2026-05-23')

  // 3. Cancelled order: €800 cancelled, €200 deposit paid and €200 refunded
  putOrder('o3', '1003', 'l3', 1, 80_000, 'cancelled', '2026-05-22')
  putPay('p3-in', { order: 'o3' }, 20_000, 'in', '2026-05-22')
  putPay('p3-back', { order: 'o3' }, 20_000, 'back', '2026-05-22')

  // 4. Credit note: €400 order paid in full, €150 returned as credit note on 2026-05-24
  putOrder('o4', '1004', 'l4', 8, 5_000, 'over')
  putPay('p4-in', { order: 'o4' }, 40_000, 'in', '2026-05-20')
  const stop = takeBack(box, 'o4', [{ line: 'l4', count: 3 }], { why: 'Damaged', way: 'credit', shelf: false })
  expect(stop).toBeUndefined()
  const returnedOrder = box.one('order', 'o4')!
  box.patch('order', 'o4', { back: returnedOrder.back!.map((one) => ({ ...one, at: at('2026-05-24', 15) })) })

  return box
}

let root: Root | null = null, host: HTMLElement | null = null
afterEach(() => {
  act(() => { root?.unmount() })
  host?.remove()
  root = null
  host = null
})

async function renderHost(box: Box, node: ReturnType<typeof h>): Promise<HTMLElement> {
  setLocale('en')
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => {
    root!.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [] }, node))))
  })
  return host
}
function unmount() {
  act(() => { root?.unmount() })
  host?.remove()
  root = null
  host = null
}

describe('what customers owe agrees across every page', () => {
  it('computes the exact hand-worked €750.00 across Orders, Customers, Money, Debts, Today, Books, Profit and Numbers', async () => {
    const box = makeBox()

    // Shared function + pure domain consumers
    expect(owedOf(box, 'EUR', TODAY).total, 'order-rules/pay.ts owedOf').toBe(EXPECTED_CENTS)
    const allDebtors = debtors(box, TODAY)
    const debtsTotal = allDebtors.reduce((n, one) => n + one.owes, 0)
    const todayLate = owedLate(box, 'EUR', TODAY)
    const todayEye = eyesOf(box, at(TODAY)).find((one) => one.id === 'owe')
    const sheet = sheetOf(box, entriesOf(box, TODAY), TODAY)
    const sheetOwed = sheet.lines.find((one) => one.id === 'owed')?.cents ?? 0
    const bridge = bridgeOf(box, piecesOf(box, undefined, undefined, undefined, TODAY), TODAY)!
    const numbersOwed = Math.round((answerTo(box, { of: 'buyers', figure: 'owed' }, at(TODAY))?.all ?? 0) * 100)

    expect(debtsTotal, 'debts/owed.ts').toBe(EXPECTED_CENTS)
    expect(todayLate.cents, 'today/board.ts owedLate').toBe(EXPECTED_CENTS)
    expect(todayEye?.cents, 'today/board.ts eyesOf owe').toBe(EXPECTED_CENTS)
    expect(sheetOwed, 'books/sheet.ts owed').toBe(EXPECTED_CENTS)
    expect(sheet.off, 'books/sheet.ts balanced').toBe(0)
    expect(bridge.owed, 'profit/statement.ts bridge.owed').toBe(EXPECTED_CENTS)
    expect(bridge.off, 'profit/statement.ts bridge balanced').toBe(0)
    expect(numbersOwed, 'numbers/facts.ts buyers owed').toBe(EXPECTED_CENTS)

    // Rendered UI pages: each page's top owed figure shows €750.00
    const ordersEl = await renderHost(box, h(OrdersList, {}))
    expect(ordersEl.textContent, 'Orders page').toContain('€750.00')
    expect(ordersEl.textContent, 'Orders page should not show un-netted €900').not.toContain('€900')
    unmount()

    const billsEl = await renderHost(box, h(OrdersBills, { slip: false }))
    expect(billsEl.textContent, 'Orders Bills tab').toContain('€750.00')
    expect(billsEl.textContent, 'Orders Bills tab should not show un-netted €900').not.toContain('€900')
    unmount()

    const customersEl = await renderHost(box, h(Customers, { path: [] }))
    const owedStat = customersEl.querySelectorAll('.ws-cust-stat')[2]
    expect(owedStat?.textContent, 'Customers page Owed stat').toContain('€750.00')
    expect(owedStat?.textContent, 'Customers page Owed stat should not show €900').not.toContain('€900')
    unmount()

    const moneyEl = await renderHost(box, h(MoneyBills, {}))
    const moneyTop = moneyEl.querySelector('.ws-top')?.textContent ?? moneyEl.textContent ?? ''
    expect(moneyTop, 'Money page top figure').toContain('€750.00')
    expect(moneyTop, 'Money page top figure should not show invoice-only €700').not.toContain('€700')
    unmount()

    const debtsEl = await renderHost(box, h(DebtsList, { all: allDebtors, today: TODAY, week: 0, away: 0, open: null, onOpen: () => {} }))
    expect(debtsEl.textContent, 'Debts page').toContain('€750.00')
    unmount()
  })

  it('excludes unbilled confirmed orders and includes standalone invoices consistently', () => {
    const box = makeBox()
    // Unbilled confirmed order (€120): not handed over and not invoiced -> not owed yet (+0)
    box.put('order', newOrder(box, {
      id: 'o5', number: '1005', who: 'Kay', row: 'kay', currency: 'EUR', state: 'confirmed', at: at('2026-06-10', 10),
      steps: [{ id: 'o5-s1', to: 'confirmed', by: 'ann', at: at('2026-06-10', 10) }],
      lines: [newLine({ id: 'l5', words: 'Table', count: 1, price: 12_000 })],
    }))
    // Standalone invoice (€50, due 2026-06-05 -> late) -> +5_000c
    box.put('bill', {
      id: 'b-alone', way: 'in', number: 'INV-ALONE', who: 'Kay', row: 'kay',
      lines: [{ id: 'bla', words: 'Delivery', count: 1, price: 5_000 }],
      tax: '0', currency: 'EUR', sent: '2026-05-25', due: '2026-06-05', state: 'sent', by: 'ann', at: at('2026-05-25', 10),
    })
    const expected = EXPECTED_CENTS + 5_000 // €800.00
    expect(owedOf(box, 'EUR', TODAY).total).toBe(expected)
    expect(debtors(box, TODAY).reduce((n, one) => n + one.owes, 0)).toBe(expected)
    expect(owedLate(box, 'EUR', TODAY).cents).toBe(expected)
    expect(Math.round((answerTo(box, { of: 'buyers', figure: 'owed' }, at(TODAY))?.all ?? 0) * 100)).toBe(expected)
  })

  it('says on Home what the debts page says, also while money is on its way', async () => {
    const box = makeBox(), late = () => shopMoneyOf(box, at(TODAY)).find((one) => one.id === 'owed')!
    expect(late().cents).toBe(EXPECTED_CENTS)

    // €200 of o1 they say they sent, €100 of o2 a carrier holds: neither is overdue any more, and neither is in the books yet.
    const home = await renderHost(box, h(ShopMoney))
    expect(home.textContent).toContain('€750')
    act(() => {
      box.put('transit', { id: 't1', how: 'transfer', cents: 20_000, currency: 'EUR', bill: 'b1', on: '2026-06-15', by: 'ann', at: at('2026-06-15') })
      box.put('transit', { id: 't2', how: 'carrier', cents: 10_000, currency: 'EUR', order: 'o2', on: '2026-06-15', by: 'ann', at: at('2026-06-15') })
    })
    expect(onTheWay(box, TODAY).reduce((sum, one) => sum + one.left, 0)).toBe(30_000)
    expect(home.textContent, 'Home follows without being opened again').toContain('€450')
    expect(home.textContent).not.toContain('€750')
    unmount()

    const page = await renderHost(box, h(DebtsList, { all: debtors(box, TODAY), today: TODAY, week: 0, away: 30_000, open: null, onOpen: () => {} }))
    expect(page.querySelector('.ws-top')!.textContent, 'the page Home opens').toContain('€450.00')
    expect(late().cents, 'the figure on Home').toBe(45_000)
    expect(late().late!.ages.reduce((sum, one) => sum + one.cents, 0), 'and its ages').toBe(45_000)
  })
})
