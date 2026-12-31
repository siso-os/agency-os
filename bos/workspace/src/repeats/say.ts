// origin: siso build. The words of Repeating bills, and its days, rhythms and sums the way somebody says them.
import { dateFormat, intlLocale } from '@siso-blocks/ui'
import type { Lang } from '../base/model.ts'
import { words } from '../base/words.ts'
import type { Every } from './kinds.ts'

export const useT = words(
  {
    title: 'Repeating bills', going: 'Going out', ended: 'Ended', back: 'All repeating bills', add: 'New repeating bill', find: 'Find a customer', noneFound: 'Nobody by that name.', noEnded: 'None has ended.',
    empty: 'No bill repeats yet', emptyLine: 'Say once what somebody pays every month. The invoice then writes and sends itself until you stop it.',
    comes: 'a month comes back by itself, before tax', from: 'from {n} customer|from {n} customers', lateAll: '{sum} of what went out is late', allPaid: 'Everything that is due has been paid.', waiting: '{n} bill waits for you to send it|{n} bills wait for you to send them',
    chart: 'What came back every month', began: '{sum} began', more: '{sum} went up', less: '{sum} went down', left: '{sum} left', still: 'Nothing moved', atEnd: '{month}: {sum} a month',
    next: 'Next on {day}', rests: 'Rests', restsSince: 'Rests since {day}', endedOn: 'Ended on {day}', late: '{n} bill late|{n} bills late', each_week: 'a week', each_month: 'a month', each_quarter: 'a quarter', each_year: 'a year',
    // the sentence
    bill: 'Bill', whom: 'a customer', pickWho: 'Who pays?', forWhat: 'for', what: 'What for?', noWhat: 'what they get', noSum: 'an amount', and: 'and', addLine: 'something more', every: 'every', pickEvery: 'How often?', week: 'week', month: 'month', quarter: 'quarter', year: 'year',
    on: 'on', pickDay: 'On which day?', same: 'the day it begins', day: 'the {n}', starting: 'beginning', pickStart: 'When does it begin?', today: 'today', payFor: 'They pay for', pickSide: 'For which time?', ahead: 'the time ahead', behind: 'the time that has passed',
    early: 'The days until {day} are', pickPart: 'And the days before that?', part: 'paid for by the day', free: 'not billed',
    eachIs: 'Each bill', pickSend: 'How does it leave?', byItself: 'goes out by itself', asDraft: 'waits for me as a draft', toMail: 'to', noMail: 'their email', mail: 'Which email?', withDays: 'with', days: '{n} day to pay|{n} days to pay', atOnce: 'no days to pay', pickDue: 'How long do they have?',
    until: 'It goes on', pickUntil: 'Until when?', forever: 'until somebody stops it', untilDay: 'until {day}', orDay: 'Or until a day', and2: 'and', rest: 'rests when {n} is late|rests when {n} are late', neverRests: 'does not rest when they are late', pickRest: 'When they do not pay?', tax: 'tax comes on top', plus: 'Plus', taxIn: 'tax is in the price', nextOn: 'The next one goes out on',
    // one line of it
    words: 'What for', price: 'Price', many: 'How many', ready: 'Done', take: 'Take it off', fromNext: 'From the next bill', fromNow: 'From today', gapMore: '{sum} more on the next bill, for the days that are left', gapLess: '{sum} less on the next bill, for the days that are left', restOf: '{what} from {day}',
    // what comes
    first: 'The first bill', nextBill: 'The next bill', due: 'on {day}, for {span}', withTax: 'with tax', then: 'Then {sum} {every}.', start: 'Start', needWho: 'Say who pays.', needSum: 'Say what for and how much.', needMail: 'Write their email, or let it wait for you as a draft.',
    onceOnly: 'on this bill only', addOnce: 'Add something once', now: 'Bill now', skip: 'Skip this one', skipped: 'Skipped. The next one goes out on {day}.', billed: 'The bill has gone out', drafted: 'The bill is ready as a draft', undo: 'Undo',
    letRest: 'Let it rest', wake: 'Let it go on', end: 'End it', why: 'Why?', whyHint: 'For whoever looks later', restLine: 'No bill goes out until you let it go on. The time it rested is not asked for.', endLine: 'No bill goes out after this. What is owed already stays owed.',
    bills: 'Its bills', noBills: 'None has gone out yet.', paid: 'Paid', open: 'Due {day}', lateBill: 'Late since {day}', draft: 'Draft', void: 'Cancelled', part_: '{sum} still to pay',
    story: 'How it went', s_on: '{who} set it up, {sum} a month', s_on2: '{who} let it go on, {sum} a month', s_changed: '{who} changed it, {sum} a month from then on', s_rest: '{who} let it rest', s_rest_self: 'It rested by itself', s_end: '{who} ended it', s_end_self: 'It ended by itself', gone: 'This repeating bill is not here', goneLine: 'It was taken away, or it belongs to somebody else.',
    noWay: 'Mail is not connected yet. Until it is, every bill waits in Invoices and you are told.', join: 'Connect mail', make: 'Make it repeat', makeLine: 'It goes out again by itself', made: 'It repeats from now on', isOne: 'Goes out {every}',
  },
  {
    title: 'Hoá đơn định kỳ', going: 'Đang chạy', ended: 'Đã kết thúc', back: 'Tất cả hoá đơn định kỳ', add: 'Hoá đơn định kỳ mới', find: 'Tìm khách', noneFound: 'Không có ai tên này.', noEnded: 'Chưa có hoá đơn nào kết thúc.',
    empty: 'Chưa có hoá đơn định kỳ', emptyLine: 'Chỉ cần nói một lần khách trả gì mỗi tháng. Hoá đơn sẽ tự viết và tự gửi đến khi bạn dừng.',
    comes: 'mỗi tháng tự quay lại, trước thuế', from: 'từ {n} khách', lateAll: '{sum} đã quá hạn', allPaid: 'Mọi khoản đến hạn đều đã trả.', waiting: '{n} hoá đơn đang chờ bạn gửi',
    chart: 'Số tiền quay lại mỗi tháng', began: '{sum} bắt đầu', more: '{sum} tăng thêm', less: '{sum} giảm bớt', left: '{sum} rời đi', still: 'Không thay đổi', atEnd: '{month}: {sum} mỗi tháng',
    next: 'Kỳ tới {day}', rests: 'Tạm nghỉ', restsSince: 'Tạm nghỉ từ {day}', endedOn: 'Kết thúc {day}', late: '{n} hoá đơn quá hạn', each_week: 'mỗi tuần', each_month: 'mỗi tháng', each_quarter: 'mỗi quý', each_year: 'mỗi năm',
    bill: 'Tính tiền', whom: 'một khách', pickWho: 'Ai trả?', forWhat: 'cho', what: 'Cho việc gì?', noWhat: 'những gì họ nhận', noSum: 'số tiền', and: 'và', addLine: 'thêm khoản khác', every: 'mỗi', pickEvery: 'Bao lâu một lần?', week: 'tuần', month: 'tháng', quarter: 'quý', year: 'năm',
    on: 'vào', pickDay: 'Vào ngày nào?', same: 'đúng ngày bắt đầu', day: 'ngày {n}', starting: 'bắt đầu', pickStart: 'Khi nào bắt đầu?', today: 'hôm nay', payFor: 'Khách trả cho', pickSide: 'Cho khoảng thời gian nào?', ahead: 'thời gian sắp tới', behind: 'thời gian đã qua',
    early: 'Những ngày trước {day}', pickPart: 'Còn những ngày trước đó?', part: 'tính theo ngày', free: 'không tính tiền',
    eachIs: 'Mỗi hoá đơn', pickSend: 'Gửi đi thế nào?', byItself: 'tự gửi đi', asDraft: 'chờ tôi xem trước', toMail: 'đến', noMail: 'email của khách', mail: 'Email nào?', withDays: 'với', days: '{n} ngày để trả', atOnce: 'hạn trả ngay', pickDue: 'Khách có bao lâu để trả?',
    until: 'Kéo dài', pickUntil: 'Đến khi nào?', forever: 'đến khi có người dừng', untilDay: 'đến {day}', orDay: 'Hoặc đến một ngày', and2: 'và', rest: 'tạm nghỉ khi trễ {n} hoá đơn', neverRests: 'không nghỉ khi khách trả trễ', pickRest: 'Khi khách không trả?', tax: 'thuế tính thêm', plus: 'Cộng', taxIn: 'thuế đã nằm trong giá', nextOn: 'Kỳ tới gửi vào',
    words: 'Cho việc gì', price: 'Giá', many: 'Số lượng', ready: 'Xong', take: 'Bỏ khoản này', fromNext: 'Từ hoá đơn tới', fromNow: 'Từ hôm nay', gapMore: 'Hoá đơn tới cộng thêm {sum} cho những ngày còn lại', gapLess: 'Hoá đơn tới bớt {sum} cho những ngày còn lại', restOf: '{what} từ {day}',
    first: 'Hoá đơn đầu tiên', nextBill: 'Hoá đơn tới', due: 'vào {day}, cho {span}', withTax: 'gồm thuế', then: 'Sau đó {sum} {every}.', start: 'Bắt đầu', needWho: 'Hãy chọn người trả.', needSum: 'Hãy ghi việc gì và bao nhiêu tiền.', needMail: 'Hãy ghi email của khách, hoặc để hoá đơn chờ bạn xem.',
    onceOnly: 'chỉ trên hoá đơn này', addOnce: 'Thêm một khoản một lần', now: 'Gửi ngay', skip: 'Bỏ qua kỳ này', skipped: 'Đã bỏ qua. Kỳ tới gửi {day}.', billed: 'Hoá đơn đã gửi', drafted: 'Hoá đơn nháp đã sẵn sàng', undo: 'Hoàn tác',
    letRest: 'Cho tạm nghỉ', wake: 'Cho chạy tiếp', end: 'Kết thúc', why: 'Vì sao?', whyHint: 'Để người xem sau hiểu', restLine: 'Không gửi hoá đơn nào đến khi bạn cho chạy tiếp. Thời gian nghỉ không tính tiền.', endLine: 'Từ đây không gửi hoá đơn nào nữa. Khoản còn nợ vẫn còn nợ.',
    bills: 'Các hoá đơn', noBills: 'Chưa có hoá đơn nào gửi đi.', paid: 'Đã trả', open: 'Hạn {day}', lateBill: 'Quá hạn từ {day}', draft: 'Nháp', void: 'Đã huỷ', part_: 'còn {sum} chưa trả',
    story: 'Diễn biến', s_on: '{who} lập ra, {sum} mỗi tháng', s_on2: '{who} cho chạy tiếp, {sum} mỗi tháng', s_changed: '{who} đổi, từ đó {sum} mỗi tháng', s_rest: '{who} cho tạm nghỉ', s_rest_self: 'Tự tạm nghỉ', s_end: '{who} kết thúc', s_end_self: 'Tự kết thúc', gone: 'Không có hoá đơn định kỳ này', goneLine: 'Có thể đã bị xoá, hoặc thuộc về người khác.',
    noWay: 'Chưa nối email. Đến khi nối xong, hoá đơn chờ sẵn trong mục Hoá đơn và bạn được báo.', join: 'Nối email', make: 'Cho lặp lại', makeLine: 'Hoá đơn sẽ tự gửi lại', made: 'Từ giờ hoá đơn sẽ lặp lại', isOne: 'Gửi {every}',
  },
)
export type T = ReturnType<typeof useT>
/** `one|more` when a count is said two ways: which of them goes by {n}. */
export const put = (says: string, parts: Record<string, string | number>) => { const [one, more] = says.split('|'); return (more && String(parts.n) !== '1' ? more : one!).replace(/\{(\w+)\}/g, (_, name: string) => String(parts[name] ?? '')) }

const date = (lang: Lang, day: string, how: Intl.DateTimeFormatOptions) => dateFormat(intlLocale(lang), { ...how, timeZone: 'UTC' }).format(Date.parse(`${day}T00:00:00Z`))
export const daySays = (lang: Lang, day: string, today = '') => date(lang, day, { day: 'numeric', month: 'long', ...(today && day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) })
export const monthSays = (lang: Lang, month: string, short = false) => (short && lang === 'vi' ? `Th ${Number(month.slice(5, 7))}` : date(lang, `${month}-01`, short ? { month: 'short' } : { month: 'long', year: 'numeric' }))
export const weekdaySays = (lang: Lang, day: string) => date(lang, day, { weekday: 'long' })
const nthSays = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`
export const dateSays = (t: T, lang: Lang, n: number) => put(t.day, { n: lang === 'vi' ? n : nthSays(n) })
/** "every month on the 1st" */
export function rhythmSays(t: T, lang: Lang, every: Every, from: string): string {
  const day = every === 'week' ? weekdaySays(lang, from) : every === 'year' ? date(lang, from, { day: 'numeric', month: 'long' }) : dateSays(t, lang, Number(from.slice(8, 10)))
  return every === 'week' ? `${t.every} ${day}` : `${t.every} ${t[every]} ${t.on} ${day}`
}
