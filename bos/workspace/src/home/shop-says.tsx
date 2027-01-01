// origin: siso build. What stands beside each money figure on the first page: what it is measured against, in words with a short form for a phone, and what each
// moment on its picture was. Only words: the figures are counted in ./today.ts and drawn in ./shop.tsx.
import { KpiWords, minorDigits } from '@siso-blocks/bos'
import { dateFormat, formatDongShort, getLocale, intlLocale, numberFormat } from '@siso-blocks/bos/ui'
import { words } from '../base/words.ts'
import { full, short } from '../today/say.ts'
import type { ShopMoneyTile } from './today.ts'

export const useShopWords = words(
  { best: 'Sold best this week', times: 'sold', money: 'Business money', today: 'Today\u2019s sales', month: 'This month’s sales', basis: 'Sales are orders and invoices, before returns, ex tax.', cash: 'Cash & bank', owed: 'Overdue debts',
    vsToday: 'vs last {day} by now', vsTodayS: 'vs last {day}', vsMonth: 'vs {month} by now', vsMonthS: 'vs {month}', xToday: 'last {day} by now', xTodayS: 'last {day}', xMonth: '{month} by now', xMonthS: '{month}', times_: '{n}x', wasToday: '{sum} by now last {day}', wasTodayS: '{sum} last {day}', wasMonth: '{sum} by now in {month}', wasMonthS: '{sum} in {month}', vsCash: 'vs a week ago', vsCashS: 'in a week', sale: '{n} sale', sales: '{n} sales', same: 'Same', eve: 'Yesterday: {sum}', eveOn: '{day}: {sum}',
    on: '{day}: {sum}', now: 'Now: {sum}', late1: '1 invoice, {days} late', late: '{n} invoices, most {age} late', lateAll: '{n} invoices, {age} late', lateS: '{n}, most {age}', lateAllS: '{n}, {age}', day: '{n} day', days: '{n} days', upTo: 'up to {n} days', between: '{from} to {n} days', over: 'over {n} days', nobody: 'Nobody is late' },
  { best: 'Bán chạy tuần này', times: 'đã bán', money: 'Tiền của tiệm', today: 'Doanh thu hôm nay', month: 'Doanh thu tháng này', basis: 'Doanh thu gồm đơn hàng và hoá đơn, trước hàng trả lại, chưa gồm thuế.', cash: 'Tiền mặt & ngân hàng', owed: 'Nợ quá hạn',
    vsToday: 'so với cùng giờ {day} trước', vsTodayS: 'so với {day} trước', vsMonth: 'so với cùng kỳ {month}', vsMonthS: 'so với {month}', xToday: 'cùng giờ {day} trước', xTodayS: '{day} trước', xMonth: 'cùng kỳ {month}', xMonthS: '{month}', times_: 'gấp {n} lần', wasToday: 'Cùng giờ {day} trước: {sum}', wasTodayS: '{sum} {day} trước', wasMonth: 'Cùng kỳ {month}: {sum}', wasMonthS: '{sum} {month}', vsCash: 'so với tuần trước', vsCashS: 'trong tuần', sale: '{n} đơn', sales: '{n} đơn', same: 'Không đổi', eve: 'Hôm qua: {sum}', eveOn: '{day}: {sum}',
    on: '{day}: {sum}', now: 'Lúc này: {sum}', late1: '1 khoản, trễ {days}', late: '{n} khoản, phần lớn trễ {age}', lateAll: '{n} khoản, trễ {age}', lateS: '{n}, đa số {age}', lateAllS: '{n}, {age}', day: '{n} ngày', days: '{n} ngày', upTo: 'đến {n} ngày', between: '{from} đến {n} ngày', over: 'hơn {n} ngày', nobody: 'Không ai trễ hạn' },
)
const put = (words: string, all: Record<string, string | number>) => words.replace(/\{(\w+)\}/g, (_, key: string) => String(all[key]))
const write = (options: Intl.DateTimeFormatOptions) => (at: number) => dateFormat(intlLocale(getLocale()), options).format(at)
/** In the middle of a sentence Vietnamese writes them small. */
const viet = () => getLocale().startsWith('vi'), small = (name: string) => (viet() ? name.charAt(0).toLowerCase() + name.slice(1) : name)
const dayName = write({ weekday: 'short' }), monthName = (at: number) => write({ month: viet() ? 'long' : 'short' })(at), dayShort = write({ weekday: 'short', day: 'numeric', month: 'short' })
/** A sum whole as long as it is one glance long; longer ones as the house shortens them. */
export function glance(cents: number, currency: string): string {
  const whole = numberFormat(intlLocale(getLocale()), { style: 'currency', currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(cents / 10 ** minorDigits(currency))
  return whole.length <= 12 ? whole : currency === 'VND' ? formatDongShort(cents) : short(cents, currency)
}
/** What stands beside the figure: all of the sum, what it is measured against in words, and what each moment on its picture was. */
export const saysOf = (one: ShopMoneyTile, t: ReturnType<typeof useShopWords>, currency: string) => ({ full: full(one.cents, currency), ...beside(one, t, currency) })
function beside(one: ShopMoneyTile, t: ReturnType<typeof useShopWords>, currency: string) {
  const sum = (cents: number) => glance(cents, currency), { was, late, line } = one, two = (words: string, brief: string, all: Record<string, string | number>) => <KpiWords words={put(words, all)} brief={put(brief, all)} />
  if (one.id === 'owed') {
    if (!late) return { secondary: t.nobody }
    const days = put(late.days === 1 ? t.day : t.days, { n: late.days })
    if (late.papers === 1) return { secondary: put(t.late1, { days }) }
    const most = late.ages.reduce((best, each, n) => (each.cents > late.ages[best]!.cents ? n : best), 0), { until, cents } = late.ages[most]!, from = most ? late.ages[most - 1]!.until! : 0, age = until ? put(from ? t.between : t.upTo, { from: from + 1, n: until }) : put(t.over, { n: from }), all = cents === one.cents
    return { secondary: two(all ? t.lateAll : t.late, all ? t.lateAllS : t.lateS, { n: late.papers, age }) }
  }
  const points = line?.map((at, n) => (n === line.length - 1 ? put(t.now, { sum: sum(at.cents) }) : put(t.on, { day: dayShort(at.at), sum: sum(at.cents) })))
  // Days stand apart, a bar each; a month grows, a line over the one before; a balance stands until it is changed, in steps.
  const picture = one.id === 'today' ? { parts: line?.map((at, n) => ({ value: at.cents, words: points![n]!, now: n === line.length - 1 })) } : { series: line?.map((at) => at.cents), points, under: one.under, steps: one.id === 'cash' }
  const many = one.many ? { secondary: put(one.many === 1 ? t.sale : t.sales, { n: one.many }) } : {}
  if (one.eve) return { ...picture, secondary: put(one.eve.ago === 1 ? t.eve : t.eveOn, { day: dayShort(one.eve.at), sum: sum(one.eve.cents) }) }
  if (!was) return { ...picture, ...many }
  const names = { day: small(dayName(was.at)), month: small(monthName(was.at)), sum: sum(was.cents) }, today = one.id === 'today'
  if (one.id === 'cash') { const by = one.cents - was.cents; return { ...picture, previous: was.cents, changeLabel: by ? `${by > 0 ? '+' : '−'}${sum(Math.abs(by))}` : t.same, against: two(t.vsCash, t.vsCashS, names) } }
  if (was.percent === undefined) return { ...picture, ...(was.cents ? { secondary: two(today ? t.wasToday : t.wasMonth, today ? t.wasTodayS : t.wasMonthS, names) } : many) }
  // More than twice as much is said as people say it.
  if (was.percent > 100) return { ...picture, previous: was.cents, changeLabel: put(t.times_, { n: numberFormat(intlLocale(getLocale()), { maximumFractionDigits: 1 }).format(one.cents / was.cents) }), against: two(today ? t.xToday : t.xMonth, today ? t.xTodayS : t.xMonthS, names) }
  return { ...picture, previous: was.cents, changeLabel: was.percent ? `${was.percent > 0 ? '+' : '−'}${Math.abs(was.percent)}%` : t.same, against: two(today ? t.vsToday : t.vsMonth, today ? t.vsTodayS : t.vsMonthS, names) }
}
