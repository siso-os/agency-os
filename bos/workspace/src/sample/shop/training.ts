// origin: siso build. The made-up shop's lessons: one short course for whoever starts here, one for the counters and one for the back store, and who has
// done which. One lesson changed last week, so some read it again.
import type { Held, Lang, Person } from '../../base/model.ts'
import type { Attempt, Lesson, Track } from '../../training/index.ts'
import { say, type Both } from './words.ts'
import { midnight } from './year.ts'

type Kept<T> = T & { id: string; by: string; at: number }
type Row = [code: string, days: number, version: number, title: Both, summary: Both, steps: Both[], more?: Partial<Lesson>]

const HOUR = 3_600_000, MINUTE = 60_000
/** A course, who leads it, and whether it is for one team alone. */
const COURSES: [code: string, lead: string, team: boolean, title: Both, summary: Both, lessons: Row[]][] = [
  ['start', 'nora', false, ['Your first days', 'Những ngày đầu'], ['For everybody, whatever you do here.', 'Cho mọi người, dù bạn làm việc gì.'], [
    ['doors', -120, 1, ['Open and close the shop', 'Mở và đóng cửa hàng'], ['Lights, alarm, tills, doors.', 'Đèn, chuông báo động, quầy tiền, cửa.'], [
      ['Walk the shop with somebody who has the key', 'Đi một vòng cùng người giữ chìa khoá'], ['Turn the alarm off and on again yourself', 'Tự tắt rồi bật lại chuông báo động'], ['Do the opening checklist on your phone', 'Làm danh sách mở cửa trên điện thoại']], { acknowledgment: true }],
    ['hurt', -120, 1, ['When somebody is hurt', 'Khi có người bị thương'], ['Where the first aid box is, and who to call.', 'Hộp sơ cứu ở đâu và gọi cho ai.'], [
      ['Find the first aid box in your shop', 'Tìm hộp sơ cứu ở cửa hàng của bạn'], ['Save the number of whoever runs your shop', 'Lưu số của người quản lý cửa hàng']], { acknowledgment: true }],
  ]],
  ['counter', 'idris', true, ['First week at the counter', 'Tuần đầu ở quầy'], ['From the first hello to counting the till.', 'Từ lời chào đầu tiên đến lúc đếm tiền.'], [
    ['sell', -90, 1, ['Sell and take the money', 'Bán hàng và thu tiền'], ['Scan, take payment, give the receipt.', 'Quét mã, thu tiền, đưa hoá đơn.'], [
      ['Watch three sales beside somebody', 'Đứng cạnh xem ba lần bán'], ['Scan one thing and find another by its name', 'Quét một món và tìm một món theo tên'], ['Take a payment by card and one in cash', 'Thu một lần bằng thẻ và một lần tiền mặt']]],
    ['back', -6, 2, ['Take something back', 'Nhận hàng trả lại'], ['What we take back, and until when.', 'Nhận lại hàng nào, trong bao lâu.'], [
      ['Find the sale by its receipt', 'Tìm đơn bán theo hoá đơn'], ['Look the thing over with the customer', 'Xem lại món hàng cùng khách'], ['Give the money back the way it came', 'Hoàn tiền đúng cách khách đã trả']]],
    ['count', -90, 1, ['Count the till at night', 'Đếm quầy tiền cuối ngày'], ['Count twice, write it once.', 'Đếm hai lần, ghi một lần.'], [
      ['Count notes and coins twice', 'Đếm tiền giấy và tiền xu hai lần'], ['Write what is missing, and why if you know', 'Ghi số tiền thiếu, và lý do nếu biết']], { acknowledgment: true }],
  ]],
  ['store', 'mai', true, ['The back store', 'Làm ở kho'], ['Nothing leaves without a second look.', 'Không món nào rời kho mà chưa kiểm lại.'], [
    ['pack', -75, 1, ['Pack so nothing breaks', 'Đóng gói không vỡ'], ['Glass, lamps and big things.', 'Đồ thuỷ tinh, đèn và hàng lớn.'], [
      ['Wrap each piece of glass by itself', 'Bọc riêng từng món thuỷ tinh'], ['Shake the box: nothing may move', 'Lắc thử thùng: không món nào được xê dịch'], ['Take a photo before you close it', 'Chụp ảnh trước khi dán thùng']]],
    ['lift', -75, 1, ['Lift with two', 'Hai người cùng khiêng'], ['From 20 kg on nobody lifts alone.', 'Từ 20 kg trở lên không ai khiêng một mình.'], [
      ['Look for the weight on the box', 'Xem cân nặng ghi trên thùng'], ['Ask for a second pair of hands', 'Nhờ thêm một người'], ['Use the trolley for sofas', 'Dùng xe đẩy cho sofa']], { acknowledgment: true, required: false }],
  ]],
]
/** Who has done what: how many days after they could; `half` has begun, `old` read it before it changed. */
const DONE: Record<string, string[]> = {
  doors: ['nora', 'idris', 'mai', 'petra', 'owen', 'suki', 'bram', 'lena', 'tomas', 'ayla', 'finn', 'rosa', 'kofi', 'duc'], hurt: ['nora', 'idris', 'mai', 'owen', 'lena', 'tomas', 'ayla', 'finn', 'rosa', 'duc half'],
  sell: ['idris', 'lena', 'tomas', 'ayla', 'duc'], back: ['idris', 'lena', 'tomas old', 'ayla old'], count: ['idris', 'lena', 'tomas', 'ayla', 'duc half'],
  pack: ['mai', 'finn', 'rosa', 'kofi'], lift: ['mai', 'finn', 'kofi half'],
}

export function trainingShop(held: Held, now: number, lang: Lang): Pick<Held, 'traintrack' | 'trainlesson' | 'trainattempt'> {
  const t = (both: Both) => say(lang, both), at = (days: number, hour = 9, minute = 0) => Math.min(midnight(now, days) + hour * HOUR + minute * MINUTE, now - MINUTE), who = new Map((held.person ?? []).map((one): [string, Person] => [one.id, one]))
  const traintrack: Kept<Track>[] = [], trainlesson: Kept<Lesson>[] = [], trainattempt: Kept<Attempt>[] = []
  for (const [track, lead, own, title, summary, lessons] of COURSES) {
    traintrack.push({ id: `st-${track}`, code: track, title: t(title), summary: t(summary), by: lead, at: at(Math.min(...lessons.map(([, days]) => days))) })
    for (const [code, days, version, name, line, steps, more] of lessons) {
      trainlesson.push({ id: `sl-${code}`, code, track, version, title: t(name), summary: t(line), steps: steps.map(t), required: true, acknowledgment: false, ...(own ? { team: who.get(lead)!.team! } : {}), ...more, by: lead, at: at(days) })
      for (const [n, one] of (DONE[code] ?? []).entries()) {
        const [staff, how] = one.split(' ') as [string, string?], was = how === 'old' ? version - 1 : version, from = how === 'old' ? at(-80 + n, 10) : how === 'half' ? at(-1, 15) : at(Math.min(days + 1 + n, -1), 9 + (n % 7)), end = from + 14 * MINUTE
        trainattempt.push({ id: `sa-${staff}-${code}-${was}`, staff, lesson: code, version: was, startedAt: from, by: staff, at: how === 'half' ? from : end, ...(how === 'half' ? { checked: [0] } : { checked: steps.map((_, i) => i), completedAt: end, acknowledgedVersion: was }) })
      }
    }
  }
  return { traintrack, trainlesson, trainattempt }
}
