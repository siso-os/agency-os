// origin: siso build. What the shop says when somebody asks it something. Every answer is made of the shop's own facts; only these few words are ours.
import type { Lang } from '../../base/model.ts'
import type { Topic } from './read.ts'

const en = {
  title: 'Ask us', line: 'You get what is written in this shop, straight away. What is not written here goes to a person.', field: 'Your question', go: 'Ask',
  hello: 'Hello! What can I find for you?', helloOne: 'What do you want to know about it?', found: 'Here is what we have', foundOne: 'Here it is', all: 'See all {n}', closed: '{day}: closed', open: '{day}: {hours}', everyDay: 'Every day', roomed: 'See them together in the room', again: 'Ask something else', close: 'Close', whole: 'About the whole shop instead', link: 'Ask a question', linkOne: 'Ask about this', you: 'You asked',
  which: 'Which one do you mean?', says: 'On its page it says', reads: 'Read about it', none: 'We do not know that from here.', part: 'What we have not written down: {what}.', send: 'Leave it with a person here. They read it and answer you.', other: 'Not what you wanted to know? Ask a person.',
  name: 'Your name', reach: 'Phone or email', give: 'Send it to a person', sent: 'Thank you. A person here reads it and answers you.', wrong: 'Write a phone number or an email address, so that we can answer.', now: 'Or talk to us now', try: 'People often ask',
  arrives: 'there {days}', left: '{n} left', costs: '{name}: {cost}', was: 'before {cost}',
  tries: { bring: 'How much is delivery?', back: 'Can I send it back?', open: 'When are you open?', where: 'Where are you?', pay: 'How can I pay?', goes: 'What goes with it?', stock: 'Is it in stock?' } as Partial<Record<Topic, string>>,
  topic: { bring: 'Delivery', back: 'Sending it back', open: 'Opening hours', where: 'Where we are', pay: 'Paying', stock: 'In stock', price: 'Price', goes: 'Goes with it', promise: 'Guarantee', size: 'Size', made: 'Made of', care: 'Care', weight: 'Weight', person: 'A person' } as Record<Topic, string>,
}
const vi: typeof en = {
  title: 'Hỏi cửa hàng', line: 'Bạn nhận ngay những gì cửa hàng đã ghi. Điều gì chưa ghi thì sẽ có người trả lời.', field: 'Câu hỏi của bạn', go: 'Hỏi',
  hello: 'Xin chào! Bạn đang tìm gì?', helloOne: 'Bạn muốn biết gì về món này?', found: 'Cửa hàng có những món này', foundOne: 'Món này đây', all: 'Xem cả {n} món', closed: '{day}: nghỉ', open: '{day}: {hours}', everyDay: 'Mỗi ngày', roomed: 'Xem chúng trong cùng một phòng', again: 'Hỏi câu khác', close: 'Đóng', whole: 'Hỏi chung về cửa hàng', link: 'Đặt câu hỏi', linkOne: 'Hỏi về món này', you: 'Bạn hỏi',
  which: 'Bạn hỏi món nào?', says: 'Trang của món này ghi', reads: 'Đọc thêm', none: 'Ở đây chưa có câu trả lời.', part: 'Điều chúng tôi chưa ghi: {what}.', send: 'Hãy gửi cho nhân viên. Họ sẽ đọc và trả lời bạn.', other: 'Chưa đúng điều bạn cần? Hãy hỏi nhân viên.',
  name: 'Tên của bạn', reach: 'Điện thoại hoặc email', give: 'Gửi cho nhân viên', sent: 'Cảm ơn bạn. Nhân viên sẽ đọc và trả lời bạn.', wrong: 'Hãy ghi số điện thoại hoặc email để chúng tôi trả lời.', now: 'Hoặc nói chuyện ngay', try: 'Khách hay hỏi',
  arrives: 'tới {days}', left: 'còn {n}', costs: '{name}: {cost}', was: 'trước đây {cost}',
  tries: { bring: 'Phí giao hàng bao nhiêu?', back: 'Tôi trả hàng được không?', open: 'Mấy giờ mở cửa?', where: 'Cửa hàng ở đâu?', pay: 'Thanh toán thế nào?', goes: 'Món này đi cùng món nào?', stock: 'Món này còn hàng không?' },
  topic: { bring: 'Giao hàng', back: 'Đổi trả', open: 'Giờ mở cửa', where: 'Địa chỉ', pay: 'Thanh toán', stock: 'Còn hàng', price: 'Giá', goes: 'Đi cùng', promise: 'Bảo hành', size: 'Kích thước', made: 'Chất liệu', care: 'Bảo quản', weight: 'Cân nặng', person: 'Nhân viên' },
}
export const ASK: Record<Lang, typeof en> = { en, vi }
export const say = (text: string, given: Record<string, string | number>) => Object.entries(given).reduce((all, [name, value]) => all.replaceAll(`{${name}}`, String(value)), text)
