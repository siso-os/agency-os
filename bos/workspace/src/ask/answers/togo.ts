// origin: siso build. "Which orders still go out?": the orders that are taken and not handed over, the soonest first, as Orders sorts them.
import { count, to } from '../../base/words.ts'
import { bySoon, dayWords, isLate, standWords } from '../from.ts'
import { theirs } from '../about.ts'
import { firstOf, pick, type Answers, type Asked, type RowsPart } from '../answer.ts'
import { OWN_ORDERS } from '../sight.ts'

const openIn = ({ box, about }: Asked) => box.all('order').filter((one) => (one.state === 'confirmed' || one.state === 'ready') && theirs(about, one, one)).sort(bySoon)
const EN = /\b(orders?|parcels?|deliver(y|ies)|what|anything)\b.*\b((go|goes|going|gone) out|to (ship|send|pack|deliver|go out)|(not|n't|still) (yet )?(been )?(shipped|sent|delivered|packed|open)|(ship|pack|deliver|send)s? today)\b|\bopen orders\b/, VI = /\bdon\b.*\bchua (giao|gui|xong|dong goi|soan)\b|\b(giao|gui|soan|dong goi) (nhung )?don nao\b|\bdon( hang)?( nao)? (can|phai) (giao|gui|soan|dong goi)\b|\bdon dang mo\b/
export const togo: Answers = {
  id: 'togo', who: ['customer'], only: 'now', place: 'orders', kinds: ['order', 'row', 'table'], whole: { kinds: ['order'], own: OWN_ORDERS }, at: ['orders', 'deliver'],
  is: (plain, vi) => !/\b(how|when) (do|does|to|will|is|did)\b/.test(plain) && (EN.test(plain) || (vi && VI.test(plain))),
  offer: (asked) => { const n = openIn(asked).length; return n ? { words: pick(asked.lang, 'Which orders still go out?', 'Đơn nào chưa giao?'), line: pick(asked.lang, count(n, 'order|orders', asked.lang), `${n} đơn`) } : undefined },
  answer: (asked) => {
    const { box, lang, today, about, plain } = asked, w = <T,>(en: T, vi: T) => pick(lang, en, vi), all = openIn(asked), late = all.filter((one) => isLate(one, today)), now = all.filter((one) => one.day === today), only = /\b(today|hom nay)\b/.test(plain), shown = only ? [...late, ...now] : all
    const read = [{ what: w('order|orders', 'đơn hàng'), n: box.all('order').length }], from = [{ id: 'orders', title: w('Orders', 'Đơn hàng'), href: to('orders') }], ofWhom = about ? w(` of ${about.name}`, ` của ${about.name}`) : ''
    const rows: RowsPart = { is: 'rows', ...firstOf(lang, shown, 6, (one) => [{ id: one.id, title: one.who || one.number, line: [one.number, standWords(one.state, lang).label].join(' · '), value: one.day ? (one.day === today ? w('today', 'hôm nay') : dayWords(one.day)) : '', ...(isLate(one, today) ? { tone: 'late' as const } : {}), ...(one.who ? { face: { name: one.who, is: 'contact' as const } } : {}), href: to('orders', one.id) }], { href: to('orders'), vi: 'đơn' }) }
    const first = only ? (now.length ? w(`**${count(now.length, 'order|orders', lang)}**${ofWhom} ${now.length === 1 ? 'is' : 'are'} for today.`, `**${now.length} đơn**${ofWhom} hẹn giao hôm nay.`) : w(`No order${ofWhom} is for today.`, `Không có đơn nào${ofWhom} hẹn giao hôm nay.`)) : all.length ? w(`**${count(all.length, 'order|orders', lang)}**${ofWhom} ${all.length === 1 ? 'is' : 'are'} still to go out${now.length ? `, ${now.length} of them today` : ''}.`, `**${all.length} đơn**${ofWhom} chưa giao${now.length ? `, trong đó ${now.length} đơn hẹn hôm nay` : ''}.`) : w(`Every order${ofWhom} is out.`, `Đơn nào${ofWhom} cũng đã giao.`)
    return { say: [first, late.length ? w(`${count(late.length, 'order is|orders are', lang)} past the day promised.`, `${late.length} đơn đã quá ngày hẹn.`) : ''].filter(Boolean).join(' '), ...(shown.length ? { parts: [rows] } : {}), read, from }
  },
}
