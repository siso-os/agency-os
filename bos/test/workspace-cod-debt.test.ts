// Test-first proof for the live customer debt rule:
//   trang_thai = 'hoan_thanh' AND NOT (hinh_thuc_tt = 'cod' AND doi_soat = false)
// Unreconciled COD belongs to "Tiền thu hộ chờ đối soát" (onTheWay), NOT customer debt,
// credit limits, customer pages, home numbers, money-watch, ask/owes, totals, or big-overview.
// Also verifies supplier debt excludes holdKind rows ('customerCredit' / 'preorderDeposit') while
// including real open purchases (`buy`).
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { slim } from '../workspace/src/base/merge.ts'
import { KINDS, type Bill, type Buy, type Held, type Kind, type Order, type Person, type Row, type Table, type Transit } from '../workspace/src/base/model.ts'
import { owes } from '../workspace/src/ask/answers/owes.ts'
import { everyDue, todayFor } from '../workspace/src/calls/who.ts'
import { payables } from '../workspace/src/cash/payables.ts'
import Customers from '../workspace/src/customers/customers.tsx'
import { comesIn, willNot } from '../workspace/src/debts/acts.ts'
import { OnTheWay } from '../workspace/src/debts/coming.tsx'
import { owedBy } from '../workspace/src/debts/limit.ts'
import { debtors } from '../workspace/src/debts/owed.ts'
import { onTheWay } from '../workspace/src/debts/way.ts'
import { totalsSummary } from '../workspace/src/hands/totals.ts'
import { shopMoneyOf } from '../workspace/src/home/today.ts'
import { ModulesContext, type Module } from '../workspace/src/modules.tsx'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { owingOf, standsOf } from '../workspace/src/order-rules/stands.ts'
import { createBigOverview } from '../workspace/src/server/big-overview.ts'
import type { BigTables } from '../workspace/src/server/big-tables.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import type { Written } from '../workspace/src/server/sql.ts'
import { scanMoney } from '../workspace/src/shop-jobs/money-watch.ts'
import { List as BuyList } from '../workspace/src/buying/list.tsx'
import { owedOn } from '../workspace/src/buying/owed.ts'
import { Bills } from '../workspace/src/money/list.tsx'
import { answerTo } from '../workspace/src/numbers/facts.ts'
import { Bills as OrdersBills } from '../workspace/src/orders/bills.tsx'
import { useOrdersList } from '../workspace/src/orders/use-orders-list.ts'
import { mine } from '../workspace/src/outside/pages.ts'
import { paperOf } from '../workspace/src/print/papers.ts'
import { eyesOf } from '../workspace/src/today/board.ts'

await vi.hoisted(async () => { const { builtinEnvironments } = await import('vitest/runtime'); await builtinEnvironments.jsdom.setup(globalThis, {}) })
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TODAY = '2027-01-01'
const at = (day: string, hour = 10) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`)
const NOW = at(TODAY, 12)
const base = { by: 'ann', at: at('2026-10-01') }
const ANN: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Shop', email: 'ann@shop.test', access: 'owner' }
const CUSTOMERS: Table = { ...base, id: 'customers', name: 'Customers', one: 'Customer', icon: 'Users', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }] }
const row = (id: string, name: string): Row => ({ ...base, id, table: 'customers', order: 1, made: 1, values: { name } })

function makeShop(): Box {
  const box = new Box(memorySource(), {
    house: [{ ...HOUSE, zone: 'UTC', lang: 'vi', currency: 'VND', me: 'ann', book: { on: '2026-10-01', cash: 0, bank: 0 } }],
    person: [ANN],
    table: [CUSTOMERS],
    row: [row('lan', 'Lan'), row('minh', 'Minh')],
  })
  box.me = 'ann'
  const oCod: Order = newOrder(box, {
    id: 'o-cod', number: 'HD-COD', who: 'Lan', row: 'lan', currency: 'VND', state: 'over', at: at('2026-11-15'),
    steps: [{ id: 's1', to: 'over', by: 'ann', at: at('2026-11-15') }],
    lines: [newLine({ id: 'l1', words: 'Pot', count: 1, price: 3_000_000 })],
  })
  const bCod: Bill = {
    id: 'b-cod', way: 'in', number: 'HD-COD', order: 'o-cod', who: 'Lan', row: 'lan',
    lines: [{ id: 'l1', words: 'Pot', count: 1, price: 3_000_000 }], tax: '0', currency: 'VND',
    sent: '2026-11-15', due: '2026-11-20', state: 'sent', by: 'ann', at: at('2026-11-15'),
    payMethod: 'cod', reconciled: false, carrier: 'JT',
  }
  const tCod: Transit = {
    id: 't-cod', how: 'carrier', cents: 3_000_000, currency: 'VND', order: 'o-cod', bill: 'b-cod',
    holder: 'JT', on: '2026-11-15', by: 'ann', at: at('2026-11-15'),
  }
  const oReal: Order = newOrder(box, {
    id: 'o-real', number: 'HD-REAL', who: 'Minh', row: 'minh', currency: 'VND', state: 'over', at: at('2026-11-10'),
    steps: [{ id: 's2', to: 'over', by: 'ann', at: at('2026-11-10') }],
    lines: [newLine({ id: 'l2', words: 'Pan', count: 1, price: 500_000 })],
  })
  const bReal: Bill = {
    id: 'b-real', way: 'in', number: 'HD-REAL', order: 'o-real', who: 'Minh', row: 'minh',
    lines: [{ id: 'l2', words: 'Pan', count: 1, price: 500_000 }], tax: '0', currency: 'VND',
    sent: '2026-11-10', due: '2026-11-15', state: 'sent', by: 'ann', at: at('2026-11-10'),
    payMethod: 'chuyen_khoan', reconciled: false,
  }
  const buyReal: Buy = {
    id: 'buy-real', number: 'PN-01', from: 'sup1', who: 'NCC A', state: 'in', day: '2026-12-01',
    due: '2026-12-15', currency: 'VND', lines: [], extra: 74_962_000, steps: [{ to: 'in', by: 'ann', at: at('2026-12-01') }], by: 'ann', at: at('2026-12-01'),
  }
  const buyCredit: Buy = {
    id: 'buy-credit', number: 'HD-DU', from: 'tradu', who: 'Khách trả dư', state: 'in', day: '2026-12-10',
    due: '2026-12-10', currency: 'VND', lines: [], extra: 300_900_000, holdKind: 'customerCredit',
    steps: [{ to: 'in', by: 'ann', at: at('2026-12-10') }], by: 'ann', at: at('2026-12-10'),
  }
  box.put('order', oCod); box.put('order', oReal)
  box.put('bill', bCod); box.put('bill', bReal)
  box.put('transit', tCod)
  box.put('buy', buyReal); box.put('buy', buyCredit)
  return box
}

const undo: (() => unknown)[] = []
afterEach(async () => { for (const fn of undo.splice(0).reverse()) await fn() })

async function bigOwed(box: Box) {
  const folder = mkdtempSync(join(tmpdir(), 'cod-debt-'))
  undo.push(() => rmSync(folder, { recursive: true, force: true }))
  const keep = sqliteKeep(folder), big = keep.big as BigTables
  undo.push(() => keep.close?.())
  const puts = KINDS.flatMap((of) => box.all(of).map((one) => ({ of, one: JSON.parse(JSON.stringify(one)) as { id: string } })))
  await keep.write(puts.map(({ of, one }, n) => ({ n: n + 1, id: `c${n}`, of, item: one.id, by: 'ann', at: n + 1, ...slim(null, one as never), whole: one })) as unknown as Written[])
  await big.ready()
  const isBig = (of: Kind) => ['order', 'bill', 'payment', 'row'].includes(of)
  const world = { one: (of: Kind, id: string) => (isBig(of) ? big.one(of as 'order', id) : box.one(of, id)), all: (of: Kind) => (isBig(of) ? big.allOf(of as 'order') : box.all(of)), hasStaged: () => false } as unknown as Box
  const summaries = createBigOverview(big)
  await summaries.build(world, () => true)
  const said = summaries.read({ box: world, here: world, me: ANN, as: undefined, shut: false, at: puts.length, now: NOW, smallHeld: Object.fromEntries(KINDS.filter((of) => !isBig(of)).map((of) => [of, box.all(of)])) as Held, orderCount: box.all('order').length } as Parameters<typeof summaries.read>[0])
  if (!said || said === 'soon') throw new Error('big overview unavailable')
  return said.owed
}

async function draw(box: Box, node: ReturnType<typeof h>) {
  setLocale('vi')
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  undo.push(async () => { await act(async () => root.unmount()); host.remove() })
  await act(async () => {
    root.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [{ id: 'debts' }, { id: 'money' }, { id: 'buying' }] as Module[] }, node))))
  })
  return host
}

describe('live customer debt vs unreconciled COD & supplier holdKind', () => {
  it('excludes unreconciled COD from every debt surface while showing it in onTheWay', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    undo.push(() => vi.useRealTimers())
    const box = makeShop()

    expect(onTheWay(box, TODAY).map((w) => [w.transit.holder, w.left, w.days])).toEqual([['JT', 3_000_000, 47]])
    expect(debtors(box, TODAY).map((d) => [d.name, d.owes])).toEqual([['Minh', 500_000]])
    expect(owedBy(box, 'lan', 'VND')).toBe(0)
    expect(owedBy(box, 'minh', 'VND')).toBe(500_000)
    expect(standsOf(box, TODAY).get('lan')?.get('VND')?.now ?? 0).toBe(0)
    expect(standsOf(box, TODAY).get('minh')?.get('VND')?.now).toBe(500_000)
    expect(owingOf(box, 'lan', TODAY)).toEqual([])
    expect(shopMoneyOf(box, NOW).find((m) => m.id === 'owed')?.cents).toBe(500_000)
    expect(scanMoney(box, TODAY).overdueDebtors).toBe(1)

    setLocale('vi')
    const asked = owes.answer({ box, lang: 'vi', today: TODAY, plain: 'ai dang no tien minh', now: NOW } as Parameters<typeof owes.answer>[0])
    expect(asked.say).toMatch(/500[.,]000/)
    expect(asked.say).not.toMatch(/3[.,]500[.,]000/)

    const big = await bigOwed(box)
    expect(big.cents).toBe(500_000)
    expect(big.bills).toBe(1)

    const tot = JSON.parse(totalsSummary(box, { about: 'debts' }, NOW))
    expect(tot.debts.customers).toEqual([{ currency: 'VND', owed: 500_000, late: 500_000, debtorCount: 1 }])
    expect(tot.debts.codInTransit).toEqual([{ currency: 'VND', amount: 3_000_000, invoiceCount: 1, customerCount: 1, overdue30Count: 1, byCarrier: [{ carrier: 'JT', invoiceCount: 1, amount: 3_000_000, overdue30Count: 1 }] }])

    const cust = await draw(box, h(Customers, { path: [] }))
    const owedCard = [...cust.querySelectorAll('.ws-cust-stat')].find((el) => el.textContent?.includes('Đang nợ'))?.textContent ?? ''
    expect(owedCard).toContain('500.000')
    expect(owedCard).not.toContain('3.500.000')

    const wayHost = await draw(box, h(OnTheWay, { ways: onTheWay(box, TODAY), open: null, onOpen: () => {} }))
    expect(wayHost.textContent).toContain('Tiền thu hộ chờ đối soát')
    expect(wayHost.textContent).toContain('JT')
    expect(wayHost.textContent).toContain('3.000.000')

    // Call list (`calls/who.ts`): unreconciled COD puts nobody on the call list
    expect(everyDue(box, NOW).filter((d) => d.why === 'late').map((d) => [d.name, d.amount])).toEqual([['Minh', 500_000]])
    expect(todayFor(box, 'ann', true, NOW).next.filter((d) => d.why === 'late').map((d) => d.name)).toEqual(['Minh'])

    // Today board warning (`today/board.ts` eyesOf)
    const oweEye = eyesOf(box, NOW).find((e) => e.id === 'owe')
    expect(oweEye).toMatchObject({ many: 1, cents: 500_000 })

    // Numbers (`numbers/facts.ts` ofBuyers)
    expect(answerTo(box, { of: 'buyers', figure: 'owed' }, NOW)?.all).toBe(500_000)

    // Orders Bills tab (`orders/bills.tsx`) and useOrdersList (`orders/use-orders-list.ts`)
    const ordersBillsHost = await draw(box, h(OrdersBills, { slip: false }))
    expect(ordersBillsHost.querySelector('.ws-top')?.textContent ?? '').toContain('500.000')
    expect(ordersBillsHost.querySelector('.ws-top')?.textContent ?? '').not.toContain('3.500.000')
    let ordersOwed = -1, ordersOwedText = '', ordersUnpaidNow = ''
    const Probe = () => { const got = useOrdersList(); ordersOwed = got.owed; ordersOwedText = got.owedText; ordersUnpaidNow = got.unpaid.find((u) => u.is === 'now')?.sum ?? ''; return null }
    await draw(box, h(Probe))
    expect(ordersOwed).toBe(500_000)
    expect(ordersOwedText).toContain('500.000')
    expect(ordersOwedText).not.toContain('3.500.000')
    expect(ordersUnpaidNow).toContain('500.000')

    // Printed statement (`print/papers.ts` statementOf): Lan COD is not overdue, Minh bank transfer is overdue
    const codStmt = paperOf(box, { of: 'bill', id: 'b-cod', kind: 'statement', now: NOW })
    const codBig = codStmt?.blocks.find((b) => b.is === 'big')
    expect(codBig?.is === 'big' ? codBig.by ?? '' : '').not.toContain('quá hạn')
    const realStmt = paperOf(box, { of: 'bill', id: 'b-real', kind: 'statement', now: NOW })
    const realBig = realStmt?.blocks.find((b) => b.is === 'big')
    expect(realBig?.is === 'big' ? realBig.by ?? '' : '').toContain('500.000')

    // Customer portal (`outside/pages.ts` mine): Lan COD says "Tiền đang về", Minh says "Quá hạn từ"
    const ctx = { box, now: NOW, zone: 'UTC', key: 'k', href: (p: string) => `/${p}`, pic: () => undefined, file: () => undefined, known: () => true, slow: () => false }
    const lanPortal = mine(ctx, { id: 't-lan', row: 'lan', channel: 'mail', state: 'open', at: NOW, who: { name: 'Lan' } } as never, 'k')
    expect(lanPortal).toContain('Tiền đang về')
    expect(lanPortal).not.toContain('Quá hạn từ')
    const minhPortal = mine(ctx, { id: 't-minh', row: 'minh', channel: 'mail', state: 'open', at: NOW, who: { name: 'Minh' } } as never, 'k')
    expect(minhPortal).toContain('Quá hạn từ')
  })

  it('reconciles COD cleanly on arrival, failure (willNot), and direct bill reconciliation', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    undo.push(() => vi.useRealTimers())

    // Arrival settles invoice and sets reconciled: true
    const a = makeShop()
    const wayA = onTheWay(a, TODAY)[0]!
    expect(comesIn(a, wayA, 'transfer')).toBeUndefined()
    expect(a.one('bill', 'b-cod')?.reconciled).toBe(true)
    expect(onTheWay(a, TODAY)).toEqual([])
    expect(debtors(a, TODAY).map((d) => [d.name, d.owes])).toEqual([['Minh', 500_000]])

    // willNot marks reconciled: true and moves back into customer debt
    const b = makeShop()
    willNot(b, 't-cod', 'Hãng hoàn tiền cho khách')
    expect(b.one('bill', 'b-cod')?.reconciled).toBe(true)
    expect(onTheWay(b, TODAY)).toEqual([])
    expect(debtors(b, TODAY).map((d) => [d.name, d.owes])).toEqual([['Lan', 3_000_000], ['Minh', 500_000]])
    expect(owedBy(b, 'lan', 'VND')).toBe(3_000_000)
    expect(everyDue(b, NOW).filter((d) => d.why === 'late').map((d) => [d.name, d.amount])).toEqual([['Lan', 3_000_000], ['Minh', 500_000]])

    // Direct patch reconciled: true behaves like the old app
    const c = makeShop()
    c.patch('bill', 'b-cod', { reconciled: true })
    expect(onTheWay(c, TODAY)).toEqual([])
    expect(debtors(c, TODAY).map((d) => [d.name, d.owes])).toEqual([['Lan', 3_000_000], ['Minh', 500_000]])
    expect(everyDue(c, NOW).filter((d) => d.why === 'late').map((d) => [d.name, d.amount])).toEqual([['Lan', 3_000_000], ['Minh', 500_000]])
  })

  it('excludes holdKind customerCredit rows from supplier payables, buying open total, money toPay, and totals', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    undo.push(() => vi.useRealTimers())
    const box = makeShop()

    const pay = payables(box, TODAY)
    expect(pay.map((p) => [p.id, p.owes])).toEqual([['buy-real', 74_962_000]])

    const tot = JSON.parse(totalsSummary(box, { about: 'debts' }, NOW))
    expect(tot.debts.suppliers).toEqual([{ currency: 'VND', owed: 74_962_000, billCount: 1 }])

    const lines = box.all('buy').map((buy) => ({ buy, owed: owedOn(buy, [], TODAY, []) }))
    const buyHost = await draw(box, h(BuyList, { lines, uneven: new Map(), today: TODAY, may: { money: true, owed: true, pay: true, edit: true, seeCost: true } as never, open: null, onOpen: () => {} }))
    expect(buyHost.textContent).toContain('74.962.000')
    expect(buyHost.textContent).not.toContain('375.862.000')
    expect(buyHost.textContent).toContain('Phải trả 1')

    const moneyHost = await draw(box, h(Bills, {}))
    expect(moneyHost.textContent).toContain('74.962.000')
    expect(moneyHost.textContent).not.toContain('375.862.000')
  })
})
