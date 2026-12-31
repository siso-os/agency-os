// origin: siso build. Short guides to start from, written for any shop or office: what to do, in the order it is done. Take one, make it yours, and put it out.
import type { Lang, Shows } from '../base/model.ts'
import type { Ready } from './ways.ts'

export interface Guide { id: string; icon: string; en: [title: string, text: string]; vi: [title: string, text: string]; /** The page it is about, and what is pressed there, in both languages. */ shows?: Shows; /** How else somebody asks for it. */ asked?: Record<Lang, string[]> }
export const GUIDES: Guide[] = [
  { id: 'open', icon: 'Sun:warn', en: ['Opening up', `1. Be there a quarter of an hour before the door opens.
2. Lights, heating, music. Look around once as a customer would.
3. Count the drawer and write the sum down.
4. Look at what came in overnight: orders, messages, missed calls.
5. Open on the minute.
! warn Key | Somebody else needs the key? Ask first, and write down who has it.`], vi: ['Mở cửa', `1. Có mặt trước giờ mở cửa mười lăm phút.
2. Bật đèn, máy lạnh, nhạc. Nhìn quanh một vòng như khách.
3. Đếm tiền trong ngăn kéo và ghi lại.
4. Xem đêm qua có gì: đơn hàng, tin nhắn, cuộc gọi nhỡ.
5. Mở cửa đúng giờ.
! warn Key | Người khác cần chìa khoá? Hỏi trước và ghi lại ai đang giữ.`] },
  { id: 'close', icon: 'Moon:info', en: ['Closing up', `1. Tell the last customers ten minutes before, kindly.
2. Count the drawer. Write down what is there, not what should be.
3. Put away what is out, and note what has run low.
4. Finish your day report: two lines are enough.
5. Windows, back door, lights, alarm. In that order.
> When the drawer is off, say so the same evening. Nobody is in trouble for saying it.`], vi: ['Đóng cửa', `1. Nhắc nhẹ khách cuối trước mười phút.
2. Đếm ngăn kéo. Ghi số thật, không ghi số đáng ra phải có.
3. Cất hàng đang bày, ghi lại món nào sắp hết.
4. Gửi báo cáo ngày: hai dòng là đủ.
5. Cửa sổ, cửa sau, đèn, báo động. Theo đúng thứ tự.
> Ngăn kéo bị lệch thì báo ngay tối đó. Không ai bị trách vì đã nói ra.`] },
  { id: 'unhappy', icon: 'MessageCircle:crit', en: ['When a customer is unhappy', `1. Listen to the end. Do not explain yet.
2. Say what you understood, in their words.
3. Offer what you may give yourself: a new one, the money back, or a visit.
4. Not sure? Say when they will hear from us, and by whom.
5. Write it on the order, so the next person knows.
> You never have to stay with somebody who shouts. Call a colleague over.`], vi: ['Khi khách không hài lòng', `1. Nghe hết. Khoan giải thích.
2. Nhắc lại điều bạn hiểu, bằng lời của khách.
3. Đưa ra điều bạn được tự quyết: đổi món mới, hoàn tiền, hoặc hẹn đến xem.
4. Chưa chắc? Nói rõ khi nào và ai sẽ trả lời khách.
5. Ghi vào đơn hàng để người sau biết.
> Bạn không phải chịu khi khách quát tháo. Hãy gọi đồng nghiệp đến.`] },
  { id: 'back', icon: 'Box:warn', en: ['Something comes back', `1. Look at it together with the customer.
2. Within thirty days, unused: the money back, the way it was paid.
3. Broken when it arrived: a new one, and no questions.
4. Put it on the returns shelf, never straight back into stock.
5. Book it on the order it was sold on.`], vi: ['Khách trả hàng', `1. Cùng khách xem món hàng.
2. Trong ba mươi ngày, chưa dùng: hoàn tiền theo cách khách đã trả.
3. Hỏng khi nhận: đổi món mới, không hỏi thêm.
4. Để lên kệ hàng trả, không nhập thẳng vào kho.
5. Ghi vào đúng đơn đã bán.`] },
  { id: 'pack', icon: 'Package:action', en: ['Packing a parcel', `1. Read the whole order before you fetch anything.
2. Check each piece in the light: chips, scratches, the right colour.
3. Two fingers of filling on every side. Glass stands, it never lies.
4. Shake the box. Nothing may move.
5. Label on top, flat, not over an edge.`], vi: ['Đóng gói đơn hàng', `1. Đọc hết đơn trước khi đi lấy hàng.
2. Xem từng món dưới ánh sáng: sứt, xước, đúng màu.
3. Chèn dày hai ngón tay ở mọi phía. Thuỷ tinh để đứng, không để nằm.
4. Lắc thử thùng. Không gì được xê dịch.
5. Dán nhãn ở mặt trên, phẳng, không vắt qua cạnh.`] },
  { id: 'answer', icon: 'Mail:ok', en: ['Answering a message', `1. Answer within two hours while we are open, even if it is only to say when.
2. Use their name once. Write as you would speak.
3. One message, one question.
4. Say what happens next and on which day.
5. Close it only when they have what they asked for.`], vi: ['Trả lời tin nhắn', `1. Trong giờ mở cửa, trả lời trong hai tiếng, dù chỉ để hẹn giờ.
2. Gọi tên khách một lần. Viết như đang nói chuyện.
3. Mỗi tin nhắn một câu hỏi.
4. Nói rõ bước tiếp theo và ngày nào.
5. Chỉ đóng khi khách đã có điều họ hỏi.`] },
  { id: 'sick', icon: 'Heart:info', en: ['When you are ill', `1. Call before your day begins. A message is fine if you cannot speak.
2. Say who you were to meet and what has to happen today.
3. Stay at home until you are well.
4. Put the days in under Days off when you are back.`], vi: ['Khi bạn ốm', `1. Gọi trước giờ làm. Không nói được thì nhắn tin.
2. Báo hôm nay bạn hẹn ai và việc gì phải xong.
3. Nghỉ ở nhà đến khi khoẻ.
4. Khi trở lại, ghi ngày nghỉ vào mục Ngày nghỉ.`] },
]
export const readyIn = (one: Guide, lang: Lang): Ready => ({ id: one.id, title: one[lang][0], text: one[lang][1], ...(one.shows ? { shows: one.shows } : {}), ...(one.asked ? { asked: one.asked[lang] } : {}) })
