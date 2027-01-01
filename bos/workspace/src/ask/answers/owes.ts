// origin: siso build. "Who owes us money right now?" and "Which invoices are overdue?", from the same sums as the page Who owes: one place counts, so the
// two never say two things. For one customer it is their papers; for the whole business it is who to call first.
import { count, to } from '../../base/words.ts'
import { day, sum } from '../../base/money-say.ts'
import { debtors, dueWhen, type Debtor, type Piece } from '../../debts/owed.ts'
import type { Bill, Order } from '../../base/model.ts'
import { customerKeyOf, orderThread } from '../from.ts'
import { firstOf, pick, type Answer, type Answers, type Asked, type FigurePart, type RowsPart } from '../answer.ts'

/** What we owe somebody else is another question, and answering this one instead would be the wrong way round. */
const OURS = /\b(do|did|should|must)?\s*(we|i)\s+(still\s+)?(owe|have to pay|need to pay)\b|\b(minh|chung ta|chung toi|cong ty|toi)\s+(dang\s+|con\s+)?no\s+(ai|nha cung cap|ncc|bao nhieu)\b|\b(suppliers?|supplier's|nha cung cap)\b/
const EN = [/\bow(e|es|ed|ing)\b.*\b(us|me|money)\b/, /\b(who|which|what|how much|how many|any(one|body)?|customers?|clients?|people|they|he|she)\b.*\b(owe|owes|owed|owing)\b/, /\b(unpaid|outstanding|overdue|late)\s+(orders? to pay|invoices?|bills?|payments?|money|customers?|accounts?|debts?)\b/, /\b(has|have|had)(\s+not|n'?t)\s+(yet\s+)?paid\b|\bnot\s+paid\s+(us|yet)\b/, /\bunpaid orders?\b/, /\b(debtors?|receivables?|accounts receivable|money owed)\b/, /\binvoices?\b.*\b(unpaid|overdue|outstanding|late|not paid|past due)\b/, /\b(late|slow|behind)\b.*\b(paying|payers?|with (their )?payments?)\b/]
const VI = [/\b(ai|khach( hang)?|nguoi nao|bao nhieu)\b.*\bno\b/, /\b(cong|con|dang|thieu)\s+no\b/, /\bphai thu\b/, /\b(chua|cham)\s+(tra|thanh toan)\b(?! (loi|hang|don))/, /\btre (tien|no|hen tra)\b/, /\bno\s+(tien|qua han|minh|cong ty)\b/, /\bhoa don\b.*\b(qua han|tre|chua)\b/]
/** They ask for the papers, not for the people. */
const PAPERS = /\b(invoices?|bills?|hoa don)\b/, OVERDUE = /\b(overdue|late|past due|qua han|tre)\b/

const lateSays = (days: number, { lang }: Asked) => pick(lang, `${count(days, 'day|days', lang)} late`, `quá hạn ${days} ngày`)
const paper = (asked: Asked, who: string, one: Piece, currency: string): RowsPart['rows'][number] => {
  const w = <T,>(en: T, vi: T) => pick(asked.lang, en, vi), named = one.number || w('An older debt', 'Nợ cũ')
  return { id: `${one.id}/${one.part ?? 0}`, title: asked.about ? named : who, line: [asked.about ? '' : named, one.late ? lateSays(one.late, asked) : one.due ? w(`due ${day(one.due)}`, `đến hạn ${day(one.due)}`) : w('no day agreed', 'chưa có hạn trả')].filter(Boolean).join(' · '), value: sum(one.owes, currency), ...(one.late ? { tone: 'late' as const } : {}), ...(asked.about ? {} : { face: { name: who, is: 'contact' as const } }), href: one.of === 'bill' ? to('money', one.id) : one.of === 'order' ? to('orders', one.id) : to('debts') }
}
export const owes: Answers = {
  id: 'owes', who: ['customer'], only: 'now', place: 'debts', at: ['debts', 'money', 'orders', 'customers', 'home'], kinds: ['bill', 'order', 'payment', 'call', 'row', 'table', 'openingDebt', 'transit'], whole: { kinds: ['order', 'bill', 'payment', 'openingDebt'] },
  is: (plain, vi) => !OURS.test(plain) && (EN.some((one) => one.test(plain)) || (vi && VI.some((one) => one.test(plain)))),
  offer: ({ box, lang, today, about }) => {
    const all = debtors(box, today).filter((one) => !about || one.to === about.customer?.key), late = all.filter((one) => one.over), currency = (late[0] ?? all[0])?.currency; if (!currency) return undefined
    const over = late.reduce((n, one) => (one.currency === currency ? n + one.over : n), 0), line = over ? pick(lang, `${sum(over, currency)} is late`, `${sum(over, currency)} quá hạn`) : pick(lang, 'nothing is late', 'chưa quá hạn')
    return { words: about ? pick(lang, `What does ${about.name} owe us?`, `${about.name} còn nợ bao nhiêu?`) : pick(lang, 'Who owes us money right now?', 'Ai đang nợ tiền mình?'), line }
  },
  answer: (asked) => {
    const { box, lang, today, about, plain } = asked, w = <T,>(en: T, viWords: T) => pick(lang, en, viWords), every = debtors(box, today), all = about ? every.filter((one) => one.to === about.customer?.key) : every
    const own = (one: Bill | Order, order?: Order) => !about || customerKeyOf(one, orderThread(order)).key === about.customer?.key
    const read = [{ what: w('invoice|invoices', 'hoá đơn'), n: box.all('bill').filter((one) => one.way === 'in' && one.state !== 'draft' && own(one, box.one('order', one.order))).length }, { what: w('order|orders', 'đơn hàng'), n: box.all('order').filter((one) => own(one, one)).length }, ...(about ? [] : [{ what: w('payment|payments', 'khoản thanh toán'), n: box.all('payment').length }])].filter((one) => one.n)
    const from = [{ id: 'debts', title: w('Who owes', 'Công nợ'), href: about && all[0] ? to('debts', all[0].id) : to('debts') }], currencies = [...new Set(all.map((one) => one.currency))], papers = PAPERS.test(plain), overdue = papers && OVERDUE.test(plain)
    if (!all.length) return { say: about ? w(overdue ? `${about.name} has no overdue invoice.` : `Nothing from ${about.name} is due yet.`, overdue ? `${about.name} không có hoá đơn nào quá hạn.` : `${about.name} chưa có khoản nào đến hạn.`) : w('Nobody owes you anything right now.', 'Hiện không ai nợ bạn.'), read, from }
    // The papers themselves, whoever is longest late first. An order that was handed over without an invoice is money too, and is called what it is.
    if (about || papers) {
      const list = all.flatMap((one) => one.pieces.map((piece) => ({ piece, one }))).filter(({ piece }) => (!overdue || piece.late > 0) && (about || piece.of === 'bill' || piece.of === 'opening')).sort((a, z) => z.piece.late - a.piece.late || z.piece.owes - a.piece.owes)
      const bare = about ? [] : all.flatMap((one) => one.pieces.filter((piece) => piece.of === 'order' && (!overdue || piece.late > 0)).map((piece) => ({ piece, one })))
      const total = (of: readonly { piece: Piece; one: Debtor }[], currency: string) => of.reduce((n, { piece, one }) => (one.currency === currency ? n + piece.owes : n), 0), money = (of: readonly { piece: Piece; one: Debtor }[]) => currencies.map((currency) => [total(of, currency), currency] as const).filter(([n]) => n).map(([n, currency]) => sum(n, currency)).join(' + ')
      const late = list.filter(({ piece }) => piece.late), lead = late[0], who = new Set(list.map(({ one }) => one.to)).size
      const first = about
        ? w(`${about.name} owes you **${money(list) || sum(0, currencies[0]!)}**${overdue ? ' that is late' : ''}.`, `${about.name} đang nợ bạn **${money(list) || sum(0, currencies[0]!)}**${overdue ? ' đã quá hạn' : ''}.`)
        : !list.length ? w('No invoice is overdue.', 'Không có hoá đơn nào quá hạn.') : w(`**${count(list.length, 'invoice|invoices', lang)}** ${list.length === 1 ? 'is' : 'are'} ${overdue ? 'overdue' : 'not paid yet'}: **${money(list)}**, from ${count(who, 'customer|customers', lang)}.`, `**${list.length} hoá đơn** ${overdue ? 'đã quá hạn' : 'chưa trả'}: **${money(list)}**, của ${who} khách hàng.`)
      const second = !lead ? (overdue ? '' : w('None of it is late.', 'Chưa khoản nào quá hạn.')) : about && !overdue ? w(`${late.length === list.length ? 'All of it' : `${money(late)} of it`} is late, the longest by ${count(lead.piece.late, 'day|days', lang)}.`, `${late.length === list.length ? 'Tất cả' : money(late)} đã quá hạn, lâu nhất ${lead.piece.late} ngày.`) : w(`The longest is ${lead.one.name}'s ${lead.piece.number}: ${count(lead.piece.late, 'day|days', lang)}.`, `Lâu nhất là ${lead.piece.number} của ${lead.one.name}: ${lead.piece.late} ngày.`)
      const third = bare.length ? w(`Another ${money(bare)}${overdue ? ' is late' : ''} is for ${count(bare.length, 'order|orders', lang)} without an invoice.`, `Thêm ${money(bare)}${overdue ? ' quá hạn' : ''} từ ${bare.length} đơn chưa có hoá đơn.`) : ''
      const rows: RowsPart = { is: 'rows', ...firstOf(lang, list, about ? 8 : 6, ({ piece, one }) => [paper(asked, one.name, piece, one.currency)], { href: from[0]!.href, vi: 'khoản', sum: money }) }
      return { say: [first, second, third].filter(Boolean).join(' '), parts: list.length ? [rows] : [], read, from }
    }
    const many = new Set(all.map((one) => one.to)).size
    const figures = currencies.map((currency): FigurePart => {
      const mine = all.filter((one) => one.currency === currency), when = dueWhen(mine, currency, today)
      const split = ([['late', w('Late', 'Quá hạn'), 'late'], ['week', w('This week', 'Tuần này'), 'soon'], ['later', w('Later', 'Sau đó'), 'calm'], ['undated', w('No day agreed', 'Chưa có hạn trả'), 'calm']] as const).flatMap(([key, label, tone]) => (when[key] ? [{ label, value: sum(when[key], currency), size: when[key], tone }] : []))
      return { is: 'figure', label: w('Owed to you', 'Khách đang nợ bạn'), value: sum(when.late + when.week + when.later + when.undated, currency), split, href: to('debts') }
    })
    const lines = currencies.map((currency) => {
      const mine = all.filter((one) => one.currency === currency), whole = mine.reduce((n, one) => n + one.owes, 0), over = mine.reduce((n, one) => n + one.over, 0), worst = mine.filter((one) => one.late).sort((a, z) => z.late - a.late || z.over - a.over || a.id.localeCompare(z.id))[0], who = count(mine.length, w('customer|customers', 'khách hàng'), lang)
      const first = w(`**${who}** ${mine.length === 1 ? 'owes' : 'owe'} you **${sum(whole, currency)}**.`, `**${who}** đang nợ bạn **${sum(whole, currency)}**.`)
      const second = over && worst ? w(`${over === whole ? 'All of it' : `${sum(over, currency)} of it`} is late, the longest from ${worst.name}: ${count(worst.late, 'day|days', lang)}.`, `${over === whole ? 'Tất cả' : sum(over, currency)} đã quá hạn, lâu nhất là ${worst.name}: ${worst.late} ngày.`) : w('None of it is late.', 'Chưa khoản nào quá hạn.')
      const coming = mine.reduce((n, one) => n + one.coming, 0), third = coming ? w(`Another ${sum(coming, currency)} is on its way to you, and is not counted here.`, `Thêm ${sum(coming, currency)} đang chuyển tới, chưa tính ở đây.`) : ''
      return [first, second, third].filter(Boolean).join(' ')
    })
    // The latest money first, and among those the most of it: that is who to call.
    const list = [...all].sort((a, z) => z.over - a.over || z.owes - a.owes), whole = (of: readonly Debtor[]) => currencies.map((currency) => [of.reduce((n, one) => (one.currency === currency ? n + one.owes : n), 0), currency] as const).filter(([n]) => n).map(([n, currency]) => sum(n, currency)).join(' + ')
    const line = (one: Debtor) => (one.word?.is === 'waits' ? w('promised to pay', 'đã hẹn ngày trả') : one.late ? lateSays(one.late, asked) : w('not due yet', 'chưa đến hạn'))
    const rows: RowsPart = { is: 'rows', ...firstOf(lang, list, 5, (one) => [{ id: one.id, title: one.name, line: line(one), value: sum(one.owes, one.currency), ...(one.late && one.word?.is !== 'waits' ? { tone: 'late' as const } : {}), face: { name: one.name, is: 'contact' as const }, href: to('debts', one.id) }], { href: to('debts'), vi: 'khách', sum: whole }) }
    return { say: lines.join('\n'), parts: [...figures, rows], read, from } satisfies Answer
  },
}
