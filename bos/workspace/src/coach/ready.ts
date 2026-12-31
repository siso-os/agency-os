// origin: siso build. Five lists of what good looks like, ready to be used and changed: answering, calling, selling at the counter, hosting a show, greeting a guest.
// Each line says one thing somebody can see or hear, and what is said, kindly, to whoever missed it.
import { newId, type Lang, type Rubric, type RubricFor, type RubricLine } from '../base/model.ts'

type Line = [worth: number, en: string, vi: string, enMiss: string, viMiss: string, fails?: true]
const READY: Record<RubricFor, { name: [string, string]; lines: Line[] }> = {
  talk: { name: ['Answering a message', 'Trả lời tin nhắn'], lines: [
    [1, 'Says hello, with their name', 'Chào khách bằng tên', 'Begin with their name. It takes a second, and they feel seen.', 'Hãy bắt đầu bằng tên khách. Chỉ một giây mà khách thấy mình được nhớ.'],
    [3, 'Answers what they asked', 'Trả lời đúng điều khách hỏi', 'Read the question once more before you send. The answer to it comes first.', 'Đọc lại câu hỏi trước khi gửi. Trả lời đúng câu đó trước đã.'],
    [2, 'Asks one question back', 'Hỏi lại một câu', 'One small question keeps the talk alive. Ask what it is for.', 'Một câu hỏi nhỏ giữ cuộc trò chuyện tiếp tục. Hãy hỏi khách cần để làm gì.'],
    [2, 'Says when it will happen', 'Nói rõ khi nào xong', 'A day or an hour calms people. “Soon” does not.', 'Một ngày hay một giờ cụ thể làm khách yên tâm. “Sớm thôi” thì không.'],
    [1, 'Ends with the next step', 'Kết bằng bước tiếp theo', 'Say what happens next, and who does it.', 'Hãy nói tiếp theo là gì và ai làm.'],
    [3, 'Promises nothing we cannot keep', 'Không hứa điều mình không làm được', 'Say “I will find out” when you are not sure. We always keep that one.', 'Chưa chắc thì nói “để mình hỏi lại”. Lời hứa đó mình luôn giữ được.', true],
  ] },
  call: { name: ['A call', 'Gọi điện'], lines: [
    [1, 'Says who is calling and why', 'Nói mình là ai, gọi vì việc gì', 'Your name, ours, and the reason, in one breath. Then they can relax.', 'Tên bạn, tên công ty, lý do gọi, trong một câu. Khách sẽ yên tâm.'],
    [2, 'Asks if this is a good moment', 'Hỏi khách có tiện nghe không', 'Ask if they have two minutes. A no now is a yes later.', 'Hỏi khách có hai phút không. Bây giờ chưa tiện thì lát nữa sẽ tiện.'],
    [3, 'Listens longer than they talk', 'Nghe nhiều hơn nói', 'Ask, and then count to three. The best part comes in the quiet.', 'Hỏi xong hãy đếm đến ba. Điều hay nhất đến lúc im lặng.'],
    [2, 'Says back what they heard', 'Nhắc lại điều vừa nghe', 'Repeat it in your own words. It shows you were there.', 'Nhắc lại bằng lời của mình. Khách biết bạn thật sự lắng nghe.'],
    [2, 'Agrees on a day', 'Chốt một ngày', 'Before you hang up, name a day. Any day.', 'Trước khi cúp máy, hãy hẹn một ngày. Ngày nào cũng được.'],
    [3, 'Stops when they say no', 'Dừng khi khách từ chối', 'A no is a no. Thank them, and they may come back.', 'Khách nói không là không. Hãy cảm ơn, có thể họ sẽ quay lại.', true],
  ] },
  sale: { name: ['Selling at the counter', 'Bán hàng tại quầy'], lines: [
    [1, 'Looks up and says hello', 'Ngẩng lên và chào', 'Look up first, then speak. The rest can wait.', 'Ngẩng lên trước, rồi hãy nói. Việc khác để sau.'],
    [3, 'Asks before showing anything', 'Hỏi trước khi đưa hàng', 'Ask whom it is for. Then you show one thing instead of ten.', 'Hỏi mua cho ai. Rồi bạn chỉ cần đưa một món thay vì mười.'],
    [2, 'Shows two, and says which', 'Đưa hai món và nói nên chọn món nào', 'Two are easy to choose from. Say which one you would take.', 'Hai món thì dễ chọn. Hãy nói bạn sẽ lấy món nào.'],
    [2, 'Says the price without a sorry', 'Nói giá thoải mái', 'Say the price and stop. It is worth it.', 'Nói giá rồi dừng. Món đó đáng giá mà.'],
    [2, 'Offers what goes with it', 'Gợi ý món đi kèm', 'One thing that goes with it, once. They thank you at home.', 'Gợi ý một món đi kèm, một lần thôi. Về nhà khách sẽ cảm ơn bạn.'],
    [1, 'Says goodbye like a friend', 'Tạm biệt như bạn bè', 'The last word is the one they take home.', 'Câu cuối là câu khách mang về nhà.'],
  ] },
  show: { name: ['Hosting a show', 'Dẫn chương trình'], lines: [
    [2, 'Something happens in the first ten seconds', 'Mười giây đầu có chuyện để xem', 'Begin in the middle of doing something. Hello can come after.', 'Bắt đầu khi đang làm một việc gì đó. Chào sau cũng được.'],
    [2, 'Greets people by name', 'Chào mọi người bằng tên', 'Read the names as they come in. Everybody waits for theirs.', 'Đọc tên người vừa vào. Ai cũng chờ nghe tên mình.'],
    [3, 'Answers what is written', 'Trả lời bình luận', 'Look at the words every minute. The show is in there.', 'Mỗi phút hãy nhìn bình luận. Chương trình nằm ở đó.'],
    [2, 'Says what comes next', 'Nói sắp có gì', 'Tell them what comes in five minutes. Then they stay.', 'Nói năm phút nữa có gì. Họ sẽ ở lại.'],
    [2, 'No long quiet', 'Không im lặng lâu', 'When you do something with your hands, say what it is.', 'Khi tay đang làm việc, hãy nói mình đang làm gì.'],
    [1, 'Ends with when they are back', 'Kết bằng ngày trở lại', 'Say the day and the hour of the next one, twice.', 'Nói ngày giờ của buổi sau, hai lần.'],
    [3, 'Keeps to our rules on air', 'Giữ đúng quy định khi lên hình', 'Stop, breathe, change the subject. We help you with the rest.', 'Dừng lại, hít thở, đổi chủ đề. Phần còn lại mọi người sẽ giúp.', true],
  ] },
  guest: { name: ['Greeting a guest', 'Đón khách'], lines: [
    [2, 'Looks up within three seconds', 'Nhìn lên trong ba giây', 'Even with a phone at your ear: look up and smile.', 'Dù đang nghe điện thoại, hãy nhìn lên và cười.'],
    [2, 'Says hello first', 'Chào trước', 'Say it before they do. The door is ours.', 'Hãy chào trước khách. Cửa này là của mình.'],
    [3, 'Asks what brings them', 'Hỏi khách cần gì', 'One open question, and then listen.', 'Một câu hỏi mở, rồi lắng nghe.'],
    [2, 'Walks with them', 'Đi cùng khách', 'Walk the first steps with them instead of pointing.', 'Đi cùng khách vài bước thay vì chỉ tay.'],
    [1, 'Says how long it takes', 'Nói phải chờ bao lâu', 'Tell them how long. Waiting is easy when one knows.', 'Nói khách phải chờ bao lâu. Biết trước thì chờ rất dễ.'],
  ] },
}
export const FITS_ALL = Object.keys(READY) as RubricFor[]
export const readyName = (fit: RubricFor, lang: Lang) => READY[fit].name[lang === 'vi' ? 1 : 0]
/** One of them as a rubric of ours. `id` keeps the lines of a made-up workspace the same each time. */
export function readyOne(fit: RubricFor, lang: Lang, by: string, at: number, id = newId()): Rubric {
  const n = lang === 'vi' ? 1 : 0
  return { id, name: READY[fit].name[n], fit, version: 1, by, at, lines: READY[fit].lines.map(([worth, en, vi, miss, viMiss, fails], i): RubricLine => ({ id: `${fit}${i + 1}`, words: n ? vi : en, worth, miss: n ? viMiss : miss, ...(fails ? { fails } : {}) })) }
}
