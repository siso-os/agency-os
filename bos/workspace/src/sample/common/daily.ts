// origin: siso build. Day reports for Common over the last five days: every figure (minutes, sales, answers, calls, lists, rows) is computed by seenOf() from the real workspace.
import type { Daily, Held, Kind, Lang } from '../../base/model.ts'
import { dayStart } from '../../base/words.ts'
import { dailyId, isAsked, seenOf } from '../../daily/day.ts'
import type { World } from '../../base/line.ts'
import { dayKey } from '../../fields/values.ts'
import { daysOn } from '../../time/hours.ts'

const HOUR = 3_600_000, MINUTE = 60_000
type Pair = [en: string, vi: string]
type Note = [good: Pair, hard?: Pair]

const LINES: Record<string, Note[]> = {
  tom: [
    [['Matched 41 of 42 bank lines with bills.', 'Khớp 41/42 dòng ngân hàng với hoá đơn.'], ['Still waiting on the receipt for £38 on the 14th.', 'Còn thiếu biên lai £38 ngày 14.']],
    [['Sent the Harbour Street lease and filed Northline contract.', 'Đã gửi hợp đồng thuê Harbour Street và lưu Northline.']],
    [['Fjord Supply deposit cleared today.', 'Tiền cọc của Fjord Supply đã về hôm nay.'], ['Lantern Foods invoice is past due; reminder drafted.', 'Hoá đơn Lantern Foods trễ hạn, đã soạn lời nhắc.']],
  ],
  priya: [
    [['Walked Northline and Orchard through the portal preview.', 'Đã cho Northline và Orchard xem thử cổng khách hàng.']],
    [['Moved Thursday round so Leo and Linh can fix offline sync.', 'Đã dời lịch thứ năm để Leo và Linh sửa lỗi mất mạng.'], ['Field app is still stuck in the basement test.', 'App đi công trình vẫn lỗi dưới tầng hầm.']],
    [['Checked Quarry safety signs for morning delivery.', 'Đã duyệt biển an toàn cho Quarry để giao buổi sáng.']],
  ],
  marcus: [
    [['Counted coffee beans and packed Quarry & Sons order.', 'Đã đếm hạt cà phê và đóng gói đơn Quarry & Sons.']],
    [['Keys to Harbour Street collected; paint is drying.', 'Đã nhận chìa khoá Harbour Street, sơn đang khô.'], ['One crate of water missing from North Quay Drinks.', 'Thiếu một thùng nước từ North Quay Drinks.']],
    [['Shelved the sourdough and buns from Old Mill Bakery.', 'Đã lên kệ bánh mì chua và bánh quế từ Old Mill Bakery.']],
  ],
  linh: [
    [['Finished Quarry signs prep and delivered Orchard cards.', 'Đã xong biển cho Quarry và giao thiệp cho Orchard.']],
    [['Took photos of the workshop for the new website.', 'Đã chụp ảnh xưởng cho trang web mới.'], ['Signal drops in the basement and loses site notes.', 'Mất sóng dưới hầm là mất ghi chú hiện trường.']],
  ],
  hana: [
    [['Answered every waiting chat before five.', 'Trả lời hết tin nhắn khách trước năm giờ.']],
    [['Northline called to say thank you for the quick pick-up.', 'Northline gọi cảm ơn vì nghe máy nhanh.'], ['Aldgate asked whether their job was done twice.', 'Aldgate hỏi hai lần xem việc đã xong chưa.']],
    [['Scheduled cinnamon bun and soup posts for the week.', 'Đã lên lịch bài đăng bánh quế và súp cho tuần này.']],
  ],
  leo: [
    [['New site loads under a second on my older phone.', 'Trang mới tải dưới một giây trên máy cũ.']],
    [['Finished redirecting the old Harbour Street pages.', 'Đã chuyển hướng các địa chỉ cũ.'], ['Two workshop photos still missing for the home page.', 'Còn thiếu hai ảnh xưởng cho trang chủ.']],
    [['Tested the customer portal with Priya.', 'Đã thử cổng khách hàng cùng Priya.']],
  ],
  amara: [
    [['Published the second edition of the handbook.', 'Đã phát hành sổ tay nhân viên bản hai.']],
    [['Started Noor on the first-week checklist.', 'Đã hướng dẫn Noor làm danh sách tuần đầu.'], ['Still waiting on two references for the delivery role.', 'Vẫn chờ hai thư giới thiệu cho vị trí giao hàng.']],
  ],
  noor: [
    [['Shadowed Marcus on stock count and learned the till.', 'Học đếm kho và dùng máy thu ngân cùng Marcus.']],
  ],
}

const say = (lang: Lang, [en, vi]: Pair) => (lang === 'vi' ? vi : en)

export function dailyOf(held: Held, lang: Lang = 'en'): Daily[] {
  const now = Date.now()
  const today = dayStart(now)
  const here: Pick<World, 'all' | 'one'> = {
    all: (of: Kind) => (held[of] ?? []) as never,
    one: (of: Kind, id: string | null | undefined) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never,
  }
  const out: Daily[] = []
  for (const [who, notes] of Object.entries(LINES)) {
    for (let back = 5; back >= 1; back--) {
      const start = daysOn(today, -back)
      const day = dayKey(start + 12 * HOUR)
      if (!isAsked(here, who, day)) continue
      // Leave one report missing yesterday (leo) so the team sees an owed report.
      if (who === 'leo' && back === 1) continue
      const late = who === 'amara' && back === 2
      const at = start + (late ? 34 * HOUR + 15 * MINUTE : 18 * HOUR + ((who.charCodeAt(0) + back * 7) % 35) * MINUTE)
      if (at >= now) continue
      const [good, hard] = notes[(back + who.length) % notes.length]!
      out.push({
        id: dailyId(who, day),
        who,
        day,
        saw: seenOf(here, who, day, at),
        good: say(lang, good),
        ...(hard ? { hard: say(lang, hard) } : {}),
        at,
        ...(late ? { late: true as const } : {}),
      })
    }
  }
  return out
}
