// origin: siso build. "What sells best?", "Who is our best customer?": what brought in most in the time that is asked for, this month when none is. Counted as the
// first page and Orders count it.
import { formatNumber } from '@siso-blocks/ui'
import { count, to } from '../../base/words.ts'
import { sum } from '../../base/money-say.ts'
import { customerKeyOf, dayKey, dayWords, orderThread, ownMoney, periodAt, soldAt, worthOf } from '../from.ts'
import { dayName } from '../days.ts'
import { daysOf, saysWhen, whenIn } from '../when.ts'
import { firstOf, pick, type Answers, type RowsPart } from '../answer.ts'
import { OWN_ORDERS } from '../sight.ts'
import { soldIn } from './sales.ts'

const WHO = /\bwho\b(?!.*\b(products?|items?)\b)|\b(customers?|clients?|buyers?|khach|khach hang)\b/
const TOP = /\b(best|top)[ -]?(sellers?|selling)\b|\b(sell|sells|selling|sold|sold the) (the )?(best|most)\b|\bmost (popular|sold)\b|\b(best|top|biggest|most valuable) (\w+ )?(products?|items?|things?|customers?|clients?|buyers?)\b|\bwho (buys|bought|spends|spent) (the )?most\b|\bban chay\b|\bban duoc nhieu nhat\b|\bkhach( hang)? (nao )?(mua nhieu|lon|quen|vip|tot)( nhat)?\b/
export const best: Answers = {
  id: 'best', place: 'orders', kinds: ['order', 'row', 'table'], whole: { kinds: ['order'], takings: true, own: OWN_ORDERS }, at: ['products', 'customers', 'numbers'],
  is: (plain) => TOP.test(plain),
  answer: ({ box, lang, plain, today, now, nameOf }) => {
    const w = <T,>(en: T, vi: T) => pick(lang, en, vi), currency = ownMoney(box), when = whenIn(plain, today) ?? { is: 'period' as const, one: periodAt('month', today) }, said = saysWhen(when, today, lang, (day) => `${dayName(day, lang, 'long')} ${dayWords(day)}`), Then = said.then.replace(/^./, (one) => one.toUpperCase()), span = daysOf(when, today)
    const brought = (of: readonly { cents: number }[]) => sum(of.reduce((n, one) => n + one.cents, 0), currency)
    const orders = box.all('order'), from = [{ id: 'orders', title: w('Orders', 'Đơn hàng'), href: to('orders') }], read = [{ what: w('order|orders', 'đơn hàng'), n: orders.length }], start = when.is === 'period' ? when.one.from : span.from
    if (start > today) return { say: w(`Nothing can be said about ${said.then.replace(/^on /, '')} yet: it is still to come.`, `Chưa nói được gì về ${said.then}: vẫn chưa đến.`), from }
    if (WHO.test(plain)) {
      const by = new Map<string, { name: string; cents: number; many: number }>()
      for (const one of orders) { const at = soldAt(one), day = at !== undefined && at <= now ? dayKey(at) : ''; if (!day || day < start || day > span.until || one.currency !== currency) continue; const { key, named } = customerKeyOf(one, orderThread(one)); if (!named) continue; const had = by.get(key) ?? { name: one.who, cents: 0, many: 0 }; by.set(key, { name: had.name, cents: had.cents + worthOf(one), many: had.many + 1 }) }
      const all = [...by].map(([id, one]) => ({ id, ...one })).filter((one) => one.cents > 0).sort((a, z) => z.cents - a.cents), [first] = all
      if (!first) return { say: w(`No customer with a name bought anything ${said.then}.`, `${Then} chưa có khách nào có tên mua hàng.`), read, from }
      const rows: RowsPart = { is: 'rows', ...firstOf(lang, all, 5, (one) => [{ id: one.id, title: one.name, line: count(one.many, w('order|orders', 'đơn'), lang), value: sum(one.cents, currency), face: { name: one.name, is: 'contact' as const }, href: box.one('row', one.id) ? to('customers', one.id) : to('orders') }], { href: to('customers'), vi: 'khách', sum: brought }) }
      return { say: w(`**${first.name}** bought most ${said.then}: ${sum(first.cents, currency)}, from ${count(first.many, 'order|orders', lang)}.`, `${Then}, **${first.name}** mua nhiều nhất: ${sum(first.cents, currency)} từ ${first.many} đơn.`), parts: [rows], read, from }
    }
    const all = [...soldIn(orders, currency, when, span, now).best.values()].sort((a, z) => z.cents - a.cents).flatMap((one) => { const row = box.one('row', one.id); return row ? [{ ...one, name: nameOf(one.id), table: row.table }] : [] }), [first] = all, most = [...all].sort((a, z) => z.many - a.many)[0]
    if (!first || !most) return { say: w(`Nothing was sold ${said.then}.`, `${Then} chưa bán được gì.`), read, from }
    const rows: RowsPart = { is: 'rows', ...firstOf(lang, all, 5, (one) => [{ id: one.id, title: one.name, line: w(`${formatNumber(one.many)} sold`, `đã bán ${formatNumber(one.many)}`), value: sum(one.cents, currency), href: to('tables', one.table, 'row', one.id) }], { href: to('orders'), vi: 'món', sum: brought }) }
    return { say: [w(`**${first.name}** brought in most ${said.then}: ${sum(first.cents, currency)}, ${formatNumber(first.many)} sold.`, `${Then}, **${first.name}** mang về nhiều tiền nhất: ${sum(first.cents, currency)}, đã bán ${formatNumber(first.many)}.`), most.many > first.many ? w(`Most often sold was ${most.name}: ${formatNumber(most.many)}.`, `Bán được nhiều nhất là ${most.name}: ${formatNumber(most.many)}.`) : ''].filter(Boolean).join(' '), parts: [rows], read, from }
  },
}
