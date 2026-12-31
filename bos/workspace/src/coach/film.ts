// origin: siso build. Filming oneself: what is asked on the screen, one after the other, and the marks that are pressed while it runs. Pure.
import type { Lang, PracticeMark, Rubric, RubricFor } from '../base/model.ts'

type Two = [en: string, vi: string]
const ASKS: Record<RubricFor, Two[]> = {
  show: [['Begin in the middle of something. Then say hello.', 'Bắt đầu khi đang làm một việc. Rồi hãy chào.'], ['Lena and Omar just came in. Greet them.', 'Lena và Omar vừa vào. Hãy chào họ.'], ['Somebody writes: “Is this live?” Answer.', 'Có người viết: “Đang trực tiếp à?” Hãy trả lời.'], ['Say what comes in five minutes.', 'Nói năm phút nữa có gì.'], ['Say goodbye, and when you are back.', 'Chào tạm biệt và nói khi nào trở lại.']],
  guest: [['The door opens. Look up.', 'Cửa mở. Hãy nhìn lên.'], ['They look lost. Ask one question.', 'Khách đang bối rối. Hỏi một câu.'], ['Tell them how long it takes.', 'Nói khách phải chờ bao lâu.'], ['Walk them to the room.', 'Đưa khách đến phòng.']],
  sale: [['Somebody comes in. Say hello.', 'Có khách vào. Hãy chào.'], ['They need a present. Ask whom it is for.', 'Khách tìm quà. Hỏi mua cho ai.'], ['Show two things, and say which one.', 'Đưa hai món và nói nên chọn món nào.'], ['Say the price. Then stop.', 'Nói giá. Rồi dừng.'], ['Say goodbye like a friend.', 'Tạm biệt như bạn bè.']],
  call: [['Say who you are and why you ring.', 'Nói bạn là ai và gọi vì việc gì.'], ['Ask if they have two minutes.', 'Hỏi khách có hai phút không.'], ['They say it is too dear. Answer.', 'Khách nói đắt quá. Hãy trả lời.'], ['Agree on a day.', 'Hẹn một ngày.']],
  talk: [['Read their question aloud.', 'Đọc to câu hỏi của khách.'], ['Answer it in two sentences.', 'Trả lời trong hai câu.'], ['Ask one question back.', 'Hỏi lại một câu.'], ['Say what happens next.', 'Nói bước tiếp theo.']],
}
export const asksFor = (rubric: Pick<Rubric, 'fit'>, lang: Lang): string[] => ASKS[rubric.fit].map((one) => one[lang === 'vi' ? 1 : 0])
/** So long a film may be: longer than this nobody watches, and it has to go over the phone's line. */
export const MOST = 3 * 60_000
/** What the browser can write, the best first. Safari knows only the last. */
export const WRITES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
export const kindFor = (can: (type: string) => boolean): string | undefined => WRITES.find(can)
export const clockOf = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`
/** Two presses in the same half second are one. In order, inside the film. */
export function marked(marks: PracticeMark[], one: PracticeMark): PracticeMark[] { return one.at < 0 || marks.some((each) => Math.abs(each.at - one.at) < 500) ? marks : [...marks, one].sort((a, z) => a.at - z.at) }
/** The mark the film has just passed. */
export const markAt = (marks: PracticeMark[], ms: number) => marks.findLast((one) => one.at <= ms + 50)
/** The nearest mark before or after this moment, for whoever jumps from one to the next. */
export const jump = (marks: PracticeMark[], ms: number, way: 1 | -1) => (way > 0 ? marks.find((one) => one.at > ms + 250) : marks.findLast((one) => one.at < ms - 1200))
