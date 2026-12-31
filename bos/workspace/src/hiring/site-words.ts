// origin: siso build. What the jobs page on the web says, in the language it is read in.
import type { Lang } from '../base/model.ts'

const EN = {
  jobs: 'Jobs', ask: 'Work with us', line: 'Pick a job, write us a few lines, and a person answers.', none: 'We are not looking for anybody right now', noneLine: 'Look in again soon.', to: 'To the shop',
  gone: 'This job is taken', goneLine: 'We found somebody, or stopped looking.', others: 'What is open', far: 'From anywhere', until: 'Apply by {day}', apply: 'Apply', also: 'Also open',
  writeLine: 'A few lines are enough. A person reads them, no computer judges you.', name: 'Your name', mail: 'Your mail', phone: 'Your number', words: 'Why this job?', files: 'Your papers', filesLine: 'A CV if you have one. PDF, picture or office file, {n} at most, {mb} MB each.', yes: 'Yes', no: 'No',
  keep: 'Keep what I send for another job', keeps: 'Only those who choose with us read it. We delete it {n} month after our answer.|Only those who choose with us read it. We delete it {n} months after our answer.', send: 'Send', sent: 'We have it, thank you', sentLine: 'A person reads it, and you hear from us at {reach}.',
  needName: 'Tell us your name, please.', needMail: 'We need a mail address that works, to answer you.', needAnswer: 'Please answer this: {ask}', slow: 'That was a lot at once. Try again in an hour.', failed: 'That did not work. Please send it again.', big: 'That is too big. Send smaller files, please.', again: 'Please choose your files again.',
}
const VI: typeof EN = {
  jobs: 'Tuyển dụng', ask: 'Làm việc cùng chúng tôi', line: 'Chọn một vị trí, viết vài dòng, sẽ có người trả lời bạn.', none: 'Hiện chúng tôi chưa tuyển ai', noneLine: 'Mời bạn quay lại sau.', to: 'Đến cửa hàng',
  gone: 'Vị trí này đã có người', goneLine: 'Chúng tôi đã tìm được người, hoặc đã ngừng tuyển.', others: 'Đang tuyển', far: 'Làm từ xa', until: 'Nhận hồ sơ đến {day}', apply: 'Ứng tuyển', also: 'Cũng đang tuyển',
  writeLine: 'Chỉ cần vài dòng. Có người đọc hồ sơ của bạn, không để máy chấm điểm.', name: 'Tên của bạn', mail: 'Email của bạn', phone: 'Số điện thoại', words: 'Vì sao bạn chọn việc này?', files: 'Giấy tờ của bạn', filesLine: 'CV nếu có. PDF, ảnh hoặc tệp văn phòng, tối đa {n} tệp, mỗi tệp {mb} MB.', yes: 'Có', no: 'Không',
  keep: 'Giữ hồ sơ của tôi cho vị trí khác', keeps: 'Chỉ những người cùng chọn đọc hồ sơ. Chúng tôi xoá hồ sơ {n} tháng sau khi trả lời.', send: 'Gửi', sent: 'Chúng tôi đã nhận, cảm ơn bạn', sentLine: 'Sẽ có người đọc và trả lời bạn qua {reach}.',
  needName: 'Xin cho biết tên của bạn.', needMail: 'Chúng tôi cần một địa chỉ email đúng để trả lời bạn.', needAnswer: 'Xin trả lời câu này: {ask}', slow: 'Bạn gửi hơi nhiều. Hãy thử lại sau một giờ.', failed: 'Chưa gửi được. Xin gửi lại.', big: 'Tệp quá lớn. Xin gửi tệp nhỏ hơn.', again: 'Xin chọn lại tệp của bạn.',
}
export const JOB_SAYS: Record<Lang, typeof EN> = { en: EN, vi: VI }
