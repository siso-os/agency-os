// origin: siso build. Printable per-customer debt statement built on the shared paper layout (`print/`).
// Includes opening balance rows, invoices, handed-over orders, payments, returns, in-transit transfers and aging buckets. Pure.
import type { Box } from '../base/box.ts'
import type { World } from '../base/line.ts'
import { rowName } from '../base/links.ts'
import type { Bill, Payment } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { billSum } from '../money/sums.ts'
import { returned, sumOf } from '../order-rules/order.ts'
import { customerKeyOf, orderThread, standingIn, tillOf, type Pot } from '../order-rules/pay.ts'
import { wayWords } from '../order-rules/words.ts'
import { fileFor, type Load } from '../print/make.ts'
import { cashOn, headOf, inkOf, paperDay } from '../print/papers.ts'
import { fileOf, type Block, type Cell, type Sheet } from '../print/sheet.ts'
import { AGES, byAge, debtors, standingOpeningPays } from './owed.ts'
import { dayOfPay, onTheWay } from './way.ts'

type Here = Pick<World, 'all' | 'one'>

const SAY = {
  en: {
    statement: 'Debt statement', for: 'Customer', date: 'Statement date', day: 'Date', payTo: 'Payment details',
    what: 'Description', amount: 'Charged', paid: 'Paid', left: 'Balance',
    invoice: 'Invoice', order: 'Order', opening: 'Opening balance',
    payLine: 'Paid, {way}', backLine: 'Refund, {way}', returnLine: 'Returned, order {n}',
    by: 'due {day}', totalCharged: 'Total charged', totalPaid: 'Total paid', transit: 'On its way', still: 'Still owed',
    nothing: 'nothing left to pay', late: '{sum} overdue', owed: 'owed', spare: 'credit balance to return',
    comingNote: '{sum} on its way to the bank',
    ageHead: 'Aging', soon: 'Not due', d30: '1–30 days', d60: '31–60 days', d90: '61–90 days', older: 'Over 90 days',
    ref: 'Reference: {words}',
  },
  vi: {
    statement: 'Sao kê công nợ', for: 'Khách hàng', date: 'Ngày lập', day: 'Ngày', payTo: 'Thông tin chuyển khoản',
    what: 'Nội dung', amount: 'Phát sinh nợ', paid: 'Đã thanh toán', left: 'Số dư',
    invoice: 'Hoá đơn', order: 'Đơn hàng', opening: 'Số dư đầu kỳ',
    payLine: 'Thanh toán, {way}', backLine: 'Hoàn tiền, {way}', returnLine: 'Trả hàng, đơn {n}',
    by: 'hạn {day}', totalCharged: 'Tổng phát sinh', totalPaid: 'Tổng đã trả', transit: 'Đang chuyển về', still: 'Còn phải trả',
    nothing: 'đã thanh toán đủ', late: 'quá hạn {sum}', owed: 'còn nợ', spare: 'dư có, cần hoàn lại',
    comingNote: '{sum} đang chờ về tài khoản',
    ageHead: 'Tuổi nợ', soon: 'Chưa đến hạn', d30: '1–30 ngày', d60: '31–60 ngày', d90: '61–90 ngày', older: 'Trên 90 ngày',
    ref: 'Nội dung: {words}',
  },
} as const

const put = (text: string, parts: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, key: string) => parts[key] ?? '')

interface LedgerRow { day: string; at: number; words: string; plus: number; less: number; due?: string }

/** The debtor id is the same customer key as in the books, optionally followed by |currency. */
export function statementSheet(world: Here, target: string, opts: { currency?: string; now?: number } = {}): Sheet | undefined {
  const house = world.one('house', 'house')
  if (!house) return undefined
  const pipe = target.lastIndexOf('|'), key = pipe > 0 ? target.slice(0, pipe) : target
  const currency = opts.currency ?? (pipe > 0 ? target.slice(pipe + 1) : house.currency)
  const now = opts.now ?? Date.now(), today = dayKey(now), lang = house.lang, t = SAY[lang], ways = wayWords(lang)

  const row = world.one('row', key)
  const billKey = (bill: Bill) => {
    const order = world.one('order', bill.order)
    return customerKeyOf(order ?? bill, orderThread(order)).key
  }
  const bills = world.all('bill').filter((one) => one.way === 'in' && one.currency === currency && (one.state === 'sent' || one.state === 'paid') && billKey(one) === key)
  const orders = world.all('order').filter((one) => one.currency === currency && (one.state === 'over' || one.state === 'cancelled') && customerKeyOf(one, orderThread(one)).key === key)
  const openings = world.all('openingDebt').filter((one) => !one.off && one.currency === currency && customerKeyOf(one, undefined).key === key)
  if (!row && !bills.length && !orders.length && !openings.length) return undefined

  const till = tillOf(world), pots = new Map<string, Pot>()
  for (const bill of bills) { const pot = till.bill(bill); pots.set(pot.order?.id ?? bill.id, pot) }
  for (const order of orders) { const pot = till.order(order); if (!pots.has(order.id)) pots.set(order.id, pot) }

  const entries: LedgerRow[] = []
  for (const one of openings) {
    entries.push({ day: one.on, at: Date.parse(one.on) || one.at, words: `${t.opening} ${one.number}${one.words ? ` · ${one.words}` : ''}`, plus: one.cents, less: 0, due: one.due })
    for (const pay of standingOpeningPays(one.paid)) {
      entries.push({ day: pay.on ?? dayKey(pay.at), at: pay.at, words: put(t.payLine, { way: ways[pay.way].toLowerCase() }), plus: 0, less: pay.amount })
    }
  }
  const billedOrders = new Set<string>()
  for (const bill of bills) {
    if (bill.order) billedOrders.add(bill.order)
    entries.push({ day: bill.sent, at: Date.parse(bill.sent) || bill.at, words: `${t.invoice} ${bill.number}`, plus: billSum(bill).all, less: 0, due: bill.due })
  }
  for (const order of orders) {
    if (order.state !== 'over' || billedOrders.has(order.id)) continue
    const handedAt = order.steps.findLast((step) => step.to === 'over')?.at ?? order.at
    entries.push({ day: dayKey(handedAt), at: handedAt, words: `${t.order} ${order.number}`, plus: sumOf(order).all, less: 0 })
  }
  const addPay = (pay: Payment) => {
    entries.push({ day: dayOfPay(pay), at: pay.at, words: put(pay.dir === 'back' ? t.backLine : t.payLine, { way: ways[pay.way].toLowerCase() }), plus: pay.dir === 'back' ? pay.amount : 0, less: pay.dir === 'in' ? pay.amount : 0 })
  }
  for (const pot of pots.values()) {
    for (const pay of standingIn(pot.entries)) addPay(pay)
    if (pot.unsaid > 0) {
      const paidDay = pot.bills.findLast((b) => b.paid)?.paid ?? today
      entries.push({ day: paidDay, at: (Date.parse(paidDay) || now) + 1, words: t.paid, plus: 0, less: pot.unsaid })
    }
    if (pot.order?.back?.length) {
      const ret = returned(pot.order).all
      if (ret > 0) {
        const at = pot.order.back.at(-1)!.at
        entries.push({ day: dayKey(at), at, words: put(t.returnLine, { n: pot.order.number }), plus: 0, less: ret })
      }
    }
  }
  entries.sort((a, z) => (a.day === z.day ? z.plus - a.plus || a.at - z.at : a.day < z.day ? -1 : 1))

  const waysList = onTheWay(world, today, till)
  const debtor = debtors(world, today, waysList).find((one) => one.currency === currency && one.to === key)
  const totalCharged = entries.reduce((n, one) => n + one.plus, 0)
  const totalPaid = entries.reduce((n, one) => n + one.less, 0)
  const coming = debtor?.coming ?? 0
  const netBalance = totalCharged - totalPaid
  const owes = debtor?.owes ?? Math.max(0, netBalance - coming)
  const over = debtor?.over ?? 0

  const nums = [totalCharged, totalPaid, Math.abs(netBalance), owes, over, coming, ...entries.flatMap((one) => [one.plus, one.less])]
  const show = cashOn(house, currency, nums)

  const table = row ? world.one('table', row.table) : undefined
  const fieldOf = (type: string) => { const f = table?.fields.find((each) => each.type === type && row?.values[each.id]); return f ? String(row!.values[f.id]) : undefined }
  const firstBill = bills[0], firstOrder = orders[0], firstOpening = openings[0]
  const customerName = row ? rowName(world as unknown as Box, row.id) || firstBill?.who || firstOrder?.who || firstOpening?.who || '' : firstBill?.who || firstOrder?.who || firstOpening?.who || ''
  const phone = fieldOf('phone'), email = fieldOf('email') ?? firstBill?.email, address = firstBill?.address
  const whoLines = [customerName, phone, email, ...(address ? address.split('\n').map((s) => s.trim()).filter(Boolean) : [])].filter((s): s is string => !!s)

  const account = world.all('account').find((one) => one.currency === currency && one.number)
  const openRefs = (debtor?.pieces ?? []).map((p) => p.number).filter(Boolean).join(', ')
  const payLines = account ? [`${account.name} ${account.number}`, ...(openRefs ? [put(t.ref, { words: openRefs })] : [])] : []

  let run = 0
  const rows: Cell[][] = entries.map((one) => {
    run += one.plus - one.less
    return [
      { text: paperDay(one.day, lang, true) },
      { text: one.words, ...(one.due ? { small: put(t.by, { day: paperDay(one.due, lang) }) } : {}) },
      { text: one.plus ? show(one.plus) : '' },
      { text: one.less ? show(one.less) : '' },
      { text: show(run) },
    ]
  })

  const subtitle = netBalance < 0
    ? t.spare
    : !owes && !coming
      ? t.nothing
      : [over > 0 ? put(t.late, { sum: show(over) }) : owes > 0 ? t.owed : '', coming > 0 ? put(t.comingNote, { sum: show(coming) }) : ''].filter(Boolean).join(' · ')

  const blocks: Block[] = [
    { is: 'big', value: show(netBalance < 0 ? Math.abs(netBalance) : owes), by: subtitle },
    { is: 'facts', list: [{ name: t.for, lines: whoLines }, { name: t.date, lines: [paperDay(now, lang)] }, ...(payLines.length ? [{ name: t.payTo, lines: payLines }] : [])] },
    {
      is: 'rows',
      cols: [{ name: t.day }, { name: t.what, grow: true }, { name: t.amount, end: true }, { name: t.paid, end: true }, { name: t.left, end: true }],
      rows,
      sums: [
        { name: t.totalCharged, value: show(totalCharged) },
        { name: t.totalPaid, value: `−${show(totalPaid)}` },
        ...(coming > 0 ? [{ name: t.transit, value: `−${show(coming)}` }] : []),
        { name: t.still, value: show(Math.max(0, owes)), strong: true },
      ],
    },
  ]

  if (debtor && debtor.owes > 0) {
    const aged = byAge(debtor.pieces)
    blocks.push({
      is: 'rows',
      cols: AGES.map((age) => ({ name: t[age], end: true })),
      rows: [AGES.map((age) => ({ text: aged[age] ? show(aged[age]) : '—', bold: age === 'older' && aged[age] > 0 }))],
    })
  }

  return {
    kind: 'statement',
    lang,
    size: house.paper?.size ?? 'A4',
    title: `${t.statement} · ${customerName || target}, ${paperDay(now, lang)}`,
    ink: inkOf(house),
    head: headOf(house),
    ...(house.paper?.foot ? { foot: house.paper.foot } : {}),
    blocks,
  }
}

/** Generate a real PDF file for a customer's debt statement using the shared PDF writer (`print/make.ts`). */
export async function statementPdf(world: Here, target: string, opts: { currency?: string; now?: number; load?: Load } = {}): Promise<{ sheet: Sheet; bytes: Uint8Array<ArrayBuffer>; fileName: string } | undefined> {
  const sheet = statementSheet(world, target, opts)
  if (!sheet) return undefined
  const now = opts.now ?? Date.now()
  const bytes = await fileFor(sheet, sheet.head?.name ?? '', now, opts.load ?? (async () => undefined))
  return { sheet, bytes, fileName: fileOf(sheet) }
}
