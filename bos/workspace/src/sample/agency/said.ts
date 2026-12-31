// origin: siso build. What Paper Moon says to each other: yesterday and this morning in every room, a question to all, and three talks between two.
import type { Held, Message, Room } from '../../base/model.ts'
import type { Agency } from './open.ts'

type Part = Partial<Message> & { id?: string }
type Said = [room: string, by: string, days: number, hour: number, minute: number, en: string, vi: string, part?: Part]
const SAID: Said[] = [
  ['everyone', 'yara', -1, 10, 5, 'Sami has been with us for twelve days and answered his first night alone. Say hello when you see him.', 'Sami vào làm được mười hai ngày và đã trực đêm một mình lần đầu. Gặp thì chào một tiếng nhé.', { marks: { hooray: ['rosa', 'tariq', 'iris', 'mina'], love: ['petra'] } }],
  ['everyone', 'mateo', -1, 16, 40, 'Studio 2 is quiet at last. Elsa hung the new curtains herself.', 'Phòng quay 2 cuối cùng cũng yên. Elsa tự treo rèm mới.', { marks: { love: ['june', 'kofi', 'hugo'], yes: ['iris'] } }],
  ['everyone', 'bruno', -1, 17, 20, 'All statements of last month are sent. If a talent asks about one, the sums are on its page, line by line.', 'Bảng kê tháng trước đã gửi hết. Nghệ sĩ hỏi thì từng dòng đều có trên trang của bảng đó.', { id: 'sums', pinned: true, marks: { yes: ['oscar', 'grace'] } }],
  ['everyone', 'oscar', -1, 17, 32, 'Two asked already, and both found it themselves.', 'Có hai người hỏi, và cả hai tự tìm thấy.', { under: 'sums', marks: { hooray: ['bruno'] } }],
  ['everyone', 'iris', 0, 8, 12, 'Good morning. Three shows tonight, two new faces on trial, and the desk answered everybody inside five minutes yesterday. Thank you.', 'Chào buổi sáng. Tối nay có ba buổi diễn, hai người mới thử việc, và hôm qua bàn trả lời mọi khách trong năm phút. Cảm ơn mọi người.', { marks: { love: ['rosa', 'lucas', 'mina', 'tariq'], hooray: ['dara'] } }],
  ['everyone', 'yara', 0, 8, 30, 'We eat together on Thursday. Where?', 'Thứ Năm ăn chung. Ở đâu đây?', { vote: { options: ['Noodles round the corner', 'The long table in Studio 1', 'Pizza after the last show'] }, marks: { 'vote.0': ['mina', 'leila'], 'vote.1': ['elsa', 'clara', 'grace', 'nils'], 'vote.2': ['june', 'lucas'] } }],
  ['shows', 'june', -1, 21, 20, 'Tonight ran four minutes over. We cut the last song next time.', 'Buổi tối nay dài hơn bốn phút. Lần sau bỏ bài cuối.', { id: 'over', marks: { yes: ['mateo'] } }],
  ['shows', 'cue', -1, 21, 24, 'The last song is out of the run sheet for Friday. That gives six minutes for questions.', 'Đã bỏ bài cuối khỏi kịch bản thứ Sáu. Như vậy có sáu phút để hỏi đáp.', { under: 'over', marks: { done: ['june'] } }],
  ['shows', 'elsa', 0, 8, 55, 'The backup microphone cuts out when the cable moves. I have tried another one; it is the plug.', 'Micro dự phòng mất tiếng mỗi khi động vào dây. Tôi đã thử dây khác, lỗi ở đầu cắm.', { id: 'plug' }],
  ['shows', 'mateo', 0, 9, 2, 'Take the one from Studio 1 for tonight, please. I ordered two.', 'Tối nay lấy tạm cái ở phòng quay 1 nhé. Tôi đã đặt hai cái.', { under: 'plug', marks: { yes: ['elsa'] } }],
  ['shows', 'kofi', 0, 11, 15, 'Morning show is done: the goal was reached nine minutes before the end.', 'Buổi sáng xong rồi: đạt mục tiêu trước khi kết thúc chín phút.', { marks: { hooray: ['mateo', 'june', 'elsa'] } }],
  ['outreach', 'scout', -1, 9, 0, 'Thirty-one new people found overnight. Nine make their own music, four are in the house’s own town. The nine are on top of the list.', 'Đêm qua tìm được ba mươi mốt người mới. Chín người tự làm nhạc, bốn người ở ngay thành phố mình. Chín người đó đứng đầu danh sách.', { marks: { yes: ['dara', 'amina'] } }],
  ['outreach', 'amina', -1, 14, 10, 'Sofia Lindgren wrote back and wants to visit us. That is the third this week.', 'Sofia Lindgren đã trả lời và muốn đến thăm. Tuần này là người thứ ba.', { marks: { hooray: ['dara', 'nils'] } }],
  ['outreach', 'dara', 0, 9, 20, 'Nobody is written to twice today, please. Look at the timeline first.', 'Hôm nay đừng ai viết cho cùng một người hai lần. Xem lịch sử trước đã.', { marks: { seen: ['nils', 'amina', 'viktor'] } }],
  ['desk', 'tariq', 0, 6, 50, 'Handover is written. Two talks were promised an answer by noon; both have a name on them.', 'Đã viết bàn giao. Có hai khách được hứa trả lời trước trưa, cả hai đều có người nhận.', { id: 'hand', marks: { seen: ['mina'] } }],
  ['desk', 'mina', 0, 7, 4, 'Read. I take the first one now.', 'Đã đọc. Tôi nhận khách đầu tiên luôn.', { under: 'hand' }],
  ['desk', 'echo', 0, 9, 45, 'Seven people asked about the Friday ticket since eight. An answer is drafted; may it stand in the ready answers?', 'Từ tám giờ có bảy người hỏi về vé thứ Sáu. Đã soạn câu trả lời; có thể đưa vào mẫu trả lời sẵn không?', { id: 'tick' }],
  ['desk', 'rosa', 0, 9, 48, 'Yes. Say the time of day too, half of them ask that next.', 'Được. Ghi luôn cả giờ, một nửa sẽ hỏi tiếp câu đó.', { under: 'tick', marks: { done: ['echo'] } }],
  ['content', 'clara', -1, 15, 12, 'The Friday clip is cut. Leila has it for the calendar.', 'Clip thứ Sáu đã dựng xong. Leila đưa vào lịch.', { marks: { yes: ['leila'] } }],
  ['content', 'reel', 0, 10, 10, 'Three short clips are cut from last night. The second one starts with the laugh.', 'Đã cắt ba clip ngắn từ tối qua. Clip thứ hai mở đầu bằng tiếng cười.', { marks: { love: ['hugo', 'clara'] } }],
  ['care', 'oscar', -1, 11, 12, 'Two talks this week about tired voices. Let us keep Monday free of late shows.', 'Tuần này có hai người nói giọng mệt. Mình để thứ Hai không có buổi diễn muộn.', { marks: { yes: ['grace', 'mateo'] } }],
  ['care', 'grace', 0, 9, 40, 'Monday is free now. Mateo moved the late show to Tuesday.', 'Thứ Hai trống rồi. Mateo đã dời buổi muộn sang thứ Ba.', { marks: { hooray: ['oscar'] } }],
  ['with-june', 'june', 0, 8, 40, 'Can I have Studio 2 from five? I want to try the light before the show.', 'Từ năm giờ cho tôi phòng quay 2 được không? Tôi muốn thử ánh sáng trước buổi diễn.'],
  ['with-june', 'iris', 0, 8, 44, 'It is yours. Show me a picture when it stands.', 'Phòng của bạn đấy. Xong thì cho tôi xem một tấm hình.', { marks: { love: ['june'] } }],
  ['with-bruno', 'bruno', -1, 18, 5, 'The new mark-up of the show fee needs your yes before Friday.', 'Mức phí buổi diễn mới cần bạn đồng ý trước thứ Sáu.'],
  ['with-penny', 'penny', 0, 7, 30, 'I went through 42 payouts. 41 agree with the bank. One is £18.00 short: the fee of the transfer was taken twice.', 'Tôi đã xem 42 khoản chi trả. 41 khoản khớp ngân hàng. Một khoản thiếu £18.00: phí chuyển tiền bị trừ hai lần.'],
  ['with-penny', 'iris', 0, 8, 20, 'Put it right on the next one, and tell Bruno.', 'Bù vào lần chi trả sau, và báo cho Bruno.', { marks: { done: ['penny'] } }],
]
const OPTIONS_VI = ['Quán mì góc đường', 'Bàn dài ở phòng quay 1', 'Pizza sau buổi diễn cuối']

export function saidOf({ at, t, now }: Agency): Held {
  const id = (name: string) => `ag-said-${name}`
  const message = SAID.map(([room, by, days, hour, minute, en, vi, { id: own, under, vote, ...part } = {}], n): Message => ({
    id: id(own ?? String(n + 1)), room, by, at: at(days, hour, minute), words: t(en, vi), marks: {}, ...(under ? { under: id(under) } : {}), ...(vote ? { vote: { ...vote, options: vote.options.map((one, k) => t(one, OPTIONS_VI[k]!)) } } : {}), ...part,
  })).filter((one) => one.at <= now)
  const direct = ['june', 'bruno', 'penny'].map((who, n): Room => ({ id: `with-${who}`, name: '', kind: 'direct', people: ['iris', who], order: 20 + n, read: { iris: at(-1, 23) } }))
  return { message, room: direct }
}
