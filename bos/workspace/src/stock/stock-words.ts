// origin: siso build. What a shelf says, in both languages.
import type { Batch, Lang } from '../base/model.ts'
import { words } from '../base/words.ts'
import { formatNumber, getLocale, dateFormat } from '@siso-blocks/ui'
import { dayAt } from '../fields/values.ts'
import type { No } from './goods.ts'
import type { Item } from './shelf.ts'

export const useStockWords = words(
  {
    order: 'to order', nothing: 'Nothing to order', until: 'Enough of everything until', enough: 'Enough of everything', write: 'Write the order', count: 'Count the shelf', line: 'order line', here: 'here', now: 'There are', left: 'left',
    none: 'None left', minus: 'Less than none: count it again', blank: 'Nobody has counted it', today: 'Runs out today', tomorrow: 'Runs out tomorrow', on: 'Runs out on', days: 'days left', weeks: 'weeks left', months: 'months left', long: 'More than half a year',
    coming: 'on its way', held: 'spoken for', waste: 'will be past their date', past: 'past its date', came: 'It came', counted: 'Counted', arrived: 'Came in', took: 'Took out', take: 'Take out', change: 'Change how many', howMany: 'How many are there?', howCame: 'How many came?', howTook: 'How many?', save: 'Save', why: 'What for?', whys: 'used|broken|past its date|given away',
    rest: 'The rest still comes', should: 'It should be', right: 'Exactly right', cameToo: 'It came', fewer: 'fewer than there should be', more: 'more than there should be', first: 'counted for the first time', undo: 'Take it back',
    all: 'All', of: 'of', next: 'Next', skip: 'Skip', restRight: 'The rest is right', done: 'All counted', again: 'Count it once more', nowhere: 'No place', rub: 'Rub out', clear: 'Clear', matched: 'Every number was right', off: 'did not match', worth: 'worth', missing: 'missing', over: 'too many', back: 'Back to', gone: 'None of these can be counted',
    to: 'to', hello: 'Hello', we: 'this is', send: 'Please send us', thanks: 'Thank you!', whatsapp: 'WhatsApp', mail: 'Email', copy: 'Copy the words', copied: 'The words are copied', mark: 'It is ordered', also: 'While you are at it', nobody: 'Without a supplier', less: 'One less', plus: 'One more', things: 'thing|things', about: 'about', ordered: 'Ordered', sent: 'On its way to us', noOrder: 'Nothing has to be ordered', noLine: 'Things show up here once they reach their order line.', pick: 'Whom from', edit: 'Change the words', kept: 'Done',
    where: 'What went in and out', forecast: 'at this pace', a: 'a day', week: 'a week', start: 'counted', nothingYet: 'Nothing has moved yet.',
    set: 'What moves it', nothing_: 'No', howUnit: 'Counted in', where_: 'Kept in', number: 'The number', at: 'Order at', full: 'A full shelf', pack: 'In boxes of', from: 'Bought from', good: 'Good until', out: 'Takes from it', in: 'Adds to it', each: 'one each', any: 'always', when: 'once', day: 'by its day', add: 'Another table', noLinks: 'Link a table to this one, such as its sales, and they take from it by themselves.', stop: 'Make it a plain number again', make: 'A new field', no: 'Not said', noShelf: 'A shelf needs a number: how many there are.', addNumber: 'Add “In stock”', inStock: 'In stock', orderAt: 'Order at',
    batches: 'Batches', batchNo: 'Batch number', before: 'There before', cameOn: 'came', best: 'best before', bestBy: 'Best before', oneCost: 'What one cost', each1: 'each', noCost: 'Cost not said', unsaid: 'without a cost', worthNow: 'worth', keptFor: 'kept for orders', stopped: 'Held back', stop1: 'Hold it back', let: 'Sell it again', stopWhy: 'Why hold it back?', stopWhys: 'recalled|damaged|to be checked', move: 'Move', change1: 'Change', where1: 'Where to?', usual: 'Usual place', soon: 'Runs out of date', overOn: 'since', whichB: 'From which batch?', itself: 'The next one', serials: 'Their numbers', serialsHow: 'One on each line, or A001..A020', which: 'Which ones?', pieces: 'Single pieces', isHere: 'Here', went1: 'went to', warranty: 'warranty until', lost: 'went out, and nobody said which', say: 'Say which', giveNo: 'Give them numbers', noNumber: 'have no number yet', rule: 'What goes out first', ruleSoon: 'The soonest best before', ruleFirst: 'What came first', eachNo: 'Each piece has its own number', coverFor: 'Warranty in months', justCount: 'Only count it again', setup: 'How batches work', allGone: 'No batch has any left.', more1: 'Details', countEach: 'What is there of each?', got: 'Who got some', nobodyGot: 'Nobody has any of it.', olds: 'Empty batches', fixCost: 'The cost was wrong', leftNow: 'What is left', goneToo: 'what went', count1: 'Count', fewer1: 'Fewer',
    few: 'There are not that many to give', gone1: 'That is not here any more', held1: 'That batch is held back', which1: 'Say which ones: as many numbers as pieces', twice: 'One of these numbers is there already', none1: 'That is not a number',
  },
  {
    order: 'cần đặt', nothing: 'Chưa cần đặt gì', until: 'Đủ hàng đến', enough: 'Đủ hàng', write: 'Viết đơn đặt', count: 'Kiểm kho', line: 'mức đặt hàng', here: 'có sẵn', now: 'Còn', left: 'còn',
    none: 'Hết hàng', minus: 'Ít hơn không: hãy đếm lại', blank: 'Chưa ai đếm', today: 'Hết trong hôm nay', tomorrow: 'Ngày mai là hết', on: 'Hết vào', days: 'ngày nữa hết', weeks: 'tuần nữa hết', months: 'tháng nữa hết', long: 'Hơn nửa năm nữa',
    coming: 'đang về', held: 'đã có người đặt', waste: 'sẽ quá hạn', past: 'quá hạn dùng', came: 'Hàng đã về', counted: 'Đã đếm', arrived: 'Nhập vào', took: 'Lấy ra', take: 'Lấy ra', change: 'Đổi số lượng', howMany: 'Đang có bao nhiêu?', howCame: 'Về bao nhiêu?', howTook: 'Bao nhiêu?', save: 'Lưu', why: 'Để làm gì?', whys: 'đã dùng|bị hỏng|quá hạn|đem tặng',
    rest: 'Phần còn lại vẫn về', should: 'Đúng ra là', right: 'Khớp', cameToo: 'Đã về', fewer: 'ít hơn sổ', more: 'nhiều hơn sổ', first: 'đếm lần đầu', undo: 'Hoàn tác',
    all: 'Tất cả', of: 'trên', next: 'Tiếp', skip: 'Bỏ qua', restRight: 'Phần còn lại đúng rồi', done: 'Đã đếm xong', again: 'Đếm lại lần nữa', nowhere: 'Chưa rõ chỗ', rub: 'Xoá số cuối', clear: 'Xoá hết', matched: 'Mọi số đều khớp', off: 'không khớp', worth: 'trị giá', missing: 'thiếu', over: 'thừa', back: 'Về', gone: 'Không có gì để đếm',
    to: 'gửi', hello: 'Chào', we: 'bên mình là', send: 'Cho mình đặt', thanks: 'Cảm ơn nhé!', whatsapp: 'WhatsApp', mail: 'Email', copy: 'Chép lời nhắn', copied: 'Đã chép lời nhắn', mark: 'Đã đặt rồi', also: 'Đặt kèm luôn', nobody: 'Chưa rõ nhà cung cấp', less: 'Bớt một', plus: 'Thêm một', things: 'món', about: 'khoảng', ordered: 'Đã đặt', sent: 'Hàng đang về', noOrder: 'Chưa cần đặt gì', noLine: 'Món nào xuống đến mức đặt hàng sẽ hiện ở đây.', pick: 'Đặt của ai', edit: 'Đổi lời nhắn', kept: 'Xong',
    where: 'Hàng ra và vào', forecast: 'với tốc độ này', a: 'mỗi ngày', week: 'mỗi tuần', start: 'đếm được', nothingYet: 'Chưa có gì ra vào.',
    set: 'Điều gì làm nó đổi', nothing_: 'Không', howUnit: 'Đếm theo', where_: 'Để ở', number: 'Con số', at: 'Đặt khi còn', full: 'Đầy kệ', pack: 'Mỗi thùng', from: 'Mua của', good: 'Hạn dùng', out: 'Lấy bớt', in: 'Thêm vào', each: 'mỗi dòng một', any: 'luôn luôn', when: 'khi', day: 'theo ngày', add: 'Bảng khác', noLinks: 'Nối một bảng vào bảng này, như bảng bán hàng, thì nó tự trừ đi.', stop: 'Trở lại số thường', make: 'Trường mới', no: 'Chưa nói', noShelf: 'Kệ hàng cần một con số: đang có bao nhiêu.', addNumber: 'Thêm “Tồn kho”', inStock: 'Tồn kho', orderAt: 'Đặt khi còn',
    batches: 'Các lô', batchNo: 'Số lô', before: 'Có từ trước', cameOn: 'về ngày', best: 'dùng trước', bestBy: 'Hạn dùng', oneCost: 'Giá vốn mỗi cái', each1: 'mỗi cái', noCost: 'Chưa rõ giá vốn', unsaid: 'chưa rõ giá vốn', worthNow: 'trị giá', keptFor: 'giữ cho đơn hàng', stopped: 'Đang giữ lại', stop1: 'Giữ lại, không bán', let: 'Cho bán lại', stopWhy: 'Vì sao giữ lại?', stopWhys: 'bị thu hồi|bị hỏng|cần kiểm tra', move: 'Chuyển', change1: 'Sửa', where1: 'Chuyển đến đâu?', usual: 'Chỗ thường để', soon: 'Sắp hết hạn', overOn: 'từ', whichB: 'Lấy từ lô nào?', itself: 'Lô kế tiếp', serials: 'Số của từng cái', serialsHow: 'Mỗi dòng một số, hoặc A001..A020', which: 'Những cái nào?', pieces: 'Từng cái một', isHere: 'Đang ở đây', went1: 'đã giao cho', warranty: 'bảo hành đến', lost: 'đã xuất mà chưa ai nói là cái nào', say: 'Nói rõ cái nào', giveNo: 'Ghi số cho chúng', noNumber: 'chưa có số', rule: 'Xuất lô nào trước', ruleSoon: 'Lô hết hạn sớm nhất', ruleFirst: 'Lô về trước', eachNo: 'Mỗi cái có số riêng', coverFor: 'Bảo hành mấy tháng', justCount: 'Chỉ đếm như trước', setup: 'Cách dùng lô', allGone: 'Không lô nào còn hàng.', more1: 'Chi tiết', countEach: 'Mỗi lô còn bao nhiêu?', got: 'Ai đã nhận', nobodyGot: 'Chưa ai nhận hàng lô này.', olds: 'Các lô đã hết', fixCost: 'Giá vốn bị sai', leftNow: 'Phần còn lại', goneToo: 'phần đã xuất', count1: 'Đếm', fewer1: 'Thu gọn',
    few: 'Không đủ hàng để xuất', gone1: 'Hàng này không còn ở đây', held1: 'Lô này đang giữ lại', which1: 'Hãy nói rõ cái nào: bao nhiêu cái thì bấy nhiêu số', twice: 'Có số đã tồn tại rồi', none1: 'Đó không phải là số',
  },
)
export type StockWords = ReturnType<typeof useStockWords>
const place = (lang: Lang) => (lang === 'vi' ? 'vi-VN' : 'en-GB')
export const longDay = (day: string, lang: Lang) => dateFormat(place(lang), { weekday: 'long', day: 'numeric', month: 'long' }).format(dayAt(day))
export const shortDay = (day: string, lang: Lang) => dateFormat(place(lang), { day: 'numeric', month: 'short' }).format(dayAt(day))
/** The day it runs out, said the way it is thought of: today, on Friday, in three weeks. */
export function lasts(one: Item, t: StockWords, lang: Lang): string {
  if (one.stand === 'blank') return t.blank
  if ((one.level ?? 0) < 0) return t.minus
  if (one.level === 0) return t.none
  const days = one.days; if (days === undefined || !one.out) return ''
  if (days < 1) return t.today
  if (days < 2) return t.tomorrow
  if (days < 7) return `${t.on} ${dateFormat(place(lang), { weekday: 'long' }).format(dayAt(one.out))}`
  return days < 21 ? `${Math.floor(days)} ${t.days}` : days < 70 ? `${Math.round(days / 7)} ${t.weeks}` : days < 185 ? `${Math.round(days / 30.4)} ${t.months}` : t.long
}
/** "9 bottles", "2,5 kg": the number, and what it is a number of. */
/** Six doses and one dose, five kg and one kg. A unit in another language stays as somebody wrote it. */
export function unitOf(n: number, unit: string): string {
  const said = unit.toLowerCase()
  return n === 1 || getLocale() !== 'en' || !/^[a-z ]{3,}$/.test(said) || /(s|pcs)$/.test(said) && !/(ss|x|ch|sh)$/.test(said) ? said : /(ss|x|ch|sh)$/.test(said) ? `${said}es` : /[^aeiou]y$/.test(said) ? `${said.slice(0, -1)}ies` : `${said}s`
}
export const many = (n: number, unit: string) => `${formatNumber(n)}${unit ? ` ${unitOf(n, unit)}` : ''}`
/** "L204", or what lay there before batches, or the day it came. */
export const batchName = (one: Batch, t: StockWords, lang: Lang) => one.code ? (one.code.startsWith('ton/') ? `${one.code} (${lang === 'vi' ? 'chưa có phiếu nhập' : 'no receipt yet'})` : one.code) : (one.first ? t.before : `${t.cameOn} ${shortDay(one.came, lang)}`)
export const refusal = (why: No, t: StockWords, free?: number) => `${{ few: t.few, gone: t.gone1, held: t.held1, which: t.which1, twice: t.twice, none: t.none1 }[why]}${why === 'few' && free !== undefined ? ` (${formatNumber(free)})` : ''}`
