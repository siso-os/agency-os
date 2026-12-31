// origin: siso build. The next step of an order in words, what it still wants, and what the press does: the page and the list have the same button.
import { formatNumber } from '@siso-blocks/ui'
import type { Box } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import type { Lang, Order } from '../base/model.ts'
import { go, words } from '../base/words.ts'
import { exact } from '../till/said.ts'
import { onTo } from '../trade/acts.ts'
import { billFor, type Next, stopSays } from '../order-rules/door.ts'
import { type Stop } from '../order-rules/api.ts'
import { fill } from './said.ts'

export const useNextWords = words(
  { confirmed: 'Confirm', ready: 'It is ready', over: 'Hand over', give: 'Give money back', pay: 'Take payment', bill: 'Make invoice', send: 'Send the invoice', buy: 'Buy what is missing', way: 'See the parcel', lines: 'It needs a name for each line, and how many.', money: '{sum} has to be here first.', name: 'They have not put their name to it yet.', goods: 'Not here yet: {what}.', none: 'Nothing is on its way.', comes: 'It is on its way.', brings: '{n} brings it.', noMoney: 'Money first', noGoods: 'Goods missing', noName: 'Not signed yet' },
  { confirmed: 'Xác nhận', ready: 'Đã làm xong', over: 'Giao hàng', give: 'Trả lại tiền', pay: 'Nhận tiền', bill: 'Lập hoá đơn', send: 'Gửi hoá đơn', buy: 'Mua phần còn thiếu', way: 'Xem kiện hàng', lines: 'Mỗi dòng cần tên và số lượng.', money: 'Cần nhận {sum} trước.', name: 'Khách chưa ký.', goods: 'Chưa có: {what}.', none: 'Chưa có gì đang về.', comes: 'Hàng đang về.', brings: '{n} sẽ mang về.', noMoney: 'Cần tiền trước', noGoods: 'Thiếu hàng', noName: 'Chưa ký' },
)
type T = ReturnType<typeof useNextWords>
/** What it still wants, as one sentence. Where a purchase brings it, that is said beside it with its door. */
export function missingSays(t: T, next: Next, order: Order, lang: Lang): string {
  const one = next.missing; if (!one) return ''
  if (one.is === 'lines') return t.lines
  if (one.is === 'money') return fill(t.money, { sum: exact(one.cents, order.currency) })
  if (one.is === 'name') return t.name
  if (one.is === 'shelf') return stopSays('shelf', lang)
  return `${fill(t.goods, { what: one.things.map((each) => `${formatNumber(each.n)} × ${each.words}`).join(', ') })}${one.buy ? '' : ` ${one.comes ? t.comes : t.none}`}`
}
/** The same in two words, for a row. */
export const missingShort = (t: T, next: Next): string => ({ lines: '', money: t.noMoney, name: t.noName, goods: t.noGoods, shelf: t.noGoods })[next.missing?.is ?? 'lines']
/** Whether this person buys for one sale by hand, on that sale's own page. Everybody else buys for the shelf. */
function buysForSale(box: Box): boolean {
  const house = box.one('house', 'house'), me = box.one('person', box.me), may = house?.settings?.rules?.buyToSell
  return !!house?.sellingPolicy?.manualBuying && !!me && (isOwner(me) || !may || !!me.roles?.some((id) => may.includes(id)))
}
/** Does it, or goes to where it is done. Gives why not. */
export function doNext(box: Box, order: Order, next: Next): Stop | undefined {
  switch (next.does) {
    case 'confirmed': case 'ready': case 'over': return onTo(box, order.id, next.does)
    case 'bill': go('money', box.put('bill', billFor(box, order)).id); return undefined
    case 'send': go('money', next.at); return undefined
    case 'buy': if (buysForSale(box)) go('orders', 'supplier', order.id); else go('buying', 'order', next.at); return undefined
    case 'way': go('deliver', 'at', next.at); return undefined
    default: go('orders', order.id, next.does); return undefined
  }
}
