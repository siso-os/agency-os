// origin: siso build. The words for taking an old one in as part of the payment: at the till, on an order, in the till's settings, and for every no.
import { words } from '../base/words.ts'
import type { Lang } from '../base/kind.ts'
import type { TradeInStop } from './trade-in.ts'

export const useTradeT = words(
  {
    title: 'Handed in', open: 'Take in an old one', what: 'What they hand in', pick: 'Choose from your list', other: 'Something else', state: 'State', stateHint: 'Works, scratched on one side', name: 'What is it?', nameHint: 'Kettle, still works', worth: 'What we give for it', worthIs: 'We give {sum} for it.',
    fetch: 'We fetch it later', fetchWhy: 'It comes off what is left to pay once it is here.', doneLater: 'Written down. It counts once it is here.', address: 'Where we fetch it', addressHint: 'Leave it empty if they bring it.', left: 'Left to pay', coming: 'Still to come for it', leftLater: 'Left to pay once it is here', act: 'Take it in', done: 'Taken in, and off what is left to pay.',
    waiting: 'Not here yet', received: 'We have it', returned: 'They have it back', undone: 'Taken off', here: 'It is here', hereDone: 'Received, and off what is left to pay.', off: 'Take it off', offWhy: 'Why it comes off', offWhyHint: 'At least 3 letters. The sum is owed again.', offDone: 'Taken off. That sum is owed again.', offPromise: 'Taken off. Nothing was counted for it yet.', back: 'Give it back', backDone: 'They have it back, and nothing is owed for it.', keep: 'Keep it',
    toList: 'Open the till settings',
    list: 'Old ones we take in', listWhy: 'What it is and what you give for it. Sellers pick from this list; only an owner may give another sum.', listName: 'Name', listWorth: 'What we give', on: 'We take it', add: 'Add to the list', added: 'On the list.', saved: 'Saved.', save: 'Save', empty: 'Nothing is on the list yet.',
  },
  {
    title: 'Đồ cũ đã thu', open: 'Thu đồ cũ', what: 'Khách đưa đồ gì', pick: 'Chọn trong danh sách', other: 'Đồ khác', state: 'Tình trạng', stateHint: 'Còn chạy, xước một bên', name: 'Đồ gì?', nameHint: 'Ấm đun, còn chạy tốt', worth: 'Thu với giá', worthIs: 'Thu với giá {sum}.',
    fetch: 'Đến lấy sau', fetchWhy: 'Chỉ trừ vào số còn phải trả khi đã nhận đồ.', doneLater: 'Đã ghi. Chỉ tính khi đã nhận đồ.', address: 'Lấy ở đâu', addressHint: 'Để trống nếu khách tự mang đến.', left: 'Còn phải trả', coming: 'Đồ cũ chưa nhận', leftLater: 'Còn phải trả khi đã nhận đồ', act: 'Thu vào', done: 'Đã thu và trừ vào số còn phải trả.',
    waiting: 'Chưa nhận', received: 'Đã nhận', returned: 'Đã trả lại khách', undone: 'Đã bỏ', here: 'Đã nhận đồ', hereDone: 'Đã nhận và trừ vào số còn phải trả.', off: 'Bỏ khỏi đơn', offWhy: 'Vì sao bỏ', offWhyHint: 'Ít nhất 3 ký tự. Khách lại phải trả số tiền này.', offDone: 'Đã bỏ. Khách lại phải trả số tiền này.', offPromise: 'Đã bỏ. Món này chưa được tính vào đơn.', back: 'Trả lại khách', backDone: 'Khách đã nhận lại đồ, không còn nợ khoản này.', keep: 'Giữ lại',
    toList: 'Mở cài đặt quầy',
    list: 'Đồ cũ được thu', listWhy: 'Đồ gì và thu với giá bao nhiêu. Người bán chọn trong danh sách này; chỉ chủ mới được ghi giá khác.', listName: 'Tên', listWorth: 'Giá thu', on: 'Đang thu', add: 'Thêm vào danh sách', added: 'Đã thêm.', saved: 'Đã lưu.', save: 'Lưu', empty: 'Danh sách chưa có gì.',
  },
)

const STOPS: Record<TradeInStop | 'away' | 'other' | 'wait', [en: string, vi: string]> = {
  owner: ['Only an owner may change this list.', 'Chỉ chủ mới sửa được danh sách này.'],
  name: ['Write what it is.', 'Hãy ghi rõ đồ gì.'],
  duplicate: ['That name is on the list already. Change the sum there.', 'Tên này đã có trong danh sách. Hãy sửa giá ở đó.'],
  amount: ['Write a sum above nothing.', 'Hãy ghi số tiền lớn hơn 0.'],
  order: ['That order is not here any more.', 'Đơn này không còn nữa.'],
  customer: ['Write who the customer is first: somebody has to know whose it is until it is fetched.', 'Hãy ghi tên khách trước: phải biết đồ của ai cho đến khi lấy về.'],
  kind: ['That is not on the list any more. Choose another.', 'Món này không còn trong danh sách. Hãy chọn món khác.'],
  custom: ['Only an owner may give another sum than the list says.', 'Chỉ chủ mới được thu với giá khác danh sách.'],
  exceeds: ['That is more than is left to pay. Give less for it, or add to the order.', 'Số này nhiều hơn phần còn phải trả. Hãy giảm giá thu, hoặc thêm hàng vào đơn.'],
  cancelled: ['This order is cancelled, so nothing is taken in for it.', 'Đơn này đã huỷ nên không thu đồ được nữa.'],
  state: ['Somebody did this already. Look at the order again.', 'Việc này đã có người làm. Hãy xem lại đơn.'],
  not_cancelled: ['The order still stands. Take it off instead, with the reason.', 'Đơn vẫn còn hiệu lực. Hãy bỏ khỏi đơn và ghi lý do.'],
  gone: ['That is not here any more.', 'Mục này không còn nữa.'],
  fixed: ['What was written down stays. Take it off and write a new one.', 'Đã ghi thì không sửa được. Hãy bỏ đi và ghi lại.'],
  why: ['Write why, in 3 to 500 letters.', 'Hãy ghi lý do, từ 3 đến 500 ký tự.'],
  late: ['The goods are handed over. Only whoever wrote this down, or an owner, takes it off now.', 'Hàng đã giao. Chỉ người đã ghi hoặc chủ mới bỏ được.'],
  paid_out: ['They were given money back for it. Take that payment back first.', 'Khách đã được hoàn tiền cho món này. Hãy huỷ khoản hoàn đó trước.'],
  wait: ['Waiting: {words}', 'Đang chờ: {words}'],
  away: ['No connection. Try again: it is written once, however often you press.', 'Mất kết nối. Hãy thử lại: bấm nhiều lần cũng chỉ ghi một lần.'],
  other: ['That did not work. Look at the order again and try once more.', 'Chưa được. Hãy xem lại đơn rồi thử lại.'],
}
export const tradeWords = (lang: Lang) => Object.fromEntries(Object.entries(STOPS).map(([key, says]) => [key, says[lang === 'vi' ? 1 : 0]])) as Record<keyof typeof STOPS, string>
