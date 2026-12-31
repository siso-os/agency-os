// origin: siso build. A receipt, line by line, read off the sale and what was paid for it. One list of rows for the screen, for the 80 mm paper and
// for the page a phone opens (`server/web.ts`), so they never say three different things.
import { minorDigits } from '@siso-blocks/bos'
import { normalizeLocaleTag, resolveLang, type LocaleCode } from '../base/kind.ts'
import type { Drawer, House, Lang, Order, Payment } from '../base/model.ts'
import { backOf, sumOf } from '../order-rules/order.ts'
import { standingIn, type Pot } from '../order-rules/pay.ts'
import { wayWords } from '../order-rules/words.ts'
import { differs, type TillDay } from './drawer.ts'
import { changeOf } from './pay.ts'
import type { Handed } from './trade-in.ts'

export interface SlipRow { kind: 'line' | 'more' | 'sum' | 'total' | 'rule'; left: string; right?: string }
export interface Slip { name: string; head: string[]; title: string; when: string; by: string; rows: SlipRow[]; foot: string }
const SAYS: Record<Lang, Record<'receipt' | 'each' | 'less' | 'came' | 'off' | 'total' | 'tax' | 'inside' | 'change' | 'rounding' | 'back' | 'owes' | 'old' | 'thanks', string>> = {
  en: { receipt: 'Receipt', each: 'each', less: 'less', came: 'came back', off: 'Taken off', total: 'Total', tax: 'Tax', inside: 'of it tax', change: 'Change', rounding: 'Rounded', back: 'Given back', owes: 'Still to pay', old: 'Handed in', thanks: 'Thank you' },
  vi: { receipt: 'Hoá đơn bán lẻ', each: 'mỗi cái', less: 'giảm', came: 'đã trả lại', off: 'Giảm giá', total: 'Tổng cộng', tax: 'Thuế', inside: 'trong đó thuế', change: 'Tiền thối', rounding: 'Làm tròn', back: 'Đã trả lại khách', owes: 'Còn phải trả', old: 'Thu đồ cũ', thanks: 'Cảm ơn quý khách' },
}
/** An amount as it stands on a till: with its cents, also when there are none. */
export const sumIn = (currency: string, lang: LocaleCode) => { const digits = minorDigits(currency), how = new Intl.NumberFormat(normalizeLocaleTag(lang), { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: digits, maximumFractionDigits: digits }); return (n: number) => how.format(n / 10 ** digits).replace('-', '−') }
export function slipOf(house: Pick<House, 'name' | 'head' | 'till' | 'zone'>, order: Order, pot: Pick<Pot, 'entries' | 'owes'>, rawLang: LocaleCode, by = '', /** What was handed in for a payment. */ handed?: Handed): Slip {
  const lang = resolveLang(rawLang), intl = normalizeLocaleTag(rawLang), t = SAYS[lang], sum = sumIn(order.currency, rawLang), count = (n: number) => new Intl.NumberFormat(intl, { maximumFractionDigits: 3 }).format(n), sums = sumOf(order), ways = wayWords(lang), rows: SlipRow[] = [], at = order.steps.find((one) => one.to === 'over')?.at ?? order.at
  order.lines.forEach((line, n) => {
    const { full, cut } = sums.lines[n]!, back = backOf(order, line.id)
    rows.push({ kind: 'line', left: line.count === 1 ? line.words : `${count(line.count)} × ${line.words}`, right: sum(full - cut) })
    if (line.count !== 1) rows.push({ kind: 'more', left: `${sum(line.price)} ${Number.isInteger(line.count) ? t.each : '/ kg'}` })
    if (cut) rows.push({ kind: 'more', left: `${t.less} ${line.off && 'percent' in line.off ? `${line.off.percent}%` : sum(cut)}` })
    if (line.note) rows.push({ kind: 'more', left: line.note })
    if (back) rows.push({ kind: 'more', left: `${count(back)} ${t.came}` })
  })
  const less = sums.lines.reduce((n, one) => n + one.share, 0), taxed = sums.rates.filter((one) => one.tax)
  rows.push({ kind: 'rule', left: '' })
  if (less) rows.push({ kind: 'sum', left: order.off && 'percent' in order.off ? `${t.off} ${order.off.percent}%` : t.off, right: `−${sum(less)}` })
  if (!order.taxIn) for (const one of taxed) rows.push({ kind: 'sum', left: `${t.tax} ${one.rate}%`, right: sum(one.tax) })
  rows.push({ kind: 'total', left: t.total, right: sum(sums.all) })
  if (order.taxIn) for (const one of taxed) rows.push({ kind: 'more', left: `${t.inside} ${one.rate}%`, right: sum(one.tax) })
  const wayOf = (one: Payment) => { const old = handed?.(one); return old ? `${t.old}: ${old}` : ways[one.way] }
  const paid = standingIn(pot.entries), round = paid.reduce((n, one) => n + (one.dir === 'in' ? 1 : -1) * (one.round ?? 0), 0), change = paid.reduce((n, one) => n + changeOf(one), 0), held = (one: Payment) => one.given ?? one.amount + (one.round ?? 0)
  if (paid.length) rows.push({ kind: 'rule', left: '' })
  if (round) rows.push({ kind: 'sum', left: t.rounding, right: `${round < 0 ? '−' : ''}${sum(Math.abs(round))}` })
  for (const one of paid) rows.push({ kind: 'sum', left: one.dir === 'in' ? wayOf(one) : `${t.back}, ${ways[one.way].toLowerCase()}`, right: one.dir === 'in' ? sum(held(one)) : `−${sum(held(one))}` })
  if (change) rows.push({ kind: 'sum', left: t.change, right: sum(change) })
  if (pot.owes) rows.push({ kind: 'total', left: t.owes, right: sum(pot.owes) })
  return { name: house.name, head: (house.head ?? '').split('\n').map((one) => one.trim()).filter(Boolean), title: `${t.receipt} ${order.number}`, when: new Intl.DateTimeFormat(intl, { dateStyle: 'medium', timeStyle: 'short', timeZone: house.zone }).format(at), by, rows, foot: house.till?.foot?.trim() || t.thanks }
}

const DAY: Record<Lang, Record<'things' | 'day' | 'sales' | 'sold' | 'back' | 'tax' | 'start' | 'cash' | 'given' | 'put' | 'out' | 'should' | 'count' | 'over' | 'short' | 'none' | 'open' | 'close', string>> = {
  en: { things: 'Old things, no money', day: 'The day at', sales: 'Sales', sold: 'Sold', back: 'Given back', tax: 'Tax', start: 'At the start', cash: 'Cash in', given: 'Cash given back', put: 'Put in', out: 'Taken out', should: 'Should be there', count: 'Counted', over: 'Too much', short: 'Missing', none: 'Difference', open: 'Opened', close: 'Closed' },
  vi: { things: 'Thu đồ cũ, không có tiền', day: 'Báo cáo kết ca', sales: 'Số đơn', sold: 'Đã bán', back: 'Đã trả lại khách', tax: 'Thuế', start: 'Lúc mở ca', cash: 'Tiền mặt vào', given: 'Tiền mặt trả lại', put: 'Thêm vào', out: 'Lấy ra', should: 'Phải có', count: 'Đã đếm', over: 'Thừa', short: 'Thiếu', none: 'Chênh lệch', open: 'Mở', close: 'Đóng' },
}
/** A closed day, for the folder: what was sold, what came in and what was counted. */
export function daySlip(house: Pick<House, 'name' | 'head' | 'zone'>, drawer: Drawer, day: TillDay, rawLang: LocaleCode, name: (who: string) => string): Slip {
  const lang = resolveLang(rawLang), intl = normalizeLocaleTag(rawLang), t = DAY[lang], sum = sumIn(drawer.currency, rawLang), ways = wayWords(lang), at = (time: number) => new Intl.DateTimeFormat(intl, { dateStyle: 'medium', timeStyle: 'short', timeZone: house.zone }).format(time), rule: SlipRow = { kind: 'rule', left: '' }, end = drawer.closed, gap = end && differs(end)
  const row = (left: string, n: number, less = false): SlipRow[] => (n ? [{ kind: 'sum', left, right: `${less ? '−' : ''}${sum(n)}` }] : [])
  return {
    name: house.name, head: (house.head ?? '').split('\n').map((one) => one.trim()).filter(Boolean), title: `${t.day} ${drawer.till}`, when: `${t.open} ${at(drawer.at)}`, by: '', foot: end ? `${t.close} ${at(end.at)}, ${name(end.by)}` : '',
    rows: [{ kind: 'sum', left: t.sales, right: String(day.sales.length) }, { kind: 'total', left: t.sold, right: sum(day.sold) }, ...day.rates.filter((one) => one.tax).map((one): SlipRow => ({ kind: 'more', left: `${t.tax} ${one.rate}%`, right: sum(one.tax) })), ...row(t.back, day.back, true), rule,
      ...day.ways.map((one): SlipRow => ({ kind: 'sum', left: ways[one.way], right: `${one.in < one.back ? '−' : ''}${sum(Math.abs(one.in - one.back))}` })), ...row(t.things, Math.abs(day.things), day.things < 0), rule,
      { kind: 'sum', left: t.start, right: sum(drawer.float) }, ...row(t.cash, day.cashIn), ...row(t.given, day.cashBack, true), ...drawer.moves.map((one): SlipRow => ({ kind: 'sum', left: `${one.dir === 'in' ? t.put : t.out}: ${one.why}`, right: `${one.dir === 'in' ? '' : '−'}${sum(one.amount)}` })),
      { kind: 'sum', left: t.should, right: sum(end ? end.expected : day.expected) }, ...(end ? [{ kind: 'total', left: t.count, right: sum(end.count) } satisfies SlipRow, { kind: 'sum', left: t[gap!.how], right: sum(gap!.by) } satisfies SlipRow, ...(end.why ? [{ kind: 'more', left: end.why } satisfies SlipRow] : [])] : [])],
  }
}
