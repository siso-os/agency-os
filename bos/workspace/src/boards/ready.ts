// origin: siso build. Boards somebody has already set out, for any trade: open one, write over what it says. Each is drawn here with the
// pen, in both languages, so its card is a picture of the board itself.
import type { Lang } from '../base/model.ts'
import { HUE, Pen, type Hue, type Look } from './pen.ts'
import type { Drawn, Point } from './shapes.ts'

const NONE = 'transparent', QUIET = '#868e96', FAINT = '#ced4da'
type Say = (en: string, vi: string) => string
const head = (pen: Pen, words: string, x = 0, y = 0) => pen.words(x, y, words, { size: 40 })
const pale = (hue: Hue): Look => ({ fill: HUE[hue][0], stroke: HUE[hue][2] })

function flow(pen: Pen, t: Say) {
  head(pen, t('How we do it', 'Cách chúng ta làm'))
  const W = 240, H = 100, x = (n: number) => n * 350, [one, two, three] = [130, 355, 580], step: Look = { size: 22 }
  const ask = pen.round(x(0), one, W, H, t('Somebody asks', 'Có người hỏi'), { ...pale('blue'), ...step }), look = pen.box(x(1), one, W, H, t('Look at what it needs', 'Xem cần những gì'), step)
  const fits = pen.diamond(x(2), one - 40, W, 180, t('Can we do it?', 'Làm được không?'), { ...pale('yellow'), ...step }), price = pen.box(x(3), one, W, H, t('Give a price and a day', 'Báo giá và hẹn ngày'), step)
  const no = pen.box(x(2), two, W, H, t('Say who can', 'Giới thiệu nơi khác'), { ...step, stroke: QUIET, ink: QUIET, dash: 'dashed' }), work = pen.box(x(3), three, W, H, t('Do the work', 'Làm việc'), step)
  const check = pen.box(x(2), three, W, H, t('Check it together', 'Cùng kiểm tra'), step), paid = pen.round(x(1), three, W, H, t('Paid, and thanked', 'Nhận tiền và cảm ơn'), { ...pale('green'), ...step })
  pen.arrow(ask, look); pen.arrow(look, fits); pen.arrow(fits, price, t('Yes', 'Được')); pen.arrow(fits, no, '', { stroke: QUIET }); pen.arrow(price, work); pen.arrow(work, check); pen.arrow(check, paid)
  pen.words(x(2) + W / 2 + 18, one + 176, t('No', 'Không'), { size: 18, ink: QUIET })
  pen.note(x(0), one + 130, t('Answer the same day', 'Trả lời trong ngày'), 'yellow', { w: W, h: 84 }); pen.note(x(1), one + 130, t('Take photos first', 'Chụp ảnh trước'), 'yellow', { w: W, h: 84 }); pen.note(x(0), three + 8, t('A week later, ask how it is', 'Một tuần sau, hỏi thăm'), 'yellow', { w: W, h: 84 })
}
function who(pen: Pen, t: Say) {
  head(pen, t('Who does what', 'Ai làm gì'))
  const top = pen.round(485, 80, 250, 100, t('Leads', 'Phụ trách chung'), { fill: HUE.ink[2], stroke: HUE.ink[2], ink: '#ffffff', size: 24 })
  const parts: [string, Hue, string[]][] = [
    [t('Customers', 'Khách hàng'), 'blue', [t('Answers calls and messages', 'Trả lời điện thoại, tin nhắn'), t('Books people in', 'Đặt lịch hẹn'), t('Asks how it went', 'Hỏi thăm sau đó')]],
    [t('The work', 'Công việc'), 'green', [t('Plans the week', 'Lên lịch tuần'), t('Does the jobs', 'Thực hiện'), t('Checks every one', 'Kiểm tra từng việc')]],
    [t('Stock', 'Kho hàng'), 'orange', [t('Counts on Fridays', 'Kiểm kho thứ Sáu'), t('Orders what is low', 'Đặt hàng sắp hết'), t('Keeps the store tidy', 'Giữ kho gọn gàng')]],
    [t('Money', 'Tiền'), 'violet', [t('Sends invoices', 'Gửi hoá đơn'), t('Pays the bills', 'Trả các khoản'), t('Shows the month', 'Báo cáo tháng')]]]
  parts.forEach(([name, hue, does], n) => {
    const x = n * 320, part = pen.box(x, 290, 260, 84, name, { ...pale(hue), size: 24 })
    pen.arrow(top, part, '', { stroke: QUIET, round: false, by: [[610, 236], [x + 130, 236]] })
    does.forEach((words, k) => pen.note(x, 398 + k * 96, words, hue, { w: 260, h: 80 }))
  })
}
function floor(pen: Pen, t: Say) {
  head(pen, t('Floor plan', 'Sơ đồ mặt bằng'))
  const wall: Look = { wide: 4 }, top = 100, room = (x: number, y: number, words: string, size = 22) => pen.words(x, y, words, { size, align: 'center', ink: QUIET })
  pen.box(0, top, 1200, 700, '', { stroke: NONE, fill: HUE.ink[0], round: false })
  // The outside wall with a gap for the door, then the rooms, each with one of its own.
  pen.line([[500, top + 700], [0, top + 700], [0, top], [1200, top], [1200, top + 700], [640, top + 700]], wall)
  pen.line([[800, top], [800, top + 90]], wall); pen.line([[800, top + 190], [800, top + 400], [900, top + 400]], wall); pen.line([[1000, top + 400], [1200, top + 400]], wall); pen.line([[800, top + 400], [800, top + 480]], wall); pen.line([[800, top + 580], [800, top + 700]], wall)
  // A door standing open, and the way it swings: from `turn`, a quarter round its hinge.
  const door = (x: number, y: number, wide: number, turn: number, way: 1 | -1) => { const at = (part: number): Point => { const angle = (turn + way * part * 90) * Math.PI / 180; return [x + Math.cos(angle) * wide, y + Math.sin(angle) * wide] }; pen.line([[x, y], at(0)], { wide: 2 }); pen.line(Array.from({ length: 9 }, (_, n) => at(n / 8)), { wide: 1, stroke: QUIET, round: true }) }
  door(800, top + 90, 100, 180, -1); door(800, top + 580, 100, 180, 1); door(900, top + 400, 100, -90, 1); door(500, top + 700, 140, -90, 1)
  pen.words(570, top + 716, t('Way in', 'Lối vào'), { size: 20, align: 'center' })
  pen.box(60, top + 60, 380, 76, t('Counter', 'Quầy'), { ...pale('blue'), size: 22 })
  for (const [x, y] of [[70, 250], [300, 250], [530, 250], [70, 450], [300, 450]] as Point[]) {
    pen.round(x + 35, top + y - 34, 30, 30, '', { fill: HUE.ink[1], stroke: NONE }); pen.round(x + 35, top + y + 104, 30, 30, '', { fill: HUE.ink[1], stroke: NONE }); pen.round(x, top + y, 100, 100, '', { ...pale('green') })
  }
  room(580, top + 470, t('Main room', 'Phòng chính'), 26); room(1000, top + 40, t('Store', 'Kho'), 26); room(1000, top + 640, t('Office', 'Văn phòng'), 26)
  for (const k of [0, 1, 2]) pen.box(880, top + 100 + k * 62, 270, 44, '', { ...pale('orange'), round: false })
  pen.box(900, top + 480, 230, 90, t('Desk', 'Bàn'), { ...pale('violet'), size: 22 })
}
function week(pen: Pen, t: Say) {
  head(pen, t('Plan of the week', 'Kế hoạch tuần'))
  const days = t('Monday,Tuesday,Wednesday,Thursday,Friday,Saturday', 'Thứ Hai,Thứ Ba,Thứ Tư,Thứ Năm,Thứ Sáu,Thứ Bảy').split(','), W = 230, x = (n: number) => 130 + n * W, y = [160, 380, 600]
  days.forEach((day, n) => pen.words(x(n) + W / 2, 100, day, { size: 24, align: 'center' }))
  for (const [k, words] of [t('Morning', 'Sáng'), t('Afternoon', 'Chiều')].entries()) pen.words(0, y[k]! + 95, words, { size: 20, ink: QUIET })
  for (const line of y) pen.line([[0, line], [x(6), line]], { wide: 1, stroke: FAINT })
  for (let n = 0; n < 7; n++) pen.line([[x(n), 100], [x(n), 600]], { wide: 1, stroke: FAINT })
  const put = (day: number, half: number, row: number, words: string, hue: Hue, long = 1) => pen.note(x(day) + 12, y[half]! + 14 + row * 98, words, hue, { w: W * long - 24, h: 84 })
  put(0, 0, 0, t('Plan together', 'Họp đầu tuần'), 'yellow'); put(0, 1, 0, t('Order stock', 'Đặt hàng'), 'blue'); put(1, 0, 0, t('The big job', 'Việc lớn trong tuần'), 'green', 2); put(1, 1, 0, t('Calls back', 'Gọi lại cho khách'), 'blue')
  put(3, 0, 0, t('Visits', 'Gặp khách'), 'blue'); put(3, 1, 0, t('Visits', 'Gặp khách'), 'blue'); put(3, 0, 1, t('Delivery comes', 'Nhận hàng'), 'green'); put(4, 1, 0, t('Look back, tidy up', 'Nhìn lại, dọn dẹp'), 'yellow'); put(4, 0, 0, t('Invoices', 'Hoá đơn'), 'blue'); put(5, 0, 0, t('Open day', 'Mở cửa đón khách'), 'green')
}
function forAgainst(pen: Pen, t: Say) {
  pen.words(560, 0, t('Should we open on Sundays?', 'Có nên mở cửa Chủ nhật?'), { size: 44, align: 'center' })
  const side = (x: number, name: string, hue: Hue, notes: string[]) => { pen.box(x, 110, 530, 460, '', { fill: HUE[hue][0], stroke: NONE }); pen.words(x + 32, 134, name, { size: 30, ink: HUE[hue][2] }); notes.forEach((words, n) => pen.note(x + 32 + (n % 2) * 240, 200 + Math.floor(n / 2) * 172, words, hue, { w: 226, h: 156, size: 22 })) }
  side(0, t('For', 'Nên'), 'green', [t('People ask for it every week', 'Tuần nào cũng có người hỏi'), t('The rent is paid anyway', 'Tiền thuê vẫn phải trả'), t('Nobody else nearby is open', 'Quanh đây chưa ai mở'), t('Quieter Saturdays', 'Thứ Bảy đỡ đông')])
  side(590, t('Against', 'Không nên'), 'red', [t('Two more people needed', 'Cần thêm hai người'), t('Deliveries do not come', 'Không có hàng giao'), t('Less rest for everybody', 'Mọi người ít nghỉ hơn')])
  pen.box(0, 610, 1120, 110, t('Try it for four weeks, then count', 'Thử bốn tuần rồi xem lại'), { size: 30 })
}
function well(pen: Pen, t: Say) {
  head(pen, t('What went well?', 'Điều gì đã tốt?'))
  const cols: [string, Hue, string[]][] = [
    [t('Keep', 'Giữ lại'), 'green', [t('Everybody knew the plan by Monday', 'Ai cũng nắm kế hoạch từ thứ Hai'), t('Two customers wrote to thank us', 'Hai khách viết lời cảm ơn'), t('Finished a day early', 'Xong sớm một ngày')]],
    [t('Change', 'Thay đổi'), 'red', [t('We ran out of parts', 'Thiếu vật tư giữa chừng'), t('Three people gave three prices', 'Ba người báo ba giá')]],
    [t('Try next', 'Thử lần tới'), 'blue', [t('One price list, on the wall', 'Một bảng giá, dán lên tường'), t('Count parts on Fridays', 'Kiểm vật tư thứ Sáu'), t('Ten minutes together each morning', 'Mười phút họp mỗi sáng')]]]
  cols.forEach(([name, hue, notes], n) => {
    const x = n * 380
    pen.words(x, 90, name, { size: 30, ink: HUE[hue][2] }); pen.line([[x, 144], [x + 320, 144]], { stroke: HUE[hue][2], wide: 4 })
    notes.forEach((words, k) => pen.note(x, 176 + k * 176, words, hue, { w: 320, h: 156, size: 24 }))
  })
}
function journey(pen: Pen, t: Say) {
  head(pen, t('A customer’s journey', 'Hành trình của khách'))
  const steps: [string, string, number, string][] = [
    [t('Hears of us', 'Biết đến'), t('A friend tells them', 'Bạn bè giới thiệu'), 250, t('Ask who sent them', 'Hỏi ai giới thiệu')], [t('Asks', 'Hỏi thăm'), t('Writes in the evening', 'Nhắn tin buổi tối'), 330, t('Answer by nine', 'Trả lời trước chín giờ')],
    [t('Decides', 'Quyết định'), t('Waits for a price', 'Chờ báo giá'), 420, t('Price the same day', 'Báo giá trong ngày')], [t('Gets it', 'Nhận hàng'), t('Sees the work done', 'Thấy việc đã xong'), 230, t('Show them round', 'Hướng dẫn tận nơi')], [t('Comes back', 'Quay lại'), t('Brings somebody', 'Dẫn thêm người'), 170, t('Say thank you', 'Gửi lời cảm ơn')]]
  const x = (n: number) => 110 + n * 260
  pen.line(steps.map(([, , y], n): Point => [x(n), y]), { stroke: HUE.violet[2], wide: 4, round: true })
  steps.forEach(([name, does, y, we], n) => {
    pen.round(x(n) - 17, y - 17, 34, 34, '', { fill: '#ffffff', stroke: HUE.violet[2], wide: 4 })
    pen.line([[x(n), y + 26], [x(n), 500]], { stroke: FAINT, wide: 1 })
    pen.words(x(n), 516, name, { size: 26, align: 'center' }); pen.words(x(n), 558, does, { size: 18, align: 'center', ink: QUIET, most: 210 })
    pen.note(x(n) - 110, 630, we, 'violet', { w: 220, h: 100, size: 20, align: 'center' })
  })
}
function ideas(pen: Pen, t: Say) {
  const arms: [number, number, Hue, string, string[]][] = [
    [330, -330, 'blue', t('Easier to book', 'Đặt lịch dễ hơn'), [t('Online, at night', 'Trên mạng, cả ban đêm'), t('A reminder the day before', 'Nhắc trước một ngày')]], [390, -45, 'green', t('A reason to return', 'Lý do quay lại'), [t('Tenth one free', 'Lần thứ mười miễn phí'), t('New things each month', 'Mỗi tháng có điều mới')]], [330, 240, 'orange', t('Be seen', 'Được nhìn thấy'), [t('A better sign', 'Bảng hiệu đẹp hơn'), t('Photos of real work', 'Ảnh việc thật')]],
    [-590, -330, 'violet', t('Know them', 'Hiểu khách'), [t('Write names down', 'Ghi lại tên khách'), t('Ask one question', 'Hỏi một câu')]], [-650, -45, 'teal', t('Work together', 'Cùng làm'), [t('The shop next door', 'Cửa hàng bên cạnh'), t('Schools and clubs', 'Trường học, câu lạc bộ')]], [-590, 240, 'red', t('Say thank you', 'Nói cảm ơn'), [t('A card by hand', 'Thiệp viết tay'), t('A day just for them', 'Một ngày dành riêng')]]]
  for (const [x, y, hue, name, leaves] of arms) {
    const right = x > 0, side = right ? 1 : -1, to: Point = [right ? x : x + 260, y + 45], stroke = HUE[hue][2]
    // Leaves the middle upright and comes in level: a quarter of a wave.
    pen.line(to[1] ? Array.from({ length: 9 }, (_, n): Point => { const part = n / 8; return [side * 60 + (to[0] - side * 60) * (1 - Math.cos(part * Math.PI / 2)), to[1] * Math.sin(part * Math.PI / 2)] }) : [[0, 0], to], { stroke, wide: 4, round: true })
    pen.box(x, y, 260, 90, name, { ...pale(hue), size: 24 })
    leaves.forEach((words, n) => { const from = right ? x + 260 : x, line = y - 4 + n * 62; pen.line([[from, y + 45], [from + side * 44, line + 18]], { stroke, wide: 1 }); pen.words(from + side * 56, line, words, { size: 24, align: right ? 'left' : 'right' }) })
  }
  // Last, so the lines come out from under it.
  pen.round(-160, -90, 320, 180, t('More regulars', 'Thêm khách quen'), { fill: HUE.ink[2], stroke: HUE.ink[2], ink: '#ffffff', size: 30 })
}

export interface ReadyBoard { id: string; icon: string; en: string; vi: string; draw: (pen: Pen, t: Say) => void }
export const READY: ReadyBoard[] = [
  { id: 'flow', icon: 'Compass:info', en: 'How we do it', vi: 'Cách chúng ta làm', draw: flow },
  { id: 'who', icon: 'Users:ok', en: 'Who does what', vi: 'Ai làm gì', draw: who },
  { id: 'floor', icon: 'Map:neutral', en: 'Floor plan', vi: 'Sơ đồ mặt bằng', draw: floor },
  { id: 'week', icon: 'CalendarDays:info', en: 'Plan of the week', vi: 'Kế hoạch tuần', draw: week },
  { id: 'choice', icon: 'Scale:ok', en: 'For and against', vi: 'Nên hay không nên', draw: forAgainst },
  { id: 'well', icon: 'Heart:crit', en: 'What went well', vi: 'Điều gì đã tốt', draw: well },
  { id: 'journey', icon: 'Flag:action', en: 'A customer’s journey', vi: 'Hành trình của khách', draw: journey },
  { id: 'ideas', icon: 'Lightbulb:warn', en: 'Ideas around one', vi: 'Ý tưởng quanh một điều', draw: ideas },
]
/** A ready board as it is kept. `lang` is the language it is written in from then on. */
export function drawReady(one: ReadyBoard, lang: Lang): Drawn { const pen = new Pen(); one.draw(pen, (en, vi) => (lang === 'vi' ? vi : en)); return pen.drawn }
