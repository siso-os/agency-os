// @vitest-environment node
// Unified money in/out (#935 & #936): category mapping, single-entry customer receipts and supplier payments without double-counting, reversals across ledgers, and wage-bill privacy for owner/wage-role only.
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Buy, Closing, Payment, Person, Role, Row, Table } from '../workspace/src/base/model.ts'
import { HEAPS } from '../workspace/src/bank/heaps.ts'
import { askFor } from '../workspace/src/buying/acts.ts'
import { asksBy, owedOn } from '../workspace/src/buying/owed.ts'
import { takeBack, writeDown } from '../workspace/src/cash/acts.ts'
import { bookOf } from '../workspace/src/cash/book.ts'
import { took } from '../workspace/src/debts/acts.ts'
import { debtors } from '../workspace/src/debts/owed.ts'
import { agreeBill, agreed, inDays } from '../workspace/src/money/index.ts'
import { notPaid } from '../workspace/src/money/undo.ts'
import { isWageBill, isWageHeap, maySeeWages } from '../workspace/src/money/wages.ts'
import { costsOf } from '../workspace/src/profit/costs.ts'
import { earnedOf } from '../workspace/src/profit/earned.ts'
import { wrongBook } from '../workspace/src/profit/gate.ts'
import { OTHER } from '../workspace/src/proof/reasons.ts'
import { piecesOf, statementOf } from '../workspace/src/profit/statement.ts'
import { periodAt, periodOf } from '../workspace/src/profit/period.ts'
import { asSeen, mayWrite, sees } from '../workspace/src/server/sight.ts'

const FULL = { sees: 'all', add: true, change: true, drop: true } as const
const OWNLY = { sees: 'own', add: true, change: false, drop: false } as const
const READ = { sees: 'all', add: false, change: false, drop: false } as const
const WORK = { sees: 'all', add: true, change: true, drop: false } as const
const DAY = inDays(0)

const PRODUCTS: Table = {
  id: 'products', name: 'Sản phẩm', one: 'Sản phẩm', order: 1, by: 'owner', at: 1, views: [], icon: 'Package',
  fields: [
    { id: 'name', name: 'Tên', type: 'text' },
    { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' },
    { id: 'cost', name: 'Giá vốn', type: 'money', currency: 'VND' },
  ],
  sell: { price: 'price' },
} as unknown as Table

const SELLERS: Table = {
  id: 'suppliers', name: 'Nhà cung cấp', one: 'Nhà cung cấp', order: 2, by: 'owner', at: 1, views: [], icon: 'Truck',
  fields: [{ id: 'name', name: 'Tên', type: 'text' }],
} as unknown as Table

const CUSTOMERS: Table = {
  id: 'customers', name: 'Khách hàng', one: 'Khách hàng', order: 3, by: 'owner', at: 1, views: [], icon: 'Users',
  fields: [{ id: 'name', name: 'Tên', type: 'text' }],
} as unknown as Table

const roleDeputyNoWage: Role = {
  id: 'r-deputy-nowage', name: 'Phó giám đốc', icon: 'Shield', order: 0, by: 'owner', at: 1,
  opens: ['orders', 'buying', 'money', 'debts', 'cash', 'profit'],
  parts: { orders: FULL, bills: FULL, wages: { sees: 'own', add: false, change: false, drop: false }, docs: READ, files: WORK, customers: WORK, owed: FULL, checks: OWNLY, hours: OWNLY, days: WORK },
  tables: { products: FULL, customers: FULL, suppliers: FULL },
  rest: FULL,
}

const roleAccountantWage: Role = {
  id: 'r-cs-si', name: 'Kế toán', icon: 'Calculator', order: 1, by: 'owner', at: 1,
  opens: ['orders', 'buying', 'money', 'debts', 'cash', 'profit', 'pay'],
  parts: { orders: READ, bills: FULL, wages: FULL, hours: FULL, owed: FULL, docs: READ, files: WORK, customers: READ, checks: OWNLY, days: WORK },
  tables: { products: READ, customers: READ, suppliers: READ },
  rest: READ,
}

const roleSeller: Role = {
  id: 'r-seller', name: 'Bán hàng', icon: 'ShoppingBag', order: 2, by: 'owner', at: 1,
  opens: ['orders', 'goods', 'customers'],
  parts: { orders: WORK, bills: { sees: 'none', add: false, change: false, drop: false }, wages: { sees: 'none', add: false, change: false, drop: false }, docs: READ, files: READ, customers: WORK, owed: { sees: 'none', add: false, change: false, drop: false }, checks: OWNLY, hours: OWNLY, days: WORK },
  tables: { products: READ, customers: WORK, suppliers: { sees: 'none', add: false, change: false, drop: false } },
  rest: READ,
}

function makeBox() {
  const people: Person[] = [
    { id: 'owner', name: 'Linh Phạm', role: 'Chủ cửa hàng', team: 'Quản lý', email: 'owner@shop.example', access: 'owner', roles: [], presence: 'here' },
    { id: 'tuan', name: 'Tuấn Vũ', role: 'Phó giám đốc', team: 'Quản lý', email: 'tuan@shop.example', access: 'member', boss: 'owner', roles: ['r-deputy-nowage'], presence: 'here' },
    { id: 'ha', name: 'Hà Nguyễn', role: 'Kế toán', team: 'Tài chính', email: 'ha@shop.example', access: 'member', boss: 'tuan', roles: ['r-cs-si'], presence: 'here' },
    { id: 'my', name: 'My Trần', role: 'Bán hàng', team: 'Bán hàng', email: 'my@shop.example', access: 'member', boss: 'tuan', roles: ['r-seller'], presence: 'here' },
    { id: 'bot', name: 'Trợ lý', role: 'AI', team: 'AI', email: 'bot@shop.example', access: 'member', boss: 'owner', roles: [], agent: true, may: { money: 'asks' }, presence: 'here' },
  ]
  const rows: Row[] = [
    { id: 'sup-1', table: 'suppliers', order: 1, by: 'owner', at: 1, made: 1, values: { name: 'Ánh Dương' } },
    { id: 'cust-1', table: 'customers', order: 1, by: 'owner', at: 1, made: 1, values: { name: 'Minh Phát' } },
  ]
  const buy: Buy = {
    id: 'buy-1', number: 'P000001', from: 'sup-1', who: 'Ánh Dương', state: 'in', day: DAY, due: DAY, currency: 'VND',
    lines: [{ id: 'bl-1', stock: 'prod-1', words: 'Đèn thả', count: 10, price: 2_500_000 }],
    steps: [{ to: 'in', by: 'owner', at: 1 }], by: 'owner', at: 1,
  }
  const custBill: Bill = {
    id: 'bill-cust-1', way: 'in', number: 'HD-0012', who: 'Minh Phát', row: 'cust-1',
    lines: [{ id: 'cl-1', words: 'Đèn thả', count: 5, price: 3_600_000 }],
    tax: '0', currency: 'VND', sent: DAY, due: DAY, state: 'sent', by: 'owner', at: 1,
  }
  const wageBill: Bill = {
    id: 'bill-wage-1', way: 'out', number: '', who: '', heap: 'Chi lương thưởng bảo hiểm',
    lines: [{ id: 'wl-1', words: 'Lương thưởng bảo hiểm tháng 12', count: 1, price: 45_000_000 }],
    tax: '0', currency: 'VND', sent: DAY, due: DAY, state: 'paid', paid: DAY, by: 'ha', at: 2,
  }
  const rentBill: Bill = {
    id: 'bill-rent-1', way: 'out', number: '', who: '', heap: 'Chi cố định',
    lines: [{ id: 'rl-1', words: 'Thuê showroom tháng 12', count: 1, price: 12_000_000 }],
    tax: '0', currency: 'VND', sent: DAY, due: DAY, state: 'paid', paid: DAY, by: 'ha', at: 3,
  }
  const init = bare({ name: 'Cửa hàng Đèn', currency: 'VND', lang: 'vi' })
  const state = {
    ...init,
    me: 'owner',
    house: [{ ...init.house![0]!, me: 'owner', book: { on: inDays(-1), cash: 200_000_000, bank: 500_000_000 } }],
    table: [PRODUCTS, SELLERS, CUSTOMERS],
    person: people,
    role: [roleDeputyNoWage, roleAccountantWage, roleSeller],
    row: rows,
    buy: [buy],
    bill: [custBill, wageBill, rentBill],
    cost: [{ id: 'cost-bonus', name: 'Thưởng Tết', steps: [{ from: '2026-01-01', under: 'wages' }], by: 'owner', at: 1 }],
  }
  return new Box(memorySource(), state)
}

describe('unified money in/out and wage privacy (#935 & #936)', () => {
  it('classifies #935 income and expense categories cleanly without treating supplier payments as expense or interest as aside', () => {
    const box = makeBox()
    const costs = costsOf(box, 'vi')
    expect(HEAPS.vi.in.slice(0, 4)).toEqual(['Thu tiền hàng', 'Thu từ hoạt động tài chính', 'Thu từ dịch vụ tư vấn', 'Thu khác'])
    expect(HEAPS.vi.out.slice(0, 6)).toEqual(['Chi thanh toán nhà cung cấp', 'Chi cố định', 'Chi dịch vụ thuê ngoài', 'Chi khác', 'Chi lãi vay', 'Chi lương thưởng bảo hiểm'])
    expect(costs.of('Chi lương thưởng bảo hiểm', DAY)).toMatchObject({ id: 'wages', top: 'people' })
    expect(costs.of('Chi thanh toán nhà cung cấp', DAY)).toMatchObject({ id: 'stock', top: 'aside', aside: true })
    expect(costs.of('Chi cố định', DAY)).toMatchObject({ id: 'fixed', top: 'place' })
    expect(costs.of('Chi dịch vụ thuê ngoài', DAY)).toMatchObject({ id: 'outside', top: 'running' })
    expect(costs.of('Chi lãi vay', DAY)).toMatchObject({ id: 'interest', top: 'finance' })
    expect(costs.of('Chi lãi vay', DAY).aside).toBeUndefined()
    expect(costs.of('Chi khác', DAY)).toMatchObject({ id: 'other', top: 'running' })
  })

  it('keeps wage bills and wage reversals visible/writable only to owner and full-wages role, never deputy or AI agent', () => {
    const box = makeBox()
    const wageBill = box.one('bill', 'bill-wage-1')!
    const rentBill = box.one('bill', 'bill-rent-1')!
    expect(isWageHeap(box, 'Chi lương thưởng bảo hiểm')).toBe(true)
    expect(isWageHeap(box, 'Thưởng Tết')).toBe(true)
    expect(isWageHeap(box, 'Chi cố định')).toBe(false)
    expect(isWageBill(box, wageBill)).toBe(true)

    // Owner and accountant (wages: FULL) see wage bill and can write/reverse
    for (const who of ['owner', 'ha']) {
      expect(maySeeWages(box, box.one('person', who))).toBe(true)
      expect(sees(box, who, 'bill', wageBill)).toBe(true)
      expect(sees(box, who, 'bill', rentBill)).toBe(true)
    }
    // Deputy (bills: FULL, wages: own), seller, and AI agent cannot see wage bill even though deputy is above `ha`
    for (const who of ['tuan', 'my', 'bot']) {
      expect(maySeeWages(box, box.one('person', who))).toBe(false)
      expect(sees(box, who, 'bill', wageBill)).toBe(false)
      expect(mayWrite(box, who, { of: 'bill', was: null, now: { ...wageBill, id: 'bill-wage-new', by: who } })).not.toBe(true)
      expect(mayWrite(box, who, { of: 'bill', was: wageBill, now: { ...wageBill, heap: 'Chi khác' } })).not.toBe(true)
    }
    // Reversal pointing to a wage bill is also wage-gated even if the reversal carries another label
    const reversal: Bill = { ...wageBill, id: 'bill-wage-rev', way: 'in', heap: 'Thu khác', turns: wageBill.id, by: 'tuan' }
    expect(isWageBill(box, reversal)).toBe(true)
    expect(sees(box, 'tuan', 'bill', reversal)).toBe(false)
    expect(mayWrite(box, 'tuan', { of: 'bill', was: null, now: reversal })).not.toBe(true)
    // Deputy still sees non-wage rent bill and their cash-book view excludes wage row & sum
    expect(sees(box, 'tuan', 'bill', rentBill)).toBe(true)
    const deputyBills = box.all('bill').filter((b) => sees(box, 'tuan', 'bill', b)).map((b) => asSeen(box, 'tuan', 'bill', b))
    const deputyView = new Box(memorySource(), { ...bare({ name: 'Cửa hàng Đèn', currency: 'VND', lang: 'vi' }), house: [{ ...box.all('house')[0]!, me: 'tuan' }], table: box.all('table'), bill: deputyBills, buy: box.all('buy') })
    const deputyBook = bookOf(deputyView)
    expect(deputyBook.rows.some((r) => r.id === 'bill-wage-1')).toBe(false)
    expect(deputyBook.now!.bank).toBe(500_000_000 - 12_000_000)
  })

  it('routes linked customer receipt and supplier payment once across debt, payable, cash book, profit, and reversals', () => {
    const box = makeBox()
    const beforeDebt = debtors(box, DAY).find((d) => d.row?.id === 'cust-1')!
    expect(beforeDebt.owes).toBe(18_000_000)

    // Customer receipt linked via `debts/acts.ts` `took`
    expect(took(box, beforeDebt.pieces, 8_000_000, 'transfer', { on: DAY, why: 'Khách chuyển khoản đợt 1' })).toBeUndefined()
    expect(debtors(box, DAY).find((d) => d.row?.id === 'cust-1')!.owes).toBe(10_000_000)
    const afterReceiptBook = bookOf(box)
    expect(afterReceiptBook.rows.filter((r) => r.of === 'payment' && r.cents === 8_000_000)).toHaveLength(1)

    // Supplier payment linked via `buying/acts.ts` `askFor` -> agree -> mark paid
    const [supBill] = askFor(box, [{ id: 'buy-1', amount: 10_000_000 }], DAY)
    expect(supBill).toBeDefined()
    if (!agreed(box, supBill!)) agreeBill(box, supBill!, '')
    box.patch('bill', supBill!.id, { state: 'paid', paid: DAY })
    const buyAfter = owedOn(box.one('buy', 'buy-1')!, asksBy(box.all('bill')).get('buy-1'), DAY)
    expect(buyAfter.paid).toBe(10_000_000)
    expect(buyAfter.owes).toBe(15_000_000)

    // Profit counts neither the customer receipt as extra `more` income nor the supplier payment as expense (`aside`)
    const month = periodAt('month', DAY)
    const pieces = piecesOf(box, earnedOf(box), bookOf(box), costsOf(box, 'vi'), DAY)
    expect(pieces.pieces.filter((p) => p.of === 'payment' && p.part === 'more')).toHaveLength(0)
    expect(pieces.asides.filter((a) => a.of === 'bill' && a.id === supBill!.id && a.as === 'bought')).toHaveLength(1)
    const stmt = statementOf(pieces.pieces, month, month, month)
    // Only wages (45M) + fixed cost (12M) = 57M spent; supplier payment (10M) is NOT an expense
    expect(stmt.now.spent).toBe(-57_000_000)

    // Reversal of supplier payment restores cash book net 0 and moves amount out of `paid`
    expect(notPaid(box, supBill!.id, { reason: OTHER, why: 'Chuyển nhầm số tiền' })).toBeUndefined()
    const buyUndone = owedOn(box.one('buy', 'buy-1')!, asksBy(box.all('bill')).get('buy-1'), DAY)
    expect(buyUndone.paid).toBe(0)
    expect(buyUndone.owes).toBe(25_000_000)

    // Reversal of hand-entered rent nets 0 in profit and cash book
    const rent = writeDown(box, { dir: 'out', cents: 3_000_000, where: 'cash', day: DAY, heap: 'Chi lãi vay', words: 'Lãi vay tháng 12' })
    expect(typeof rent).toBe('object')
    expect(takeBack(box, (rent as Bill).id, { reason: OTHER, why: 'Ghi nhầm' })).not.toBeTypeOf('string')
    const afterUndo = piecesOf(box, earnedOf(box), bookOf(box), costsOf(box, 'vi'), DAY)
    expect(statementOf(afterUndo.pieces, month, month, month).now.spent).toBe(-57_000_000)
  })

  it('keeps customer debt, supplier debt, cash, bank, and profit balanced across every #935 entry kind and after undo', () => {
    const box = makeBox()
    const month = periodAt('month', DAY)
    const snap = () => {
      const book = bookOf(box).now!
      const custDebt = debtors(box, DAY).find((d) => d.row?.id === 'cust-1')?.owes ?? 0
      const supDebt = owedOn(box.one('buy', 'buy-1')!, asksBy(box.all('bill')).get('buy-1'), DAY).owes
      const st = statementOf(piecesOf(box, earnedOf(box), bookOf(box), costsOf(box, 'vi'), DAY).pieces, month, month, month)
      return { cash: book.cash, bank: book.bank, custDebt, supDebt, more: st.lines.more.cents, spent: st.now.spent, profit: st.now.profit }
    }
    const base = snap()
    expect(base).toEqual({ cash: 200_000_000, bank: 500_000_000 - 45_000_000 - 12_000_000, custDebt: 18_000_000, supDebt: 25_000_000, more: 0, spent: -57_000_000, profit: -39_000_000 })

    // 1. Hand-entered income kinds (finance, consulting, other): affect cash/bank and profit.more, never customer/supplier debt
    for (const [idx, heap] of ['Thu từ hoạt động tài chính', 'Thu từ dịch vụ tư vấn', 'Thu khác'].entries()) {
      const where = idx % 2 === 0 ? 'cash' : 'bank'
      const amt = (idx + 1) * 1_000_000
      const created = writeDown(box, { dir: 'in', cents: amt, where, day: DAY, heap, words: `Thử ${heap}` })
      expect(typeof created).toBe('object')
      const mid = snap()
      expect(mid.custDebt).toBe(base.custDebt)
      expect(mid.supDebt).toBe(base.supDebt)
      expect(mid[where]).toBe(base[where] + amt)
      expect(mid.more).toBe(base.more + amt)
      expect(mid.profit).toBe(base.profit + amt)
      expect(takeBack(box, (created as Bill).id, { reason: OTHER, why: 'Hoàn tác thử' })).not.toBeTypeOf('string')
      expect(snap()).toEqual(base)
    }

    // 2. Hand-entered expense kinds (fixed, outside services, other, interest, wages): affect cash/bank and profit.spent, never debts
    for (const [idx, heap] of ['Chi cố định', 'Chi dịch vụ thuê ngoài', 'Chi khác', 'Chi lãi vay', 'Chi lương thưởng bảo hiểm'].entries()) {
      const where = idx % 2 === 0 ? 'bank' : 'cash'
      const amt = (idx + 1) * 500_000
      const created = writeDown(box, { dir: 'out', cents: amt, where, day: DAY, heap, words: `Thử ${heap}` })
      expect(typeof created).toBe('object')
      const mid = snap()
      expect(mid.custDebt).toBe(base.custDebt)
      expect(mid.supDebt).toBe(base.supDebt)
      expect(mid[where]).toBe(base[where] - amt)
      expect(mid.spent).toBe(base.spent - amt)
      expect(mid.profit).toBe(base.profit - amt)
      expect(takeBack(box, (created as Bill).id, { reason: OTHER, why: 'Hoàn tác thử' })).not.toBeTypeOf('string')
      expect(snap()).toEqual(base)
    }

    // 3. Linked customer receipt (Thu tiền hàng) + reversal Payment (dir: 'back', turns)
    const piece = debtors(box, DAY).find((d) => d.row?.id === 'cust-1')!.pieces
    expect(took(box, piece, 6_000_000, 'cash', { on: DAY, why: 'Khách trả đợt 1' })).toBeUndefined()
    const pay = box.all('payment').find((p) => p.amount === 6_000_000 && p.dir === 'in')!
    expect(snap()).toEqual({ ...base, cash: base.cash + 6_000_000, custDebt: base.custDebt - 6_000_000 })
    const backPay: Payment = { id: 'pay-rev-1', dir: 'back', way: 'cash', for: pay.for, amount: pay.amount, currency: pay.currency, ...(pay.bill ? { bill: pay.bill } : {}), ...(pay.order ? { order: pay.order } : {}), turns: pay.id, on: DAY, why: 'Nhập nhầm phiếu thu', by: 'owner', at: Date.now() }
    box.put('payment', backPay)
    expect(snap()).toEqual(base)

    // 4. Linked supplier payment (Chi thanh toán nhà cung cấp) + notPaid undo
    const [supBill] = askFor(box, [{ id: 'buy-1', amount: 4_000_000 }], DAY)
    expect(supBill).toBeDefined()
    if (!agreed(box, supBill!)) agreeBill(box, supBill!, '')
    box.patch('bill', supBill!.id, { state: 'paid', paid: DAY, cash: true })
    expect(snap()).toEqual({ ...base, cash: base.cash - 4_000_000, supDebt: base.supDebt - 4_000_000 })
    expect(notPaid(box, supBill!.id, { reason: OTHER, why: 'Huỷ chi nhầm' })).toBeUndefined()
    expect(snap()).toEqual(base)
  })

  it('keeps a closed month closed across late entries, direct mutations, and reversals', () => {
    const box = makeBox()
    const closedMonth = '2026-12'
    const closedDay = '2026-12-15'
    const openFirst = '2027-01-01'
    const decSpan = periodOf(closedMonth)!
    box.patch('house', 'house', { book: { on: '2026-12-01', cash: 200_000_000, bank: 500_000_000 } })
    const decBill: Bill = {
      id: 'bill-dec-1', way: 'out', number: '', who: '', heap: 'Chi cố định',
      lines: [{ id: 'dl-1', words: 'Thuê tháng 12', count: 1, price: 5_000_000 }],
      tax: '0', currency: 'VND', sent: closedDay, due: closedDay, state: 'paid', paid: closedDay, cash: true, by: 'owner', at: 10,
    }
    box.put('bill', decBill)
    const closing: Closing = { id: closedMonth, state: 'closed', print: 'p1', sums: {}, by: 'ha', at: 20, steps: [{ to: 'asked', by: 'ha', at: 15, print: 'p1' }, { to: 'closed', by: 'owner', at: 20, print: 'p1' }] }
    box.put('closing', closing)

    const decSnap = () => {
      const st = statementOf(piecesOf(box, earnedOf(box), bookOf(box), costsOf(box, 'vi'), openFirst).pieces, decSpan, decSpan, decSpan)
      return { spent: st.now.spent, more: st.lines.more.cents, profit: st.now.profit, custDebt: debtors(box, openFirst).find((d) => d.row?.id === 'cust-1')?.owes ?? 0, supDebt: owedOn(box.one('buy', 'buy-1')!, asksBy(box.all('bill')).get('buy-1'), openFirst).owes }
    }
    const before = decSnap()

    // 1. writeDown dated in the closed month automatically moves to the first open day (never changes December)
    const late = writeDown(box, { dir: 'out', cents: 2_000_000, where: 'cash', day: closedDay, heap: 'Chi khác', words: 'Chứng từ trễ' })
    expect(typeof late).toBe('object')
    expect((late as Bill).paid).toBe(openFirst)
    expect((late as Bill).note).toContain('12/2026')
    expect(decSnap()).toEqual(before)

    // 2. Server gate (`wrongBook`) rejects every direct write or reversal touching the closed month
    const forgedBill: Bill = { ...decBill, id: 'bill-dec-forged', paid: closedDay, sent: closedDay, due: closedDay }
    const forgedPay: Payment = { id: 'pay-dec-forged', dir: 'in', way: 'cash', for: 'part', amount: 1_000_000, currency: 'VND', bill: 'bill-cust-1', on: closedDay, by: 'owner', at: 30 }
    const reversedDec: Bill = { ...decBill, state: 'sent', paid: undefined, undone: [{ id: 'undone-dec', by: 'owner', at: 30, paid: closedDay, why: 'Sửa tháng cũ' }] }
    expect(wrongBook(box, [{ id: 'c1', of: 'bill', item: forgedBill.id, was: null, now: forgedBill, by: 'owner', at: 30 }], openFirst)).toBe('closed')
    expect(wrongBook(box, [{ id: 'c2', of: 'payment', item: forgedPay.id, was: null, now: forgedPay, by: 'owner', at: 30 }], openFirst)).toBe('closed')
    expect(wrongBook(box, [{ id: 'c3', of: 'bill', item: decBill.id, was: decBill, now: reversedDec, by: 'owner', at: 30 }], openFirst)).toBe('closed')
    expect(decSnap()).toEqual(before)
  })
})
