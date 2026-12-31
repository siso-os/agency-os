// origin: siso build. The words of the day's report, and how each thing that was seen is said.
import { minor } from '../money/sums.ts'
import { words } from '../base/words.ts'
import type { Seen } from '../base/model.ts'
import { hm } from '../time/hours.ts'

/** A sum of the day, always with its cents: they stand under each other. */
const sum = (cents: number, currency: string): string => minor(cents, currency, undefined, true)

export const useT = words(
  { title: 'Day report', mine: 'Mine', team: 'Everybody', before: 'The day before', next: 'The day after', today: 'Today', yesterday: 'Yesterday', close: 'Close', more: 'More', nobody: 'Nobody by that name.', seen: 'What your day shows', theirs: 'What the day shows', nothingSeen: 'Nothing was written down that day yet.', good: 'What went well', hard: 'What got in the way', goodHint: 'One line is enough', hardHint: 'Leave it empty if nothing did', send: 'Send', again: 'Send again',
    todo: 'Until {d} you can send it as often as you like.', sent: 'Sent {a}. Until {d} you can still change it.', stands: 'Sent {a}. That day is closed.', missing: 'This day closed {c}. You can still send it once, marked late.', late: 'Sent late, {a}.', off: 'No report is asked of you for this day.', early: 'That day has not begun yet.', last: 'The days before',
    s_todo: 'Not sent yet', s_missing: 'Never sent', s_sent: 'Sent', s_late: 'Sent late', of: '{n} of {m}', saysSent: 'reports sent for {d}', n_late: 'late', n_missing: 'not sent', closes: 'It closes {d}.', closed: 'It closed {d}.', wait: 'Still to come', never: 'Never sent', noneDay: 'Nobody was asked for a report that day.', noneDayLine: 'A report is asked for on days of work, of whoever is not away.',
    none: 'No day report here yet', noneLine: 'At the end of the day everybody sends two lines. What they did that day is filled in for them.', noneOther: 'Your owner can turn it on.', start: 'Ask for a report', rule: 'When and from whom', closesAt: 'It closes at', evening: 'The same day', morning: 'The next day', which: 'Which day', from: 'Asked of', allBut: 'Everybody but the owners', pick: 'Choose people', keep: 'Keep', kept: 'Kept', stop: 'Ask no more', stopped: 'No report is asked for any more', at: 'at {x}', on: 'on {x}', short: 'Same day: from noon on.',
    minutes: 'On the clock', sold: 'Sold, without tax', soldWas: 'Orders sold, before returns', back: 'Came back', left: 'After returns', sales: '{n} sales', sales1: '1 sale', answers: 'Customers answered', calls: 'Calls', lists: 'Checklists done', steps: 'Steps finished', rows: 'Tasks finished', waits: 'Customers still waiting' },
  { title: 'Báo cáo ngày', mine: 'Của tôi', team: 'Mọi người', before: 'Ngày trước', next: 'Ngày sau', today: 'Hôm nay', yesterday: 'Hôm qua', close: 'Đóng', more: 'Thêm', nobody: 'Không có ai tên này.', seen: 'Ngày của bạn có gì', theirs: 'Ngày đó có gì', nothingSeen: 'Ngày đó chưa ghi nhận gì.', good: 'Điều làm tốt', hard: 'Điều gì vướng', goodHint: 'Một dòng là đủ', hardHint: 'Không vướng gì thì để trống', send: 'Gửi', again: 'Gửi lại',
    todo: 'Đến {d} bạn gửi lại bao nhiêu lần cũng được.', sent: 'Đã gửi {a}. Đến {d} vẫn sửa được.', stands: 'Đã gửi {a}. Ngày đó đã đóng.', missing: 'Ngày này đã đóng {c}. Bạn vẫn gửi được một lần, ghi là trễ.', late: 'Gửi trễ, {a}.', off: 'Ngày này không cần báo cáo.', early: 'Ngày đó chưa bắt đầu.', last: 'Những ngày trước',
    s_todo: 'Chưa gửi', s_missing: 'Không gửi', s_sent: 'Đã gửi', s_late: 'Gửi trễ', of: '{n} / {m}', saysSent: 'báo cáo đã gửi cho {d}', n_late: 'trễ', n_missing: 'chưa gửi', closes: 'Đóng {d}.', closed: 'Đã đóng {d}.', wait: 'Còn chờ', never: 'Không gửi', noneDay: 'Ngày đó không ai cần báo cáo.', noneDayLine: 'Báo cáo chỉ cần vào ngày làm việc, với người không nghỉ.',
    none: 'Chưa có báo cáo ngày', noneLine: 'Cuối ngày mỗi người gửi hai dòng. Việc đã làm trong ngày được điền sẵn.', noneOther: 'Chủ có thể bật lên.', start: 'Bật báo cáo ngày', rule: 'Khi nào và của ai', closesAt: 'Đóng lúc', evening: 'Trong ngày', morning: 'Hôm sau', which: 'Ngày nào', from: 'Ai cần gửi', allBut: 'Mọi người trừ chủ', pick: 'Chọn người', keep: 'Lưu', kept: 'Đã lưu', stop: 'Thôi không cần nữa', stopped: 'Không cần báo cáo ngày nữa', at: 'lúc {x}', on: 'lúc {x}', short: 'Trong ngày: từ 12 giờ trưa.',
    minutes: 'Giờ làm', sold: 'Bán được, chưa thuế', soldWas: 'Đơn đã bán, chưa trừ hàng trả', back: 'Khách trả lại', left: 'Sau khi trừ hàng trả', sales: '{n} đơn', sales1: '1 đơn', answers: 'Khách đã trả lời', calls: 'Cuộc gọi', lists: 'Danh sách đã xong', steps: 'Bước đã xong', rows: 'Việc đã xong', waits: 'Khách còn chờ' })
export type T = ReturnType<typeof useT>
/** What a day comes to in one figure: of what was sold, what is left after returns. */
export const manySays = (one: Seen, currency: string): string => (one.is === 'minutes' ? hm(one.n) : one.cents === undefined ? String(one.n) : sum(one.cents - (one.back ?? 0), currency))
export interface SawLine { key: string; says: string; and?: string; n: string; /** It belongs to the line above it. */ under?: 'less' | 'sum' }
/** The lines of one thing that was seen: its name, what stands small beside it, and the number at the end. Where goods came back it is told the way the till tells
 *  it: what was sold, what came back, and what is left of it. */
export function sawLines(one: Seen, currency: string, t: T): SawLine[] {
  if (one.is !== 'sold' || one.cents === undefined) return [{ key: one.is, says: t[one.is], n: manySays(one, currency) }]
  if (one.back === undefined) return [{ key: 'sold', says: t.soldWas, and: String(one.n), n: sum(one.cents, currency) }]
  const sold: SawLine = { key: 'sold', says: t.sold, ...(one.n ? { and: one.n === 1 ? t.sales1 : t.sales.replace('{n}', String(one.n)) } : {}), n: sum(one.cents, currency) }
  return one.back ? [sold, { key: 'back', says: t.back, n: sum(-one.back, currency), under: 'less' }, { key: 'left', says: t.left, n: manySays(one, currency), under: 'sum' }] : [sold]
}
