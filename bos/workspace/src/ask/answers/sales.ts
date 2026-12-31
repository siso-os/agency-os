// origin: siso build. "How did we do today?": the takings of the first page (`today/board.ts`), measured against the same weekday a week ago by the same
// hour, because a Wednesday morning is not a whole Tuesday.
import { formatNumber } from '@siso-blocks/ui'
import { count, to } from '../../base/words.ts'
import type { Order } from '../../base/model.ts'
import { sum } from '../../base/money-say.ts'
import { dayAt, dayKey, dayWords, worthOf, asMuchOf, dayOn, monthsIn, periodAt, step, type Days, changeOf, ownMoney, sellerOf, soldAt, takingsOf, type Best, type Sold, type Span } from '../from.ts'
import { theirs } from '../about.ts'
import { dayName } from '../days.ts'
import { daysOf, saysWhen, whenIn, type When } from '../when.ts'
import { firstOf, pick, type Answer, type Answers, type Asked, type BarsPart, type RowsPart } from '../answer.ts'
import { OWN_ORDERS, partOf } from '../sight.ts'

const EN = [/\bhow\s+(did|are|is|were|was)\s+(we|it|sales|business|things|the (shop|day|week|month))\b.*\b(do|doing|going|today|yesterday|week|month|sales)\b/, /\b(sales|takings|revenue|turnover)\b/, /\bhow much\b.*\b(sold|sell|sells)\b/, /\bhow much\b.*\b(we|us|i|the (shop|store|business))\b.*\b(make|made|take|took|taken|earn|earned|turn(ed)? over)\b/, /\bhow much\b.*\b(bought|buy|buys|spent|spend|ordered)\b.*\b(from us|with us|here)\b|\bhow much (has|have|did|does|do) .+ (bought|buy|spent|spend|ordered)\b/, /\bwhat\b.*\b(did we sell|have we sold|sold)\b/, /\bhow('?s| is) (business|today|the day)\b/, /\bhow many (orders|sales)\b(?!.*\b(late|unpaid|open|waiting|left|out)\b)/, /\b(any|new|how many) new orders?\b/, /\bbusy (today|this week|this month|yesterday)\b/, /\btotal (for|of) (today|yesterday|this|last)\b/]
const VI = [/\bdoanh (thu|so)\b/, /\bban (duoc|sao roi|ra sao|bao nhieu|the nao|hang the nao)\b/, /\b(ban cho|mua|dat)\b.*\bbao nhieu\b/, /^(hom nay|hom qua|tuan nay|thang nay)( (shop|tiem|quan|cua hang|cong ty|minh|ta|viec|lam an))* (the nao|ra sao|sao roi)\b/, /\b(buon ban|kinh doanh)\b/, /\bbao nhieu don\b(?!.*\b(tre|chua)\b)/, /\bdon (hang )?moi\b/]
/** How many, and not how much: open to whoever sees every order, though not what they come to together. */
const MANY = /\bhow many (orders|sales)\b|\b(any|new|how many) new orders?\b|\bbao nhieu don\b|\bdon (hang )?moi\b/
const against = (now: Sold, was: Sold, asked: Asked, currency: string, en: string, vi: string): string => {
  const by = changeOf(now.cents, was.cents), w = <T,>(e: T, v: T) => pick(asked.lang, e, v), had = sum(was.cents, currency)
  if (by === undefined) return ''
  return by === 0 ? w(`The same as ${en}.`, `Bằng ${vi}.`) : w(`That is **${Math.abs(by)}% ${by > 0 ? 'more' : 'less'}** than ${en} (${had}).`, `**${by > 0 ? 'Tăng' : 'Giảm'} ${Math.abs(by)}%** so với ${vi} (${had}).`)
}
const back = (at: number, days: number) => { const day = new Date(at); day.setDate(day.getDate() - days); return day.getTime() }
/** The last seven days beside the seven before, day under day. */
export function weekBars({ box, lang }: Asked, currency: string, now: number): BarsPart | undefined {
  const { course, was: whole } = takingsOf(box.all('order'), currency, now, 'week'); let had = 0, gone = 0
  // The last day is not over, so the one before it is measured to the same hour as well.
  const bars = course.map(({ at, now: come = had, before }, n) => { const last = n === course.length - 1, mine = come - had, was = last ? whole.cents - gone : before - gone; had = come; gone = before; return { id: at, label: dayName(at, lang, 'narrow'), name: dayName(at, lang, 'long'), now: mine, was, nowSays: sum(mine, currency) + (last && dayKey(now) === at ? pick(lang, ' so far', ' đến giờ') : ''), wasSays: sum(was, currency) } })
  return bars.some((one) => one.now || one.was) ? { is: 'bars', label: pick(lang, 'Last seven days', 'Bảy ngày qua'), names: { now: pick(lang, 'These seven days', 'Bảy ngày này'), was: pick(lang, 'The seven before', 'Bảy ngày trước') }, bars } : undefined
}
export const sales: Answers = {
  id: 'sales', who: ['customer', 'person'], place: 'orders', kinds: ['order'], whole: (plain) => ({ kinds: ['order'], ...(MANY.test(plain) ? {} : { takings: true }), own: OWN_ORDERS }), at: ['home', 'numbers', 'today'],
  is: (plain, vi) => !/\b(profit|margin|loi nhuan|lai)\b/.test(plain) && (EN.some((one) => one.test(plain)) || (vi && VI.some((one) => one.test(plain)))),
  offer: ({ box, lang, now }) => { const currency = ownMoney(box), { sold } = takingsOf(box.all('order'), currency, now, 'day'); return sold.many ? { words: pick(lang, 'How are we doing today?', 'Hôm nay bán thế nào?'), line: pick(lang, `${sum(sold.cents, currency)} so far`, `${sum(sold.cents, currency)} đến giờ`) } : undefined },
  answer: (asked) => {
    if (MANY.test(asked.plain) && partOf(asked.box, asked.me, { kinds: ['order'], takings: true, own: OWN_ORDERS })?.is === 'closed') return howMany(asked)
    const at = whenIn(asked.plain, asked.today); if (asked.about || asked.named || (at && !usual(at, asked.today))) return ofThen(asked, at ?? { is: 'period', one: periodAt('month', asked.today) })
    return ofNow(asked)
  },
}
/** What was sold in a time that is asked for, as far as it has come, and what brought it in: the first page's own sum, month by month where it is longer than one. */
export function soldIn(orders: Order[], currency: string, of: When, { until }: Pick<Days, 'until'>, now: number) {
  const out = { cents: 0, many: 0, others: 0, best: new Map<string, Best>() }, end = (day: string) => Math.min(now, dayAt(dayOn(day, 1)) - 1)
  for (const [last, how] of of.is === 'period' ? monthsIn(of.one).filter((each) => each.from <= until).map((each): [string, Span] => [each.until < until ? each.until : until, 'month']) : [[until, of.is] as [string, Span]]) { const { sold, best, others } = takingsOf(orders, currency, end(last), how); out.cents += sold.cents; out.many += sold.many; out.others += others; for (const one of best) { const had = out.best.get(one.id); out.best.set(one.id, had ? { ...one, many: had.many + one.many, cents: had.cents + one.cents } : one) } }
  return out
}
/** What the first page counts too: today and yesterday, the last seven days, this month. */
const usual = (at: When, today: string) => (at.is === 'day' ? at.day === today || at.day === dayOn(today, -1) : at.is === 'week' ? !at.back : at.one.id === periodAt('month', today).id)
function ofNow(asked: Asked): Answer {
    const { box, lang, plain, now } = asked, w = <T,>(en: T, vi: T) => pick(lang, en, vi), currency = ownMoney(box), orders = box.all('order')
    const yesterday = /\b(yesterday|hom qua)\b/.test(plain), today = /\b(today|hom nay)\b/.test(plain), span: Span = yesterday || today ? 'day' : /\b(month|thang)\b/.test(plain) ? 'month' : /\b(week|tuan)\b/.test(plain) ? 'week' : 'day'
    // The whole of yesterday is measured to its last moment.
    const at = yesterday ? dayAt(dayKey(back(now, 0))) - 1 : now, { sold, was, best, others } = takingsOf(orders, currency, at, span), many = count(sold.many, w('order|orders', 'đơn'), lang)
    const lines: string[] = []
    if (span === 'day') {
      const day = yesterday ? w('yesterday', 'hôm qua') : w('today', 'hôm nay'), last = takingsOf(orders, currency, back(at, 7), 'day').sold, named = dayName(dayKey(back(at, 7)), lang, 'long')
      lines.push(sold.many ? w(`**${sum(sold.cents, currency)}** ${yesterday ? 'came in' : 'so far'} ${day}, from ${many}. ${last.cents > 0 ? against(sold, last, asked, currency, `last ${named}${yesterday ? '' : ' by this hour'}`, '') : `Last ${named} had nothing ${yesterday ? 'all day' : 'yet at this hour'}.`}`, `${yesterday ? 'Hôm qua' : 'Hôm nay đến giờ'} được **${sum(sold.cents, currency)}** từ ${many}. ${last.cents > 0 ? against(sold, last, asked, currency, '', `${named} tuần trước${yesterday ? '' : ' cùng giờ'}`) : `${named} tuần trước ${yesterday ? 'cả ngày' : 'giờ này'} chưa bán được gì.`}`).trim() : w(`Nothing ${yesterday ? 'was sold yesterday' : 'is sold yet today'}.${last.many && !yesterday ? ` By this hour last ${named} it was ${sum(last.cents, currency)}.` : ''}`, `${yesterday ? 'Hôm qua không bán được đơn nào' : 'Hôm nay chưa bán được đơn nào'}.${last.many && !yesterday ? ` Giờ này ${named} tuần trước là ${sum(last.cents, currency)}.` : ''}`))
      const week = takingsOf(orders, currency, at, 'week'), by = changeOf(week.sold.cents, week.was.cents)
      if (week.sold.many) lines.push(w(`The last seven days came to ${sum(week.sold.cents, currency)}${by === undefined ? '' : by === 0 ? ', the same as the seven before' : `, ${Math.abs(by)}% ${by > 0 ? 'more' : 'less'} than the seven before`}.`, `Bảy ngày qua được ${sum(week.sold.cents, currency)}${by === undefined ? '' : by === 0 ? ', bằng bảy ngày trước' : `, ${by > 0 ? 'tăng' : 'giảm'} ${Math.abs(by)}% so với bảy ngày trước`}.`))
    } else lines.push(sold.many ? w(`**${sum(sold.cents, currency)}** ${span === 'week' ? 'in the last seven days' : 'so far this month'}, from ${many}. ${against(sold, was, asked, currency, span === 'week' ? 'the seven days before' : 'last month by this day', '')}`, `${span === 'week' ? 'Bảy ngày qua' : 'Tháng này đến nay'} được **${sum(sold.cents, currency)}** từ ${many}. ${against(sold, was, asked, currency, '', span === 'week' ? 'bảy ngày trước đó' : 'tháng trước cùng kỳ')}`).trim() : w('Nothing was sold in that time.', 'Không bán được đơn nào trong thời gian đó.'))
    if (others) lines.push(w(`${count(others, 'order|orders', lang)} in other money ${others === 1 ? 'is' : 'are'} not in these sums.`, `${others} đơn bằng loại tiền khác không nằm trong số này.`))
    const bars = span === 'month' ? undefined : weekBars(asked, currency, at), top = best.slice(0, 3).flatMap((one) => { const row = box.one('row', one.id); return row ? [{ id: one.id, title: asked.nameOf(one.id), line: w(`${formatNumber(one.many)} sold`, `đã bán ${formatNumber(one.many)}`), value: sum(one.cents, currency), href: to('tables', row.table, 'row', row.id) }] : [] })
    return { say: lines.join('\n'), parts: [...(bars ? [bars] : []), ...(top.length ? [{ is: 'rows' as const, label: w('Brought in most', 'Doanh thu cao nhất'), rows: top }] : [])], read: [{ what: w('order|orders', 'đơn hàng'), n: orders.length }], from: [{ id: 'orders', title: w('Orders', 'Đơn hàng'), href: to('orders') }] }
}
/** The count alone, without a word of money. */
function howMany(asked: Asked): Answer {
  const { box, lang, plain, today, now, about, named } = asked, w = <T,>(en: T, vi: T) => pick(lang, en, vi), when = whenIn(plain, today) ?? { is: 'day' as const, day: today }, said = saysWhen(when, today, lang, (day) => `${dayName(day, lang, 'long')} ${dayWords(day)}`), Then = said.then.replace(/^./, (one) => one.toUpperCase())
  const all = box.all('order').filter((one) => theirs(about, one, one) && (!named || sellerOf(one) === named.id)), sold = soldIn(all, ownMoney(box), when, daysOf(when, today), now), n = sold.many + sold.others, from = [{ id: 'orders', title: w('Orders', 'Đơn hàng'), href: to('orders') }]
  const whose = about ? w(` from ${about.name}`, ` của ${about.name}`) : named ? w(` by ${named.id === asked.me.id ? 'you' : named.name}`, ` do ${named.id === asked.me.id ? 'bạn' : named.name} bán`) : ''
  return { say: n ? w(`**${count(n, 'order|orders', lang)}**${whose} ${said.then}.`, `${Then} có **${n} đơn**${whose}.`) : w(`No order${whose} ${said.then}.`, `${Then} chưa có đơn nào${whose}.`), read: [{ what: w('order|orders', 'đơn hàng'), n: all.length }], from }
}
/** Any other time, or one customer, or what one of us sold: the same count, taken over those days and those orders. */
function ofThen(asked: Asked, when: When): Answer {
  const { box, lang, now, today, about, named } = asked, w = <T,>(en: T, vi: T) => pick(lang, en, vi), currency = ownMoney(box), said = saysWhen(when, today, lang, (day) => `${dayName(day, lang, 'long')} ${dayWords(day)}`), span = daysOf(when, today)
  const all = box.all('order').filter((one) => theirs(about, one, one) && (!named || sellerOf(one) === named.id)), from = [{ id: 'orders', title: w('Orders', 'Đơn hàng'), href: to('orders') }], read = [{ what: w('order|orders', 'đơn hàng'), n: all.length }]
  const start = when.is === 'period' ? when.one.from : span.from; if (start > today) return { say: w(`Nothing can be said about ${said.then.replace(/^on /, '')} yet: it is still to come.`, `Chưa nói được gì về ${said.then}: vẫn chưa đến.`), from }
  const mine = all.map((one) => ({ one, at: soldAt(one) })).filter((each): each is { one: Order; at: number } => each.at !== undefined && each.at <= now).sort((a, z) => a.at - z.at), first = mine[0] && dayKey(mine[0].at), end = (day: string) => Math.min(now, dayAt(dayOn(day, 1)) - 1)
  const sums = (of: When, { until }: Days) => soldIn(mine.map(({ one }) => one), currency, of, { until }, now)
  const sold = sums(when, span), had: [When, Days] = when.is === 'day' ? [{ is: 'day', day: dayOn(when.day, -7) }, { from: dayOn(when.day, -7), until: dayOn(when.day, -7) }] : when.is === 'week' ? [{ ...when, from: dayOn(when.from, -7), until: dayOn(when.until, -7) }, { from: dayOn(when.from, -7), until: dayOn(when.until, -7) }] : [{ is: 'period', one: step(when.one, -1) }, asMuchOf(step(when.one, -1), when.one, today)]
  // A day that still runs is not held against a whole one, and a time before the first order here is not a bad month.
  const was = first && first <= had[1].from && !(when.is === 'day' && said.going) ? sums(...had) : undefined, by = was && changeOf(sold.cents, was.cents), many = count(sold.many, w('order|orders', 'đơn'), lang), money = `**${sum(sold.cents, currency)}**`, you = named?.id === asked.me.id, who = about?.name ?? (you ? w('You', 'Bạn') : named?.name), lines: string[] = [], Then = said.then.replace(/^./, (one) => one.toUpperCase())
  const last = mine.at(-1), lastSays = last && w(`The last order was ${last.one.number}, on ${dayWords(dayKey(last.at))}.`, `Đơn gần nhất là ${last.one.number}, ngày ${dayWords(dayKey(last.at))}.`)
  if (!sold.many) lines.push([about ? w(`${who} bought nothing ${said.then}.`, `${Then} ${who} chưa mua gì.`) : named ? w(`Nothing is down as sold by ${you ? 'you' : who} ${said.then}.`, `${Then} chưa có đơn nào do ${you ? 'bạn' : who} bán.`) : w(`Nothing was sold ${said.then}.`, `${Then} không bán được đơn nào.`), who ? lastSays : first && first > span.until ? w(`The first order in here is of ${dayWords(first, true)}.`, `Đơn đầu tiên ở đây là ngày ${dayWords(first, true)}.`) : ''].filter(Boolean).join(' '))
  else {
    const than = by === undefined ? '' : by === 0 ? w(`The same as ${said.before}.`, `Bằng ${said.before}.`) : w(`That is **${Math.abs(by)}% ${by > 0 ? 'more' : 'less'}** than ${said.before} (${sum(was!.cents, currency)}).`, `**${by > 0 ? 'Tăng' : 'Giảm'} ${Math.abs(by)}%** so với ${said.before} (${sum(was!.cents, currency)}).`)
    lines.push([about ? w(`${who} bought for ${money} ${said.then}, in ${many}.`, `${Then} ${who} đã mua ${money} trong ${many}.`) : named ? w(`${who} sold for ${money} ${said.then}, in ${many}.`, `${Then} ${you ? 'bạn' : who} bán được ${money} từ ${many}.`) : w(`${money} ${said.then}, from ${many}.`, `${Then} được ${money} từ ${many}.`), than].filter(Boolean).join(' '))
    if (!who && first && first > start) lines.push(w(`That is counted from ${dayWords(first, true)}, the day of the first order in here.`, `Tính từ ngày ${dayWords(first, true)}, ngày của đơn đầu tiên ở đây.`))
  }
  if (sold.others) lines.push(w(`${count(sold.others, 'order|orders', lang)} in other money ${sold.others === 1 ? 'is' : 'are'} not in this sum.`, `${sold.others} đơn bằng loại tiền khác không nằm trong số này.`))
  const orders = mine.filter(({ at }) => { const day = dayKey(at); return day >= span.from && day <= span.until }).reverse(), shown = orders.length ? orders : last ? [last] : []
  const rows: RowsPart | undefined = about ? { is: 'rows', ...firstOf(lang, shown, 5, ({ one, at }) => [{ id: one.id, title: one.number, line: dayWords(dayKey(at)), value: sum(worthOf(one), one.currency), href: to('orders', one.id) }], { href: to('orders'), vi: 'đơn', sum: (left) => [...new Set(left.map(({ one }) => one.currency))].map((each) => sum(left.reduce((n, { one }) => (one.currency === each ? n + worthOf(one) : n), 0), each)).join(' + ') }) } : { is: 'rows', label: w('Brought in most', 'Doanh thu cao nhất'), rows: [...sold.best.values()].sort((a, z) => z.cents - a.cents).slice(0, 3).flatMap((one) => { const row = box.one('row', one.id); return row ? [{ id: one.id, title: asked.nameOf(one.id), line: w(`${formatNumber(one.many)} sold`, `đã bán ${formatNumber(one.many)}`), value: sum(one.cents, currency), href: to('tables', row.table, 'row', row.id) }] : [] }) }
  return { say: lines.join('\n'), parts: rows.rows.length ? [rows] : [], read, from }
}
