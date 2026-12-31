// origin: siso build. The made-up agency's lessons: two courses of two and three lessons, and who of the two teams has done which.
import type { Held } from '../../base/model.ts'
import type { Attempt, Lesson, Track } from '../../training/index.ts'
import type { Agency } from './open.ts'

type Kept<T> = T & { id: string; by: string; at: number }

export const trainingOf = ({ t, at, of }: Agency): Held => {
  const shows = of('Shows')[0]!, desk = of('Booking desk')[0]!
  const lesson = (lead: typeof shows, days: number, one: Omit<Lesson, 'team'>): Kept<Lesson> => ({ ...one, team: lead.team!, id: `tl-${one.code}`, by: lead.id, at: at(days) })
  const trainlesson = [
    lesson(shows, -30, { code: 'room-check', track: 'evening-shows', version: 1, required: true, acknowledgment: true, title: t('Check the room before you start', 'Kiểm tra phòng trước khi bắt đầu'), summary: t('Ten minutes that save the evening.', 'Mười phút giữ trọn buổi tối.'), steps: [t('Test both lamps and the spare', 'Thử cả hai đèn và đèn dự phòng'), t('Run a speed test on the line', 'Đo tốc độ đường truyền'), t('Set out water for the act', 'Chuẩn bị nước cho người diễn')] }),
    // Changed three days ago: who read the first one reads it again.
    lesson(shows, -3, { code: 'line-drops', track: 'evening-shows', version: 2, required: true, acknowledgment: false, title: t('When the line drops', 'Khi mất kết nối'), summary: t('What to say and who to call.', 'Nói gì và gọi ai.'), steps: [t('Tell the audience we are back in five minutes', 'Báo khán giả năm phút nữa quay lại'), t('Switch to the second line', 'Chuyển sang đường truyền thứ hai'), t('Write down the time it dropped', 'Ghi lại giờ mất kết nối')] }),
    lesson(desk, -45, { code: 'first-answer', track: 'desk-week', version: 1, required: true, acknowledgment: false, title: t('Your first answers', 'Những câu trả lời đầu tiên'), summary: t('Warm, short, and never a promise about money.', 'Thân thiện, ngắn gọn, không hứa hẹn về tiền.'), steps: [t('Read three finished chats from last week', 'Đọc ba cuộc trò chuyện đã xong tuần trước'), t('Write two answers and let Rosa read them', 'Viết hai câu trả lời và nhờ Rosa đọc'), t('Send your first one yourself', 'Tự gửi câu trả lời đầu tiên')] }),
    lesson(desk, -45, { code: 'private-things', track: 'desk-week', version: 1, required: true, acknowledgment: true, title: t('What we never write down', 'Những điều không bao giờ ghi lại'), summary: t('Home, family and health of an artist stay out of the chat.', 'Nhà ở, gia đình và sức khoẻ của nghệ sĩ không nằm trong trò chuyện.'), steps: [t('Read the guide on home details', 'Đọc hướng dẫn về thông tin cá nhân'), t('Ask Oscar before you pass anything on', 'Hỏi Oscar trước khi chuyển thông tin cho ai')] }),
    lesson(desk, -45, { code: 'hand-over', track: 'desk-week', version: 1, required: false, acknowledgment: false, title: t('Hand the night over', 'Bàn giao ca đêm'), summary: t('What the morning needs to know, in five lines.', 'Những gì ca sáng cần biết, trong năm dòng.'), steps: [t('List the chats that are still open', 'Liệt kê các cuộc trò chuyện còn mở'), t('Say who waits for money or a date', 'Ghi ai đang chờ tiền hoặc ngày'), t('Leave your number for the first hour', 'Để lại số điện thoại cho giờ đầu')] }),
  ]
  const attempt = (staff: string, code: string, days: number, hour: number, part: Partial<Attempt> = {}): Kept<Attempt> => {
    const of = trainlesson.find((one) => one.code === code)!, version = part.version ?? of.version, end = at(days, hour, 20)
    return { id: `ta-${staff}-${code}-${version}`, staff, lesson: code, version, startedAt: at(days, hour), by: staff, at: end, ...(part.checked ? { checked: part.checked } : { checked: of.steps.map((_, i) => i), completedAt: end, acknowledgedVersion: version }) }
  }
  return {
    traintrack: [
      { id: 'tr-evening', code: 'evening-shows', title: t('Running an evening show', 'Chạy một buổi diễn tối'), summary: t('From doors to lights out.', 'Từ lúc mở cửa đến khi tắt đèn.'), by: shows.id, at: at(-30) },
      { id: 'tr-desk', code: 'desk-week', title: t('First week at the desk', 'Tuần đầu ở bàn trả lời'), summary: t('Three short lessons before you answer alone.', 'Ba bài ngắn trước khi tự trả lời.'), by: desk.id, at: at(-45) },
    ] satisfies Kept<Track>[],
    trainlesson,
    trainattempt: [
      attempt('mateo', 'room-check', -29, 10), attempt('elsa', 'room-check', -28, 11), attempt('kofi', 'room-check', -26, 9), attempt('june', 'room-check', -2, 17, { checked: [0, 1] }),
      attempt('mateo', 'line-drops', -3, 15), attempt('elsa', 'line-drops', -1, 11), attempt('kofi', 'line-drops', -20, 9, { version: 1 }),
      ...['rosa', 'tariq', 'mina', 'lucas', 'petra'].map((who, i) => attempt(who, 'first-answer', -44 + i, 10)), attempt('sami', 'first-answer', -10, 14),
      ...['rosa', 'tariq', 'mina', 'petra'].map((who, i) => attempt(who, 'private-things', -43 + i, 11)), attempt('sami', 'private-things', -1, 21, { checked: [0] }),
      attempt('rosa', 'hand-over', -40, 12), attempt('tariq', 'hand-over', -39, 22), attempt('petra', 'hand-over', -4, 21, { checked: [0] }),
    ],
  }
}
