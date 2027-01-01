// origin: siso build. The words for one's debt to us set against ours to another: on the customer's page, in the approvals, and for every no.
import { words } from '../base/words.ts'
import type { Lang } from '../base/kind.ts'
import type { TriOffsetStop } from './tri-offset.ts'

export const useThreeT = words(
  {
    title: 'Set off between three', line: 'One customer owes us, we owe a supplier, and the two of them settle it between themselves. Both debts go down by the same sum and no money moves.', from: 'Who owes us', to: 'Whom we owe', choose: 'Choose', nobody: 'Nobody like that',
    owesUs: '{name} owes us', weOwe: 'We owe {name}', before: 'Now', after: 'After', cents: 'How much to set off', most: 'At most {sum}.', paper: 'Paper they signed', paperHint: 'Its number or where it is kept. Leave it empty if there is none.', why: 'Why', whyHint: 'Whoever says yes reads this.',
    act: 'Ask for a yes', asked: 'Asked. Another owner or a deputy has to say yes.', done: 'Set off. Both debts are down.', reading: 'Reading what is owed…', again: 'Try again', noneFrom: 'Nobody owes us anything in {currency}.', noneTo: 'We owe nobody for goods in {currency}.', alone: 'Somebody else has to say yes, and there is nobody yet who could. Make somebody a deputy or an owner first.',
    asks: 'Waits for a yes', done_: 'Set off', no: 'Not done', undone: 'Undone', yes: 'Yes', refuse: 'No', back: 'Take it back', undo: 'Undo it', undoWhy: 'Why it is undone', keep: 'Keep it', undoDone: 'Undone. Both debts are back.', refused: 'Said no.', withdrawn: 'Taken back.', part: 'Between three', theyOwe: 'They owe us', ours: 'We owe them',
  },
  {
    title: 'Cấn trừ ba bên', line: 'Một khách nợ mình, mình nợ một nhà cung cấp, và hai bên đó tự thanh toán với nhau. Hai khoản nợ cùng giảm một số tiền, không có tiền chuyển đi.', from: 'Ai nợ mình', to: 'Mình nợ ai', choose: 'Chọn', nobody: 'Không có ai như vậy',
    owesUs: '{name} nợ mình', weOwe: 'Mình nợ {name}', before: 'Hiện tại', after: 'Sau khi trừ', cents: 'Cấn trừ bao nhiêu', most: 'Nhiều nhất {sum}.', paper: 'Giấy hai bên đã ký', paperHint: 'Số giấy hoặc nơi lưu. Để trống nếu không có.', why: 'Lý do', whyHint: 'Người duyệt sẽ đọc.',
    act: 'Gửi xin duyệt', asked: 'Đã gửi. Một chủ hoặc phó khác phải duyệt.', done: 'Đã cấn trừ. Hai khoản nợ đã giảm.', reading: 'Đang đọc công nợ…', again: 'Thử lại', noneFrom: 'Không ai nợ mình bằng {currency}.', noneTo: 'Mình không nợ tiền hàng ai bằng {currency}.', alone: 'Cần người khác duyệt, và hiện chưa có ai duyệt được. Hãy thêm một phó hoặc một chủ trước.',
    asks: 'Đang chờ duyệt', done_: 'Đã cấn trừ', no: 'Không làm', undone: 'Đã huỷ', yes: 'Duyệt', refuse: 'Từ chối', back: 'Rút lại', undo: 'Huỷ cấn trừ', undoWhy: 'Vì sao huỷ', keep: 'Giữ nguyên', undoDone: 'Đã huỷ. Hai khoản nợ trở lại như cũ.', refused: 'Đã từ chối.', withdrawn: 'Đã rút lại.', part: 'Giữa ba bên', theyOwe: 'Họ nợ mình', ours: 'Mình nợ họ',
  },
)

const STOPS: Record<TriOffsetStop | 'away' | 'other' | 'wait', [en: string, vi: string]> = {
  same_party: ['Choose two different ones: who owes us, and whom we owe.', 'Hãy chọn hai bên khác nhau: ai nợ mình, và mình nợ ai.'],
  customer: ['Choose who owes us.', 'Hãy chọn ai nợ mình.'],
  supplier: ['Choose whom we owe.', 'Hãy chọn mình nợ ai.'],
  amount: ['Write a sum above nothing.', 'Hãy ghi số tiền lớn hơn 0.'],
  reason: ['Write why, in up to 500 letters.', 'Hãy ghi lý do, tối đa 500 ký tự.'],
  exceeds: ['That is more than one of the two debts. Set off less.', 'Số này lớn hơn một trong hai khoản nợ. Hãy cấn trừ ít hơn.'],
  moved: ['One of the two debts has gone down since it was asked. Say no, and ask again with a smaller sum.', 'Một trong hai khoản nợ đã giảm từ lúc xin. Hãy từ chối, rồi xin lại với số nhỏ hơn.'],
  owner: ['Only an owner or a deputy can do this.', 'Chỉ chủ hoặc phó mới làm được việc này.'],
  self: ['Another owner or a deputy has to say yes to what you asked for.', 'Bạn xin thì một chủ hoặc phó khác phải duyệt.'],
  alone: ['Somebody else has to say yes, and there is nobody yet who could. Make somebody a deputy or an owner first.', 'Cần người khác duyệt, và hiện chưa có ai duyệt được. Hãy thêm một phó hoặc một chủ trước.'],
  state: ['This was answered already.', 'Việc này đã được trả lời.'],
  gone: ['That is not here any more.', 'Mục này không còn nữa.'],
  wait: ['Waiting: {words}', 'Đang chờ: {words}'],
  away: ['No connection. Try again: it is written once, however often you press.', 'Mất kết nối. Hãy thử lại: bấm nhiều lần cũng chỉ ghi một lần.'],
  other: ['That did not work. Read the sums again and try once more.', 'Chưa được. Hãy xem lại các số rồi thử lại.'],
}
export const threeWords = (lang: Lang) => Object.fromEntries(Object.entries(STOPS).map(([key, says]) => [key, says[lang === 'vi' ? 1 : 0]])) as Record<keyof typeof STOPS, string>
