// origin: siso build. Lists to start from, and the plain way to write one: a line is a step, and what stands in brackets says how it is
// answered. "Fridge [0..5 °C]", "The floor? [Good / Wet]", "Anything to hand over? [words] ~" where ~ may be left open.
import type { Checklist, Lang, Step } from '../base/model.ts'
import type { Repeat } from '@siso-blocks/bos'
import { brief } from '../base/brief.ts'

const RANGE = /^(-?\d+(?:\.\d+)?)?\s*\.\.\s*(-?\d+(?:\.\d+)?)?\s*(.*)$/
export function stepsOf(text: string, id: (n: number) => string = (n) => `s${n}`): Step[] {
  return text.split('\n').map((line) => brief(line).replace(/^\s*(?:[-*•]\s*)?(?:\[[ x]?\]\s*)?(?:\d+[.)]\s+)?/i, '').trim()).filter(Boolean).map((line, n): Step => {
    const free = /\s~$/.test(line), [said = '', help] = line.replace(/\s~$/, '').split(/\s+\/\/\s+/), found = /^(.*\S)\s*\[([^\]]+)\]$/.exec(said), how = found?.[2]!.trim() ?? '', range = RANGE.exec(how), rest = { ...(help ? { help } : {}), ...(free ? { free } : {}) }
    const step = { id: id(n), words: found ? found[1]! : said, ...rest }
    if (!found) return { ...step, ask: 'tick' }
    if (range) return { ...step, ask: 'number', ...(range[1] ? { least: Number(range[1]) } : {}), ...(range[2] ? { most: Number(range[2]) } : {}), ...(range[3] ? { unit: range[3] } : {}) }
    if (how.includes('/')) return { ...step, ask: 'choice', choices: how.split('/').map((one) => one.trim()).filter(Boolean) }
    if (/^(photo|picture|ảnh)$/i.test(how)) return { ...step, ask: 'photo' }
    if (/^(words|note|ghi)$/i.test(how)) return { ...step, ask: 'words' }
    return { ...step, ask: 'number', ...(/^(number|số)$/i.test(how) ? {} : { unit: how }) }
  })
}
/** A step back as its line. */
const VI: Partial<Record<Step['ask'], string>> = { number: 'số', photo: 'ảnh', words: 'ghi' }
export const lineOf = (step: Step) => lineIn(step, 'en')
/** The same, its brackets in the words of that language. */
export const lineIn = (step: Step, lang: Lang) => `${step.words}${step.ask === 'number' ? ` [${step.least !== undefined || step.most !== undefined ? `${step.least ?? ''}..${step.most ?? ''}${step.unit ? ` ${step.unit}` : ''}` : step.unit ?? (lang === 'vi' ? VI.number : 'number')}]` : step.ask === 'choice' ? ` [${step.choices?.join(' / ')}]` : step.ask === 'tick' ? '' : ` [${(lang === 'vi' && VI[step.ask]) || step.ask}]`}${step.help ? ` // ${step.help}` : ''}${step.free ? ' ~' : ''}`

export interface Ready { id: string; icon: string; repeat: Repeat; time?: string; en: [string, string]; vi: [string, string] }
const DAILY: Repeat = { every: 'day' }, WORKDAYS: Repeat = { every: 'week', days: [1, 2, 3, 4, 5] }, MONDAY: Repeat = { every: 'week', days: [1] }, FRIDAY: Repeat = { every: 'week', days: [5] }, NEVER: Repeat = { every: 'never' }
export const READY: Ready[] = [
  { id: 'opening', icon: 'Sun:warn', repeat: DAILY, time: '09:00', en: ['Opening up', `Alarm off, lights on
Walk round: is anything broken or missing? [All fine / Something is wrong]
Till counted [number] // Cash in the drawer before the first sale
Machines on and warming up
Fridge [0..5 °C]
Toilets clean and stocked
Read what last night left for you
Sign turned, door open`], vi: ['Mở cửa', `Tắt báo động, bật đèn
Đi một vòng: có gì hỏng hay mất không? [Ổn cả / Có vấn đề]
Đếm tiền trong ngăn kéo [số] // Tiền mặt trước đơn đầu tiên
Bật máy cho nóng
Tủ lạnh [0..5 °C]
Nhà vệ sinh sạch và đủ đồ
Đọc lời nhắn của ca trước
Lật biển, mở cửa`] },
  { id: 'closing', icon: 'Moon:info', repeat: DAILY, time: '19:00', en: ['Closing down', `Last customer out, door locked
Till counted [number]
Card total matches the machine [Yes / No]
Food covered, dated and put away
Surfaces wiped, floor washed
Bins out
Machines and heaters off
Anything the morning should know? [words] ~
Windows shut, alarm on`], vi: ['Đóng cửa', `Khách cuối đã về, khoá cửa
Đếm tiền trong ngăn kéo [số]
Tổng tiền thẻ khớp với máy [Có / Không]
Đồ ăn đậy kín, ghi ngày, cất đi
Lau bề mặt, rửa sàn
Đổ rác
Tắt máy và lò sưởi
Ca sáng cần biết gì không? [words] ~
Đóng cửa sổ, bật báo động`] },
  { id: 'cold', icon: 'Droplet:info', repeat: DAILY, time: '10:00', en: ['Fridges and freezers', `Fridge one [0..5 °C]
Fridge two [0..5 °C] ~
Freezer [..-18 °C] // Warmer than this for four hours: throw it out
Seals clean and shutting
Nothing past its date`], vi: ['Tủ lạnh và tủ đông', `Tủ lạnh một [0..5 °C]
Tủ lạnh hai [0..5 °C] ~
Tủ đông [..-18 °C] // Ấm hơn mức này quá bốn tiếng: bỏ đi
Gioăng cửa sạch và kín
Không có gì quá hạn`] },
  { id: 'clean', icon: 'Sparkles:ok', repeat: WORKDAYS, en: ['Cleaning', `Desks and counters wiped
Kitchen: sink, kettle, fridge door
Toilets: bowl, basin, mirror, floor
Soap, paper and towels filled up
Floors swept and washed
Bins emptied, new bags in
What is running out? [words] ~`], vi: ['Dọn dẹp', `Lau bàn và quầy
Bếp: bồn rửa, ấm nước, cửa tủ lạnh
Nhà vệ sinh: bồn cầu, chậu, gương, sàn
Châm thêm xà phòng, giấy và khăn
Quét và lau sàn
Đổ rác, thay túi mới
Thứ gì sắp hết? [words] ~`] },
  { id: 'safety', icon: 'ShieldCheck:ok', repeat: MONDAY, en: ['Weekly safety walk', `Ways out are clear and open from inside
Fire extinguishers in place, needle in the green
Alarm tested [Rang / Did not ring]
First aid box full
Cables, plugs and stairs in good order
Anything somebody could trip on? [photo] ~
What needs mending? [words] ~`], vi: ['Kiểm tra an toàn hằng tuần', `Lối thoát thông thoáng, mở được từ bên trong
Bình chữa cháy đúng chỗ, kim ở vạch xanh
Thử chuông báo [Có kêu / Không kêu]
Hộp sơ cứu đầy đủ
Dây điện, ổ cắm và cầu thang còn tốt
Có gì dễ vấp không? [ảnh] ~
Cần sửa gì? [words] ~`] },
  { id: 'vehicle', icon: 'Truck:action', repeat: WORKDAYS, time: '08:30', en: ['Before you drive', `Mileage [km]
Tyres [Good / Low / Worn]
Lights and indicators work
Mirrors and windscreen clean
Fuel or charge [20..100 %]
Load tied down
New scratch or dent [photo] ~`], vi: ['Trước khi lái xe', `Số km [km]
Lốp xe [Tốt / Non hơi / Mòn]
Đèn và xi nhan hoạt động
Gương và kính chắn gió sạch
Xăng hoặc pin [20..100 %]
Hàng đã buộc chặt
Vết xước hoặc móp mới [ảnh] ~`] },
  { id: 'week', icon: 'Compass:action', repeat: FRIDAY, time: '16:00', en: ['End of the week', `Every task has a date and a name on it
Late ones moved, or said no to
Customers who wait have heard from us
Next week's three most important things [words]
Thank somebody`], vi: ['Cuối tuần', `Việc nào cũng có hạn và có người làm
Việc trễ đã dời, hoặc đã bỏ
Khách đang chờ đã được trả lời
Ba việc quan trọng nhất tuần sau [words]
Cảm ơn một người`] },
  { id: 'month', icon: 'Banknote:ok', repeat: { every: 'month', date: 1 }, en: ['Month end', `Every invoice sent
Every bill in, and paid or planned
Bank matches the books [Yes / No]
Late payers written to
Wages checked and sent
In the bank today [number]
What was different this month? [words] ~`], vi: ['Cuối tháng', `Đã gửi hết hoá đơn
Đã nhận hết hoá đơn mua, đã trả hoặc lên lịch
Ngân hàng khớp sổ [Có / Không]
Đã nhắc khách trả chậm
Đã kiểm tra và trả lương
Số dư ngân hàng hôm nay [số]
Tháng này có gì khác? [words] ~`] },
  { id: 'starter', icon: 'Handshake:action', repeat: NEVER, en: ['Somebody starts', `Contract signed and filed
Desk, keys and computer ready
Sign-ins made, first message sent
Shown round: exits, kitchen, who is who
Handbook given, must-read pages read
A buddy for the first week [words]
Lunch with the team
First Friday: how did it go? [Well / So-so / Badly]`], vi: ['Người mới vào làm', `Hợp đồng đã ký và lưu
Bàn, chìa khoá và máy tính sẵn sàng
Đã tạo tài khoản, gửi lời chào
Dẫn đi một vòng: lối thoát, bếp, ai là ai
Đưa sổ tay, đã đọc các trang bắt buộc
Người kèm tuần đầu [words]
Ăn trưa cùng nhóm
Thứ Sáu đầu tiên: thế nào? [Tốt / Tạm / Chưa tốt]`] },
  { id: 'leaver', icon: 'Flag:neutral', repeat: NEVER, en: ['Somebody leaves', `Last day agreed in writing
Work handed over, and to whom [words]
Sign-ins closed on the last day
Keys, card and computer back
Last pay and days off worked out
What should we do better? [words] ~`], vi: ['Người nghỉ việc', `Ngày cuối đã thống nhất bằng văn bản
Đã bàn giao việc, cho ai [words]
Khoá tài khoản vào ngày cuối
Đã trả chìa khoá, thẻ và máy tính
Đã tính lương và ngày phép cuối
Chúng ta nên làm tốt hơn điều gì? [words] ~`] },
  { id: 'stock', icon: 'Package:warn', repeat: { every: 'month', date: 28 }, en: ['Stock count', `Shelves tidy before you start
Counted [items]
Broken or past its date [items]
Differences over ten looked into
Order what is low
A picture of the shelves [photo] ~`], vi: ['Kiểm kho', `Sắp kệ gọn trước khi bắt đầu
Đã đếm [món]
Hỏng hoặc quá hạn [món]
Đã tìm hiểu chênh lệch trên mười món
Đặt thêm hàng sắp hết
Ảnh chụp kệ [ảnh] ~`] },
  { id: 'job', icon: 'Wrench:action', repeat: NEVER, en: ['A job at a customer', `Address and phone number checked
Before [photo]
Work done as agreed [Yes / Partly]
Tried out with the customer
After [photo]
Left clean, rubbish taken along
Hours [h]
Anything to charge extra? [words] ~`], vi: ['Làm việc tại nhà khách', `Đã kiểm tra địa chỉ và số điện thoại
Trước khi làm [ảnh]
Làm đúng như đã hẹn [Có / Một phần]
Đã thử cùng khách
Sau khi làm [ảnh]
Dọn sạch, mang rác về
Số giờ [giờ]
Có gì tính thêm không? [words] ~`] },
]
/** What a ready one is made of, in the language of the house. */
export const fromReady = (one: Ready, lang: Lang): Partial<Checklist> => ({ name: one[lang][0], icon: one.icon, steps: stepsOf(one[lang][1]), repeat: one.repeat, ...(one.time ? { time: one.time } : {}) })
