// origin: siso build. What the first page of a business that sells says, and its large sums short: "$12.4K", with every cent of it in the title.
import { getLocale, intlLocale, dateFormat, numberFormat } from '@siso-blocks/ui'
import type { PayWay } from '../base/model.ts'
import { minor } from '../money/sums.ts'
import { minorDigits } from '@siso-blocks/bos'
import { dayStart, words } from '../base/words.ts'

export const useT = words(
  { title: 'Today', sold: 'Sold', sales: 'sale|sales', basis: 'before returns, ex tax', soon: 'Being worked out', s_last: 'Yesterday', s_day: 'Today', s_week: '7 days', s_month: 'This month', up_last: '{n}% more than the day before', down_last: '{n}% less than the day before', up_day: '{n}% more than yesterday by now', down_day: '{n}% less than yesterday by now', up_week: '{n}% more than the 7 days before', down_week: '{n}% less than the 7 days before', up_month: '{n}% more than last month by now', down_month: '{n}% less than last month by now', same: 'As much as before', b_last: 'The day before', b_day: 'Yesterday', b_week: 'Before', b_month: 'Last month', line: 'How the sales grew', best: 'Brings in most', pieces: 'sold', orders_all: 'Orders', finish: 'Done', undo: 'Undo', came: 'Money in today', cameLast: 'Money in yesterday', owed: 'Customers owe, late', out: 'Sold out', orders: 'order|orders', bills: 'invoice|invoices', who: 'customer|customers', low: 'nearly out', kinds: 'All on the shelf', none: 'Nothing yet', noneLate: 'Nobody is late', others: 'in other money',
    only: 'Only you', hands: 'By hand this week', rule: 'Make it a rule', times: 'time|times', added: 'Added', toCustomers: 'To customers',
    waits: 'Waits for your yes', all: 'All', clear: 'Nothing waits for you.', now: 'now', m: 'min', h: 'hour|hours', d: 'day|days',
    todo: 'Orders for today', allOrders: 'Open orders', first: 'No order yet', begin: 'The first order stands here, and the figures above begin with it.', newOrder: 'New order', toTill: 'Open the till', confirm: 'To confirm', make: 'To make ready', hand: 'To hand over',
    eye: 'Needs an eye', calm: 'Nothing stands out.', e_late: 'order is late|orders are late', e_confirm: 'order to confirm|orders to confirm', e_spare: 'customer paid too much|customers paid too much', e_owe: 'handed over, not paid|handed over, not paid', e_order: 'thing nearly out|things nearly out', e_date: 'batch past its day soon|batches past their day soon', e_drawer: 'drawer is not counted|drawers are not counted', e_bills: 'bill to pay|bills to pay', e_wrong: 'problem is open|problems are open', since: 'since',
    mine: 'My tasks', task: 'New task', noTask: 'Nothing is yours to do.', more: 'All my tasks', late: '{n} late', today: 'Today', tomorrow: 'Tomorrow', in: 'in {n}',
    noSale: 'Nothing sold yet', noneToday: 'nothing sold yet today', pages: 'Pages', diary: 'In the calendar', calendar: 'Calendar', allDay: 'All day' },
  { title: 'Hôm nay', sold: 'Đã bán', sales: 'lượt bán', basis: 'trước hàng trả lại, chưa gồm thuế', soon: 'Đang tính', s_last: 'Hôm qua', s_day: 'Hôm nay', s_week: '7 ngày', s_month: 'Tháng này', up_last: 'Tăng {n}% so với hôm kia', down_last: 'Giảm {n}% so với hôm kia', up_day: 'Tăng {n}% so với cùng giờ hôm qua', down_day: 'Giảm {n}% so với cùng giờ hôm qua', up_week: 'Tăng {n}% so với 7 ngày trước', down_week: 'Giảm {n}% so với 7 ngày trước', up_month: 'Tăng {n}% so với cùng kỳ tháng trước', down_month: 'Giảm {n}% so với cùng kỳ tháng trước', same: 'Bằng lần trước', b_last: 'Hôm kia', b_day: 'Hôm qua', b_week: 'Trước đó', b_month: 'Tháng trước', line: 'Bán được bao nhiêu', best: 'Bán được nhiều tiền nhất', pieces: 'đã bán', orders_all: 'Đơn hàng', finish: 'Xong', undo: 'Hoàn tác', came: 'Tiền vào hôm nay', cameLast: 'Tiền vào hôm qua', owed: 'Khách nợ quá hạn', out: 'Hết hàng', orders: 'đơn', bills: 'hoá đơn', who: 'khách', low: 'sắp hết', kinds: 'Đủ hàng trên kệ', none: 'Chưa có gì', noneLate: 'Không ai trễ hạn', others: 'bằng tiền khác',
    only: 'Chỉ mình bạn', hands: 'Làm tay tuần này', rule: 'Lập quy tắc', times: 'lần', added: 'Thêm', toCustomers: 'Gửi khách',
    waits: 'Chờ bạn duyệt', all: 'Tất cả', clear: 'Không có gì đang chờ bạn.', now: 'vừa xong', m: 'phút', h: 'giờ', d: 'ngày',
    todo: 'Đơn cần làm hôm nay', allOrders: 'Mở đơn hàng', first: 'Chưa có đơn nào', begin: 'Đơn đầu tiên sẽ nằm ở đây, và các con số phía trên bắt đầu từ nó.', newOrder: 'Đơn hàng mới', toTill: 'Mở quầy bán', confirm: 'Cần xác nhận', make: 'Cần làm', hand: 'Cần giao',
    eye: 'Cần để ý', calm: 'Mọi thứ đều ổn.', e_late: 'đơn đang trễ', e_confirm: 'đơn cần xác nhận', e_spare: 'khách trả thừa tiền', e_owe: 'đơn đã giao, chưa trả tiền', e_order: 'mặt hàng sắp hết', e_date: 'lô sắp hết hạn dùng', e_drawer: 'ngăn tiền chưa đếm', e_bills: 'khoản cần trả', e_wrong: 'sự cố chưa xử lý', since: 'từ',
    mine: 'Việc của tôi', task: 'Thêm việc', noTask: 'Bạn không có việc nào.', more: 'Xem hết việc', late: 'Quá hạn {n}', today: 'Hôm nay', tomorrow: 'Ngày mai', in: 'còn {n}',
    noSale: 'Chưa bán được gì', noneToday: 'hôm nay chưa bán được gì', pages: 'Trang', diary: 'Trong lịch', calendar: 'Lịch', allDay: 'Cả ngày' },
)
export type Words = ReturnType<typeof useT>
export const WAYS: Record<'en' | 'vi', Record<PayWay, string>> = { en: { cash: 'cash', card: 'card', transfer: 'transfer', other: 'other' }, vi: { cash: 'tiền mặt', card: 'thẻ', transfer: 'chuyển khoản', other: 'khác' } }

/** As large type says it: whole under ten thousand, four figures of it above. */
export function short(cents: number, currency: string): string {
  const value = cents / 10 ** minorDigits(currency)
  return numberFormat(intlLocale(getLocale()), { style: 'currency', currency, currencyDisplay: 'narrowSymbol', ...(Math.abs(value) < 10_000 ? { maximumFractionDigits: 0 } : { notation: 'compact', maximumSignificantDigits: 4 }) }).format(value)
}
export const full = (cents: number, currency: string) => minor(cents, currency, true)
/** Under a line only the day and the month, or the hour. */
export const dayMonth = (at: number) => dateFormat(intlLocale(getLocale()), { day: 'numeric', month: 'short' }).format(at)
export const weekday = (at: number) => dateFormat(intlLocale(getLocale()), { weekday: 'short' }).format(at)
export const hourWords = (hour: number) => dateFormat(intlLocale(getLocale()), { hour: 'numeric', minute: '2-digit' }).format(new Date(2026, 0, 1, hour))
export const longDay = (at: number) => dateFormat(intlLocale(getLocale()), { weekday: 'long', day: 'numeric', month: 'long' }).format(dayStart(at))
export const shortDay = (at: number) => dateFormat(intlLocale(getLocale()), { day: 'numeric', month: 'short' }).format(at)
