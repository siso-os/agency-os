// origin: siso build. The day's reports of the made-up shop: the last days it was open, two lines from everybody who worked, one that came late and two that never came.
// What each day shows is read out of the shop by the report's own rules, so nothing in it is made up twice.
import type { Daily, Held, Kind, Lang } from '../../base/model.ts'
import { dailyId, isAsked, seenOf } from '../../daily/day.ts'
import type { World } from '../../base/line.ts'
import { say, type Both } from './words.ts'
import { dayOf, midnight } from './year.ts'

const HOUR = 3_600_000, MINUTE = 60_000, DAYS = 7
type Lines = [good: Both, hard?: Both][]
const TILL: Lines = [
  [['A couple came back for the second chair.', 'Một đôi quay lại mua thêm chiếc ghế thứ hai.']], [['Quiet morning, so the window got done.', 'Sáng vắng nên trưng xong tủ kính.'], ['The card reader dropped out twice after lunch.', 'Máy quẹt thẻ mất kết nối hai lần sau giờ trưa.']],
  [['Three people asked for the blue mugs. Two took them.', 'Ba người hỏi ly xanh, hai người mua.']], [['Sold the big rug from the wall.', 'Bán được tấm thảm lớn treo tường.'], ['We are out of the large bags.', 'Hết túi loại lớn.']],
  [['A nice talk about lamps, they come back on Saturday.', 'Khách hỏi kỹ về đèn, hẹn thứ bảy quay lại.']], [['Everything handed over before closing.', 'Giao xong hết trước giờ đóng cửa.'], ['Nobody could find the key to the side door.', 'Không ai tìm thấy chìa khoá cửa hông.']],
]
const STORE: Lines = [
  [['All parcels out before four.', 'Gửi hết đơn trước bốn giờ.']], [['The new shelf holds twice as much.', 'Kệ mới chứa gấp đôi.'], ['Two boxes came in wet from the rain.', 'Hai thùng bị ướt mưa khi về.']], [['Counted the whole lamp row.', 'Đếm xong cả dãy đèn.']],
  [['Both shops had their goods by ten.', 'Hai cửa hàng nhận hàng trước mười giờ.'], ['The van needs a new tyre soon.', 'Xe sắp phải thay lốp.']], [['No parcel came back today.', 'Hôm nay không có đơn nào bị trả.']],
]
const BUYS: Lines = [[['Agreed a better price for the oak tables.', 'Thương lượng được giá tốt hơn cho bàn gỗ sồi.']], [['The rug maker sends samples next week.', 'Xưởng thảm sẽ gửi mẫu tuần sau.'], ['Chairs come five days later than agreed.', 'Ghế về trễ năm ngày so với hẹn.']]]
const BOOKS: Lines = [[['The books of the month are up to date.', 'Sổ sách trong tháng đã đủ.'], ['One supplier still owes us a bill.', 'Một nhà cung cấp còn thiếu hoá đơn.']], [['Every line of the bank has its bill.', 'Mọi giao dịch ngân hàng đều có hoá đơn.']], [['Three late bills were paid today.', 'Hôm nay thu được ba hoá đơn trễ hạn.']]]
const WEB: Lines = [[['The new pictures are on the web shop.', 'Ảnh mới đã lên trang bán hàng.'], ['The autumn list is still waiting for prices.', 'Danh sách mùa thu còn chờ giá.']], [['The post about the lamps did well.', 'Bài đăng về đèn được nhiều người xem.']]]
const TRADE: Lines = [[['The hotel wants to see twelve more lamps.', 'Khách sạn muốn xem thêm mười hai chiếc đèn.']], [['Two new inns asked for our list.', 'Hai nhà nghỉ mới xin bảng giá.'], ['The café pays late again.', 'Quán cà phê lại trả tiền trễ.']], [['Visited three customers in one trip.', 'Ghé thăm ba khách trong một chuyến.']]]
const OF: Record<string, Lines> = { lena: TILL, tomas: TILL, ayla: TILL, duc: TILL, idris: TILL, finn: STORE, rosa: STORE, kofi: STORE, mai: STORE, petra: BUYS, owen: BOOKS, suki: WEB, bram: TRADE }

export function dailyOf(held: Held, { now, lang }: { now: number; lang: Lang }): Daily[] {
  // Only the days it is about: what a year holds is not looked through for each of them. The orders and the rows stay whole: what was sold is worked out once
  // for everybody, an invoice whose order is not here would count as a sale of its own, and a share of what hotels buy needs the customer to be one.
  const since = midnight(now, -DAYS - 2), lately: Partial<Held> = { ...held, shift: held.shift?.filter((one) => one.start >= since) ?? [], turn: held.turn?.filter((one) => one.at >= since) ?? [], call: held.call?.filter((one) => one.at >= since) ?? [] }
  const byId = new Map<Kind, Map<string, unknown>>(), index = (of: Kind) => { let all = byId.get(of); if (!all) byId.set(of, all = new Map((lately[of] as { id: string }[] | undefined ?? []).map((one) => [one.id, one]))); return all }
  const empty: never[] = [], here: Pick<World, 'all' | 'one'> = { all: (of: Kind) => (lately[of] ?? empty) as never, one: (of: Kind, id: string | null | undefined) => index(of).get(id ?? '') as never }
  return Object.entries(OF).flatMap(([who, lines], k) => Array.from({ length: DAYS }, (_, n) => n + 1).flatMap((back): Daily[] => {
    const day = dayOf(midnight(now, -back)); if (!isAsked(here, who, day) || (k * 5 + back * 3) % 17 === 4) return []
    const late = (k + back * 4) % 19 === 6, at = midnight(now, -back) + (late ? 34 * HOUR + 12 * MINUTE : 18 * HOUR + ((k * 13 + back * 7) % 50) * MINUTE), [good, hard] = lines[(k + back) % lines.length]!; if (at >= now) return []
    return [{ id: dailyId(who, day), who, day, saw: seenOf(here, who, day, at), good: say(lang, good), ...(hard ? { hard: say(lang, hard) } : {}), at, ...(late ? { late: true as const } : {}) }]
  }))
}
