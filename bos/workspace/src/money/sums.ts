// origin: siso build. The sums of money: whole cents from end to end (the kit's exact money), so a total is the total of what is printed.
import { minorDigits, sumMinor } from '@siso-blocks/bos'
import { newId, type Bill, type Payment } from '../base/model.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { billSum } from '../base/bill-sum.ts'
import { marked } from './moved.ts'

export { billParts, billSum, lineSum, rate } from '../base/bill-sum.ts'
export { cents, major, minor } from '../base/money-say.ts'

export const open = (bill: Bill) => bill.state === 'sent'
export const isLate = (bill: Bill, today: string) => open(bill) && bill.due < today
/** The number after the last one, in the shape the last one has: INV-0042, then INV-0043. */
export function nextNumber(bills: Bill[]): string {
  const last = bills.filter((one) => one.way === 'in').map((one) => /^(.*?)(\d+)$/.exec(one.number)).filter((one) => !!one).sort((a, z) => Number(a[2]) - Number(z[2])).at(-1)
  return last ? `${last[1]}${String(Number(last[2]) + 1).padStart(last[2]!.length, '0')}` : 'INV-0001'
}
export const inDays = (days: number, from = Date.now()) => { const day = new Date(from); day.setDate(day.getDate() + days); return dayKey(day.getTime()) }
export const daysLate = (bill: Bill, today: string) => Math.round((dayAt(today) - dayAt(bill.due)) / 86_400_000)
export function newBill(bills: Bill[], way: Bill['way'], currency: string, by: string, part: Partial<Bill> = {}): Bill {
  return { id: newId(), way, number: way === 'in' ? nextNumber(bills) : '', who: '', lines: [{ id: newId(), words: '', count: 1, price: 0 }], tax: bills.filter((one) => one.way === way).at(-1)?.tax ?? '0', currency, sent: inDays(0), due: inDays(14), state: 'draft', ...(way === 'in' ? { channel: 'direct', seller: by } : {}), by, at: Date.now(), ...part }
}
/** What came in and went out, month by month, by the day it was paid. Payments count by themselves; an invoice marked as paid counts for
 *  what no payment for it, or for its order, says. */
export function months(bills: Bill[], currency: string, many: number, now: number, entries: Payment[] = [], /** What no money moved for (`moved.ts`). */ instead: (one: Bill | Payment) => unknown = marked) {
  const at = new Date(now), turned = new Set(entries.flatMap(one => one.turns ?? []))
  const totals = new Map<string, number>(), byOrder = new Map<string, number>(), byBill = new Map<string, Payment[]>()
  for (const one of entries) {
    if (!instead(one) && one.currency === currency) {
      const month = (one.on ?? dayKey(one.at)).slice(0, 7)
      totals.set(month, (totals.get(month) ?? 0) + (one.dir === 'in' ? one.amount : -one.amount))
    }
    if (one.dir !== 'in' || one.turns || turned.has(one.id)) continue
    if (one.order) byOrder.set(one.order, (byOrder.get(one.order) ?? 0) + one.amount)
    if (one.bill) {
      const list = byBill.get(one.bill) ?? []
      list.push(one)
      byBill.set(one.bill, list)
    }
  }
  const unsaid = (bill: Bill) => {
    let came = bill.order ? byOrder.get(bill.order) ?? 0 : 0
    // Payments can name both records. Count each once, as in the ledger.
    for (const one of byBill.get(bill.id) ?? []) if (!bill.order || one.order !== bill.order) came += one.amount
    return Math.max(0, billSum(bill).all - came)
  }
  const paid = bills.filter(one => one.state === 'paid' && !instead(one) && one.currency === currency && one.paid)
  return Array.from({ length: many }, (_, n) => {
    const month = dayKey(new Date(at.getFullYear(), at.getMonth() - many + 1 + n, 1).getTime()).slice(0, 7)
    const sum = (way: Bill['way']) => ((way === 'in' ? totals.get(month) ?? 0 : 0) + sumMinor(paid.filter(one => one.way === way && one.paid!.startsWith(month)).map(one => way === 'in' ? unsaid(one) : billSum(one).all))) / 10 ** minorDigits(currency)
    return { month, in: sum('in'), out: sum('out') }
  })
}
