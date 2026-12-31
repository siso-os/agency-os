// origin: siso build. "How much money do we have?": what the cash book has now, in the till and in the bank. Without an opening sum nobody knows, and that is said.
import { to } from '../../base/words.ts'
import { sum } from '../../base/money-say.ts'
import { bookOf, both, ownMoney } from '../from.ts'
import { pick, type Answers } from '../answer.ts'

export const money: Answers = {
  id: 'money', only: 'now', place: 'cash', kinds: ['payment', 'bill', 'order', 'buy', 'drawer', 'entry', 'house'], whole: { kinds: ['order', 'payment', 'bill'], book: true }, at: ['cash', 'bank'],
  is: (plain, vi) => /\bhow much (money|cash)\b.*\b(have|has|bank|till|safe|left|there)\b(?!.*\b(owe|make|made|sell|sold)\b)|\b(bank|cash) balance\b|\bhow much (is|do we have|have we got) (in|at) the (bank|till|safe)\b/.test(plain) || (vi && /\b(con|co) bao nhieu tien\b|\b(so du|ton quy)\b|\btrong (quy|ket|tai khoan|ngan hang) (con |co )*bao nhieu\b/.test(plain)),
  answer: ({ box, lang }) => {
    const w = <T,>(en: T, vi: T) => pick(lang, en, vi), currency = ownMoney(box), book = bookOf(box), from = [{ id: 'cash', title: w('Cash book', 'Sổ quỹ'), href: to('cash') }], read = [{ what: w('line of the cash book|lines of the cash book', 'dòng sổ quỹ'), n: book.rows.length }].filter((one) => one.n)
    if (!book.now) return { say: w('The cash book does not say yet what there was to begin with, so nobody can say what there is now. Enter it once and I can.', 'Sổ quỹ chưa có số dư đầu kỳ nên chưa biết hiện còn bao nhiêu. Nhập một lần là tôi trả lời được.'), read, from }
    const { cash, bank } = book.now, all = both(book.now)
    return { say: [w(`There is **${sum(all, currency)}** by the cash book.`, `Theo sổ quỹ, hiện có **${sum(all, currency)}**.`), book.others ? w('Money in other currencies is not in it.', 'Chưa tính tiền ngoại tệ.') : ''].filter(Boolean).join(' '), parts: [{ is: 'figure', label: w('Money we have now', 'Tiền hiện có'), value: sum(all, currency), split: [{ label: w('Bank', 'Ngân hàng'), value: sum(bank, currency), size: Math.max(0, bank), tone: 'good' as const }, { label: w('Cash', 'Tiền mặt'), value: sum(cash, currency), size: Math.max(0, cash), tone: 'calm' as const }], href: to('cash') }], read, from }
  },
}
