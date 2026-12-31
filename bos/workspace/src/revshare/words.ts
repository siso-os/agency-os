// origin: siso build. The words of Revenue share, in both languages.
import { formatDate, formatShare, words } from '../base/words.ts'
import type { ShareInvoice, ShareSale } from './kinds.ts'
import type { RevshareErrorCode } from './model.ts'

export const useT = words(
  {
    title: 'Revenue share', tabInvoices: 'Invoices', tabSales: 'Sales', tabRates: 'Exchange rates',
    newInvoice: 'New invoice', newSale: 'Add a sale', newRate: 'Add a rate',
    empty: 'No share billed yet', emptyLine: 'Write down what a client sold and make the invoice for your share of it. Every figure is worked out for you.',
    noSales: 'No sales written down', noSalesLine: 'A client’s sales you have a share in, one line each, in the money they were paid in.', noRates: 'No exchange rates yet', noRatesLine: 'Only needed when a sale was in other money than the invoice. A rate counts for one day.',
    waiting: 'billed and not paid yet', issued: 'Sent', late: '{n} day late|{n} days late', paid: 'Paid', void: 'Taken back',
    client: 'Client', month: 'Month', period: 'Time', share: 'Our share', gross: 'Their sales', state: 'State', sales: '{n} sale|{n} sales', rate: 'Rate', asOf: 'On', source: 'Where it is from', amount: 'Amount', words: 'What it was', day: 'Day',
    settled: 'Settled', pending: 'Not settled yet', refunded: 'Given back', voided: 'Cancelled', settledLine: 'Only settled sales are billed.',
    pct: 'Our share, in percent', currency: 'Money of the invoice', make: 'Make the invoice', makes: 'Our share comes to', of: 'of {sum}, {n} sale|of {sum}, {n} sales', pickFirst: 'Pick a client and say what your share is.',
    addSale: 'Write it down', fromClaim: 'From an agreed sale claim', saleNeeds: 'Pick a client, say what it was and how much.', moneyOf: 'Money it was paid in',
    from: 'One of', into: 'Is worth this much in', rateHelp: 'As a plain number, like 1.0825.', addRate: 'Write it down', rateNeeds: 'Say both kinds of money, the rate and where it is from.', stale: 'Too old to bill with', fresh: 'Good for today',
    typed: 'Typed', fetched: 'Fetched for today', noneToday: 'None fetched for today yet.', fetch: 'Fetch rates every day', fetchWhy: 'From open.er-api.com. A rate you type still wins.',
    markPaid: 'It was paid', takeBack: 'Take it back', why: 'Why', whyHelp: 'It stays in the list, with your reason.', closed: '{who}, {when}', reason: 'Reason: {why}', remove: 'Take it out',
    gone: 'This invoice is not here', back: 'Back to revenue share', saved: 'Written down', done: 'Invoice made', onInvoice: 'On an invoice',
  },
  {
    title: 'Chia doanh thu', tabInvoices: 'Hoá đơn', tabSales: 'Khoản bán', tabRates: 'Tỷ giá',
    newInvoice: 'Lập hoá đơn', newSale: 'Thêm khoản bán', newRate: 'Thêm tỷ giá',
    empty: 'Chưa lập hoá đơn chia doanh thu', emptyLine: 'Ghi những gì khách đã bán rồi lập hoá đơn cho phần của bạn. Mọi con số được tính sẵn.',
    noSales: 'Chưa ghi khoản bán nào', noSalesLine: 'Doanh thu của khách mà bạn được chia, mỗi khoản một dòng, theo đúng loại tiền đã nhận.', noRates: 'Chưa có tỷ giá', noRatesLine: 'Chỉ cần khi khoản bán khác loại tiền với hoá đơn. Mỗi tỷ giá dùng được một ngày.',
    waiting: 'đã xuất, chưa được trả', issued: 'Đã gửi', late: 'Trễ {n} ngày', paid: 'Đã trả', void: 'Đã thu hồi',
    client: 'Khách hàng', month: 'Tháng', period: 'Thời gian', share: 'Phần của mình', gross: 'Doanh thu của khách', state: 'Trạng thái', sales: '{n} khoản bán|{n} khoản bán', rate: 'Tỷ giá', asOf: 'Ngày', source: 'Lấy từ đâu', amount: 'Số tiền', words: 'Khoản gì', day: 'Ngày',
    settled: 'Đã nhận tiền', pending: 'Chưa nhận tiền', refunded: 'Đã hoàn lại', voided: 'Đã huỷ', settledLine: 'Chỉ tính những khoản đã nhận tiền.',
    pct: 'Phần của mình, theo phần trăm', currency: 'Loại tiền trên hoá đơn', make: 'Lập hoá đơn', makes: 'Phần của mình là', of: 'trên {sum}, {n} khoản bán|trên {sum}, {n} khoản bán', pickFirst: 'Chọn khách và ghi phần trăm được chia.',
    addSale: 'Ghi lại', fromClaim: 'Từ đơn bán ngoài đã duyệt', saleNeeds: 'Chọn khách, ghi khoản gì và bao nhiêu.', moneyOf: 'Loại tiền đã nhận',
    from: 'Một đơn vị', into: 'Đổi ra loại tiền', rateHelp: 'Ghi số thường, ví dụ 1,0825.', addRate: 'Ghi lại', rateNeeds: 'Ghi hai loại tiền, tỷ giá và nguồn.', stale: 'Quá cũ để lập hoá đơn', fresh: 'Dùng được hôm nay',
    typed: 'Nhập tay', fetched: 'Lấy về cho hôm nay', noneToday: 'Hôm nay chưa lấy được tỷ giá nào.', fetch: 'Lấy tỷ giá mỗi ngày', fetchWhy: 'Từ open.er-api.com. Tỷ giá bạn nhập tay vẫn được ưu tiên.',
    markPaid: 'Đã được trả', takeBack: 'Thu hồi', why: 'Lý do', whyHelp: 'Hoá đơn vẫn còn trong danh sách, kèm lý do.', closed: '{who}, {when}', reason: 'Lý do: {why}', remove: 'Bỏ khoản này',
    gone: 'Không có hoá đơn này', back: 'Về trang chia doanh thu', saved: 'Đã ghi', done: 'Đã lập hoá đơn', onInvoice: 'Đã lên hoá đơn',
  },
)
export const INVOICE_TONE = { issued: 'info', paid: 'ok', void: 'quiet' } as const satisfies Record<ShareInvoice['state'], string>
export const SALE_TONE = { settled: 'ok', pending: 'warn', refunded: 'quiet', voided: 'quiet' } as const satisfies Record<ShareSale['state'], string>
export const daysOf = (one: Pick<ShareInvoice, 'from' | 'until'>) => `${formatDate(one.from)} – ${formatDate(one.until - 1)}`
export const percent = (bps: number) => formatShare(bps / 100)

const EN: Partial<Record<RevshareErrorCode | 'overlap', string>> = {
  FX_RATE_STALE: 'An exchange rate it needs is older than a day. Write down today’s rate first: nothing is billed on an old one.', FX_RATE_MISSING: 'A rate for today is missing. Write one down, or have them fetched every day.', FX_CURRENCY_MISMATCH: 'A rate for today is missing. Write one down, or have them fetched every day.', FX_QUOTE_IN_FUTURE: 'The only rate for this is dated later than now.', FX_QUOTE_AMBIGUOUS: 'Two different rates were written down for the same moment. Write down the right one again.',
  FX_RATE_NON_POSITIVE: 'A rate is a plain number above zero, like 1.0825.', INVALID_PERIOD: 'Nothing they sold was settled in that month.', INVALID_SHARE_BPS: 'A share is between 0 and 100 percent.', INVALID_CURRENCY: 'That is not a kind of money we know.', INVALID_MONEY: 'That amount is not right.', overlap: 'That month was billed to this client already.',
}
const VI: Partial<Record<RevshareErrorCode | 'overlap', string>> = {
  FX_RATE_STALE: 'Tỷ giá cần dùng đã cũ hơn một ngày. Hãy ghi tỷ giá hôm nay trước: không lập hoá đơn theo tỷ giá cũ.', FX_RATE_MISSING: 'Hôm nay còn thiếu một tỷ giá. Hãy ghi, hoặc bật lấy tỷ giá tự động.', FX_CURRENCY_MISMATCH: 'Hôm nay còn thiếu một tỷ giá. Hãy ghi, hoặc bật lấy tỷ giá tự động.', FX_QUOTE_IN_FUTURE: 'Tỷ giá duy nhất có ngày ở tương lai.', FX_QUOTE_AMBIGUOUS: 'Có hai tỷ giá khác nhau cho cùng một lúc. Hãy ghi lại tỷ giá đúng.',
  FX_RATE_NON_POSITIVE: 'Tỷ giá là số thường lớn hơn 0, ví dụ 1,0825.', INVALID_PERIOD: 'Tháng đó khách chưa có khoản bán nào đã nhận tiền.', INVALID_SHARE_BPS: 'Phần chia từ 0 đến 100 phần trăm.', INVALID_CURRENCY: 'Không có loại tiền này.', INVALID_MONEY: 'Số tiền chưa đúng.', overlap: 'Tháng đó đã lập hoá đơn cho khách này rồi.',
}
export const wrongSays = (code: RevshareErrorCode | 'overlap', vi: boolean) => (vi ? VI : EN)[code] ?? (vi ? 'Còn chỗ chưa điền đúng. Hãy xem lại.' : 'Something is not filled in right. Look at it again.')
