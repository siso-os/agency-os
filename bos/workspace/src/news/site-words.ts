// origin: siso build. What our letters say around themselves, and the pages where somebody signs up, reads an old one and leaves, in the language they are read in.
import type { Lang } from '../base/model.ts'

const EN = {
  why: 'You get this because you asked for our letters.', onWeb: 'Read it on the web', outWords: 'No more letters',
  ask: 'Letters from {house}', line: 'What is new and what is good, now and then.', oneOut: 'You leave with one press.', mail: 'Your mail', name: 'Your name', nameMaybe: 'if you like', go: 'Send me the letters', olds: 'What we wrote lately', to: 'To the shop',
  noMail: 'That is not a mail address.', slow: 'That was a lot of tries. Come back in an hour.', failed: 'That did not go through. Try once more.',
  look: 'Now look in your mail', lookLine: 'We wrote to {mail}. Press the button in that mail and you are in. If you read us already, there is nothing to do.',
  yesHead: 'Shall we send you our letters?', yesWords: 'You left this address at {house}. Press here if that was you, and our letters come to it:', yesNot: 'If it was not you, do nothing. No letter comes.',
  yes: 'Yes, send them', yesLine: 'One press and our letters come to {mail}.', isIn: 'You are in', isInLine: 'The next letter comes to {mail}.',
  out: 'No more letters?', outLine: 'Our letters come to {mail}. What you order and book is still answered.', outGo: 'No more letters', isOut: 'You get no more letters', isOutLine: 'Nothing goes to {mail} any more, except what you order or ask us.', again: 'Send them after all',
  old: 'This link does not work any more', oldLine: 'It was cut off on the way, or it is too old.', gone: 'There is no letter here', goneLine: 'It was taken away, or its address was typed wrongly.', next: 'Get the next one by mail',
}
const VI: typeof EN = {
  why: 'Bạn nhận thư này vì đã đăng ký nhận thư của chúng tôi.', onWeb: 'Đọc trên web', outWords: 'Không nhận thư nữa',
  ask: 'Thư từ {house}', line: 'Có gì mới, có gì hay, thỉnh thoảng một lá.', oneOut: 'Bấm một lần là ngừng nhận.', mail: 'Email của bạn', name: 'Tên của bạn', nameMaybe: 'nếu muốn', go: 'Gửi thư cho tôi', olds: 'Những thư gần đây', to: 'Đến cửa hàng',
  noMail: 'Đây chưa phải địa chỉ email.', slow: 'Bạn đã thử nhiều lần. Hãy quay lại sau một giờ.', failed: 'Chưa gửi được. Hãy thử lại.',
  look: 'Mời bạn mở hộp thư', lookLine: 'Chúng tôi vừa viết cho {mail}. Bấm nút trong thư đó là xong. Nếu bạn đã nhận thư từ trước thì không cần làm gì.',
  yesHead: 'Chúng tôi gửi thư cho bạn nhé?', yesWords: 'Địa chỉ này vừa được để lại ở {house}. Nếu là bạn, hãy bấm vào đây để nhận thư:', yesNot: 'Nếu không phải bạn, không cần làm gì. Sẽ không có thư nào đến.',
  yes: 'Vâng, gửi cho tôi', yesLine: 'Bấm một lần là thư sẽ đến {mail}.', isIn: 'Đã đăng ký xong', isInLine: 'Lá thư tới sẽ đến {mail}.',
  out: 'Không nhận thư nữa?', outLine: 'Thư của chúng tôi đang gửi đến {mail}. Đơn hàng và lịch hẹn của bạn vẫn được trả lời.', outGo: 'Không nhận thư nữa', isOut: 'Bạn sẽ không nhận thư nữa', isOutLine: 'Không còn thư nào gửi đến {mail}, trừ khi bạn đặt hàng hoặc hỏi chúng tôi.', again: 'Gửi lại cho tôi',
  old: 'Đường dẫn này không còn dùng được', oldLine: 'Có thể nó bị cắt mất một đoạn, hoặc đã quá cũ.', gone: 'Không có thư nào ở đây', goneLine: 'Thư đã được gỡ, hoặc địa chỉ gõ nhầm.', next: 'Nhận lá thư tới qua email',
}
export const NEWS_SAYS: Record<Lang, typeof EN> = { en: EN, vi: VI }
