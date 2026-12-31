// origin: siso build. The words for selling below the lowest price with a yes: on the order, in the approvals, and for every no of the rules.
import { words } from '../base/words.ts'
import type { Lang } from '../base/kind.ts'
import type { ExceptionStop } from './price-exception.ts'

export const useLowT = words(
  {
    title: 'Ask for this price', open: 'Ask an owner for this price', again: 'Ask again', maybe: 'Below the lowest price? An owner can say yes to it.', stopped: 'This price needs a yes from an owner.',
    form: 'An owner sees these prices next to the list price and the cost, and says yes or no.', each: '{n} × {sum}', total: 'The whole order', why: 'Why this price', whyHint: 'Say it in a few words: at least 3 letters.', send: 'Ask for a yes', sent: 'Asked. An owner sees it now.',
    pending: 'Waits for a yes', by: 'Asked by {who}, {when}', yes: '{who} said yes to these prices', yesDo: 'Confirm the order as it stands. For a lower price or more pieces, ask again.', no: '{who} said no', changed: 'The order has changed since it was asked, so ask again.', used: 'Sold at this price with a yes from {who}', somebody: 'An owner',
  },
  {
    title: 'Xin bán giá này', open: 'Xin chủ duyệt giá này', again: 'Xin lại', maybe: 'Thấp hơn giá thấp nhất? Chủ có thể duyệt.', stopped: 'Giá này cần chủ đồng ý.',
    form: 'Chủ thấy các giá này bên cạnh giá niêm yết và giá vốn, rồi đồng ý hoặc từ chối.', each: '{n} × {sum}', total: 'Cả đơn', why: 'Vì sao bán giá này', whyHint: 'Ghi vài chữ, ít nhất 3 ký tự.', send: 'Gửi xin duyệt', sent: 'Đã gửi. Chủ thấy ngay bây giờ.',
    pending: 'Đang chờ duyệt', by: '{who} xin lúc {when}', yes: '{who} đã đồng ý các giá này', yesDo: 'Xác nhận đơn như hiện tại. Muốn giá thấp hơn hoặc nhiều hàng hơn thì xin lại.', no: '{who} đã từ chối', changed: 'Đơn đã đổi từ lúc xin, hãy xin lại.', used: 'Bán giá này với sự đồng ý của {who}', somebody: 'Chủ',
  },
)

const STOPS: Record<ExceptionStop | 'away' | 'other' | 'wait', [en: string, vi: string]> = {
  disabled: ['Asking for a lower price is switched off. An owner turns it on in the till settings.', 'Chưa bật việc xin giá thấp hơn. Chủ bật trong phần cài đặt quầy.'],
  tier: ['The name of the price list is missing or too long.', 'Thiếu tên bảng giá, hoặc tên quá dài.'],
  items: ['Only products from your list can be asked for. Pick them from stock, with how many of each.', 'Chỉ xin được cho sản phẩm trong danh sách. Hãy chọn hàng từ kho và ghi số lượng.'],
  reason: ['Write why, in 3 to 500 letters.', 'Hãy ghi lý do, từ 3 đến 500 ký tự.'],
  owner: ['Only an owner can say yes to this.', 'Chỉ chủ mới duyệt được.'],
  self: ['Somebody else has to say yes to what you asked for.', 'Bạn xin thì người khác phải duyệt.'],
  state: ['This was answered already. Look at the order again.', 'Việc này đã được trả lời. Hãy xem lại đơn.'],
  gone: ['This request is not here any more.', 'Yêu cầu này không còn nữa.'],
  order: ['That order is not here any more.', 'Đơn này không còn nữa.'],
  cancelled: ['This order is cancelled.', 'Đơn này đã huỷ.'],
  seller: ['Only whoever asked can use this yes.', 'Chỉ người xin mới dùng được sự đồng ý này.'],
  customer: ['This yes was for another customer.', 'Sự đồng ý này dành cho khách khác.'],
  uncovered: ['The order is not as it was when it was asked. Ask again.', 'Đơn không còn như lúc xin. Hãy xin lại.'],
  asked: ['This was asked already and waits for an answer.', 'Đã xin rồi, đang chờ trả lời.'],
  moved: ['The order has changed since it was asked. Whoever asked has to ask again.', 'Đơn đã đổi từ lúc xin. Người xin cần xin lại.'],
  fixed: ['A request stays as it was written. Ask again.', 'Yêu cầu đã gửi thì không sửa được. Hãy xin lại.'],
  wait: ['Waiting: {words}', 'Đang chờ: {words}'],
  away: ['No connection. Try again: it is asked once, however often you press.', 'Mất kết nối. Hãy thử lại: bấm nhiều lần cũng chỉ gửi một lần.'],
  other: ['That did not work. Look at the order again and try once more.', 'Chưa được. Hãy xem lại đơn rồi thử lại.'],
}
export const lowWords = (lang: Lang) => Object.fromEntries(Object.entries(STOPS).map(([key, says]) => [key, says[lang === 'vi' ? 1 : 0]])) as Record<keyof typeof STOPS, string>
