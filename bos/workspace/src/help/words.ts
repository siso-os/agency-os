// origin: siso build. What the help centre says inside the app.
import { words } from '../base/words.ts'

export const useHelpT = words(
  {
    title: 'Help centre', add: 'New answer', see: 'See it', answers: 'Answers', missing: 'Looked for in vain', set: 'Settings',
    helped: 'of those who said so found their answer', reads: 'reads in the last 30 days', openN: '{n} answer is open|{n} answers are open', yes: '{n} time it helped|{n} times it helped', no: '{n} time it did not|{n} times it did not', nobody: 'Nobody has said yet whether it helped.', noneOpen: 'Nothing is open yet. Customers see the help centre as soon as one answer is.',
    empty: 'Let customers find the answer themselves', emptyLine: 'Begin with the ones every business is asked. What we know of yours stands in them already. They stay shut until you open them.', begin: 'Begin with the usual questions', begun: '{n} answers are ready to be looked at',
    shelf: 'Shelf', addShelf: 'New shelf', shelfName: 'Name of the shelf', up: 'Move up', down: 'Move down', drop: 'Take the shelf away', dropLine: 'Its answers stay, without a shelf.', icon: 'Its mark', noShelf: 'Without a shelf', noneHere: 'Nothing hangs here yet', find: 'Find an answer',
    open: 'Open', shut: 'Not open', gaps: '{n} gap to fill|{n} gaps to fill', readN: '{n} read|{n} reads', helpedN: 'helped {n}%',
    vain: 'Nobody has looked in vain', vainLine: 'What customers search for and do not find stands here, in their words.', times: 'once, {day}|{n} times, last {day}', write: 'Write the answer', aside: 'No need',
    hangs: 'It hangs on', pickShelf: 'Which shelf?', at: 'and stands at', slug: 'Its address', toAll: 'Open to everybody', shutIt: 'Shut it', opened: 'Everybody can read it now', closed: 'It is shut', text: 'What it says', inDocs: 'Write in it', writeIn: 'Write it in {lang}', en: 'English', vi: 'Vietnamese', notIn: 'Not written in {lang}. Whoever reads {lang} sees the other one.',
    lacks: 'Fill this in first', dropIt: 'Take it out', dropped: 'It is out of the help centre. The page stays in Docs.', back: 'Undo', said: 'What readers said', saidNone: 'Nobody has said yet.', gone: 'This answer is not here', goneLine: 'Somebody took it out of the help centre.',
    whySlug: 'An address has only small letters, figures and dashes.', whyTaken: 'Another answer has this address.', whyNone: 'It has no page to read yet.', whyOnly: 'Its page is private. Share it with everybody in Docs first.', whyEmpty: 'It has no words yet.', whyGap: 'There are still gaps in brackets.',
    fits: 'From the help centre:', newOne: 'New answer', question: 'What do they ask?', questionHint: 'How do I send something back?', make: 'Write it', line: 'The line under “How can we help?”', lineHint: 'Look it up here, or write to us and a person answers.', form: 'Customers can write to you from there', formLine: 'It lands in the inbox like any other talk.', address: 'Its address', copy: 'Copy', copied: 'Copied', needs: 'It is on the web once this runs on a server.',
  },
  {
    title: 'Trung tâm trợ giúp', add: 'Câu trả lời mới', see: 'Xem thử', answers: 'Câu trả lời', missing: 'Tìm mà không có', set: 'Cài đặt',
    helped: 'số người cho biết đã tìm được câu trả lời', reads: 'lượt đọc trong 30 ngày qua', openN: '{n} câu trả lời đang mở', yes: '{n} lần giúp được', no: '{n} lần không giúp được', nobody: 'Chưa ai cho biết có giúp được không.', noneOpen: 'Chưa mở câu nào. Khách thấy trung tâm trợ giúp khi có ít nhất một câu mở.',
    empty: 'Để khách tự tìm câu trả lời', emptyLine: 'Bắt đầu với những câu nơi nào cũng được hỏi. Những gì đã biết về bạn có sẵn trong đó. Khách chỉ thấy khi bạn mở.', begin: 'Bắt đầu với các câu thường gặp', begun: '{n} câu trả lời đã sẵn sàng để xem lại',
    shelf: 'Nhóm', addShelf: 'Nhóm mới', shelfName: 'Tên nhóm', up: 'Lên trên', down: 'Xuống dưới', drop: 'Bỏ nhóm này', dropLine: 'Các câu trả lời vẫn còn, không thuộc nhóm nào.', icon: 'Biểu tượng', noShelf: 'Chưa có nhóm', noneHere: 'Chưa có gì ở đây', find: 'Tìm câu trả lời',
    open: 'Đang mở', shut: 'Chưa mở', gaps: '{n} chỗ cần điền', readN: '{n} lượt đọc', helpedN: 'giúp được {n}%',
    vain: 'Chưa ai tìm mà không thấy', vainLine: 'Những gì khách tìm mà chưa có sẽ hiện ở đây, đúng lời của họ.', times: '{n} lần, gần nhất {day}', write: 'Viết câu trả lời', aside: 'Không cần',
    hangs: 'Nằm trong nhóm', pickShelf: 'Nhóm nào?', at: 'và có địa chỉ', slug: 'Địa chỉ', toAll: 'Mở cho mọi người', shutIt: 'Đóng lại', opened: 'Mọi người đã đọc được', closed: 'Đã đóng', text: 'Nội dung', inDocs: 'Viết tiếp', writeIn: 'Viết bằng {lang}', en: 'tiếng Anh', vi: 'tiếng Việt', notIn: 'Chưa có bản {lang}. Người đọc {lang} sẽ thấy bản còn lại.',
    lacks: 'Hãy điền các chỗ này trước', dropIt: 'Bỏ ra', dropped: 'Đã bỏ khỏi trung tâm trợ giúp. Trang vẫn còn trong Tài liệu.', back: 'Hoàn tác', said: 'Người đọc nói gì', saidNone: 'Chưa ai cho biết.', gone: 'Không có câu trả lời này', goneLine: 'Có người đã bỏ nó khỏi trung tâm trợ giúp.',
    whySlug: 'Địa chỉ chỉ gồm chữ thường không dấu, số và gạch ngang.', whyTaken: 'Câu trả lời khác đã dùng địa chỉ này.', whyNone: 'Chưa có trang nào để đọc.', whyOnly: 'Trang này đang riêng tư. Hãy chia sẻ với mọi người trong Tài liệu trước.', whyEmpty: 'Chưa có chữ nào.', whyGap: 'Vẫn còn chỗ trống trong ngoặc.',
    fits: 'Từ trung tâm trợ giúp:', newOne: 'Câu trả lời mới', question: 'Khách hỏi gì?', questionHint: 'Tôi muốn trả hàng thì làm thế nào?', make: 'Viết', line: 'Dòng dưới “Bạn cần giúp gì?”', lineHint: 'Tìm câu trả lời ở đây, hoặc nhắn cho chúng tôi để có người trả lời.', form: 'Khách có thể nhắn cho bạn từ đó', formLine: 'Tin nhắn vào hộp thư như mọi cuộc trò chuyện khác.', address: 'Địa chỉ', copy: 'Chép', copied: 'Đã chép', needs: 'Sẽ có trên web khi ứng dụng chạy trên máy chủ.',
  },
)
export type HelpT = ReturnType<typeof useHelpT>
