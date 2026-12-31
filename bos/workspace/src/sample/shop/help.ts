// origin: siso build. The help centre of the made-up home shop: nine answers under four shelves, what readers said of them, and what somebody looked for in vain.
import type { Doc, Held, Lang } from '../../base/model.ts'
import { write } from '../../docs/write.ts'
import type { HelpMiss, HelpPage, HelpShelf } from '../../help/kinds.ts'
import { say, type Both } from './words.ts'
import { dayOf, dice, midnight } from './year.ts'

const DAY = 86_400_000, HOME = 'help-home'
const SHELVES: [id: string, mark: string, name: Both][] = [['hs-way', 'deliver', ['Orders and delivery', 'Đơn hàng và giao hàng']], ['hs-back', 'returns', ['Returns and repairs', 'Đổi trả và sửa chữa']], ['hs-care', 'care', ['Looking after your things', 'Giữ gìn đồ dùng']], ['hs-us', 'shop', ['The shop and paying', 'Cửa hàng và thanh toán']]]
/** Its shelf, its address, its name, its words, how often a day it is read, and how many said it helped and did not. */
const PAGES: [shelf: string, slug: string, title: Both, body: Both, daily: number, yes: number, no: number][] = [
  ['hs-way', 'where-is-my-order', ['Where is my order?', 'Đơn hàng của tôi đang ở đâu?'], ['Open the link in the message we sent when you ordered. It shows where your order is right now, and the day it reaches you.\n\nNo message? Look in your spam folder first, then write to us with your name and the day you ordered.', 'Mở đường dẫn trong tin nhắn chúng tôi gửi khi bạn đặt hàng. Trang đó cho biết đơn đang ở đâu và ngày nào tới.\n\nKhông thấy tin nhắn? Hãy xem hộp thư rác trước, rồi nhắn cho chúng tôi tên và ngày đặt.'], 14, 212, 19],
  ['hs-way', 'delivery-abroad', ['Do you send abroad, and what does it cost?', 'Shop có gửi ra nước ngoài không, phí bao nhiêu?'], ['Yes, small things and lamps go anywhere the post goes. You see the cost in the basket as soon as you choose your country.\n\nSofas, tables and cabinets we bring ourselves, so they stay in the country.', 'Có. Đồ nhỏ và đèn gửi được tới mọi nơi có bưu điện. Chọn quốc gia trong giỏ hàng là thấy phí ngay.\n\nSofa, bàn và tủ do xe của shop chở nên chỉ giao trong nước.'], 6, 58, 7],
  ['hs-way', 'change-an-order', ['Can I change or cancel my order?', 'Tôi có đổi hoặc huỷ đơn được không?'], ['Yes, until it is packed. Write to us with your order number and what should change.\n\nIs it on its way already? Then send it back when it arrives.', 'Được, trước khi hàng được đóng gói. Hãy nhắn số đơn và điều bạn muốn đổi.\n\nHàng đã lên đường? Bạn cứ nhận rồi gửi trả lại.'], 5, 71, 12],
  ['hs-back', 'send-something-back', ['How do I send something back?', 'Tôi muốn trả hàng thì làm thế nào?'], ['You have 30 days from the day it arrived.\n\n1. Write to us with your order number\n2. Pack it the way it came\n3. We send you a label, or fetch it if it is heavy\n\nYour money is back within five working days after it reaches us.', 'Bạn có 30 ngày kể từ ngày nhận hàng.\n\n1. Nhắn cho chúng tôi số đơn\n2. Đóng gói như lúc nhận\n3. Chúng tôi gửi nhãn, hoặc tới lấy nếu hàng nặng\n\nTiền về trong năm ngày làm việc sau khi hàng tới shop.'], 9, 134, 16],
  ['hs-back', 'spare-screw', ['There is a spare screw. Is that right?', 'Thừa một con vít, có sao không?'], ['Yes. Every bag has one screw and one dowel more than you need, in case one rolls away. Keep them in a drawer.\n\nIs something loose or does it wobble? Turn every screw once more after a week: wood settles.', 'Không sao. Túi nào cũng có dư một con vít và một chốt gỗ, phòng khi rơi mất. Bạn cứ cất trong ngăn kéo.\n\nCòn lỏng hay lung lay? Sau một tuần hãy siết lại từng con vít: gỗ cần thời gian ổn định.'], 4, 66, 2],
  ['hs-care', 'clean-velvet', ['How do I clean velvet?', 'Làm sạch vải nhung thế nào?'], ['Brush it softly along the pile once a week. A stain: dab it at once with a damp cloth, never rub.\n\n- No bleach\n- No steam closer than a hand\n- Out of strong sun, or the colour fades', 'Mỗi tuần chải nhẹ theo chiều lông. Có vết bẩn thì thấm ngay bằng khăn ẩm, đừng chà.\n\n- Không dùng thuốc tẩy\n- Không để hơi nước gần hơn một gang tay\n- Tránh nắng gắt kẻo phai màu'], 7, 95, 9],
  ['hs-care', 'oil-wood', ['How often does wood need oil?', 'Bao lâu thì cần dầu cho gỗ?'], ['Twice a year, and once more where the sun stands. Thin, along the grain, and wipe off what is left after ten minutes.', 'Mỗi năm hai lần, thêm một lần nữa ở chỗ nắng chiếu. Thoa mỏng theo thớ gỗ, sau mười phút lau sạch phần dư.'], 2, 31, 3],
  ['hs-us', 'how-to-pay', ['How can I pay?', 'Tôi có thể trả tiền thế nào?'], ['By card, by bank transfer, or when it arrives. In the shop also in cash.\n\nFor a room full of things you can pay half now and half on the day we bring it.', 'Bằng thẻ, chuyển khoản, hoặc khi nhận hàng. Tại cửa hàng có thể trả tiền mặt.\n\nMua nhiều đồ cho cả phòng thì trả trước một nửa, nửa còn lại khi shop giao tới.'], 4, 40, 3],
  ['hs-us', 'trade-prices', ['Do you sell to cafés and hotels?', 'Shop có bán cho quán và khách sạn không?'], ['Yes. Tell us what you need and how many, and you get [your trade price and how long it holds].', 'Có. Hãy cho biết cần gì và bao nhiêu, bạn sẽ nhận [giá sỉ và thời hạn của giá].'], 0, 0, 0],
]
const VAIN: [words: Both, n: number, back: number][] = [[['gift card', 'thẻ quà tặng'], 11, 0], [['assembly at home', 'lắp tại nhà'], 7, 1], [['lamp too hot', 'đèn nóng quá'], 3, 4], [['student discount', 'giảm giá sinh viên'], 2, 9]]

export function helpOf(held: Held, { now, lang }: { now: number; lang: Lang }): Pick<Held, 'doc' | 'helpshelf' | 'helppage' | 'helpmiss'> {
  const roll = dice(41), made = midnight(now, -140) + 10 * 3_600_000, docs = held.doc ?? [], last = docs.filter((one) => !one.parent).reduce((n, one) => Math.max(n, one.order), 0)
  const home: Doc = { id: HOME, parent: null, order: last + 1, title: say(lang, ['Help centre', 'Trung tâm trợ giúp']), icon: 'BookOpen:info', body: write(say(lang, ['What customers read at /h. Every page under this one is an answer.', 'Những gì khách đọc ở /h. Mỗi trang dưới đây là một câu trả lời.'])), by: 'suki', at: made, made }
  // The first three are written in both languages.
  const written = PAGES.flatMap(([, slug, title, body], n) => (['en', 'vi'] as const).filter((of) => of === lang || n < 3).map((of): Doc => ({ id: `help-${slug}-${of}`, parent: HOME, order: n * 2 + (of === lang ? 1 : 2), title: say(of, title), body: write(say(of, body)), by: 'suki', at: made + n * DAY, made })))
  const helppage = PAGES.map(([shelf, slug, , , daily, yes, no], n): HelpPage => {
    const reads = Object.fromEntries(daily ? Array.from({ length: 40 }, (_, back) => [dayOf(midnight(now, -back)), Math.round(daily * (.55 + roll() * .9))] as const).filter(([, many]) => many) : [])
    return { id: `help-${slug}`, slug, docs: Object.fromEntries(written.filter((one) => one.id.startsWith(`help-${slug}-`)).map((one) => [one.id.slice(-2), one.id])), shelf, order: n + 1, on: daily > 0, ...(daily ? { reads, yes, no } : {}), by: 'suki', at: made + n * DAY }
  })
  return {
    doc: [...docs, home, ...written], helppage,
    helpshelf: SHELVES.map(([id, mark, [en, vi]], n): HelpShelf => ({ id, name: lang === 'vi' ? vi : en, said: { en, vi }, mark, order: n + 1, by: 'suki', at: made })),
    helpmiss: VAIN.map(([words, n, back], at): HelpMiss => ({ id: `miss-${at}`, words: say(lang, words), lang, n, day: dayOf(midnight(now, -back)), at: midnight(now, -back) })),
  }
}
