// origin: siso build. Seven short, true guides for Paper Moon in How we do it, one open proposed edit to review, and two guides some people have not read yet.
import type { Amend, Doc, Held } from '../../base/model.ts'
import { write, type Block } from '../../docs/write.ts'
import { named } from '../../ways/ways.ts'
import type { Agency } from './open.ts'

const HOUR = 3_600_000, MINUTE = 60_000

export function waysOf({ at, now, t, people, of: teamOf, media }: Agency): Held {
  const past = (days: number, hour: number, minute = 0) => Math.min(now - MINUTE, at(days, hour, minute))
  const cover = (file: string, fallback: string) => media(`studio/${file}`) || fallback
  const staff = people.filter((one) => !one.agent && one.access !== 'guest')
  const teamLabel = (team: Parameters<typeof teamOf>[0]) => teamOf(team)[0]?.team ?? ''

  const readBy = (who: string[], since: number, skip: string[] = []): Record<string, number> =>
    Object.fromEntries(
      who
        .filter((id) => !skip.includes(id))
        .map((id, n) => [id, Math.min(now - MINUTE, since + (n + 1) * 2 * HOUR)]),
    )

  const deskTeam = teamOf('Booking desk').map((one) => one.id)
  const showsTeam = teamOf('Shows').map((one) => one.id)
  const outreachTeam = teamOf('Outreach').map((one) => one.id)
  const contentTeam = teamOf('Content').map((one) => one.id)
  const allStaff = staff.map((one) => one.id)

  const deskAt = past(-10, 9)
  const deskEn = `## Before signing off at 06:00
1. List every open VIP conversation with the guest's name and what was promised.
2. Flag any refund, double charge, or payout question for the morning lead.
3. Post the handover note in the Booking desk room before clocking out.`
  const deskVi = `## Trước khi kết ca lúc 06:00
1. Liệt kê mọi cuộc trò chuyện khách quan trọng kèm tên khách và điều đã hứa.
2. Đánh dấu mọi câu hỏi về hoàn tiền, thu trùng hoặc chi trả cho trưởng ca sáng.
3. Gửi ghi chú bàn giao vào phòng Bàn đặt lịch trước khi chấm công ra.`
  const deskBody = write(t(deskEn, deskVi))

  const deskNewEn = `${deskEn}
4. Mark any talk waiting longer than five minutes so the morning shift picks it up first.`
  const deskNewVi = `${deskVi}
4. Đánh dấu mọi tin nhắn chờ quá năm phút để ca sáng xử lý trước tiên.`

  const doc: Doc[] = [
    {
      id: 'ag-doc-desk',
      parent: null,
      order: 11,
      title: t('Night shift handover guide', 'Hướng dẫn bàn giao ca đêm'),
      icon: 'Moon:action',
      cover: 'rainy city',
      way: teamLabel('Booking desk'),
      by: 'iris',
      keeper: 'rosa',
      pen: ['iris', 'rosa'],
      at: deskAt,
      made: past(-45, 9),
      must: deskAt,
      seen: readBy([...deskTeam, 'iris'], deskAt),
      opened: readBy([...deskTeam, 'iris'], deskAt),
      body: deskBody,
    },
    {
      id: 'ag-way-soundcheck',
      parent: null,
      order: 12,
      title: t('Before a live show goes on air', 'Trước khi buổi diễn lên sóng'),
      icon: 'Clapperboard:warn',
      cover: cover('still-street.webp', 'sound studio'),
      way: teamLabel('Shows'),
      by: 'mateo',
      keeper: 'mateo',
      pen: ['mateo', 'iris'],
      at: past(-14, 10),
      made: past(-60, 10),
      must: past(-14, 10),
      seen: readBy([...showsTeam, 'iris'], past(-14, 10)),
      opened: readBy([...showsTeam, 'iris'], past(-14, 10)),
      body: write(
        t(
          `## Thirty minutes before doors
1. Test every microphone on the live desk and confirm the backup mic is within reach.
2. Check camera focus, warm key light, and curtain backdrop in Studio 2.
3. Open every room link on a second screen and verify chat moderation words.
4. Give the artist ten quiet minutes before count-in.`,
          `## Ba mươi phút trước giờ mở cửa
1. Thử từng micro trên bàn phát trực tiếp và chắc chắn micro dự phòng ở ngay tầm tay.
2. Kiểm tra nét máy quay, ánh sáng ấm và phông rèm trong Phòng quay 2.
3. Mở tất cả đường dẫn phòng trên màn hình phụ và kiểm tra danh sách từ chặn.
4. Dành cho nghệ sĩ mười phút yên tĩnh trước khi đếm ngược lên sóng.`,
        ),
      ),
    },
    {
      id: 'ag-way-linedrop',
      parent: null,
      order: 13,
      title: t('What to do when the stream drops', 'Xử lý khi mất tín hiệu trực tiếp'),
      icon: 'Zap:crit',
      cover: 'parts shelf',
      way: teamLabel('Shows'),
      by: 'elsa',
      keeper: 'mateo',
      pen: ['mateo', 'elsa', 'iris'],
      at: past(-2, 11),
      made: past(-20, 11),
      must: past(-2, 11),
      // June and Kofi have not read the updated guide yet.
      seen: readBy([...showsTeam, 'iris'], past(-2, 11), ['june', 'kofi']),
      opened: readBy([...showsTeam, 'iris'], past(-2, 11), ['june', 'kofi']),
      body: write(
        t(
          `## First sixty seconds
1. Stay calm and hold the room card on screen; never restart the camera before checking the line.
2. Switch to the backup mobile router on rack shelf two.
3. Post a short line in the room chat telling viewers we are reconnecting.
## After the show
Log the exact drop minute on the show's page so Talent care can answer any guest questions.`,
          `## Sáu mươi giây đầu tiên
1. Bình tĩnh giữ ảnh chờ trên màn hình; không khởi động lại máy quay trước khi kiểm tra đường truyền.
2. Chuyển sang bộ phát dự phòng ở kệ số hai trên tủ thiết bị.
3. Nhắn một dòng ngắn trong phòng xem báo khán giả đang kết nối lại.
## Sau buổi diễn
Ghi lại đúng phút mất tín hiệu vào trang buổi diễn để Chăm sóc nghệ sĩ trả lời khách khi cần.`,
        ),
      ),
    },
    {
      id: 'ag-way-firstnote',
      parent: null,
      order: 14,
      title: t('Writing the first note to a new artist', 'Viết lời chào đầu tiên cho nghệ sĩ mới'),
      icon: 'Mail:info',
      cover: 'long table',
      way: teamLabel('Outreach'),
      by: 'dara',
      keeper: 'dara',
      pen: ['dara', 'iris'],
      at: past(-18, 10),
      made: past(-50, 10),
      must: past(-18, 10),
      seen: readBy([...outreachTeam, 'iris'], past(-18, 10)),
      opened: readBy([...outreachTeam, 'iris'], past(-18, 10)),
      body: write(
        t(
          `## Before you send
1. Check Outreach history first so nobody is written to twice in the same month.
2. Confirm their time zone and send during their daytime hours.
## The note itself
- Mention one real thing you watched or heard from their work.
- Keep it under four sentences and offer one clear next step: a fifteen-minute talk.
- Respect any opt-out immediately and log it on their row.`,
          `## Trước khi gửi
1. Kiểm tra lịch sử Tìm khách trước để không ai bị nhắn hai lần trong cùng một tháng.
2. Xác nhận múi giờ của họ và chỉ gửi vào ban ngày bên họ.
## Nội dung tin nhắn
- Nhắc tới một tiết mục hoặc sản phẩm thật bạn đã xem của họ.
- Giữ dưới bốn câu và gợi ý một bước tiếp theo rõ ràng: cuộc trò chuyện mười lăm phút.
- Nếu họ từ chối nhận tin, dừng ngay lập tức và ghi lại trên hồ sơ.`,
        ),
      ),
    },
    {
      id: 'ag-way-rights',
      parent: null,
      order: 15,
      title: t('Clearance and music rights for clips', 'Bản quyền hình ảnh và âm nhạc cho clip'),
      icon: 'Film:info',
      cover: cover('still-headstock.webp', 'print workshop'),
      way: teamLabel('Content'),
      by: 'clara',
      keeper: 'clara',
      pen: ['clara', 'iris'],
      at: past(-16, 14),
      made: past(-55, 14),
      must: past(-16, 14),
      seen: readBy([...contentTeam, 'iris'], past(-16, 14)),
      opened: readBy([...contentTeam, 'iris'], past(-16, 14)),
      body: write(
        t(
          `## Every clip before posting
1. Confirm where the clip may be posted and the expiry date on its Studio card.
2. Check that backing music is either recorded in-house or cleared for social use.
3. Never publish a brand-sponsored cut until the brand and artist have both said yes.
4. Set a reminder two weeks before any song licence expires.`,
          `## Kiểm tra mọi clip trước khi đăng
1. Xác nhận nơi được phép đăng và ngày hết hạn quyền trên thẻ Phòng dựng.
2. Chắc chắn nhạc nền do phòng tự thu hoặc đã có quyền dùng trên mạng xã hội.
3. Không đăng bản cắt có nhãn hàng tài trợ khi cả nhãn hàng và nghệ sĩ chưa đồng ý.
4. Đặt nhắc trước hai tuần khi quyền dùng một bài hát sắp hết hạn.`,
        ),
      ),
    },
    {
      id: 'ag-way-privacy',
      parent: null,
      order: 16,
      title: t('Keeping talent home details private', 'Giữ kín thông tin cá nhân của nghệ sĩ'),
      icon: 'ShieldCheck:ok',
      cover: 'key hooks',
      way: '',
      by: 'oscar',
      keeper: 'oscar',
      pen: ['oscar', 'iris'],
      at: past(-1, 10),
      made: past(-40, 10),
      must: past(-1, 10),
      // Several people (including Iris, Sami, Nils, Lucas, Petra) have not signed off on this revision yet.
      seen: readBy(allStaff, past(-1, 10), ['iris', 'sami', 'nils', 'lucas', 'petra']),
      opened: readBy(allStaff, past(-1, 10), ['iris', 'sami', 'nils', 'lucas', 'petra']),
      body: write(
        t(
          `## What never leaves the house
- Home addresses, legal names, hotel bookings, school names, and private phone numbers stay inside Paper Moon.
- Check the Safety list before posting backstage photos, taxi receipts, or street shots outside Lantern Yard.
- If a guest or stranger asks for personal details in chat, decline politely and log the note in Safety.`,
          `## Những gì không bao giờ đưa ra ngoài
- Địa chỉ nhà, tên thật, khách sạn, tên trường và số điện thoại riêng luôn giữ kín trong Paper Moon.
- Kiểm tra danh sách An toàn trước khi đăng ảnh hậu trường, biên lai xe hoặc cảnh phố ngoài Lantern Yard.
- Nếu khách hoặc người lạ hỏi thông tin riêng tư trong tin nhắn, từ chối lịch sự và ghi nhận ở mục An toàn.`,
        ),
      ),
    },
    {
      id: 'ag-way-payouts',
      parent: null,
      order: 17,
      title: t('How monthly statements and splits work', 'Cách tính bảng kê tháng và tỷ lệ chia'),
      icon: 'Coins:ok',
      cover: 'terrazzo and brass',
      way: '',
      by: 'bruno',
      keeper: 'bruno',
      pen: ['bruno', 'iris'],
      at: past(-22, 10),
      made: past(-70, 10),
      must: past(-22, 10),
      // Sami joined 12 days ago and has not read this yet.
      seen: readBy(allStaff, past(-22, 10), ['sami']),
      body: write(
        t(
          `## Talent statements
1. On the second working day of each month, Bruno prepares statements from confirmed bookings and agreed splits.
2. Artists read every line on their own page and can ask a question directly before settlement.
## Staff pay
- Booking desk shifts are handed in each Monday morning and approved before monthly pay runs.
- Outreach shares count once the client invoice is paid in full.`,
          `## Bảng kê nghệ sĩ
1. Vào ngày làm việc thứ hai mỗi tháng, Bruno lập bảng kê từ các lịch diễn đã chốt và tỷ lệ chia đã ký.
2. Nghệ sĩ xem từng dòng trên trang riêng và có thể hỏi trực tiếp trước khi thanh toán.
## Lương nhân sự
- Ca làm của bàn trả lời được nộp vào sáng thứ Hai hằng tuần và duyệt trước kỳ lương tháng.
- Hoa hồng tìm khách được tính ngay khi hoá đơn khách hàng đã thanh toán đủ.`,
        ),
      ),
    },
  ]

  const amend: Amend[] = [
    {
      id: 'ag-amend-desk',
      doc: 'ag-doc-desk',
      title: t('Night shift handover guide', 'Hướng dẫn bàn giao ca đêm'),
      body: named(deskBody as Block[], write(t(deskNewEn, deskNewVi)) as Block[]),
      note: t('Add the 5-minute alert line so Tariq and Sami hand off clean notes.', 'Thêm dòng nhắc chờ quá 5 phút để Tariq và Sami bàn giao gọn hơn.'),
      by: 'rosa',
      at: past(0, 8, 45),
      from: deskAt,
      state: 'open',
    },
  ]

  return { doc, amend }
}
