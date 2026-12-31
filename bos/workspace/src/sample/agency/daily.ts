// origin: siso build. Two weeks of short day reports from Paper Moon's six leads: every report falls on a day they actually worked, no two read alike, and today is still missing two.
import type { Call, Daily, Held, House, Kind, Row } from '../../base/model.ts'
import { dayAfter, dayIn, fromWall, wallOf, zoneOf } from '../../calendar/times.ts'
import { dailyId, isAsked, seenOf, shutsAt, USUAL_UNTIL } from '../../daily/day.ts'
import type { World } from '../../base/line.ts'
import { mondayOn } from '../../rota/plan.ts'
import type { Agency } from './open.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE
type Pair = [en: string, vi: string]
type Note = [good: Pair, hard?: Pair]

/** The six department leads reporting to Iris. */
const LEADS = ['mateo', 'dara', 'rosa', 'clara', 'oscar', 'bruno'] as const
/** Two leads still owe today's report on a workday. */
const MISSING_TODAY = new Set(['mateo', 'rosa'])

/** Twelve distinct human-sounding notes per lead so no two days in a two-week stretch ever repeat. */
const NOTES: Record<(typeof LEADS)[number], Note[]> = {
  mateo: [
    [['Morning acoustic session hit its viewer target nine minutes early.', 'Buổi nhạc sáng đạt mục tiêu người xem sớm hơn chín phút.'], ['The spare mic cable crackled again; Elsa swapped it from Studio 1.', 'Dây micro dự phòng lại rè; Elsa đã lấy tạm từ Phòng quay 1.']],
    [['Hung the new heavy curtains in Studio 2; echo is gone.', 'Đã treo xong rèm dày mới ở Phòng quay 2; hết hẳn tiếng vang.']],
    [['Ran full camera and light rehearsal with June for the Friday showcase.', 'Chạy thử xong máy quay và ánh sáng cùng June cho đêm diễn thứ Sáu.'], ['Two spare LED lamps still have not arrived from Lantern Lighting.', 'Hai bóng LED dự phòng từ Lantern Lighting vẫn chưa tới.']],
    [['Kofi ran the daytime show solo without a single cue slip.', 'Kofi dẫn ca ngày một mình trơn tru, không lệch nhịp nào.']],
    [['Moved Monday late show to Tuesday so singers get a proper rest day.', 'Đã dời buổi diễn muộn thứ Hai sang thứ Ba để ca sĩ có ngày nghỉ.']],
    [['Tested the backup mobile router on rack two; failover took eight seconds.', 'Đã thử bộ phát dự phòng ở kệ hai; chuyển mạch mất tám giây.'], ['Upload speed dips slightly after eight in the evening.', 'Tốc độ tải lên hơi tụt nhẹ sau tám giờ tối.']],
    [['Walked Juno Ash through the Studio 2 floor marks for her spring shoot.', 'Đã đi thử vị trí đứng trong Phòng quay 2 cùng Juno Ash cho phim mùa xuân.']],
    [['Cue updated the Friday run sheet so we have six extra minutes for questions.', 'Cue đã sửa kịch bản thứ Sáu để dư thêm sáu phút hỏi đáp.']],
    [['Packed and labelled every studio cable after the double evening booking.', 'Thu gọn và dán nhãn đủ dây cáp sau hai suất tối liền nhau.'], ['Need two extra XLR leads before next month.', 'Cần mua thêm hai sợi dây XLR trước tháng sau.']],
    [['Checked sound floor in Studio 1; stays under 28 dB even at rush hour.', 'Đo độ ồn nền Phòng quay 1; vẫn dưới 28 dB cả giờ cao điểm.']],
    [['Confirmed Solstice Audio technical specs for next Thursday live demo.', 'Đã chốt thông số kỹ thuật với Solstice Audio cho buổi trực tiếp thứ Năm tới.']],
    [['June and Elsa settled the studio swap for five o’clock without a clash.', 'June và Elsa đã thu xếp đổi lịch phòng lúc năm giờ gọn gàng.']],
  ],
  dara: [
    [['Maya Okafor replied and wants a Thursday afternoon call.', 'Maya Okafor đã hồi âm và muốn gọi trao đổi chiều thứ Năm.']],
    [['Reviewed Scout’s thirty-one overnight leads and ranked the nine songwriters on top.', 'Đã rà ba mươi mốt người Scout tìm qua đêm và đưa chín nhạc sĩ lên đầu.'], ['Two directory emails bounced; cleaned them from the sequence.', 'Hai địa chỉ trong danh bạ bị trả về; đã gỡ khỏi chuỗi gửi.']],
    [['Amina booked Sofia Lindgren in for a Studio 1 soundcheck next week.', 'Amina đã xếp lịch thử giọng ở Phòng quay 1 cho Sofia Lindgren tuần sau.']],
    [['Signed spring showcase dates with Elena Costa at Lisbon Live.', 'Đã chốt ngày diễn mùa xuân cùng Elena Costa bên Lisbon Live.']],
    [['Viktor closed Sol Room for the winter live series.', 'Viktor đã chốt gói chuỗi đêm diễn mùa đông với Sol Room.'], ['Waiting on brand guidelines from Solstice Audio before we confirm hosts.', 'Đang chờ tài liệu nhãn hàng của Solstice Audio trước khi chốt người dẫn.']],
    [['Tightened our first-note opener; replies jumped after we kept it under four lines.', 'Rút gọn lời mở đầu xuống dưới bốn dòng, tỷ lệ trả lời tăng rõ.']],
    [['Checked every outreach thread so nobody is written to twice this week.', 'Rà lại toàn bộ lịch sử liên hệ để tuần này không nhắn trùng ai.']],
    [['Logged Omar Haddad’s opt-out cleanly across email and phone.', 'Đã ghi nhận yêu cầu dừng liên hệ của Omar Haddad trên cả email và điện thoại.']],
    [['Handed Chloe Laurent over to Viktor with full notes from our intro call.', 'Đã bàn giao Chloe Laurent cho Viktor kèm đầy đủ ghi chú cuộc gọi đầu.'], ['Her Q1 dates are tight; we need Studio 2 availability by Friday.', 'Lịch quý 1 của họ khá gấp; cần chốt trống Phòng quay 2 trước thứ Sáu.']],
    [['Priya Nair confirmed tomorrow afternoon to discuss festival curation.', 'Priya Nair xác nhận chiều mai trao đổi về chương trình lễ hội.']],
    [['Nils brought in a strong voice-casting inquiry from Nordic Cast.', 'Nils vừa mang về yêu cầu tuyển giọng rất tốt từ Nordic Cast.']],
    [['Sorted partner referrals from Mei Tran and Devon Blake before the weekly round.', 'Đã phân loại khách giới thiệu từ Mei Tran và Devon Blake trước buổi họp tuần.']],
  ],
  rosa: [
    [['Every booking enquiry answered inside five minutes across all five desks.', 'Mọi yêu cầu đặt lịch trên cả năm bàn đều được trả lời trong năm phút.']],
    [['Sami finished his first night shift alone with clean handover notes.', 'Sami hoàn thành ca đêm một mình đầu tiên với bản bàn giao rất rõ ràng.']],
    [['Approved Echo’s Friday ticket reply and added the exact door time.', 'Đã duyệt mẫu trả lời vé thứ Sáu của Echo và bổ sung giờ mở cửa cụ thể.'], ['Seven people still asked where to park near Lantern Yard.', 'Vẫn có bảy người hỏi chỗ gửi xe gần Lantern Yard.']],
    [['Flagged Ruben Falk’s double charge on Night Owl and opened a case for Bruno.', 'Đã đánh dấu khoản thu trùng của Ruben Falk bên Night Owl và mở hồ sơ gửi Bruno.']],
    [['Proposed the five-minute alert line in the night handover guide for Iris to review.', 'Đã đề xuất thêm dòng nhắc chờ năm phút trong hướng dẫn bàn giao ca đêm để Iris xem.']],
    [['Lucas and Petra cleared the evening spike after the acoustic clip went out.', 'Lucas và Petra xử lý trọn đợt tin nhắn tăng mạnh sau khi clip acoustic lên sóng.'], ['One Fern & Clay pot enquiry waited twelve minutes during handover.', 'Một câu hỏi chậu cây của Fern & Clay bị chờ mười hai phút lúc giao ca.']],
    [['Mina followed up with Lena Fischer on the larger glazed pot from the workshop.', 'Mina đã nhắn lại cho Lena Fischer về chậu men cỡ lớn bên xưởng.']],
    [['Updated Night Owl voice notes so nobody reads out a listener’s name without consent.', 'Đã cập nhật giọng điệu Night Owl để không đọc tên thính giả khi chưa xin phép.']],
    [['Rebalanced Thursday evening cover so Petra gets a proper ten-hour break.', 'Sắp xếp lại ca tối thứ Năm để Petra có đủ mười tiếng nghỉ.']],
    [['Drafted new saved replies for Harbour Dance School beginners class times.', 'Soạn xong mẫu trả lời mới cho giờ học lớp cơ bản của Harbour Dance School.']],
    [['Checked Tariq’s morning handover at seven; both promised callbacks were done before noon.', 'Xem bàn giao sáng của Tariq lúc bảy giờ; cả hai cuộc hẹn gọi lại đều xong trước trưa.'], ['Two accounts still need cover for tomorrow’s late slot.', 'Còn hai kênh cần xếp người trực cho ca tối mai.']],
    [['Walked Grace through Studio Lune’s polite booking script.', 'Đã hướng dẫn Grace mẫu trả lời nhẹ nhàng cho Studio Lune.']],
  ],
  clara: [
    [['Cut the Friday acoustic warm-up clip; hit fourteen thousand views in two days.', 'Clip khởi động acoustic thứ Sáu đã đạt mười bốn nghìn lượt xem sau hai ngày.']],
    [['Reviewed Hugo’s second cut of Evening lights and marked one darker caption frame.', 'Đã xem bản dựng hai của Ánh đèn buổi tối do Hugo làm và góp ý chỉnh tối khung chữ.'], ['Waiting on Iris’s final yes before Leila schedules tonight’s post.', 'Đang chờ Iris duyệt lần cuối để Leila lên lịch đăng tối nay.']],
    [['Reel pulled three strong short cuts from last night’s show; kept the laugh opener.', 'Reel cắt được ba đoạn ngắn rất hay từ buổi tối qua; giữ đoạn mở đầu có tiếng cười.']],
    [['Checked music licence dates on the stage lighting walkthrough; eight days left.', 'Kiểm tra hạn bản quyền nhạc clip đèn sân khấu; còn tám ngày nữa.'], ['Need written renewal from the composer before next Friday.', 'Cần xin gia hạn bằng văn bản từ tác giả trước thứ Sáu tới.']],
    [['Finished lettering the oak-framed Okonkwo opening card on schedule.', 'Viết tay xong tấm thiệp khung gỗ sồi cho buổi khai trương nhà Okonkwo đúng hẹn.']],
    [['Fixed the missing letter on Theodora’s birthday card after Marcus spotted it.', 'Đã sửa chữ bị thiếu trên thiệp sinh nhật của Theodora sau khi Marcus nhắc.'], ['Tight turnaround to re-letter and photograph before Thursday post.', 'Khá gấp để viết lại và chụp gửi trước chuyến bưu điện thứ Năm.']],
    [['Published One guitar, one blanket with Elsa’s raw stills folder shared.', 'Đã đăng Một cây đàn, một tấm chăn kèm thư mục ảnh gốc của Elsa.']],
    [['Leila mapped out next week’s posting calendar across Instagram, TikTok, and YouTube.', 'Leila đã xếp xong lịch đăng tuần sau cho Instagram, TikTok và YouTube.']],
    [['Delivered the Northline Cycles monthly clip pack ahead of the renewal date.', 'Giao đủ bộ clip tháng cho Northline Cycles trước ngày gia hạn.']],
    [['Shot raw coffee-before-the-show takes by the courtyard window.', 'Đã quay xong các cảnh cà phê trước giờ diễn bên cửa sổ sân trong.']],
    [['Refreshed the Paper Moon house colour sheet and brand folder.', 'Cập nhật xong bảng màu và thư mục nhận diện của Paper Moon.']],
    [['Paired with Grace on the new opening page of the talent welcome guide.', 'Phối hợp với Grace làm xong trang mở đầu mới cho sổ tay nghệ sĩ.']],
  ],
  oscar: [
    [['Two artists called about last month’s statements and found every line on their own page.', 'Hai nghệ sĩ hỏi về bảng kê tháng trước và đều tự xem rõ từng dòng trên trang riêng.']],
    [['Held vocal-rest check-ins with Juno Ash and Vela Noor; both happy with next week’s pace.', 'Đã hỏi thăm sức khoẻ giọng của Juno Ash và Vela Noor; cả hai đều hài lòng với lịch tuần sau.']],
    [['Sent the Larkfield spring film shortlist; they liked Saga Holm and Vela Noor.', 'Đã gửi danh sách gợi ý phim mùa xuân cho Larkfield; họ thích Saga Holm và Vela Noor.'], ['Need to confirm whether Vela’s horse licence renewal clears before the shoot.', 'Cần xác nhận giấy phép cưỡi ngựa của Vela được gia hạn kịp trước ngày quay.']],
    [['Answered Larkfield’s question about Saga riding bareback within three hours.', 'Trả lời câu hỏi của Larkfield về việc Saga cưỡi ngựa không yên trong vòng ba tiếng.']],
    [['Put Nova Reyes’s onboarding case up for Iris’s sign-off after Clara and Rosa finished.', 'Đã chuyển hồ sơ đón Nova Reyes sang chờ Iris duyệt sau khi Clara và Rosa xong phần việc.']],
    [['Grace opened Ines Duarte’s onboarding checklist and booked her portrait slot.', 'Grace đã mở hồ sơ đón Ines Duarte và đặt lịch chụp chân dung.'], ['Still waiting for Ines to sign her working agreement online.', 'Vẫn chờ Ines ký thoả thuận làm việc trực tuyến.']],
    [['Blocked Juno’s two days off next week so nobody double-books an evening.', 'Đã khoá hai ngày nghỉ tuần sau của Juno để không bị xếp trùng buổi tối.']],
    [['Updated the privacy guide so backstage photos get checked against the Safety list first.', 'Đã cập nhật hướng dẫn bảo mật để ảnh hậu trường luôn được đối chiếu danh sách An toàn trước.']],
    [['Built the Copper Table host shortlist featuring Juno Ash and Theo Lark.', 'Lập xong danh sách gợi ý người dẫn cho Copper Table gồm Juno Ash và Theo Lark.']],
    [['Wrapped up the Friday showcase late-start apology; Jonas accepted a free seat.', 'Khép xong phản hồi về buổi thứ Sáu bắt đầu trễ; Jonas vui vẻ nhận suất tặng.']],
    [['Checked in on Remy Voss during his resting month; back for bookings in spring.', 'Hỏi thăm Remy Voss trong tháng nghỉ ngơi; hẹn nhận lịch lại vào mùa xuân.']],
    [['Reviewed Theo Lark’s kitchen filming call sheet for Copper Table.', 'Đã duyệt lịch quay bếp của Theo Lark cùng Copper Table.']],
  ],
  bruno: [
    [['Closed last month’s staff pay and sent every talent statement on time.', 'Đã chốt lương tháng trước và gửi đủ bảng kê cho các nghệ sĩ đúng hạn.']],
    [['Penny checked forty-two payouts; forty-one matched and we caught an £18 transfer fee error.', 'Penny rà bốn mươi hai khoản chi; bốn mươi mốt khoản khớp và phát hiện một lỗi phí chuyển £18.'], ['Will add the £18 credit to the next payout run.', 'Sẽ bù £18 vào đợt chi trả kế tiếp.']],
    [['Recorded Lucas’s mid-month advance against his approved week and posted the bill.', 'Đã ghi khoản ứng giữa tháng của Lucas vào tuần đã duyệt và lập phiếu chi tương ứng.']],
    [['Added Petra’s Sunday night cover correction to this month’s draft pay run.', 'Đã thêm khoản điều chỉnh trực bù ca đêm Chủ nhật của Petra vào bảng lương nháp tháng này.']],
    [['Sent Harbour Dance School and Northline Cycles their monthly retainer invoices.', 'Đã gửi hoá đơn gói tháng cho Harbour Dance School và Northline Cycles.'], ['Tallow House invoice from last month is still unpaid; drafted a polite reminder.', 'Hoá đơn tháng trước của Tallow House chưa về tiền; đã soạn thư nhắc nhẹ.']],
    [['Checked Mei Tran’s query about rush-order partner share before next pay day.', 'Đã kiểm tra câu hỏi của Mei Tran về phần chia đơn gấp trước kỳ chi trả tới.']],
    [['Logged the Lantern Lighting bill for Studio 2 spare LED lamps.', 'Đã nhập hoá đơn bóng đèn LED dự phòng Phòng quay 2 của Lantern Lighting.']],
    [['Verified Devon Blake’s pending bank account change request before approving payouts.', 'Đã kiểm tra yêu cầu đổi tài khoản ngân hàng của Devon Blake trước khi duyệt chi.']],
    [['Reconciled outreach booking fees from Sol Room and Lumiere Events.', 'Đã đối chiếu phí đặt lịch từ Sol Room và Lumiere Events.']],
    [['Reviewed Sami’s first submitted week; waiting on Rosa’s sign-off on his night hours.', 'Đã xem tuần nộp đầu tiên của Sami; chờ Rosa duyệt giờ trực đêm.'], ['One shift had no break logged so the thirty-minute rule applies.', 'Một ca chưa ghi giờ nghỉ nên hệ thống tự trừ ba mươi phút theo quy định.']],
    [['Prepared updated show-fee mark-up figures for Iris to sign off before Friday.', 'Chuẩn bị xong bảng mức phí buổi diễn mới để Iris duyệt trước thứ Sáu.']],
    [['Audited all five partner signed accords and tax IDs ahead of the monthly payout.', 'Đã kiểm tra đủ năm bản thoả thuận đối tác và mã số thuế trước kỳ chi trả tháng.']],
  ],
}

export function dailyOf({ now, t, house, held }: Agency): Held {
  const zone = zoneOf({ one: () => house } as never) || 'UTC'
  const today = dayIn(now, zone)
  const dailyRule = { from: dayAfter(today, -21), who: [...LEADS], until: USUAL_UNTIL }
  const updatedHouse: House = { ...house, daily: dailyRule, work: { from: 9, until: 18, days: [1, 2, 3, 4, 5] } }

  // Index what is already in held for fast seenOf + work-day checks
  const since = fromWall(wallOf(dayAfter(today, -16)), zone)
  const shifts = (held.shift ?? []).filter((one) => one.start >= since)
  const duties = (held.duty ?? []).filter((one) => one.start >= since)
  const leaves = held.leave ?? []
  const rotaFirst = mondayOn(dayAfter(mondayOn(today), -7))

  const worked = (who: string, day: string): boolean => {
    if (leaves.some((one) => one.who === who && one.state === 'yes' && !one.half && one.from <= day && one.until >= day)) return false
    // Within the rota window, check actual duties or shifts (strict agreement with rota.ts!).
    if (day >= rotaFirst) {
      return (
        duties.some((one) => one.who === who && dayIn(one.start, zone) === day) ||
        shifts.some((one) => one.who === who && dayIn(one.start, zone) === day)
      )
    }
    // Before the rota window, all six leads work Mon-Fri (days 1..5).
    const wd = new Date(wallOf(day)).getUTCDay() || 7
    return wd >= 1 && wd <= 5
  }

  const beganToday = fromWall(wallOf(today), zone)

  // Real work signals for the four leads who send today's report (and the prior workday so weekend views also show distinct signals).
  const tasksTable = (held.table ?? []).find((one) => one.use === 'tasks') ?? held.table?.[0]
  const stateFieldId = tasksTable?.fields.find((one) => one.type === 'choice')?.id ?? 'state'
  const extraCalls: Call[] = []
  const extraRows: Row[] = []
  const signalDays: { day: string; back: number }[] = []
  for (let back = 0; back <= 4 && signalDays.length < 2; back++) {
    const day = dayAfter(today, -back)
    if (worked('dara', day)) signalDays.push({ day, back })
  }
  const leadSendTime = (who: (typeof LEADS)[number], day: string, back: number): number => {
    const leadIdx = LEADS.indexOf(who), start = fromWall(wallOf(day), zone)
    if (back === 0) {
      const evening = start + 18 * HOUR + (10 + leadIdx * 7) * MINUTE
      return Math.max(beganToday, Math.min(now - (leadIdx + 2) * MINUTE, evening))
    }
    return start + 18 * HOUR + (15 + ((leadIdx * 11 + back * 7) % 45)) * MINUTE
  }
  const stampIn = (day: string, sentAt: number, hour: number, idx: number) => {
    const dayStart = fromWall(wallOf(day), zone)
    const cap = Math.min(now - (idx + 2) * MINUTE, sentAt - (idx + 1) * 4 * MINUTE)
    return Math.max(dayStart, Math.min(cap, dayStart + hour * HOUR + idx * 17 * MINUTE))
  }
  for (const { day, back } of signalDays) {
    const daraAt = leadSendTime('dara', day, back)
    const claraAt = leadSendTime('clara', day, back)
    const oscarAt = leadSendTime('oscar', day, back)
    const brunoAt = leadSendTime('bruno', day, back)
    const callsFor: [string, string, string, string, string, number, number][] = [
      ['dara', 'Maya Okafor', 'Spring showcase interest', 'Trao đổi buổi diễn mùa xuân', 'spoke', 10, daraAt],
      ['dara', 'Elena Costa · Lisbon Live', 'Confirm stage dates', 'Chốt ngày sân khấu trực tiếp', 'spoke', 11, daraAt],
      ['dara', 'Priya Nair', 'Festival curation follow-up', 'Theo dõi chương trình lễ hội', 'later', 14, daraAt],
      ['oscar', 'Juno Ash', 'Vocal rest check-in', 'Hỏi thăm sức khoẻ giọng', 'spoke', 11, oscarAt],
      ['bruno', 'Harbour Dance School', 'Monthly retainer check', 'Đối soát gói tháng', 'spoke', 13, brunoAt],
    ]
    callsFor.forEach(([who, name, en, vi, how, hour, sentAt], idx) => {
      const when = stampIn(day, sentAt, hour, idx)
      if (when < now) {
        extraCalls.push({
          id: `ag-dy-call-${day}-${who}-${idx + 1}`,
          to: `ag-dy-ref-${who}-${idx + 1}`,
          name,
          why: t(en, vi),
          how: how as Call['how'],
          by: who,
          at: when,
        })
      }
    })
    if (tasksTable) {
      const rowsFor: [string, string, string, number, number][] = [
        ['clara', 'Review Friday acoustic clip cut', 'Duyệt bản dựng clip acoustic thứ Sáu', 11, claraAt],
        ['clara', 'Approve Okonkwo oak-framed card proof', 'Duyệt bản in thiệp khung sồi nhà Okonkwo', 15, claraAt],
        ['oscar', 'Update next week vocal-rest slots', 'Cập nhật lịch nghỉ giọng tuần tới', 14, oscarAt],
        ['bruno', 'Reconcile Sol Room live booking fee', 'Đối chiếu phí đặt lịch Sol Room', 12, brunoAt],
        ['bruno', 'Check Sami night-shift handover notes', 'Kiểm tra ghi chú ca đêm của Sami', 15, brunoAt],
      ]
      rowsFor.forEach(([who, en, vi, hour, sentAt], idx) => {
        const doneAt = stampIn(day, sentAt, hour, idx)
        if (doneAt < now) {
          extraRows.push({
            id: `ag-dy-task-${day}-${who}-${idx + 1}`,
            table: tasksTable.id,
            order: 400 + extraRows.length,
            by: who,
            at: doneAt,
            made: Math.min(doneAt, fromWall(wallOf(day), zone) + 9 * HOUR),
            done: doneAt,
            values: { name: t(en, vi), [stateFieldId]: 'done', who: [who], due: day },
          } as Row)
        }
      })
    }
  }

  const snapshot: Partial<Held> = {
    ...held,
    house: [updatedHouse],
    shift: shifts,
    order: (held.order ?? []).filter((one) => one.at >= since),
    turn: (held.turn ?? []).filter((one) => one.at >= since),
    call: [...(held.call ?? []).filter((one) => one.at >= since), ...extraCalls],
    round: (held.round ?? []).filter((one) => (one.done ?? one.at) >= since),
    case: held.case ?? [],
    row: [...(held.row ?? []).filter((one) => (one.done ?? 0) >= since), ...extraRows],
  }
  const here: Pick<World, 'all' | 'one'> = {
    all: (of: Kind) => (snapshot[of] ?? []) as never,
    one: (of: Kind, id: string | null | undefined) => (snapshot[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never,
  }

  const daily: Daily[] = []

  LEADS.forEach((who, leadIdx) => {
    let used = 0
    const notes = NOTES[who]
    for (let back = 13; back >= 0; back--) {
      const day = dayAfter(today, -back)
      if (!worked(who, day) || !isAsked(here, who, day)) continue

      // Today: leave two leads (Mateo and Rosa) missing so today is alive and awaiting them.
      if (back === 0 && MISSING_TODAY.has(who)) continue
      // One missed past day (Oscar, 6 days ago) so history looks lived-in.
      if (who === 'oscar' && back === 6) continue

      const isLate = who === 'clara' && back === 4
      const sentAt = isLate ? shutsAt(here, day) + 22 * MINUTE : leadSendTime(who, day, back)
      if (sentAt >= now) continue

      const [good, hard] = notes[used % notes.length]!
      used += 1
      daily.push({
        id: dailyId(who, day),
        who,
        day,
        saw: seenOf(here, who, day, sentAt),
        good: t(good[0], good[1]),
        ...(hard ? { hard: t(hard[0], hard[1]) } : {}),
        at: sentAt,
        ...(isLate ? { late: true as const } : {}),
      })
    }
  })

  return { house: [updatedHouse], daily, call: extraCalls, row: extraRows }
}
