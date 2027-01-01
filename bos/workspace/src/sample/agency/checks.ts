// origin: siso build. Four recurring agency checklists with two weeks of history and today half ticked.
import { weekday } from '@siso-blocks/bos'
import type { Answer, Checklist, Held, Round } from '../../base/model.ts'
import { dayIn, fromWall, wallOf, zoneOf } from '../../calendar/times.ts'
import { roundId } from '../../checks/rounds.ts'
import type { Agency } from './open.ts'
import { staffOf } from './staff.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE

export function checksOf(a: Agency): Held {
  const { at, on, now, t, house } = a, staff = staffOf(a)
  /** Who ticks at that moment: the first of them who is in, else one who works that day, else whoever is at the desk. */
  const whoAt = (names: string[], when: number) => names.find((who) => staff.isIn(who, when)) ?? names.find((who) => staff.on(who, when)) ?? staff.desk(when)[0] ?? names[0]!
  const zone = zoneOf({ one: () => house } as never) || 'UTC'
  const today = dayIn(now, zone)
  const todayWeekday = weekday(today)
  const beganToday = fromWall(wallOf(today), zone)
  const todaySpan = Math.max(MINUTE, now - beganToday)
  const todayMoment = (hour: number, minute: number, frac: number) =>
    Math.min(at(0, hour, minute), beganToday + Math.max(MINUTE, Math.floor(todaySpan * frac)))

  const made = Math.min(now - MINUTE, at(-28, 9))
  const list: Checklist[] = [
    {
      id: 'ag-check-studio',
      name: t('Opening a studio', 'Mở phòng quay'),
      icon: 'Sun:warn',
      order: 1,
      repeat: { every: 'day' },
      start: on(-14),
      time: '09:30',
      who: ['elsa', 'kofi', 'hugo'],
      by: 'mateo',
      at: made,
      steps: [
        { id: 'lights', words: t('Switch on key lamps and check spare bulbs', 'Bật đèn chính và kiểm tra bóng dự phòng'), ask: 'tick' },
        { id: 'noise', words: t('Room noise floor reading', 'Đo độ ồn nền của phòng'), ask: 'number', unit: 'dB', least: 18, most: 38 },
        { id: 'mic', words: t('Test main and backup microphone lines', 'Thử dây micro chính và micro dự phòng'), ask: 'tick' },
        { id: 'curtain', words: t('Draw acoustic curtains and tidy floor cables', 'Kéo rèm tiêu âm và gọn dây sàn'), ask: 'tick' },
        { id: 'water', words: t('Fresh water and cups ready in green room', 'Chuẩn bị nước và ly sạch ở phòng chờ'), ask: 'tick' },
      ],
    },
    {
      id: 'ag-check-show',
      name: t('Before a show', 'Trước giờ diễn'),
      icon: 'Clapperboard:action',
      order: 2,
      repeat: { every: 'day' },
      start: on(-14),
      time: '18:30',
      who: ['mateo', 'june', 'kofi', 'elsa'],
      by: 'mateo',
      at: made,
      steps: [
        { id: 'cam', words: t('Lock camera framing and white balance', 'Khoá khung máy quay và cân bằng trắng'), ask: 'tick' },
        { id: 'levels', words: t('Soundcheck host and guest mic levels', 'Thử mức âm thanh cho người dẫn và khách'), ask: 'tick' },
        { id: 'sheet', words: t('Run sheet shared with producer and floor', 'Đã gửi kịch bản cho đạo diễn và kỹ thuật sàn'), ask: 'tick' },
        { id: 'links', words: t('All room links and backup router live', 'Các đường dẫn phòng và bộ phát dự phòng sẵn sàng'), ask: 'tick' },
        { id: 'quiet', words: t('Artist given ten quiet minutes before air', 'Nghệ sĩ có mười phút yên tĩnh trước giờ lên sóng'), ask: 'tick' },
      ],
    },
    {
      id: 'ag-check-care',
      name: t('Weekly check-in with a talent', 'Hỏi thăm nghệ sĩ hằng tuần'),
      icon: 'Heart:ok',
      order: 3,
      repeat: { every: 'week', days: [todayWeekday] },
      start: on(-21),
      time: '17:00',
      who: ['oscar', 'grace'],
      by: 'iris',
      at: made,
      steps: [
        { id: 'voice', words: t('Check vocal and rest fatigue notes', 'Xem ghi chú sức khoẻ giọng và lịch nghỉ'), ask: 'tick' },
        { id: 'load', words: t('Confirm max late shows for next week', 'Chốt số buổi diễn muộn tối đa tuần tới'), ask: 'tick' },
        { id: 'dates', words: t('Verify blocked off-days on the roster calendar', 'Xác nhận ngày nghỉ trên lịch nghệ sĩ'), ask: 'tick' },
        { id: 'paper', words: t('Check open contract or statement questions', 'Xem các câu hỏi về hợp đồng hoặc bảng kê'), ask: 'tick' },
      ],
    },
    {
      id: 'ag-check-night',
      name: t('End of the night desk', 'Kết ca bàn trực đêm'),
      icon: 'Moon:info',
      order: 4,
      repeat: { every: 'day' },
      start: on(-14),
      time: '06:00',
      who: ['tariq', 'sami', 'rosa'],
      by: 'rosa',
      at: made,
      steps: [
        { id: 'vip', words: t('Open VIP talks named in handover', 'Ghi tên phụ trách các cuộc trò chuyện khách quan trọng'), ask: 'tick' },
        { id: 'money', words: t('Refund and billing questions flagged for morning lead', 'Đánh dấu các câu hỏi hoàn tiền cho trưởng ca sáng'), ask: 'tick' },
        { id: 'queue', words: t('Unanswered messages waiting at handover', 'Số tin chưa trả lời lúc bàn giao'), ask: 'number', least: 0, most: 5 },
        { id: 'clock', words: t('Handover posted and night clock checked out', 'Đã gửi bàn giao và chấm công ra ca đêm'), ask: 'tick' },
      ],
    },
  ]

  const round: Round[] = []
  // A signed quote starts this one by itself (retainer/from-signed.ts asks for it by this id).
  list.push({
    id: 'onboarding',
    name: t('Client onboarding', 'Tiếp nhận khách hàng'),
    icon: 'Handshake:action',
    order: 5,
    repeat: { every: 'never' },
    start: on(-28),
    who: ['grace', 'iris'],
    by: 'iris',
    at: made,
    steps: [
      { id: 'scope', words: t('Agree on the work and the first date', 'Thống nhất công việc và ngày bắt đầu'), ask: 'tick' },
      { id: 'contact', words: t('Write down who says yes on their side', 'Ghi lại ai là người duyệt bên khách'), ask: 'words' },
      { id: 'files', words: t('Get their logo, pictures and brand rules', 'Nhận logo, hình ảnh và quy định thương hiệu'), ask: 'tick' },
      { id: 'kickoff', words: t('Book the first call', 'Đặt lịch cuộc gọi đầu tiên'), ask: 'tick' },
      { id: 'hello', words: t('Send the first update', 'Gửi cập nhật đầu tiên'), ask: 'tick' },
    ],
  })

  const answer = (by: string, when: number, value: unknown): Answer => ({ value, by, at: when })

  // Two weeks of past rounds for the three daily checklists.
  for (let back = 14; back >= 1; back--) {
    const day = on(-back)
    // Opening a studio (skip one quiet day 9 days ago so history feels real)
    if (back !== 9) {
      const doneAt = Math.min(now - MINUTE, at(-back, 9, 18 + (back % 9)))
      const who = whoAt(back % 2 === 0 ? ['elsa', 'kofi', 'june'] : ['kofi', 'elsa', 'june'], doneAt)
      const studio = list[0]!
      round.push({
        id: roundId(studio.id, day),
        list: studio.id,
        day,
        steps: studio.steps,
        answers: {
          lights: answer(who, doneAt - 12 * MINUTE, true),
          noise: answer(who, doneAt - 9 * MINUTE, 27 + (back % 5)),
          mic: answer(who, doneAt - 6 * MINUTE, true),
          curtain: answer(who, doneAt - 3 * MINUTE, true),
          water: answer(who, doneAt, true),
        },
        at: doneAt,
        done: doneAt,
        by: who,
      })
    }
    // Before a show
    if (back !== 6) {
      const doneAt = Math.min(now - MINUTE, at(-back, 18, 12 + (back % 14)))
      const who = whoAt(back % 2 === 0 ? ['mateo', 'june', 'elsa'] : ['june', 'mateo', 'elsa'], doneAt)
      const show = list[1]!
      round.push({
        id: roundId(show.id, day),
        list: show.id,
        day,
        steps: show.steps,
        answers: {
          cam: answer(whoAt(['elsa', 'june', 'kofi'], doneAt - 14 * MINUTE), doneAt - 14 * MINUTE, true),
          levels: answer(who, doneAt - 10 * MINUTE, true),
          sheet: answer(who, doneAt - 7 * MINUTE, true),
          links: answer(whoAt(['kofi', 'mateo', 'june', 'elsa'], doneAt - 4 * MINUTE), doneAt - 4 * MINUTE, true),
          quiet: answer(who, doneAt, true),
        },
        at: doneAt,
        done: doneAt,
        by: who,
      })
    }
    // End of the night desk: not on the nights nobody had yet, before sami came
    if (back !== 11 && staff.desk(at(-back, 5, 48)).length) {
      const doneAt = Math.min(now - MINUTE, at(-back, 5, 48 + (back % 10)))
      const who = whoAt(back % 3 === 0 ? ['sami', 'tariq'] : ['tariq', 'sami'], doneAt)
      const night = list[3]!
      round.push({
        id: roundId(night.id, day),
        list: night.id,
        day,
        steps: night.steps,
        answers: {
          vip: answer(who, doneAt - 10 * MINUTE, true),
          money: answer(who, doneAt - 7 * MINUTE, true),
          queue: answer(who, doneAt - 3 * MINUTE, back % 3),
          clock: answer(who, doneAt, true),
        },
        at: doneAt,
        done: doneAt,
        by: who,
      })
    }
  }

  // Three past weekly talent check-ins.
  for (const weeksBack of [3, 2, 1]) {
    const back = weeksBack * 7
    const day = on(-back)
    const doneAt = Math.min(now - MINUTE, at(-back, 16, 20))
    const who = whoAt(weeksBack % 2 === 0 ? ['grace', 'oscar'] : ['oscar', 'grace'], doneAt)
    const care = list[2]!
    round.push({
      id: roundId(care.id, day),
      list: care.id,
      day,
      steps: care.steps,
      answers: {
        voice: answer(who, doneAt - 20 * MINUTE, true),
        load: answer(who, doneAt - 14 * MINUTE, true),
        dates: answer(who, doneAt - 7 * MINUTE, true),
        paper: answer(who, doneAt, true),
      },
      at: doneAt,
      done: doneAt,
      by: who,
    })
  }

  // Today: half ticked across the active checklists, always <= now.
  const t1 = todayMoment(9, 5, 0.35)
  const t2 = todayMoment(9, 15, 0.5)
  const t3 = todayMoment(10, 10, 0.65)
  const t4 = todayMoment(5, 52, 0.4)
  const STUDIO = ['kofi', 'elsa', 'june'], CARE = ['oscar', 'grace']

  // Opening a studio: 3 of 5 ticked
  round.push({
    id: roundId(list[0]!.id, today),
    list: list[0]!.id,
    day: today,
    steps: list[0]!.steps,
    answers: {
      lights: answer(whoAt(STUDIO, t1), t1, true),
      noise: answer(whoAt(STUDIO, t2), t2, 29),
      mic: answer(whoAt(STUDIO, t3), t3, true),
    },
    at: t3,
  })
  // Before a show: 2 of 5 ticked
  round.push({
    id: roundId(list[1]!.id, today),
    list: list[1]!.id,
    day: today,
    steps: list[1]!.steps,
    answers: {
      cam: answer(whoAt(STUDIO, t2), t2, true),
      sheet: answer(whoAt(STUDIO, t3), t3, true),
    },
    at: t3,
  })
  // Weekly check-in with a talent: 2 of 4 ticked (overrides departments.ts placeholder round)
  round.push({
    id: roundId(list[2]!.id, today),
    list: list[2]!.id,
    day: today,
    steps: list[2]!.steps,
    answers: {
      voice: answer(whoAt(CARE, t2), t2, true),
      load: answer(whoAt(CARE, t3), t3, true),
    },
    at: t3,
  })
  // End of the night desk: finished once past 06:00, otherwise 2 of 4 ticked
  const nightDone = now >= at(0, 6, 0)
  const nightAt = nightDone ? Math.min(now - MINUTE, at(0, 5, 55)) : t4, night = whoAt(['tariq', 'sami'], nightAt)
  round.push({
    id: roundId(list[3]!.id, today),
    list: list[3]!.id,
    day: today,
    steps: list[3]!.steps,
    answers: nightDone
      ? {
          vip: answer(night, Math.max(beganToday, nightAt - 9 * MINUTE), true),
          money: answer(night, Math.max(beganToday, nightAt - 6 * MINUTE), true),
          queue: answer(night, Math.max(beganToday, nightAt - 3 * MINUTE), 1),
          clock: answer(night, nightAt, true),
        }
      : {
          vip: answer(night, Math.max(beganToday, nightAt - 4 * MINUTE), true),
          money: answer(night, nightAt, true),
        },
    at: nightAt,
    ...(nightDone ? { done: nightAt, by: night } : {}),
  })

  return { list, round }
}
