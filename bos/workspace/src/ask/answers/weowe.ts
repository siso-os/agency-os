// origin: siso build. "What do we owe?": every purchase and bill that is not paid, one line for each supplier, the longest late first. The same papers and the same
// sums as the page they are paid from (`cash/payables.ts`).
import { count, to } from '../../base/words.ts'
import { sum } from '../../base/money-say.ts'
import { ownMoney, payables, type Payable } from '../from.ts'
import { firstOf, pick, type Answers, type Asked, type FigurePart, type RowsPart } from '../answer.ts'

const due = ({ box, today, named }: Asked): Payable[] => payables(box, today).filter((one) => !named || one.from === named.id || one.who === named.name)
export const weowe: Answers = {
  id: 'weowe', who: ['supplier'], only: 'now', place: 'cash', kinds: ['buy', 'bill', 'row', 'table', 'slip', 'supplierCredit'], whole: { kinds: ['bill'], debts: true }, at: ['buying', 'cash', 'money'],
  is: (plain, vi) => /\b(we|i) (still )?(owe|have to pay|need to pay)\b|\b(do|should|must) (we|i) (still )?(owe|pay)\b(?!.*\bfor\b)|\b(payables?|accounts payable)\b|\bbills to pay\b/.test(plain) || (vi && /\b(minh|chung ta|chung toi|cong ty|shop|tiem|quan|toi) (dang |con )?no (ai|nha cung cap|ncc|bao nhieu|tien ai)\b|\bno (nha cung cap|ncc)\b|\bphai tra (nha cung cap|ncc|bao nhieu|ai)\b/.test(plain)),
  offer: (asked) => { const currency = ownMoney(asked.box), late = due(asked).filter((one) => one.currency === currency && one.late && !one.uneven); return late.length ? { words: pick(asked.lang, 'What do we owe?', 'Mình đang nợ ai?'), line: pick(asked.lang, `${sum(late.reduce((n, one) => n + one.owes, 0), currency)} is late`, `${sum(late.reduce((n, one) => n + one.owes, 0), currency)} quá hạn`) } : undefined },
  answer: (asked) => {
    const { box, lang, named } = asked, w = <T,>(en: T, vi: T) => pick(lang, en, vi), every = due(asked), sure = every.filter((one) => !one.uneven), odd = every.length - sure.length, own = ownMoney(box), from = [{ id: 'cash', title: w('Pay suppliers', 'Trả nhà cung cấp'), href: to('cash', 'pay') }], read = [{ what: w('purchase|purchases', 'đơn mua'), n: box.all('buy').length }, { what: w('bill|bills', 'hoá đơn phải trả'), n: box.all('bill').filter((one) => one.way === 'out').length }].filter((one) => one.n)
    // Whoever may not see a sum is told that it is missing, or the rest would look like all of it.
    const hidden = box.all('bill').some((one) => one.way === 'out' && one.amountHidden) ? w('Bills whose sum is not open to you are not in it.', 'Chưa tính các hoá đơn mà bạn chưa được xem số tiền.') : ''
    const unsure = odd ? w(`${count(odd, 'purchase does|purchases do', lang)} not add up and ${odd === 1 ? 'is' : 'are'} in no sum here.`, `${odd} đơn mua có số liệu chưa khớp nên chưa tính ở đây.`) : ''
    if (!sure.length) return { say: [named ? w(`You owe ${named.name} nothing.`, `Bạn không nợ ${named.name} khoản nào.`) : w('You owe nobody anything.', 'Bạn không nợ ai khoản nào.'), unsure, hidden].filter(Boolean).join(' '), read, from }
    const currencies = [...new Set(sure.map((one) => one.currency))].sort((a, z) => Number(z === own) - Number(a === own)), figures: FigurePart[] = [], rows: RowsPart[] = []
    const lines = currencies.map((currency) => {
      const mine = sure.filter((one) => one.currency === currency), owes = mine.reduce((n, one) => n + one.owes, 0), late = mine.filter((one) => one.late).reduce((n, one) => n + one.owes, 0), by = new Map<string, { name: string; owes: number; late: number; id: string; many: number }>()
      for (const one of mine) { const key = one.from ?? one.who, had = by.get(key); by.set(key, { name: had?.name ?? one.who, owes: (had?.owes ?? 0) + one.owes, late: Math.max(had?.late ?? 0, one.late), id: had?.id ?? one.id, many: (had?.many ?? 0) + 1 }) }
      figures.push({ is: 'figure', label: w('You owe', 'Bạn đang nợ'), value: sum(owes, currency), split: [{ label: w('Late', 'Quá hạn'), value: sum(late, currency), size: late, tone: 'late' as const }, { label: w('Later', 'Sau đó'), value: sum(owes - late, currency), size: owes - late, tone: 'calm' as const }].filter((one) => one.size > 0), href: to('cash', 'pay') })
      const list = [...by.values()].sort((a, z) => z.late - a.late || z.owes - a.owes), [first] = list
      rows.push({ is: 'rows', ...firstOf(lang, list, 5, (one) => [{ id: `${one.id}|${currency}`, title: one.name, line: [w(`${one.many} to pay`, `${one.many} khoản`), one.late ? w(`${count(one.late, 'day|days', lang)} late`, `quá hạn ${one.late} ngày`) : ''].filter(Boolean).join(' · '), value: sum(one.owes, currency), ...(one.late ? { tone: 'late' as const } : {}), face: { name: one.name, is: 'contact' as const }, href: to('cash', 'pay') }], { href: to('cash', 'pay'), vi: 'nhà cung cấp', sum: (left) => sum(left.reduce((n, one) => n + one.owes, 0), currency) }) })
      return [named ? w(`You owe ${named.name} **${sum(owes, currency)}**.`, `Bạn đang nợ ${named.name} **${sum(owes, currency)}**.`) : w(`You owe **${sum(owes, currency)}** to **${count(by.size, 'supplier|suppliers', lang)}**.`, `Bạn đang nợ **${by.size} nhà cung cấp**, tổng cộng **${sum(owes, currency)}**.`), late && first ? w(`${sum(late, currency)} of it is late${named ? '' : `, the longest to ${first.name}: ${count(first.late, 'day|days', lang)}`}.`, `${sum(late, currency)} đã quá hạn${named ? '' : `, lâu nhất là ${first.name}: ${first.late} ngày`}.`) : w('Nothing is late.', 'Chưa có khoản nào quá hạn.')].join(' ')
    })
    return { say: [...lines, unsure, hidden].filter(Boolean).join('\n'), parts: [...figures, ...rows], read, from }
  },
}
