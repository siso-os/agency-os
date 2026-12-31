// A transferred balance has three parts. The retained charge clears against the paid expense on the same day.
import type { Bill, Change, Parcel, Payment, Report, ReportLine } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { billSum } from '../money/sums.ts'
import { wrongReport } from './report.ts'
import { roleOf } from './review.ts'
import { tillOf } from '../order-rules/pay.ts'

export function validSettlement(on: string) {
  return /^\d{4}-\d\d-\d\d$/.test(on) && on <= dayKey(Date.now()) && dayKey(Date.parse(on + 'T12:00:00')) === on
}
export function parts(line: ReportLine) {
  return ([['goods', line.goodsNet], ['shipping', line.buyerFee], ['fee', line.fee]] as const).flatMap(([name, amount]) =>
    typeof amount === 'number' && amount > 0 ? [{ name, amount }] : [])
}
export const paymentKey = (mark: string, line: ReportLine, part: string) => `cod/${mark}/${line.row}/${part}`
export function matches(line: ReportLine, parcel: Parcel, owes: number) {
  const { cents, fee = 0, buyerFee = 0, goodsNet } = line
  return line.order === parcel.order && buyerFee === (parcel.buyerFee ?? 0) &&
    [cents, fee, buyerFee, goodsNet].every(n => Number.isSafeInteger(n) && n! >= 0) &&
    cents === parcel.cod && cents === line.should && cents === owes && goodsNet === cents - fee - buyerFee && goodsNet > 0
}

/** Check the entire change against the balance before it, including every entry and the courier bill. */
export function wrongStatement(here: World, changes: Change[]): boolean {
  // A list of what a carrier paid out (`received/`) holds invoices, not parcels: bank/wrong.ts judges that one.
  const reports = changes.filter(c => c.of === 'report' && (c.now as Report | null)?.of === 'carrier' && !(c.now as Report).mark?.startsWith('received/') && !(c.was as Report | null)?.mark?.startsWith('received/'))
  const pays = changes.filter(c => c.of === 'payment' && !c.was && (c.now as Payment | null)?.key?.startsWith('cod/')).map(c => c.now as Payment)
  if (!reports.length) return pays.length > 0
  const till = tillOf(here), orders = new Set<string>(), marks = new Set<string>()
  const byKey = new Map(pays.map(one => [one.key, one]))
  if (pays.length !== byKey.size) return true
  for (const change of reports) {
    const was = change.was as Report | null, now = change.now as Report
    const me = here.one('person', change.by)
    if (!me || wrongReport(was, now, me, roleOf(here, me))) return true
    if (marks.has(now.mark) || (!was && here.all('report').some(one => one.mark === now.mark))) return true
    marks.add(now.mark)
    if (was && !was.lines.some((line, i) => line.is === 'ready' && now.lines[i]?.is === 'right')) {
      if (changes.some(c => c.of === 'payment' || c.of === 'bill' || c.of === 'transit')) return true
      continue
    }
    if (!now.mark || !validSettlement(now.on) || now.currency !== here.one('house', 'house')?.currency) return true
    const parcels = new Map(changes.filter(c => c.of === 'parcel').map(c => [c.item, c.now as Parcel | null]))
    let fees = 0
    for (const line of now.lines) {
      if (line.is !== 'right' && line.is !== 'ready') continue
      const parcel = here.one('parcel', line.parcel), order = here.one('order', line.order)
      if (!parcel || !order || orders.has(order.id) || parcel.carrier !== now.from || parcel.currency !== now.currency ||
        (parcels.has(parcel.id) ? parcels.get(parcel.id) : parcel)?.state !== 'over' || !matches(line, parcel, till.order(order).owes)) return true
      orders.add(order.id)
      if (line.is === 'ready') continue
      for (const part of parts(line)) {
        const key = paymentKey(now.mark, line, part.name), one = byKey.get(key)
        if (!one || one.by !== change.by || one.amount !== part.amount || one.order !== order.id || one.dir !== 'in' ||
          one.way !== 'transfer' || one.turns || one.over || one.on !== now.on || one.currency !== now.currency) return true
        byKey.delete(key)
      }
      fees += line.fee ?? 0
    }
    if (!Number.isSafeInteger(fees) || (now.fees ?? 0) !== fees || !!now.bill !== !!fees) return true
    if (fees) {
      const bill = changes.find(c => c.of === 'bill' && !c.was && c.item === now.bill)?.now as Bill | undefined
      if (!bill || bill.way !== 'out' || bill.state !== 'paid' || bill.paid !== now.on || bill.currency !== now.currency || billSum(bill).all !== fees) return true
    }
  }
  return byKey.size > 0
}
