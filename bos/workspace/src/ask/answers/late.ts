// origin: siso build. "What is late or blocked today?": orders past the day they were wanted for, orders that wait for goods, and what of their own is overdue.
import { count, to } from '../../base/words.ts'
import { needsOf } from '../../needs.ts'
import { dayWords, bySoon, isLate, daysFrom, shelvesOf, standWords } from '../from.ts'
import { isShort } from '../../order-rules/acts.ts'
import { theirs } from '../about.ts'
import { firstOf, pick, type Answers, type Asked, type RowsPart } from '../answer.ts'
import { OWN_ORDERS, partOf } from '../sight.ts'

const lateIn = ({ box, today, about }: Asked) => box.all('order').filter((one) => isLate(one, today) && theirs(about, one, one)).sort(bySoon)
const shortIn = ({ box, about }: Asked) => box.all('order').filter((one) => one.state === 'confirmed' && theirs(about, one, one) && isShort(box, one)).sort(bySoon)
export const late: Answers = {
  id: 'late', who: ['customer'], only: 'now', place: 'orders', kinds: ['order', 'row', 'table'], whole: { kinds: ['order'], own: OWN_ORDERS }, at: ['orders', 'deliver', 'day'],
  is: (plain, vi) => !/\bwho('?s| is| are)?\s+(late|away|off)\b/.test(plain) && (/\b(what|which|anything|any|orders?|deliver(y|ies)|jobs?|tasks?|is|are|show)\b.*\b(late|overdue|blocked|stuck|delayed|behind|held up)\b/.test(plain) || /^(late|blocked|stuck|overdue)\b/.test(plain) || (vi && !/\btre (tien|no)\b/.test(plain) && /\b(tre|qua han|bi ket|dang ket|vuong|cham)\b/.test(plain))),
  offer: (asked) => { const n = lateIn(asked).length, stuck = shortIn(asked).length; return n || stuck ? { words: pick(asked.lang, 'What is late or blocked?', 'Việc gì đang trễ hoặc bị kẹt?'), line: [n ? pick(asked.lang, `${count(n, 'order|orders', asked.lang)} late`, `${n} đơn trễ`) : '', stuck ? pick(asked.lang, `${stuck} waiting for goods`, `${stuck} đơn chờ hàng`) : ''].filter(Boolean).join(', ') } : undefined },
  answer: (asked) => {
    const { box, lang, today, modules, about, now, me } = asked, w = <T,>(en: T, vi: T) => pick(lang, en, vi), old = lateIn(asked), stuck = shortIn(asked).filter((one) => !old.includes(one)), needs = about ? undefined : needsOf(box, modules, now), mine = needs?.yours.filter((one) => one.task && one.until !== undefined && one.until < now) ?? []
    const read = [{ what: w('order|orders', 'đơn hàng'), n: box.all('order').length }], from = [{ id: 'orders', title: w('Orders', 'Đơn hàng'), href: to('orders') }], order = (one: (typeof old)[number], value: string, tone?: 'late'): RowsPart['rows'][number] => ({ id: one.id, title: one.who || one.number, line: [one.number, standWords(one.state, lang).label, one.day ? w(`for ${dayWords(one.day)}`, `hẹn ${dayWords(one.day)}`) : ''].filter(Boolean).join(' · '), value, ...(tone ? { tone } : {}), ...(one.who ? { face: { name: one.who, is: 'contact' as const } } : {}), href: to('orders', one.id) })
    // That nothing waits for goods is known only by who sees what is there.
    const counts = !partOf(box, me, { kinds: [], tables: shelvesOf })
    if (counts && !old.length && !stuck.length && !mine.length) return { say: about ? w(`No order of ${about.name} is late or waits for goods.`, `Không có đơn nào của ${about.name} bị trễ hay chờ hàng.`) : w('Nothing is late, and no order waits for goods.', 'Không có gì trễ, cũng không có đơn nào chờ hàng.'), read, from }
    const said = [old.length ? w(`**${count(old.length, 'order|orders', lang)}** ${old.length === 1 ? 'is' : 'are'} past the day ${old.length === 1 ? 'it was' : 'they were'} wanted${old.length === 1 ? '' : ', the oldest'} for ${old[0]!.who || old[0]!.number}.`, `**${old.length} đơn** đã quá ngày hẹn, ${old.length === 1 ? '' : 'lâu nhất là '}của ${old[0]!.who || old[0]!.number}.`) : about ? w(`No order of ${about.name} is late.`, `Không có đơn nào của ${about.name} bị trễ.`) : w('No order is late.', 'Không có đơn nào trễ.'), stuck.length ? w(`${count(stuck.length, 'order waits|orders wait', lang)} for goods that are not here.`, `${stuck.length} đơn đang chờ hàng về.`) : '', mine.length ? w(`${count(mine.length, 'task of yours is|tasks of yours are', lang)} overdue.`, `${mine.length} việc của bạn đã quá hạn.`) : ''].filter(Boolean).join(' ')
    const parts: RowsPart[] = [
      ...(old.length ? [{ is: 'rows' as const, ...(stuck.length || mine.length ? { label: w('Late', 'Trễ') } : {}), ...firstOf(lang, old, 5, (one) => { const n = daysFrom(one.day!, today); return [order(one, w(count(n, 'day|days', lang), `${n} ngày`), 'late')] }, { href: to('orders'), vi: 'đơn' }) }] : []),
      ...(stuck.length ? [{ is: 'rows' as const, label: w('Waiting for goods', 'Chờ hàng'), ...firstOf(lang, stuck, 4, (one) => [order(one, '')], { href: to('orders'), vi: 'đơn' }) }] : []),
      ...(mine.length ? [{ is: 'rows' as const, label: w('Your tasks', 'Việc của bạn'), ...firstOf(lang, mine, 4, (one) => [{ id: one.id, title: one.title, ...(one.line ? { line: one.line } : {}), href: one.href }], { href: to('home'), vi: 'việc' }) }] : []),
    ]
    return { say: said, parts, read, from }
  },
}
