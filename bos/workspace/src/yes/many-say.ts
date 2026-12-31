// origin: siso build. The words of several answers in one go.
import { words } from '../base/words.ts'

export const useMany = words(
  { title: 'Answer {n}', yes: 'Yes', no: 'No', why: 'Why not?', word: 'A word with it, if you like', same: 'The same reason for all', send: 'Send {n} answers', send1: 'Send the answer', close: 'Close', done: 'Done', gone: 'What it was about is gone.', goneLine: 'What it was about is gone, so there is nothing to say yes or no to. It is only closed.', shut: 'Close it',
    f_went: 'Answered', f_closed: 'Closed: what it was about is gone', f_moved: 'It was changed since it was asked. Look at it by itself.', f_stuck: 'It did not get through. Look at it by itself.', beforeYes: '{who} said yes first', beforeNo: '{who} said no first', before: 'It was answered already', all: '{n} answered', first: '{n} answered before you' },
  { title: 'Trả lời {n} việc', yes: 'Duyệt', no: 'Từ chối', why: 'Vì sao không?', word: 'Lời nhắn kèm theo, nếu muốn', same: 'Dùng một lý do cho tất cả', send: 'Gửi {n} câu trả lời', send1: 'Gửi câu trả lời', close: 'Đóng', done: 'Xong', gone: 'Mục được hỏi không còn nữa.', goneLine: 'Mục được hỏi không còn nữa nên không có gì để duyệt hay từ chối. Chỉ có thể đóng lại.', shut: 'Đóng câu hỏi',
    f_went: 'Đã trả lời', f_closed: 'Đã đóng: mục được hỏi không còn nữa', f_moved: 'Đã bị sửa từ lúc hỏi. Hãy xem riêng việc này.', f_stuck: 'Chưa gửi được. Hãy xem riêng việc này.', beforeYes: '{who} đã duyệt trước', beforeNo: '{who} đã từ chối trước', before: 'Việc này đã được trả lời', all: 'Đã trả lời {n}', first: '{n} việc đã có người trả lời trước' },
)
