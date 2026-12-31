// origin: siso build. The words of a week of work, and what changed in one since it was handed in.
import { getLocale, intlLocale, dateFormat } from '@siso-blocks/ui'
import type { Week } from '../base/model.ts'
import { words } from '../base/words.ts'
import { dayAfter } from '../calendar/times.ts'
import { minor } from '../money/sums.ts'
import { dayAt } from '../fields/values.ts'
import { hm } from '../time/hours.ts'
import { fill, rateSays, termsWhole, type Money } from './say.ts'
import type { Moved, WeekWrong } from './week.ts'

export const useW = words(
  { of: 'for {h} hours, {d}', hoursOf: 'hours, {d}', worthNone: 'Nobody wrote down what {who} is paid. Their hours count, their pay does not yet.', worthNoneYou: 'Nobody wrote down what you are paid yet. Your hours count all the same.', worthRate: 'Nobody wrote down what {c} is worth yet, so what goes out is not known.', writeIt: 'Write it down', left: 'What this week is worth',
    notIn: 'Not handed in yet. Counted up to now.', isSent: 'Handed in on {d}.', isYes: '{who} said yes on {d}, to {saw}.', isYesOwn: 'Stands since {d}.', isBack: '{who} sent it back: {why}', isPaid: 'Paid on {d}.', toCome: 'It comes with the pay of the month.', moved: 'It is not as it was when it was handed in.', movedAfter: 'Something changed after the yes. The difference comes with the month.',
    changed: 'What changed', movedLine: 'Send it back: when it is handed in again, it is counted anew.', hours: 'Hours', sales: 'What they sold', share: 'Their share of sales', sum: 'What it comes to', terms: 'How they are paid', money: 'The rate', nothing: 'not known',
    days: 'Day by day', beside: 'with {who}', more: '{n} more', noHours: 'No hours', break: 'break {n} min', off: '{h} off', sold: '{n} sales', sold1: '1 sale', running: 'still running',
    how: 'How it comes to that', paidHow: 'Paid', yourHow: 'You are paid', only: 'This week only', ownShare: 'Share of sales, %', ownShareHint: 'Left empty, it stays as it is', ownShareNow: 'Now {p}', set: 'Set', toRule: 'Back to what is agreed', notNumber: 'That is not a percentage.', put: 'Something on top or off', what: 'What for', whatHint: 'Broken lamp', much: 'How much', plus: 'More', minus: 'Less', add: 'Add', out: 'Take it out',
    yes: 'Agree', yesDone: 'Agreed. {who} is told.', back: 'Send back', backWhy: 'What should change?', pay: 'Mark as paid', paidDone: 'Paid', notPaid: 'It is not paid yet', hand: 'Hand in', again: 'Hand in again', handed: 'Handed in', reopen: 'Take it back', print: 'Print', next: 'Next: {who}', page: 'Their page', menu: 'More',
    noticeYes: 'agreed your week', noticeBack: 'sent your week back', noticePaid: 'paid your week', all: 'Agree to {n}', allDone: '{n} agreed', allLeft: '{n} changed since, and wait for you to look', tagMoved: 'Changed', tagPaid: 'Paid',
    w_moved: 'It changed meanwhile. Look at what is different.', w_state: 'That has been answered already.', w_agreed: 'The month is agreed, so it is paid with that.', w_worth: 'There is nothing to pay yet.', w_other: 'That is not yours to do.', w_over: 'That is more than what is left to pay.', w_amount: 'Enter an amount above zero.', w_under: 'That would take back more than was paid.', w_raced: 'Another payment was recorded meanwhile. Look at what is left.',
    payments: 'Payments', paidSoFar: 'Paid so far', stillLeft: 'Left to pay', overpaid: 'Overpaid', payPart: 'Pay a part', payPartKind: 'Type', payAdvance: 'Advance', payInstallment: 'Part payment', payCorrection: 'Correction', payRefund: 'Take back', payNote: 'Note', payNoteHint: 'Reason or reference', recordPayment: 'Record', paymentAdded: 'Payment recorded', partOf: '{paid} paid · {left} left' },
  { of: 'cho {h} giờ, {d}', hoursOf: 'giờ, {d}', worthNone: 'Chưa ai ghi mức lương của {who}. Giờ làm vẫn được tính, tiền thì chưa.', worthNoneYou: 'Chưa ai ghi mức lương của bạn. Giờ làm của bạn vẫn được tính.', worthRate: 'Chưa ai ghi tỷ giá {c} nên chưa biết trả bao nhiêu.', writeIt: 'Ghi lại', left: 'Tuần này đáng bao nhiêu',
    notIn: 'Chưa nộp. Tính đến lúc này.', isSent: 'Đã nộp ngày {d}.', isYes: '{who} đã duyệt ngày {d}, với {saw}.', isYesOwn: 'Có hiệu lực từ {d}.', isBack: '{who} đã trả lại: {why}', isPaid: 'Đã trả ngày {d}.', toCome: 'Tiền sẽ trả cùng lương tháng.', moved: 'Tuần này đã khác so với lúc nộp.', movedAfter: 'Có thay đổi sau khi duyệt. Phần chênh sẽ tính vào lương tháng.',
    changed: 'Phần đã đổi', movedLine: 'Hãy trả lại: khi nộp lần nữa, tuần sẽ được tính mới.', hours: 'Số giờ', sales: 'Tiền bán được', share: 'Hoa hồng', sum: 'Tổng cộng', terms: 'Cách trả lương', money: 'Tỷ giá', nothing: 'chưa biết',
    days: 'Từng ngày', beside: 'cùng {who}', more: '{n} người nữa', noHours: 'Không có giờ', break: 'nghỉ {n} phút', off: 'trừ {h}', sold: '{n} đơn', sold1: '1 đơn', running: 'đang chạy',
    how: 'Cách tính', paidHow: 'Được trả', yourHow: 'Bạn được trả', only: 'Chỉ tuần này', ownShare: 'Hoa hồng, %', ownShareHint: 'Để trống thì giữ nguyên', ownShareNow: 'Đang là {p}', set: 'Đặt', toRule: 'Trở về mức đã thoả thuận', notNumber: 'Đó không phải phần trăm.', put: 'Cộng hoặc trừ một khoản', what: 'Khoản gì', whatHint: 'Đèn bị vỡ', much: 'Bao nhiêu', plus: 'Cộng', minus: 'Trừ', add: 'Thêm', out: 'Bỏ ra',
    yes: 'Duyệt', yesDone: 'Đã duyệt. {who} sẽ được báo.', back: 'Trả lại', backWhy: 'Cần sửa gì?', pay: 'Đánh dấu đã trả', paidDone: 'Đã trả', notPaid: 'Thật ra chưa trả', hand: 'Nộp', again: 'Nộp lại', handed: 'Đã nộp', reopen: 'Lấy lại', print: 'In', next: 'Tiếp theo: {who}', page: 'Trang của họ', menu: 'Thêm',
    noticeYes: 'đã duyệt tuần của bạn', noticeBack: 'đã trả lại tuần của bạn', noticePaid: 'đã trả tiền tuần của bạn', all: 'Duyệt {n} tuần', allDone: 'Đã duyệt {n} tuần', allLeft: '{n} tuần đã đổi, cần bạn xem', tagMoved: 'Đã đổi', tagPaid: 'Đã trả',
    w_moved: 'Có thay đổi trong lúc đó. Hãy xem phần khác.', w_state: 'Việc này đã được trả lời rồi.', w_agreed: 'Tháng đã duyệt nên tuần này trả cùng tháng.', w_worth: 'Chưa có gì để trả.', w_other: 'Việc này không phải của bạn.', w_over: 'Số tiền vượt quá phần còn lại.', w_amount: 'Hãy nhập số tiền lớn hơn 0.', w_under: 'Không thể thu hồi nhiều hơn số đã trả.', w_raced: 'Một khoản trả khác vừa được ghi. Hãy xem số còn lại.',
    payments: 'Các lần trả', paidSoFar: 'Đã trả', stillLeft: 'Còn lại', overpaid: 'Trả thừa', payPart: 'Trả một phần', payPartKind: 'Loại', payAdvance: 'Tạm ứng', payInstallment: 'Trả từng phần', payCorrection: 'Điều chỉnh', payRefund: 'Thu hồi', payNote: 'Ghi chú', payNoteHint: 'Lý do hoặc mã giao dịch', recordPayment: 'Ghi nhận', paymentAdded: 'Đã ghi nhận thanh toán', partOf: 'Đã trả {paid} · còn {left}' },
)
export type W = ReturnType<typeof useW>
export const weekSpan = (monday: string) => dateFormat(intlLocale(getLocale()), { day: 'numeric', month: 'short' }).formatRange(dayAt(monday), dayAt(dayAfter(monday, 6)))
export const dayName = (day: string) => dateFormat(intlLocale(getLocale()), { weekday: 'long', day: 'numeric', month: 'short' }).format(dayAt(day))
/** Why a press did nothing, in a sentence. */
export const wrongSays = (w: W, wrong: WeekWrong) => (wrong === 'moved' ? w.w_moved : wrong === 'raced' ? w.w_raced : wrong === 'state' ? w.w_state : wrong === 'agreed' ? w.w_agreed : wrong === 'worth' ? w.w_worth : wrong === 'over' ? w.w_over : wrong === 'amount' ? w.w_amount : wrong === 'under' ? w.w_under : w.w_other)
/** One thing that changed: what, what it was and what it is. */
export function movedSays(w: W, money: Money, week: Pick<Week, 'monday'>, one: Moved, home: string, lang: 'en' | 'vi'): { what: string; was: string; now: string } {
  switch (one.is) {
    case 'day': return { what: dayName(dayAfter(week.monday, one.n)), was: hm(one.was), now: hm(one.now) }
    case 'hours': return { what: w.hours, was: hm(one.was), now: hm(one.now) }
    case 'terms': { const says = (all: Extract<Moved, { is: 'terms' }>['was']) => all.map((each) => termsWhole(money, each, lang).join(', ')).filter(Boolean).join(' · ') || w.nothing; return { what: w.terms, was: says(one.was), now: says(one.now) } }
    case 'money': { const says = (each: typeof one.now) => (each ? `${rateSays(home, each)}: ${minor(each.cents, each.currency)}` : w.nothing); return { what: w.money, was: says(one.was), now: says(one.now) } }
    default: return { what: one.is === 'sales' ? w.sales : one.is === 'share' ? w.share : w.sum, was: money(one.was), now: money(one.now) }
  }
}
export { fill }
