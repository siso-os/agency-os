// origin: siso build. Every word of the pages about work agreed by the month, in both languages, and how much of it is said: hours and minutes, pieces by their own name, visits.
import type { Lang } from '../base/model.ts'
import type { MonthlyTerm, MonthlyUnit } from './kinds.ts'
import { words } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import type { DealStop } from './acts.ts'
import type { Pace } from './deal.ts'
import type { DealWait } from './waits.ts'

export { fill }
const EN = {
  title: 'Agreed work', customers: 'Customers', room: 'Who has room', ended: 'Ended', add: 'New agreement', more: 'More', find: 'Find a customer', none: 'Nobody by that name.',
  month: 'agreed a month', monthOf: 'agreed a month, with {n} customers', monthOne: 'agreed a month, with one customer', allFine: 'Every month fits so far.', overNow: '{n} over already', overSoon: '{n} will run over', toSend: '{n} months to send', toSendOne: '1 month to send',
  empty: 'Nothing is agreed by the month yet', emptyLine: 'Write down what a customer gets every month. The hours, tasks and visits you already note fill it by themselves.',
  noEnded: 'No agreement has ended', begins: 'Begins on {d}', lastDay: 'Ends on {d}', wasLast: 'Ended on {d}', ofAll: '{a} of {b}', cared: 'Looked after', did: '{n} things done', didOne: '1 thing done', didNone: 'Nothing noted yet',
  waitsYes: '{a} still need a yes', leads: 'Leads it', send: 'Send {m}', sendNow: 'Send it', newAsk: 'Asked for something new', newAsks: '{n} new wishes',
  bar: '{a} used of {b}. {w} of it still needs a yes. {p}', today: 'Today', agreedYes: 'Agreed to', still: 'Needs a yes', heads: 'Where it is going',
  left: 'left this month', leftNo: 'over this month', done: 'done this month', what: 'What we did', whatNone: 'Nothing was done for them in this month yet.', whatLine: 'Hours on their tasks, finished tasks and visits show up here by themselves.', without: 'Not named', leaveOut: 'Do not count this', leaveWhy: 'Why does it not count? Only we read this.', takeIn: 'Count it again', out: 'Not counted', waits: 'needs a yes', seeHours: 'Look at the hours',
  under: 'Under way', theirTurn: 'Waits for their yes', by: 'until {d}', asked: 'They asked for', wouldUse: 'about {a}', yes: 'Yes, do it', no: 'Not now', noWhy: 'What do we tell them?', saidYes: 'Yes', saidNo: 'Not now', writeAsk: 'Write down a wish', askWords: 'What would they like?', askMany: 'How much would it use up?',
  months: 'Month by month', notSent: 'Not sent', running: 'This month', sent: 'Sent on {d}', came: '{a} came along from before', stays: '{a} stays for the next month', overBy: '{a} over', bill: 'Bill', oneOff: 'Part of the month: {a} of {b} days',
  terms: 'What is agreed', newTerms: 'New terms', from: 'From', since: 'since {d}', next: 'From {d}', crew: 'Who keeps time free', crewLine: 'Half days a week. A morning is one, an afternoon is one.', crewNone: 'All of it falls to {n}.', change: 'Change', half: 'half days a week', person: 'Add a person',
  page: 'Copy their page', pageCopied: 'Copied. Send it to them.', pageSee: 'See their page', pageShut: 'Close their page', pageOpen: 'Open their page', pageOff: 'Their page is closed.', pageOn: 'They can open it now.', customer: 'Open the customer', end: 'End it', endDay: 'Last day', endWhy: 'Why does it end?', endLine: '{n} days’ notice are agreed. The first day it can end is {d}.', endUndo: 'It goes on after all', cancel: 'Cancel', save: 'Save', close: 'Close', gone: 'This agreement is not here any more.', lead: 'Who leads it',
  who: 'Who is it for?', undo: 'Change', unit: 'What is counted?', u_hours: 'Hours', u_pieces: 'Pieces', u_visits: 'Visits', u_care: 'Nothing', careLine: 'We simply look after them, for one price a month.', many: 'How many a month?', word: 'What do you call them?', wordHint: 'clips', price: 'Price a month', rest: 'What happens to what is left over?', gone_: 'It is gone', once: 'Stays one more month', saved: 'It is saved up', more_: 'And when it is more?', moreAsk: 'We ask first', moreBill: 'We bill it', morePer_hours: 'Price an hour', morePer_pieces: 'Price for one more', morePer_visits: 'Price for one more', notice: 'Days’ notice', until: 'Last day, if there is one', write: 'Write it down', termsLine: 'New terms hold from their day. What was before stays as it was.', wasSo: 'Now',
  s_gone: 'What is left over is gone.', s_once: 'What is left over stays for one more month.', s_saved: 'What is left over is saved up.', s_ask: 'For more, we ask first.', s_more: 'More costs {s} each.', s_moreHour: 'More costs {s} an hour.', s_notice: '{n} days’ notice.', s_noNotice: 'Can end any day.', aMonth: 'a month',
  sendTitle: '{m} for {n}', sendNote: 'A few words from you', sendHint: 'What went well, and what comes next.', willSee: 'This is what they will read', waitsLine: '{a} still need a yes. They are not in it, and will stand on the next month.', earlyLine: 'This month is not over. What comes after today will stand on the next one.', overAsked: '{a} over. It was agreed to ask first, so nothing is billed for it.', overBilled: '{a} over, billed at {s}.', billDraft: 'A bill over {s} is written as a draft. Whoever keeps the money sends it.', noBill: 'There is no bill with it.', lineBase: 'Agreed work, {m}', lineExtra: '{a} more than agreed, {m}', isSent: '{m} is on their page', isSentLine: 'Copy the address of their page and send it to them.', seeBill: 'See the bill', write_: 'Write to them', back: 'Back to {n}',
  paperFor: 'For {n}', weDid: 'What we did for you', inAll: 'Used', had: 'Agreed', cameAlong: 'From before', extraRow: 'More than agreed', staysRow: 'Stays for next month', thanks: 'Thank you for this month.', nothingCounted: 'We looked after you all month.',
  needs1: 'A new customer needs', needs2: 'half days a week', fitsFrom: 'Fits from {d}, with {n}.', fitsNow: 'Fits right now, with {n}.', fitsNone: 'Nobody has so much room in these six weeks.', orWith: 'Or with {n}, from {d}.', free: 'free', freeOne: 'free', isOver: 'too many', kPromised: 'Promised', kBooked: 'In the calendar', kOff: 'Off', kFree: 'Free', roomFig: 'half days free next week', roomOver: '{n} have promised too much', roomOverOne: '{n} has promised too much', roomFine: 'Nobody has promised too much.', week: 'Week of {d}', roomNone: 'Nobody to plan with yet', roomNoneLine: 'Invite the people who do the work, and their weeks show up here.', thisWeek: 'This week',
}
const VI: typeof EN = {
  title: 'Việc theo tháng', customers: 'Khách', room: 'Ai còn trống', ended: 'Đã kết thúc', add: 'Thỏa thuận mới', more: 'Thêm', find: 'Tìm khách', none: 'Không có ai tên này.',
  month: 'mỗi tháng theo thỏa thuận', monthOf: 'mỗi tháng, với {n} khách', monthOne: 'mỗi tháng, với một khách', allFine: 'Đến giờ tháng nào cũng đủ.', overNow: '{n} khách đã vượt', overSoon: '{n} khách sắp vượt', toSend: '{n} tháng cần gửi', toSendOne: '1 tháng cần gửi',
  empty: 'Chưa có thỏa thuận theo tháng', emptyLine: 'Ghi những gì khách nhận mỗi tháng. Giờ làm, công việc và buổi hẹn bạn đã ghi sẽ tự điền vào.',
  noEnded: 'Chưa có thỏa thuận nào kết thúc', begins: 'Bắt đầu {d}', lastDay: 'Kết thúc {d}', wasLast: 'Đã kết thúc {d}', ofAll: '{a} trên {b}', cared: 'Chăm sóc trọn gói', did: 'Đã làm {n} việc', didOne: 'Đã làm 1 việc', didNone: 'Chưa ghi việc nào',
  waitsYes: '{a} còn chờ duyệt', leads: 'Người phụ trách', send: 'Gửi {m}', sendNow: 'Gửi đi', newAsk: 'Khách muốn thêm việc mới', newAsks: '{n} yêu cầu mới',
  bar: 'Đã dùng {a} trên {b}. {w} còn chờ duyệt. {p}', today: 'Hôm nay', agreedYes: 'Đã duyệt', still: 'Chờ duyệt', heads: 'Đang tiến tới',
  left: 'còn lại tháng này', leftNo: 'vượt tháng này', done: 'đã làm tháng này', what: 'Những việc đã làm', whatNone: 'Tháng này chưa làm gì cho khách.', whatLine: 'Giờ làm, việc đã xong và buổi hẹn của khách sẽ tự hiện ở đây.', without: 'Chưa có tên', leaveOut: 'Không tính việc này', leaveWhy: 'Vì sao không tính? Chỉ nội bộ đọc được.', takeIn: 'Tính lại', out: 'Không tính', waits: 'chờ duyệt', seeHours: 'Xem giờ làm',
  under: 'Đang làm', theirTurn: 'Chờ khách đồng ý', by: 'trước {d}', asked: 'Khách yêu cầu', wouldUse: 'khoảng {a}', yes: 'Đồng ý, làm đi', no: 'Để sau', noWhy: 'Mình trả lời khách thế nào?', saidYes: 'Đồng ý', saidNo: 'Để sau', writeAsk: 'Ghi yêu cầu', askWords: 'Khách muốn gì?', askMany: 'Việc này dùng hết bao nhiêu?',
  months: 'Từng tháng', notSent: 'Chưa gửi', running: 'Tháng này', sent: 'Đã gửi {d}', came: '{a} chuyển từ trước sang', stays: '{a} chuyển sang tháng sau', overBy: 'vượt {a}', bill: 'Hoá đơn', oneOff: 'Một phần tháng: {a} trên {b} ngày',
  terms: 'Đã thỏa thuận', newTerms: 'Điều khoản mới', from: 'Từ ngày', since: 'từ {d}', next: 'Từ {d}', crew: 'Ai dành thời gian', crewLine: 'Số nửa ngày mỗi tuần. Buổi sáng là một, buổi chiều là một.', crewNone: '{n} lo tất cả.', change: 'Sửa', half: 'nửa ngày mỗi tuần', person: 'Thêm người',
  page: 'Sao chép trang của khách', pageCopied: 'Đã sao chép. Hãy gửi cho khách.', pageSee: 'Xem trang của khách', pageShut: 'Đóng trang của khách', pageOpen: 'Mở trang cho khách', pageOff: 'Trang của khách đã đóng.', pageOn: 'Khách đã mở được trang.', customer: 'Mở hồ sơ khách', end: 'Kết thúc', endDay: 'Ngày cuối', endWhy: 'Vì sao kết thúc?', endLine: 'Đã thỏa thuận báo trước {n} ngày. Sớm nhất có thể kết thúc {d}.', endUndo: 'Vẫn làm tiếp', cancel: 'Huỷ', save: 'Lưu', close: 'Đóng', gone: 'Thỏa thuận này không còn ở đây.', lead: 'Ai phụ trách',
  who: 'Cho khách nào?', undo: 'Đổi', unit: 'Tính theo gì?', u_hours: 'Giờ', u_pieces: 'Sản phẩm', u_visits: 'Buổi hẹn', u_care: 'Không tính', careLine: 'Mình chăm sóc trọn gói, một giá mỗi tháng.', many: 'Mỗi tháng bao nhiêu?', word: 'Bạn gọi chúng là gì?', wordHint: 'video', price: 'Giá mỗi tháng', rest: 'Phần còn dư thì sao?', gone_: 'Hết tháng là hết', once: 'Giữ thêm một tháng', saved: 'Cộng dồn', more_: 'Nếu làm nhiều hơn?', moreAsk: 'Hỏi khách trước', moreBill: 'Tính thêm tiền', morePer_hours: 'Giá mỗi giờ', morePer_pieces: 'Giá mỗi sản phẩm', morePer_visits: 'Giá mỗi buổi', notice: 'Báo trước mấy ngày', until: 'Ngày cuối, nếu có', write: 'Ghi lại', termsLine: 'Điều khoản mới tính từ ngày đó. Trước đó vẫn giữ nguyên.', wasSo: 'Hiện tại',
  s_gone: 'Phần còn dư hết tháng là hết.', s_once: 'Phần còn dư giữ thêm một tháng.', s_saved: 'Phần còn dư được cộng dồn.', s_ask: 'Nhiều hơn thì hỏi khách trước.', s_more: 'Thêm một: {s}.', s_moreHour: 'Thêm mỗi giờ: {s}.', s_notice: 'Báo trước {n} ngày.', s_noNotice: 'Có thể dừng bất cứ ngày nào.', aMonth: 'mỗi tháng',
  sendTitle: '{m} cho {n}', sendNote: 'Vài lời của bạn', sendHint: 'Điều gì tốt, và sắp tới làm gì.', willSee: 'Khách sẽ đọc trang này', waitsLine: '{a} còn chờ duyệt. Phần này chưa có trong đây và sẽ tính vào tháng sau.', earlyLine: 'Tháng này chưa hết. Việc làm sau hôm nay sẽ tính vào tháng sau.', overAsked: 'Vượt {a}. Đã hẹn sẽ hỏi trước, nên không tính tiền phần này.', overBilled: 'Vượt {a}, tính thêm {s}.', billDraft: 'Đã tạo bản nháp hoá đơn {s}. Người phụ trách thu tiền sẽ gửi cho khách.', noBill: 'Không kèm hoá đơn.', lineBase: 'Việc theo thỏa thuận, {m}', lineExtra: 'Làm thêm {a}, {m}', isSent: '{m} đã có trên trang của khách', isSentLine: 'Sao chép địa chỉ trang rồi gửi cho khách.', seeBill: 'Xem hoá đơn', write_: 'Nhắn cho khách', back: 'Quay lại {n}',
  paperFor: 'Gửi {n}', weDid: 'Những việc đã làm cho bạn', inAll: 'Đã dùng', had: 'Thỏa thuận', cameAlong: 'Từ trước chuyển sang', extraRow: 'Làm thêm', staysRow: 'Chuyển sang tháng sau', thanks: 'Cảm ơn bạn về tháng này.', nothingCounted: 'Bên mình đã chăm sóc bạn suốt tháng.',
  needs1: 'Khách mới cần', needs2: 'nửa ngày mỗi tuần', fitsFrom: 'Nhận được từ {d}, với {n}.', fitsNow: 'Nhận được ngay, với {n}.', fitsNone: 'Sáu tuần tới không ai còn trống nhiều như vậy.', orWith: 'Hoặc với {n}, từ {d}.', free: 'trống', freeOne: 'trống', isOver: 'quá tải', kPromised: 'Đã hứa', kBooked: 'Trong lịch', kOff: 'Nghỉ', kFree: 'Trống', roomFig: 'nửa ngày trống tuần sau', roomOver: '{n} đã nhận quá nhiều', roomOverOne: '{n} đã nhận quá nhiều', roomFine: 'Không ai nhận quá nhiều.', week: 'Tuần {d}', roomNone: 'Chưa có ai để xếp việc', roomNoneLine: 'Mời những người làm việc vào, tuần của họ sẽ hiện ở đây.', thisWeek: 'Tuần này',
}
export const useT = words(EN, VI)
export type T = typeof EN
export const wordsIn = (lang: Lang): T => (lang === 'vi' ? VI : EN)

/** "6 h 30 min", "12 clips", "1 visit". `round`: to the hour, where half of one says nothing. */
export function amount(lang: Lang, { unit, word }: { unit: MonthlyUnit; word?: string | undefined }, many: number, round = false): string {
  const vi = lang === 'vi', n = Math.abs(many)
  if (unit === 'hours') { if (round && n >= 60) { const hours = Math.round(n / 60); return vi ? `${hours} giờ` : `${hours} ${hours === 1 ? 'hour' : 'hours'}` } const hours = Math.floor(n / 60), rest = n % 60; return [hours || !rest ? `${hours} ${vi ? 'giờ' : 'h'}` : '', rest ? `${rest} ${vi ? 'phút' : 'min'}` : ''].filter(Boolean).join(' ') }
  const called = unit === 'visits' ? (vi ? 'buổi' : 'visits') : word || (vi ? 'sản phẩm' : 'pieces')
  return `${n} ${n === 1 && !vi && called.length > 3 ? called.replace(/([^s])s$/, '$1') : called}`
}
/** "42.5 of 60 h", "8 of 12 clips": short enough to stand at the end of a row. */
export function ofSays(lang: Lang, term: { unit: MonthlyUnit; word?: string | undefined }, a: number, b: number): string {
  const joined = lang === 'vi' ? 'trên' : 'of'; if (term.unit !== 'hours') return `${a} ${joined} ${amount(lang, term, b)}`
  const hours = (n: number) => (Math.round(n / 6) / 10).toLocaleString(place(lang)); return `${hours(a)} ${joined} ${hours(b)} ${lang === 'vi' ? 'giờ' : 'h'}`
}
const place = (lang: Lang) => (lang === 'vi' ? 'vi' : 'en-GB')
export const monthSays = (lang: Lang, month: string, year = false) => { const words = new Intl.DateTimeFormat(place(lang), { month: 'long', timeZone: 'UTC', ...(year ? { year: 'numeric' } : {}) }).format(Date.parse(`${month}-15T00:00:00Z`)); return words.replace(/^./, (one) => one.toUpperCase()) }
export const daySays = (lang: Lang, day: string, year = false) => (lang === 'vi' ? `${Number(day.slice(8))}/${Number(day.slice(5, 7))}${year ? `/${day.slice(0, 4)}` : ''}` : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC', ...(year ? { year: 'numeric' } : {}) }).format(Date.parse(`${day}T00:00:00Z`)))
const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
/** Where the month goes, in words. */
export function paceSays(lang: Lang, pace: Pace, term: Pick<MonthlyTerm, 'unit' | 'word'>): string {
  const vi = lang === 'vi'
  if (pace.is === 'over') return vi ? `Đã vượt ${amount(lang, term, pace.by)}` : `${amount(lang, term, pace.by)} over already`
  if (pace.is === 'will') { const by = amount(lang, term, pace.by, true), day = Number(pace.day.slice(8)); if (pace.full) return vi ? `Đã dùng hết, cứ đà này sẽ vượt ${by}` : `All used, and at this pace ${by} over`; return vi ? `Cứ đà này sẽ vượt ${by}, hết vào ngày ${day}` : `At this pace all used by the ${nth(day)}, and ${by} over` }
  if (pace.is === 'fits') return pace.left ? (vi ? `Cứ đà này còn dư ${amount(lang, term, pace.left, true)}` : `At this pace ${amount(lang, term, pace.left, true)} left over`) : vi ? 'Cứ đà này là vừa đủ' : 'At this pace it fits just right'
  return pace.is === 'early' ? (vi ? 'Tháng mới bắt đầu' : 'The month has only begun') : ''
}
const STOPS: Record<DealStop, [string, string]> = {
  gone: ['This is not here any more.', 'Mục này không còn ở đây.'], who: ['Choose a customer first.', 'Hãy chọn khách trước.'], many: ['Say how many a month.', 'Hãy ghi mỗi tháng bao nhiêu.'], money: ['Write the price.', 'Hãy ghi giá.'], day: ['Check the day.', 'Hãy xem lại ngày.'],
  past: ['That time is settled. Choose a later day.', 'Thời gian đó đã chốt. Hãy chọn ngày sau đó.'], unit: ['Something else is counted only from the first of a month.', 'Chỉ đổi cách tính từ ngày đầu tháng.'], sent: ['That month was sent already.', 'Tháng đó đã gửi rồi.'], early: ['There is nothing in that month to send.', 'Tháng đó chưa có gì để gửi.'], empty: ['Write it down first.', 'Hãy ghi trước đã.'],
  why: ['Say why first.', 'Hãy ghi lý do trước.'], said: ['It was answered already.', 'Việc này đã được trả lời.'], over: ['It has ended by then.', 'Lúc đó đã kết thúc rồi.'], moved: ['Something changed just now. Look at it once more.', 'Vừa có thay đổi. Hãy xem lại một lần.'],
  tasks: ['No task table is ready for this customer yet.', 'Chưa thể tạo việc. Hãy kiểm tra hồ sơ khách và bảng công việc.'],
}
export const stopSays = (lang: Lang, stop: DealStop) => STOPS[stop][lang === 'vi' ? 1 : 0]
/** What waits, as a title in the list of things to do. */
export function waitSays(lang: Lang, who: string, wait: DealWait): string {
  const vi = lang === 'vi'
  if (wait.is === 'ask') return vi ? `${who} muốn thêm việc mới` : `${who} asked for something new`
  if (wait.is === 'hours') return vi ? `${amount(lang, { unit: 'hours' }, wait.minutes)} cho ${who} chờ duyệt hơn một tuần` : `${amount(lang, { unit: 'hours' }, wait.minutes)} for ${who} have waited a week for a yes`
  if (wait.is === 'month') return vi ? `Gửi ${monthSays(lang, wait.month).toLowerCase()} cho ${who}` : `Send ${who} their ${monthSays(lang, wait.month)}`
  if (wait.is === 'ends') return vi ? `Thỏa thuận với ${who} kết thúc ${daySays(lang, wait.day)}` : `The agreement with ${who} ends on ${daySays(lang, wait.day)}`
  return vi ? `Hai tháng liền ${who} dùng chưa đến một nửa` : `${who} used less than half, two months in a row`
}
export function waitLine(lang: Lang, wait: DealWait): string {
  const vi = lang === 'vi'
  if (wait.is === 'hours') return vi ? 'Chưa duyệt thì chưa tính cho khách' : 'Until then they are not in the month'
  if (wait.is === 'ends') return vi ? 'Nói chuyện với khách về việc tiếp tục' : 'Talk to them about going on'
  if (wait.is === 'quiet') return vi ? 'Hỏi xem khách còn cần gì, trước khi họ hỏi vì sao họ trả tiền' : 'Ask what they need, before they ask what they pay for'
  return ''
}
