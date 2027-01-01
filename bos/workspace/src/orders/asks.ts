// origin: siso build. Orders asks waiting for the current user.
import type { Box } from '../base/box.ts'
import type { Order } from '../base/model.ts'
import type { Lang } from '../base/kind.ts'
import { to } from '../base/words.ts'
import { worthOf } from '../chat/worth.ts'
import { inDays, minor } from '../money/sums.ts'
import type { Ask } from '../modules.tsx'
import { dayAt, dayWords } from '../fields/values.ts'
import { onTo } from '../trade/acts.ts'
import { isShort, isWaiting, keepersOf, bySoon, tillOf } from '../order-rules/door.ts'
import { servesAll } from '../roles/api.ts'
import { figuresOf, sumOf } from '../order-rules/api.ts'
import { isDeputy, isOwner } from '../base/line.ts'
import { lowWords } from './price-exception-say.ts'
import { hers, isBelowKnownCost, priceExceptionEnabled, sayLow, stillAsked } from './price-exception.ts'
import { isTaken, takenIn } from '../till/door.ts'

export function ordersAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en)
  const today = inDays(0), till = tillOf(box), serves = servesAll(box, box.one('person', box.me)), things = (order: string) => takenIn(box, order).filter(isTaken)
  // What came in over the web was written by nobody here. Until somebody has it, whoever serves customers is asked, and the first answer is the answer.
  const open = (one: Order) => isWaiting(one) && !one.whose
  return [...lowAsks(box, lang), ...[...box.all('order')].sort(bySoon).filter((one) => !(one.drawer && one.state === 'draft') && (open(one) ? serves : keepersOf(box, one).includes(box.me))).flatMap((one): Ask[] => {
    const { state, day } = one, pot = till.order(one), first = one.lines[0]?.words
    const line = [first && one.lines.length > 1 ? `${first} +${one.lines.length - 1}` : first, day ? (day < today ? t('Late', 'Đã trễ') : dayWords(day)) : ''].filter(Boolean).join(' · ')
    const sum = (n: number) => minor(n, one.currency)
    const ask = (title: string, more: Partial<Ask> = {}): Ask => ({ id: `order ${one.id} ${state}`, at: one.steps.at(-1)?.at ?? one.at, ...(day ? { until: dayAt(day) } : {}), title, line, href: to('orders', one.id), ...more })
    const on = !!day && day <= today, who = one.who || one.number
    const may = (label: string, next: 'confirmed' | 'ready' | 'over') =>
      (next === 'ready' && isShort(box, one) ? {} : { worth: worthOf(box, [{ of: 'order', was: null, now: one }]), yes: { label, run: () => { onTo(box, one.id, next) } } })
    return state === 'draft'
      ? (first && (open(one) || one.by !== box.me) ? [ask(`${t('Confirm', 'Xác nhận')} ${who}, ${sum(sumOf(one).all)}`, { need: on ? 'money' : 'answer', ...(open(one) ? {} : { by: one.by }), ...may(t('Confirm', 'Xác nhận'), 'confirmed') })] : [])
      : state === 'confirmed'
        ? (on ? [ask(`${t('Make ready for', 'Làm đơn cho')} ${who}`, { need: 'answer', ...may(t('It is ready', 'Đã làm xong'), 'ready') })] : [])
        : state === 'ready'
          ? (on ? [ask(`${t('Hand over to', 'Giao cho')} ${who}`, { need: 'answer', ...may(t('Handed over', 'Đã giao'), 'over') })] : [])
          : state === 'cancelled' && things(one.id).length
            // What they handed in goes back as the thing it is, never as money for it.
            ? things(one.id).map((each) => ask(each.state === 'received' ? `${t('Give back', 'Trả lại')} ${each.description}: ${who}` : `${t('It never came, take it off', 'Chưa nhận, bỏ khỏi đơn')}: ${each.description}, ${who}`, { id: `old ${each.id}`, need: 'answer' }))
          : pot.spare
            ? [ask(`${t('Give back', 'Trả lại')} ${sum(pot.spare)}: ${who}`, { need: 'answer', href: to('orders', one.id, 'give') })]
            : state === 'over' && pot.owes
              ? [ask(`${t('Not paid', 'Chưa trả')}: ${who}, ${sum(pot.owes)}`, { need: 'late', href: to('orders', one.id, 'pay') })]
              : []
  })]
}
/** A seller wants to go under the lowest price and only an owner may let them: what it comes to, how far under it is and why, before the yes. */
function lowAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), me = box.one('person', box.me)
  if (!me || (!isOwner(me) && !isDeputy(box, me)) || !priceExceptionEnabled(box)) return []
  return box.all('priceException').filter((one) => !hers(box, one, me) && stillAsked(box, one) && (isOwner(me) || !isBelowKnownCost(box, one))).flatMap((one): Ask[] => {
    const order = box.one('order', one.forOrder)
    if (!order) return []
    const sum = (n: number) => minor(n, order.currency), parts = figuresOf(box, order), under = parts.reduce((n, part) => n + (part.short ?? 0), 0), known = parts.filter((part) => part.cost !== undefined), cost = known.reduce((n, part) => n + part.cost!, 0), made = known.reduce((n, part) => n + part.net, 0) - cost
    const say = (yes: boolean, note?: string) => { const stop = sayLow(box, one.id, yes, note); if (stop) throw new Error(lowWords(lang)[stop]) }
    return [{
      id: `price ${one.id}`, at: one.at, by: one.by, need: 'money', href: to('orders', order.id), worth: worthOf(box, [{ of: 'order', was: null, now: order }]),
      title: `${t('Lower price for', 'Bán giá thấp hơn cho')} ${order.who || order.number}`,
      line: under ? `${sum(under)} ${t('under the lowest price', 'dưới giá thấp nhất')}` : one.reason,
      facts: [[t('Why', 'Lý do'), one.reason], ...(under ? [[t('Under the lowest price', 'Dưới giá thấp nhất'), sum(under)] as [string, string]] : []), ...(known.length ? [[t('Cost', 'Giá vốn'), sum(cost)] as [string, string], [made < 0 ? t('Lost on it', 'Lỗ') : t('Left over', 'Còn lãi'), sum(Math.abs(made))] as [string, string]] : [])],
      yes: { label: t('Yes to this price', 'Đồng ý giá này'), run: () => say(true) }, refuse: (why) => say(false, why),
    }]
  })
}
