// origin: siso build. The words for making a cancelled order out again, and for every no of its rules.
import type { Lang } from '../base/kind.ts'
import { words } from '../base/words.ts'
import { wayWords } from '../order-rules/api.ts'
import type { ReissuePayMode, ReissueStop } from './reissue.ts'

export const useReissueT = words(
  {
    open: 'Re-issue invoice', title: 'Re-issue {n}', sub: 'This makes a new draft with the same customer, goods and prices. The cancelled one stays as it is, and money already paid on it is not moved over. It can be done once.',
    pay: 'How will they pay?', why: 'Why it is re-issued', send: 'Confirm re-issue', sending: 'Re-issuing…', done: 'Re-issued as a new draft', became: 'Re-issued as', gone: 'This was re-issued once already.',
  },
  {
    open: 'Xuất lại hoá đơn', title: 'Xuất lại {n}', sub: 'Tạo một đơn nháp mới với cùng khách, hàng và giá. Đơn đã huỷ giữ nguyên, tiền đã trả trên đơn đó không chuyển sang. Chỉ làm được một lần.',
    pay: 'Khách sẽ trả bằng cách nào?', why: 'Lý do xuất lại', send: 'Xác nhận xuất lại', sending: 'Đang xuất lại…', done: 'Đã xuất lại thành đơn nháp mới', became: 'Đã xuất lại thành', gone: 'Đơn này đã được xuất lại một lần.',
  },
)

export const PAY_MODES = ['cash', 'transfer', 'card', 'cod', 'credit'] as const satisfies readonly ReissuePayMode[]
export const payModeWords = (lang: Lang): Record<ReissuePayMode, string> => {
  const { cash, transfer, card } = wayWords(lang)
  return { cash, transfer, card, ...(lang === 'vi' ? { cod: 'Thu khi giao hàng', credit: 'Ghi nợ' } : { cod: 'Cash on delivery', credit: 'On account' }) }
}

const STOPS: Record<ReissueStop | 'away' | 'other' | 'wait', [en: string, vi: string]> = {
  gone: ['That order is not here any more.', 'Đơn này không còn nữa.'],
  not_cancelled: ['Only a cancelled order can be re-issued.', 'Chỉ xuất lại được đơn đã huỷ.'],
  already_reissued: ['This was re-issued once already.', 'Đơn này đã được xuất lại một lần.'],
  customer: ['It has to stay with the same customer.', 'Phải giữ nguyên khách của đơn cũ.'],
  pay_mode: ['Choose how they will pay.', 'Hãy chọn cách khách sẽ trả.'],
  reason: ['Write why, in up to 500 letters.', 'Hãy ghi lý do, tối đa 500 ký tự.'],
  lines: ['A line on this order has no name, count or price, so it cannot be re-issued.', 'Có dòng hàng thiếu tên, số lượng hoặc giá nên không xuất lại được.'],
  binned: ['A product on this order is no longer sold. Make a new order instead.', 'Có sản phẩm trong đơn không còn bán. Hãy tạo đơn mới.'],
  wait: ['Waiting: {words}', 'Đang chờ: {words}'],
  away: ['No connection. Try again: it is re-issued once, however often you press.', 'Mất kết nối. Hãy thử lại: bấm nhiều lần cũng chỉ xuất lại một lần.'],
  other: ['That did not work. Look at the order again and try once more.', 'Chưa được. Hãy xem lại đơn rồi thử lại.'],
}
export const reissueWords = (lang: Lang) => Object.fromEntries(Object.entries(STOPS).map(([key, says]) => [key, says[lang === 'vi' ? 1 : 0]])) as Record<keyof typeof STOPS, string>
