// origin: siso build. What every source asks before it writes that a line of the bank was booked: it comes to what the bank says, to the
// cent, and what stands beside it stands beside nothing else.
import type { Bill, Change, Drawer, Entry, Kind, Payment, Report } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { toBank } from '../till/drawer.ts'
import { potFor } from '../order-rules/pay.ts'
import { dayKey } from '../fields/values.ts'
import { billSum } from '../money/sums.ts'
import { wrongStatement } from './region.ts'
import type { World } from '../base/line.ts'

export type LineStop = 'done' | 'sum' | 'taken' | 'gone' | 'money'
type Edit = Pick<Change, 'of' | 'item' | 'was' | 'now'>
/** Every carrier payment, report row and fee must travel together, even for a direct write. */
function wrongReceipts(held: World, changes: Edit[]): boolean {
  const payments = new Map<string, Payment>(), fees = new Map<string, Bill>(), reports: Report[] = []
  for (const { of, was, now } of changes) {
    if (was || !now) continue
    if (of === 'report' && (now as Report).mark?.startsWith('received/')) reports.push(now as Report)
    if (of !== 'payment' && of !== 'bill') continue
    const key = (now as Payment | Bill).key
    if (!key?.startsWith('received/')) continue
    if (payments.has(key) || fees.has(key)) return true
    if (of === 'payment') payments.set(key, now as Payment)
    else fees.set(key, now as Bill)
  }
  const supplier = new Set(reports.length ? held.all('transit').flatMap(one => !one.off && one.collector === 'supplier' ? [one.order ?? one.bill] : []) : [])
  const used = new Set<string>()
  for (const report of reports) {
    if (report.of !== 'carrier' || report.mark !== 'received/' + report.id || !report.lines.length || report.on > dayKey(Date.now())) return true
    let total = 0
    for (const line of report.lines) {
      const key = report.mark + '/' + line.row, payment = payments.get(key)
      if (!payment || payment.by !== report.by || payment.way !== 'transfer' || payment.dir !== 'in' || payment.turns || payment.on !== report.on || payment.currency !== report.currency) return true
      const pot = potFor(held, payment), id = pot?.order?.id ?? payment.bill
      const paper = held.one('bill', payment.bill) ?? pot?.order
      if (!id || used.has(id) || supplier.has(id) || (payment.bill && supplier.has(payment.bill)) || !paper || paper.number !== line.name || ('sent' in paper ? paper.sent : dayKey(paper.at)) > report.on) return true
      if (line.is !== 'right' || !line.cents || !Number.isSafeInteger(line.cents) || line.cents <= 0 || line.cents > payment.amount || line.should !== payment.amount || pot?.owes !== payment.amount || line.fee !== payment.amount - line.cents) return true
      total += line.fee
      used.add(id)
      payments.delete(key)
    }
    if (!Number.isSafeInteger(total) || total !== (report.fees ?? 0)) return true
    if (total) {
      const expense = fees.get(report.mark)
      if (!expense || expense.id !== report.bill || expense.by !== report.by || expense.currency !== report.currency || expense.way !== 'out' || expense.state !== 'paid' || expense.cash || expense.paid !== report.on || billSum(expense).all !== total) return true
      fees.delete(report.mark)
    }
  }
  return payments.size > 0 || fees.size > 0
}

export function wrongLine(held: World, changes: Edit[]): LineStop | undefined {
  if (wrongStatement(held, changes)) return 'taken'
  if (wrongReceipts(held, changes)) return 'sum'
  const said = changes.filter((one) => one.of === 'entry' && !!(one.now as Entry | null)?.did && !same((one.was as Entry | null)?.did, (one.now as Entry).did)).map((one) => one.item)
  if (!said.length) return undefined
  const after = <T extends { id: string }>(of: Kind): Map<string, T> => { const all = new Map((held.all(of) as unknown as T[]).map((one) => [one.id, one])); for (const { of: kind, item, now } of changes) if (kind === of) { if (now) all.set(item, now as unknown as T); else all.delete(item) } return all }
  const entries = after<Entry>('entry'), payments = after<Payment>('payment'), bills = after<Bill>('bill'), accounts = after<{ id: string; currency: string }>('account'), turned = new Set([...payments.values()].flatMap((one) => one.turns ?? []))
  const beside = new Map<string, number>()
  for (const one of entries.values()) for (const act of one.did?.acts ?? []) if (act.do !== 'move') beside.set(`${act.do}/${act.id}`, (beside.get(`${act.do}/${act.id}`) ?? 0) + 1)
  for (const id of said) {
    const line = entries.get(id)!, money = accounts.get(line.account)?.currency
    let sum = 0
    for (const act of line.did!.acts) {
      if ((beside.get(`${act.do}/${act.id}`) ?? 0) > 1) return 'taken'
      if (act.do === 'move') { const other = entries.get(act.id); if (!other || other.account === line.account || !other.did?.acts.some((one) => one.do === 'move' && one.id === id)) return 'gone'; sum -= other.cents; continue }
      const paid = act.do === 'payment' ? payments.get(act.id) : undefined, bill = act.do === 'bill' ? bills.get(act.id) : undefined, cash = act.do === 'drawer' ? toBank({ all: ((of: Kind) => [...after<Drawer>(of).values()]) as World['all'] }).find((each) => each.move.id === act.id) : undefined, one = paid ?? bill ?? cash?.drawer
      if (!one || (paid && (turned.has(act.id) || !!paid.turns)) || (bill && bill.state !== 'paid')) return 'gone'
      if (one.currency !== money) return 'money'
      sum += cash ? cash.move.amount : paid ? (paid.dir === 'in' ? paid.amount : -paid.amount) : billSum(bill!).all * (bill!.way === 'in' ? 1 : -1)
    }
    if (sum !== line.cents || !line.did!.acts.length) return 'sum'
  }
  return undefined
}
