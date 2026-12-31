// origin: siso build. What the help centre on the web says around the answers, in the language it is read in.
import type { Lang } from '../base/model.ts'

const EN = {
  ask: 'How can we help?', line: 'Look it up here, or write to us and a person answers.', find: 'What do you want to know?', go: 'Search', often: 'Asked most', all: 'All answers', more: 'All {n} answers', other: 'Other questions', home: 'Help', to: 'To the shop',
  found: '{n} answer to “{q}”|{n} answers to “{q}”', none: 'Nothing is written about “{q}” yet', noneLine: 'Write to us below and a person answers you. We see what is missing here, too.', changed: 'Changed {day}',
  helped: 'Did this help?', yes: 'Yes', no: 'No', thanks: 'Thank you. Good to know.', sorry: 'Then tell us what is missing, and a person answers you.', also: 'More about this', onPage: 'On this page',
  write: 'Write to us', writeLine: 'Not found it? A person reads this and answers you.', name: 'Your name', reach: 'Your email or phone number', words: 'Your question', send: 'Send', about: 'About: {title}',
  sent: 'We have your message', sentLine: 'A person reads it and answers you at {reach}.', needReach: 'We need an email or a phone number to answer you.', needWords: 'Write your question first.', slow: 'That was a lot at once. Try again in an hour, or ring us.', failed: 'It did not arrive. Please send it again.',
  gone: 'This answer is not here', goneLine: 'It may have moved. Search for it, or write to us.', shut: 'There is no help centre here',
}
const VI: typeof EN = {
  ask: 'Bạn cần giúp gì?', line: 'Tìm câu trả lời ở đây, hoặc nhắn cho chúng tôi để có người trả lời.', find: 'Bạn muốn biết điều gì?', go: 'Tìm', often: 'Hay được hỏi', all: 'Tất cả câu trả lời', more: 'Tất cả {n} câu trả lời', other: 'Câu hỏi khác', home: 'Trợ giúp', to: 'Đến cửa hàng',
  found: '{n} câu trả lời cho “{q}”', none: 'Chưa có bài nào về “{q}”', noneLine: 'Hãy nhắn cho chúng tôi bên dưới, sẽ có người trả lời bạn. Chúng tôi cũng thấy được ở đây còn thiếu gì.', changed: 'Cập nhật {day}',
  helped: 'Bài này có giúp được bạn không?', yes: 'Có', no: 'Không', thanks: 'Cảm ơn bạn đã cho biết.', sorry: 'Hãy cho chúng tôi biết còn thiếu gì, sẽ có người trả lời bạn.', also: 'Cùng chủ đề', onPage: 'Trong bài này',
  write: 'Nhắn cho chúng tôi', writeLine: 'Chưa tìm thấy? Sẽ có người đọc và trả lời bạn.', name: 'Tên bạn', reach: 'Email hoặc số điện thoại', words: 'Câu hỏi của bạn', send: 'Gửi', about: 'Về bài: {title}',
  sent: 'Chúng tôi đã nhận được tin của bạn', sentLine: 'Sẽ có người đọc và trả lời bạn qua {reach}.', needReach: 'Chúng tôi cần email hoặc số điện thoại để trả lời bạn.', needWords: 'Hãy viết câu hỏi trước.', slow: 'Bạn gửi hơi nhiều một lúc. Hãy thử lại sau một giờ, hoặc gọi cho chúng tôi.', failed: 'Tin chưa đến nơi. Vui lòng gửi lại.',
  gone: 'Không có bài này', goneLine: 'Có thể bài đã đổi chỗ. Hãy tìm lại, hoặc nhắn cho chúng tôi.', shut: 'Ở đây không có trung tâm trợ giúp',
}
export const SAYS: Record<Lang, typeof EN> = { en: EN, vi: VI }
