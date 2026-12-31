// origin: siso build. The words of a price for some days.
import { words } from '../base/words.ts'

export const useDealT = words({
  title: 'A price for some days', add: 'For some days', line: 'The usual price holds again by itself when the days are over.', to: 'until {d}', from: 'from {a} to {b}', usual: 'This price until {d}. After that {p}.', now: 'now', soon: 'coming', over: 'ended', off: 'called off {d}: {w}', by: '{n}, {w}',
  place: 'Which price', how: 'How', price: 'New price', percent: 'Percent off', first: 'First day', last: 'Last day', why: 'Why', whyLine: 'Whoever looks at this later sees it.', whySay: 'Such as: weekend sale',
  each: 'What it becomes', more: 'and {n} more', set: 'Set the price', setMany: 'Set {n} prices', done: 'Set for {n} product|Set for {n} products', undo: 'Undo', sure: 'That is right',
  cost: '{n} would cost less than you paid for it|{n} would cost less than you paid for them', far: '{n} changes by more than a third|{n} change by more than a third', confirm: 'Say first that this is right.',
  sUntil: 'Pick the last day.', sDays: 'The last day comes before the first.', sPast: 'These days are over already.', sNumber: 'Say what it costs in these days.', sWhy: 'Say why, in a word or two.', sNone: 'None of them can have this price.',
  hBlank: 'no price yet', hSame: 'costs that already', hWay: 'has a price from {a} to {b}', hMay: 'not yours to change', left: 'Stay as they are',
  end: 'End it', drop: 'Call it off', endTitle: 'End this price', dropTitle: 'Call this price off', endLine: 'From now on it costs {p} again. It stays written down that this price was there.', dropLine: 'It never begins. It stays written down that it was planned.', ended: 'Ended', dropped: 'Called off', earlier: '{n} earlier', keep: 'Leave it',
}, {
  title: 'Giá theo ngày', add: 'Đặt giá theo ngày', line: 'Hết ngày, giá thường tự áp dụng lại.', to: 'đến hết {d}', from: 'từ {a} đến hết {b}', usual: 'Giá này đến hết {d}. Sau đó {p}.', now: 'đang chạy', soon: 'sắp tới', over: 'đã hết', off: 'đã dừng {d}: {w}', by: '{n}, {w}',
  place: 'Giá nào', how: 'Cách đặt', price: 'Giá mới', percent: 'Giảm phần trăm', first: 'Từ ngày', last: 'Đến hết ngày', why: 'Lý do', whyLine: 'Người xem lại sau này sẽ thấy.', whySay: 'Ví dụ: giảm giá cuối tuần',
  each: 'Giá sẽ thành', more: 'và {n} sản phẩm nữa', set: 'Đặt giá', setMany: 'Đặt {n} giá', done: 'Đã đặt giá cho {n} sản phẩm', undo: 'Hoàn tác', sure: 'Đúng, cứ đặt',
  cost: '{n} sản phẩm sẽ bán dưới giá nhập', far: '{n} giá thay đổi hơn một phần ba', confirm: 'Hãy xác nhận trước.',
  sUntil: 'Chọn ngày cuối.', sDays: 'Ngày cuối đứng trước ngày đầu.', sPast: 'Những ngày này đã qua.', sNumber: 'Nhập giá cho những ngày này.', sWhy: 'Ghi lý do, một hai từ là đủ.', sNone: 'Không sản phẩm nào đặt được giá này.',
  hBlank: 'chưa có giá', hSame: 'đang đúng giá này', hWay: 'đã có giá từ {a} đến hết {b}', hMay: 'bạn không được sửa', left: 'Giữ nguyên',
  end: 'Dừng', drop: 'Huỷ', endTitle: 'Dừng giá này', dropTitle: 'Huỷ giá này', endLine: 'Từ giờ giá trở lại {p}. Vẫn còn ghi lại là đã có giá này.', dropLine: 'Giá này sẽ không chạy. Vẫn còn ghi lại là đã định đặt.', ended: 'Đã dừng', dropped: 'Đã huỷ', earlier: '{n} lần trước', keep: 'Để nguyên',
})
export type DealSaid = ReturnType<typeof useDealT>
