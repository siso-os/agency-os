// origin: siso build. What the pages of the profit say, in both languages, and how a period is called.
import { getLocale, intlLocale, dateFormat, numberFormat } from '@siso-blocks/ui'
import { minorDigits } from '@siso-blocks/bos'
import type { Channel } from '../order-rules/sales.ts'
import { useHouse } from '../base/box.ts'
import { formatMetricValue, type MetricValue } from '../base/unknown-not-zero.ts'
import { words } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import type { Length, Period } from './period.ts'

export const useT = words(
  { title: 'Profit', report: 'Sales report', sales: 'What sold', checks: 'Check sales', costs: 'Costs', budget: 'Budget', ahead: 'Next weeks', closing: 'Close a month', moves: 'Move money', month: 'Month', quarter: 'Quarter', year: 'Year', before: 'Before', next: 'Next', more: 'More', all: 'All',
    earned: 'Earned on what sold', soldWord: 'Sold', soldNet: 'Sold, after returns', netWord: 'After returns', back: 'Came back', cost: 'What it cost us', blind: 'Cost not known', gain: 'Earned', share: 'Kept of a hundred', keeps: '{n} of every 100 stay with you', loses: 'It cost more than it brought in',
    up: '{n}% more than {p}', down: '{n}% less than {p}', same: 'As much as {p}', sofar: 'by now', noBefore: 'Nothing in {p} to compare with', line: 'How it grew', without: 'without tax',
    thing: 'Product', group: 'Group', brand: 'Brand', channel: 'Channel', seller: 'Seller', source: 'Came from', sale: 'Sale', by: 'By', soldN: '{n} sold', backN: '{n} back', blindWhy: 'The goods in it have no cost yet, so it is not in what you earned.', workCost: 'Work, its pay not counted here', workWhy: 'What you pay people for it is in Costs, not on the sale.', noGroup: 'No group', noBrand: 'No brand', work: 'Not from a shelf', nobody: 'Nobody named', left: 'Kept', open: 'Open it',
    none: 'Nothing was sold in this time', noneWhy: 'What you hand over to a customer stands here on the same day.', gone: 'Nothing of it was sold in this time', toAll: 'All that sold', rows: 'The sales in it', what: 'Sale', day: 'Day', many: 'How many', returned: 'came back',
    profit: 'Profit', loss: 'Loss', p_sold: 'Sold', p_back: 'Came back', p_blind: 'Sold, cost not known yet', p_cost: 'What the goods cost', p_lost: 'Missing, broken or used', p_more: 'Other money in', p_till: 'Drawers and rounding', p_worn: 'Wear of things we own', p_parted: 'Things we own, sold or thrown away', b_things: 'Things you own are worth', w_asset: 'Thing we own', gross: 'Left on the goods', nowAt: 'This time', yearAgo: 'Year before', what1: 'What', atThis: '{p}: {v}', how: 'Sales are without tax. Costs are as they were paid, on the day they were paid.',
    noRows: 'Nothing in it in this time', inIt: 'What is in it', theRows: 'Every row in it', emptyProfit: 'Nothing was sold or paid in this time', emptyWhy: 'A sale stands here on the day it is handed over, a cost on the day it is paid.', toProfit: 'Profit', w_order: 'Sale', w_bill: 'Paper', w_row: 'Stock', w_drawer: 'Drawer', w_payment: 'Payment', w_prepaid: 'Paid ahead',
    bridge: 'Profit and your money', bridgeSays: 'Since the books began. Every line is read from a book of its own, and they agree to the cent.', bridgeOff: 'These books do not agree yet: {v} is missing.', b_money: 'More in the drawers and at the bank', b_owed: 'Customers still owe', b_owing: 'You still owe suppliers', b_stock: 'More on the shelves', b_tax: 'Tax in your sales, which is not yours', b_aside: 'Owner, loans and tax', b_shared: 'Bought and not on a shelf', b_blind: 'Sold, cost not known yet', b_profit: 'Profit since then', noOpening: 'Say first what there was in the drawers and at the bank', noOpeningWhy: 'The cash book asks for it once, under its three dots.',
    c_shop: 'In the shop', c_chat: 'In a chat', c_web: 'On the web', c_market: 'Marketplace', c_trade: 'Trade', c_direct: 'Direct' },
  { title: 'Lãi lỗ', report: 'Báo cáo bán hàng', sales: 'Đã bán', checks: 'Kiểm đơn bán', costs: 'Chi phí', budget: 'Ngân sách', ahead: 'Tuần tới', closing: 'Khoá sổ tháng', moves: 'Chuyển tiền', month: 'Tháng', quarter: 'Quý', year: 'Năm', before: 'Trước', next: 'Sau', more: 'Thêm', all: 'Tất cả',
    earned: 'Lãi từ hàng bán', soldWord: 'Đã bán', soldNet: 'Tiền bán, đã trừ hàng trả', netWord: 'Đã trừ hàng trả', back: 'Khách trả lại', cost: 'Giá vốn', blind: 'Chưa rõ giá vốn', gain: 'Lãi', share: 'Còn lại trên một trăm', keeps: 'Cứ 100 thì giữ lại được {n}', loses: 'Giá vốn cao hơn tiền bán',
    up: 'Tăng {n}% so với {p}', down: 'Giảm {n}% so với {p}', same: 'Bằng {p}', sofar: '(cùng kỳ)', noBefore: '{p} chưa có gì để so sánh', line: 'Tăng dần thế nào', without: 'chưa gồm thuế',
    thing: 'Sản phẩm', group: 'Nhóm', brand: 'Thương hiệu', channel: 'Kênh bán', seller: 'Người bán', source: 'Đến từ', sale: 'Đơn', by: 'Theo', soldN: 'bán {n}', backN: 'trả lại {n}', blindWhy: 'Hàng trong đó chưa có giá vốn, nên chưa tính vào tiền lãi.', workCost: 'Dịch vụ, chưa trừ tiền công', workWhy: 'Tiền công nằm trong mục Chi phí, không nằm ở từng đơn.', noGroup: 'Chưa có nhóm', noBrand: 'Chưa có thương hiệu', work: 'Không lấy từ kho', nobody: 'Chưa ghi ai bán', left: 'Còn lại', open: 'Mở ra',
    none: 'Chưa bán được gì trong kỳ này', noneWhy: 'Hàng giao cho khách sẽ hiện ở đây ngay trong ngày.', gone: 'Kỳ này không bán món nào ở đây', toAll: 'Tất cả hàng đã bán', rows: 'Các lần bán', what: 'Đơn', day: 'Ngày', many: 'Số lượng', returned: 'trả lại',
    profit: 'Lãi', loss: 'Lỗ', p_sold: 'Bán được', p_back: 'Khách trả lại', p_blind: 'Đã bán, chưa rõ giá vốn', p_cost: 'Giá vốn hàng bán', p_lost: 'Thiếu, hỏng hoặc đã dùng', p_more: 'Thu khác', p_till: 'Lệch két và làm tròn', p_worn: 'Khấu hao tài sản', p_parted: 'Bán hoặc bỏ tài sản', b_things: 'Tài sản còn giá trị', w_asset: 'Tài sản', gross: 'Lãi gộp', nowAt: 'Kỳ này', yearAgo: 'Năm trước', what1: 'Mục', atThis: '{p}: {v}', how: 'Doanh thu chưa gồm thuế. Chi phí tính theo số đã trả, vào ngày trả.',
    noRows: 'Kỳ này không có gì ở đây', inIt: 'Gồm có', theRows: 'Từng dòng', emptyProfit: 'Kỳ này chưa bán và chưa chi gì', emptyWhy: 'Đơn hàng hiện ở đây vào ngày giao, chi phí vào ngày trả tiền.', toProfit: 'Lãi lỗ', w_order: 'Đơn bán', w_bill: 'Chứng từ', w_row: 'Kho', w_drawer: 'Két', w_payment: 'Thanh toán', w_prepaid: 'Chi phí trả trước',
    bridge: 'Lãi và tiền thực có', bridgeSays: 'Tính từ khi mở sổ. Mỗi dòng lấy từ một sổ riêng, và khớp nhau đến từng đồng.', bridgeOff: 'Các sổ chưa khớp: còn thiếu {v}.', b_money: 'Tiền trong két và ngân hàng tăng', b_owed: 'Khách còn nợ', b_owing: 'Còn nợ nhà cung cấp', b_stock: 'Hàng trong kho tăng', b_tax: 'Thuế trong tiền bán, không phải của bạn', b_aside: 'Chủ góp rút, vay và thuế', b_shared: 'Đã mua nhưng không nhập kho', b_blind: 'Đã bán, chưa rõ giá vốn', b_profit: 'Lãi từ đó đến nay', noOpening: 'Hãy ghi số tiền đầu kỳ trong két và ngân hàng', noOpeningWhy: 'Sổ quỹ hỏi một lần, trong mục ba chấm.',
    c_shop: 'Tại cửa hàng', c_chat: 'Qua tin nhắn', c_web: 'Trên web', c_market: 'Sàn bán hàng', c_trade: 'Bán sỉ', c_direct: 'Trực tiếp' },
)
export type T = ReturnType<typeof useT>
export const fill = (words: string, by: Record<string, string | number>) => words.replace(/\{(\w+)\}/g, (all, key: string) => String(by[key] ?? all))
export const channelSays = (t: T, one: string) => t[`c_${one as Channel}`] ?? one
export const lengthSays = (t: T, one: Length) => t[one]

const lang = () => intlLocale(getLocale()), noon = (day: string) => new Date(`${day}T12:00`), upper = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)
/** "December 2026", "October to December 2026", "2026". */
export function periodSays(one: Period): string {
  const year = one.from.slice(0, 4), month = (day: string, long = true) => dateFormat(lang(), { month: long ? 'long' : 'short' }).format(noon(day))
  if (one.is === 'year') return getLocale() === 'vi' ? `Năm ${year}` : year
  if (one.is === 'quarter') return getLocale() === 'vi' ? `Quý ${one.id.slice(-1)}/${year}` : `${month(one.from, false)} – ${month(one.until, false)} ${year}`
  return getLocale() === 'vi' ? `Tháng ${Number(one.from.slice(5, 7))}/${year}` : upper(dateFormat(lang(), { month: 'long', year: 'numeric' }).format(noon(one.from)))
}
/** Inside a sentence: "November", "tháng 11", and with its year when that is another one. */
export function periodIn(one: Period, beside: Period): string {
  const same = one.from.slice(0, 4) === beside.from.slice(0, 4), words = periodSays(one)
  if (getLocale() === 'vi') return `${words.charAt(0).toLowerCase()}${words.slice(1)}`.replace(same && one.is !== 'year' ? /\/\d{4}$/ : /$^/, '')
  return same && one.is !== 'year' ? words.replace(/ \d{4}$/, '') : words
}
export const daySays = (day: string, year = false) => dateFormat(lang(), { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) }).format(noon(day))
export const monthShort = (day: string) => dateFormat(lang(), { month: 'short' }).format(noon(day))
/** Format a profit/books minor-unit sum with its cents; unknown, missing, or non-finite values render '—', never '$0.00'. */
export const formatProfitSum = (cents: MetricValue<number | bigint> | number | bigint | null | undefined, currency: string): string =>
  formatMetricValue(cents, (value) => minor(value, currency, true, true)).text
/** Format a compact profit/books chart-axis amount; unknown, missing, or non-finite values render '—', never '$0'. */
export const formatProfitShortSum = (cents: MetricValue<number> | number | null | undefined, currency: string, locale = lang()): string =>
  formatMetricValue(cents, (amount) => {
    const value = amount / 10 ** minorDigits(currency)
    return value === 0 ? minor(0, currency, true) : numberFormat(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', notation: 'compact', maximumFractionDigits: 1 }).format(value)
  }).text
/** Every amount on these pages, with its cents. */
export function useSum() { const { currency } = useHouse(); return (cents: MetricValue<number | bigint> | number | bigint | null | undefined) => formatProfitSum(cents, currency) }
/** Compact amounts for chart axes so long figures stay readable. */
export function useShortSum() { const { currency } = useHouse(), l = lang(); return (cents: MetricValue<number> | number | null | undefined) => formatProfitShortSum(cents, currency, l) }
