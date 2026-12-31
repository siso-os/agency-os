// origin: siso build. The mail a repeating bill leaves with: what it is for, how much, until when, and where to read and pay it.
import type { House } from '../base/model.ts'
import { billSum } from '../base/bill-sum.ts'
import { cashOn } from '../print/papers.ts'
import type { ByMail } from './acts.ts'
import { spanWords } from './span.ts'

export function billMail(house: Pick<House, 'name' | 'lang' | 'currency'>, { bill, link }: ByMail): { head: string; words: string } {
  const all = billSum(bill).all, sum = cashOn(house, bill.currency, [all])(all), vi = house.lang === 'vi', span = bill.span ? spanWords(bill.span, house.lang) : ''
  const due = new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${bill.due}T00:00:00Z`))
  return vi
    ? { head: `${house.name}: Hoá đơn ${bill.number}${span ? `, ${span}` : ''}`, words: `Chào ${bill.who},\n\nđây là hoá đơn ${bill.number}${span ? ` cho kỳ ${span}` : ''}: ${sum}, hạn thanh toán ${due}.\n\nXem và thanh toán tại đây:\n${link}\n\n${house.name}` }
    : { head: `${house.name}: Invoice ${bill.number}${span ? `, ${span}` : ''}`, words: `Hello ${bill.who},\n\nhere is invoice ${bill.number}${span ? ` for ${span}` : ''}: ${sum}, to be paid by ${due}.\n\nRead and pay it here:\n${link}\n\n${house.name}` }
}
