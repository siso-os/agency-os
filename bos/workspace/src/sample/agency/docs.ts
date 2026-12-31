// origin: siso build. Six agency pages for Paper Moon, each with a cover drawn from what the sample already uses.
import type { Doc, Held } from '../../base/model.ts'
import { write } from '../../docs/write.ts'
import type { Agency } from './open.ts'

const MINUTE = 60_000

export function docsOf({ at, on, now, t, media }: Agency): Held {
  const past = (days: number, hour: number, minute = 0) => Math.min(now - MINUTE, at(days, hour, minute))
  const cover = (file: string, fallback: string) => media(`studio/${file}`) || fallback
  const body = (en: string, vi: string) => write(t(en, vi))
  const readRecent = (who: string[], days: number): Record<string, number> =>
    Object.fromEntries(who.map((id, n) => [id, past(days, 9 + (n % 6), 10 + n * 7)]))

  const doc: Doc[] = [
    {
      id: 'welcome',
      parent: null,
      order: 1,
      title: t('About Paper Moon', 'Về Paper Moon'),
      icon: 'Clapperboard:action',
      cover: 'sound studio',
      by: 'iris',
      keeper: 'iris',
      at: past(-1, 9, 15),
      made: past(-120, 9),
      opened: readRecent(['iris', 'mateo', 'dara', 'rosa', 'clara', 'oscar', 'bruno', 'sami'], -1),
      star: true,
      body: body(
        `! action Lightbulb | Paper Moon is a made-up talent agency and live studio in East London. Look around, edit anything, and see how six teams work out of one place.
## Our six departments
- **Shows** runs live stages, run sheets, and both studios at Lantern Yard
- **Outreach** finds new artists and builds brand partnerships
- **Booking desk** answers booking and guest enquiries across five desks
- **Content** cuts short clips, captions, and weekly show posters
- **Talent care** looks after bookings, pacing, and monthly statements
- **Money and people** keeps pay, invoices, contracts, and hiring clear
## Where to start
[ ] Open **Shows** to see tonight's live stage and run sheet
[ ] Check **Pay** to review this month so far and last month's payslips
[ ] Look through **How we do it** for the seven agency guides`,
        `! action Lightbulb | Paper Moon là công ty quản lý nghệ sĩ và phòng quay giả định tại Đông London. Cứ xem, sửa thử để thấy sáu nhóm cùng vận hành trên một nơi.
## Sáu phòng ban
- **Buổi diễn** vận hành sân khấu trực tiếp, kịch bản và hai phòng quay tại Lantern Yard
- **Tìm người mới** tìm kiếm nghệ sĩ và xây dựng hợp tác nhãn hàng
- **Bàn đặt lịch** trả lời yêu cầu đặt lịch và câu hỏi của khách trên năm bàn
- **Nội dung** dựng clip ngắn, viết lời dẫn và làm áp phích hằng tuần
- **Chăm sóc nghệ sĩ** lo lịch diễn, nhịp làm việc và bảng kê hằng tháng
- **Tiền và nhân sự** giữ rõ ràng lương, hoá đơn, hợp đồng và tuyển dụng
## Bắt đầu từ đâu
[ ] Mở **Buổi diễn** để xem sân khấu trực tiếp và kịch bản tối nay
[ ] Xem **Lương** để kiểm tra tháng này đến nay và phiếu lương tháng trước
[ ] Đọc **Cách làm việc** với bảy hướng dẫn của công ty`,
      ),
    },
    {
      id: 'ag-doc-spring',
      parent: null,
      order: 2,
      title: t('Spring showcase plan', 'Kế hoạch đêm diễn mùa xuân'),
      icon: 'Sparkles:warn',
      cover: cover('still-curtain.webp', 'harbour'),
      by: 'mateo',
      keeper: 'mateo',
      at: past(0, 8, 20),
      made: past(-14, 11),
      opened: readRecent(['iris', 'mateo', 'june', 'viktor', 'oscar'], 0),
      body: body(
        `## What we are building
Three live showcase evenings in Studio 2, each pairing one roster singer or host with a brand partner.
## Confirmed slots
- **Larkfield**: Juno Ash acoustic set and spring campaign film (Studio 2)
- **Solstice Audio**: Evening live demo with two hosts from the roster
- **Copper Table**: Harvest and spring kitchen filming with Theo Lark
## Open questions before Friday
- Confirm spare LED lamps for Studio 2 with Elsa
- Lock final dates with Viktor and the Solstice Audio team`,
        `## Mục tiêu đợt này
Ba đêm diễn trực tiếp tại Phòng quay 2, mỗi đêm ghép một ca sĩ hoặc người dẫn của công ty cùng một nhãn hàng đối tác.
## Các suất đã chốt
- **Larkfield**: Đêm nhạc acoustic của Juno Ash và phim mùa xuân (Phòng quay 2)
- **Solstice Audio**: Buổi giới thiệu trực tiếp buổi tối cùng hai người dẫn
- **Copper Table**: Ghi hình bếp mùa xuân cùng Theo Lark
## Việc cần chốt trước thứ Sáu
- Xác nhận bóng đèn LED dự phòng cho Phòng quay 2 với Elsa
- Chốt ngày chính thức cùng Viktor và nhóm Solstice Audio`,
      ),
    },
    {
      id: 'ag-doc-studios',
      parent: null,
      order: 3,
      title: t('Lantern Yard studios and gear', 'Phòng quay Lantern Yard và thiết bị'),
      icon: 'Headphones:info',
      cover: cover('set.webp', 'sound studio'),
      by: 'elsa',
      keeper: 'elsa',
      at: past(-3, 14, 10),
      made: past(-90, 10),
      opened: readRecent(['elsa', 'mateo', 'kofi', 'hugo'], -2),
      body: body(
        `## Two rooms
- **Studio 1**: Quiet room for podcasts, voice sessions, and portrait shoots. Daylight from the courtyard window.
- **Studio 2**: Full acoustic wall, heavy curtains, three-camera rig, and live stream desk.
## Equipment rules
- Label every cable after a show and return microphones to the dry cabinet.
- Report a crackle, loose plug, or dim lamp in **Shows** before leaving the building.
- Never move the backup microphone out of Studio 1 without telling Mateo or Elsa.`,
        `## Hai phòng quay
- **Phòng quay 1**: Phòng yên tĩnh cho thu âm, podcast và chụp chân dung. Có ánh sáng tự nhiên từ cửa sổ sân trong.
- **Phòng quay 2**: Tường tiêu âm đầy đủ, rèm dày, dàn ba máy quay và bàn phát trực tiếp.
## Quy tắc thiết bị
- Dán nhãn từng dây sau buổi diễn và cất micro vào tủ chống ẩm.
- Báo ngay trong nhóm **Buổi diễn** nếu thấy rè tiếng, lỏng giắc hoặc đèn yếu trước khi ra về.
- Không mang micro dự phòng ra khỏi Phòng quay 1 khi chưa báo Mateo hoặc Elsa.`,
      ),
    },
    {
      id: 'ag-doc-roster',
      parent: null,
      order: 4,
      title: t('Roster and partner rate card', 'Bảng giá nghệ sĩ và đối tác'),
      icon: 'BookOpen:ok',
      cover: 'folded cloth',
      by: 'bruno',
      keeper: 'bruno',
      at: past(-6, 11, 30),
      made: past(-110, 10),
      opened: readRecent(['bruno', 'iris', 'viktor', 'oscar'], -4),
      look: { every: 3, next: on(-2), by: 'bruno', at: past(-95, 11) },
      body: body(
        `## Standard agency terms
- **Talent split**: 70% to the artist as standard; 75% to 80% for established names by signed agreement.
- **Brand agency fee**: 10% on top of the artist fee when Paper Moon handles production and invoicing.
- **Studio 2 hire**: Half day £480, full day £850, including lighting rig and floor tech.
## Partner referrals
- Starter partners earn 10%, Steady 12%, Circle 15%, settled 30 days after the client pays in full.
- Any discount above 10% waits for Iris or Bruno to say yes.`,
        `## Điều khoản chuẩn của công ty
- **Tỷ lệ chia nghệ sĩ**: Mặc định 70% cho nghệ sĩ; 75% đến 80% với nghệ sĩ lâu năm theo thoả thuận đã ký.
- **Phí đại diện nhãn hàng**: Cộng thêm 10% trên thù lao nghệ sĩ khi Paper Moon lo sản xuất và lập hoá đơn.
- **Thuê Phòng quay 2**: Nửa ngày £480, cả ngày £850, đã gồm dàn đèn và kỹ thuật sàn.
## Giới thiệu từ đối tác
- Đối tác Khởi đầu nhận 10%, Ổn định 12%, Đồng hành 15%, chi trả sau 30 ngày kể từ khi khách thanh toán đủ.
- Mọi mức giảm trên 10% phải chờ Iris hoặc Bruno đồng ý.`,
      ),
    },
    {
      id: 'ag-doc-voice',
      parent: null,
      order: 5,
      title: t('How Paper Moon sounds', 'Giọng điệu của Paper Moon'),
      icon: 'Pencil:info',
      cover: cover('still-kettles.webp', 'coffee roaster'),
      by: 'clara',
      keeper: 'clara',
      at: past(-9, 15, 40),
      made: past(-80, 14),
      opened: readRecent(['clara', 'leila', 'rosa'], -5),
      body: body(
        `## Short, warm, and honest
We write like a person who knows the room, not a press release.
- Put times, places, and prices in the first two lines.
- Use the artist's own words when describing their craft; avoid hype words.
- If we do not know an answer yet, say when we will write back and keep that promise.`,
        `## Ngắn gọn, ấm áp và thẳng thắn
Chúng tôi viết như người thực sự đứng trong phòng, không viết kiểu thông cáo báo chí.
- Đặt giờ giấc, địa điểm và mức giá ngay trong hai dòng đầu.
- Dùng đúng cách nói của nghệ sĩ khi giới thiệu nghề của họ; tránh lời thổi phồng.
- Nếu chưa biết câu trả lời, hẹn rõ lúc nào sẽ nhắn lại và giữ đúng lời hứa.`,
      ),
    },
    {
      id: 'ag-doc-newcomers',
      parent: null,
      order: 6,
      title: t('First week at Paper Moon', 'Tuần đầu tại Paper Moon'),
      icon: 'Compass:ok',
      cover: cover('still-guitar.webp', 'bike workshop'),
      by: 'yara',
      keeper: 'yara',
      at: past(-12, 10, 0),
      made: past(-100, 9),
      opened: readRecent(['yara', 'sami', 'rosa'], -8),
      body: body(
        `## Day one
- Meet your department lead and walk through Studio 1 and Studio 2.
- Read the two house-wide guides in **How we do it** (privacy and statements) plus your team's guides.
- Check your shifts on **Rota** and make sure your time zone is right on your profile.
## End of week one
- Hand in your first week on **Time** before Monday morning.
- Sit with your lead for fifteen minutes to flag anything unclear.`,
        `## Ngày đầu tiên
- Gặp trưởng nhóm và đi một vòng làm quen Phòng quay 1 và Phòng quay 2.
- Đọc hai hướng dẫn chung trong **Cách làm việc** (bảo mật thông tin và bảng kê) cùng các hướng dẫn của nhóm bạn.
- Kiểm tra lịch ca ở **Lịch ca** và xem múi giờ trên hồ sơ đã đúng chưa.
## Cuối tuần đầu tiên
- Nộp bảng giờ tuần đầu ở **Giờ làm** trước sáng thứ Hai.
- Ngồi với trưởng nhóm mười lăm phút để hỏi bất cứ điều gì còn vướng.`,
      ),
    },
  ]

  return { doc }
}
