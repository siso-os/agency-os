// origin: siso build. Why somebody is rung up, in one sentence, and how one could begin. "*" stands round what weighs.
import type { House, Lang, Person } from '../base/model.ts'
import { dayKey, dayWords } from '../fields/values.ts'
import { minor } from '../money/sums.ts'
import { calledBy } from '../inbox/threads.ts'
import type { Due, Why } from './who.ts'

const DAY = 86_400_000
const EN: Record<Why, string> = { fresh: 'New contact', pending: 'Pending order', interested: 'Interested', retry: 'No answer', winBack: 'Time to reconnect', word: 'A word not kept', waits: 'Waits for us', unhappy: 'Was not happy', again: 'You said you would', off: 'Called it off', late: 'Not paid', paper: 'Not signed yet', care: 'Care is due', after: 'After the sale', still: 'Stands still', quiet: 'Gone quiet' }
const VI: Record<Why, string> = { fresh: 'Khách mới', pending: 'Đơn đang chờ', interested: 'Đang quan tâm', retry: 'Không nghe máy', winBack: 'Hỏi thăm lại', word: 'Sai hẹn trả', waits: 'Đang chờ mình', unhappy: 'Chưa hài lòng', again: 'Đã hẹn gọi lại', off: 'Đã huỷ lịch', late: 'Chưa trả tiền', paper: 'Chưa ký', care: 'Đến hạn chăm sóc', after: 'Sau khi mua', still: 'Đang đứng yên', quiet: 'Lâu không mua' }
export const reasonName = (why: Why, lang: Lang) => (lang === 'vi' ? VI : EN)[why]

const some = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
/** "3 hours", "6 days". */
export function since(at: number, now: number, lang: Lang): string {
  const hours = Math.max(1, Math.floor((now - at) / 3_600_000)), days = Math.floor((now - at) / DAY), vi = lang === 'vi'
  return days < 1 ? (vi ? `${hours} giờ` : some(hours, 'hour')) : days < 60 ? (vi ? `${days} ngày` : some(days, 'day')) : vi ? `${Math.round(days / 30)} tháng` : some(Math.round(days / 30), 'month')
}
export function reason(one: Pick<Due, 'why' | 'at' | 'amount' | 'currency' | 'thing' | 'usual'>, lang: Lang, now = Date.now()): string {
  const vi = lang === 'vi', long = since(one.at, now, lang), sum = one.amount === undefined ? '' : minor(one.amount, one.currency ?? 'EUR'), many = one.thing?.split(', ').length ?? 1
  switch (one.why) {
    case 'fresh': case 'pending': case 'interested': case 'retry': case 'winBack': return reasonName(one.why, lang) + ' · ' + long
    case 'late': return many > 1 ? (vi ? `${many} hoá đơn quá hạn, lâu nhất *${long}*. Tổng cộng *${sum}*.` : `${many} invoices are late, the oldest by *${long}*. Together *${sum}*.`) : vi ? `Hoá đơn ${one.thing} quá hạn *${long}*: *${sum}*.` : `Invoice ${one.thing} is *${long} late*: *${sum}*.`
    case 'word': return vi ? `Đã hẹn trả trước *${dayWords(dayKey(one.at))}*. *${sum}* vẫn chưa về.` : `They said it would be paid by *${dayWords(dayKey(one.at))}*. *${sum}* is still open.`
    case 'waits': return vi ? `Đã nhắn cách đây ${long} và *chưa ai trả lời*.` : `Wrote ${long} ago, and *nobody has answered*.`
    case 'unhappy': return vi ? `*Chưa hài lòng* với *${one.thing}*, trả lời cách đây ${long}.` : `Was *not happy* with *${one.thing}*, and said so ${long} ago.`
    case 'again': if (dayKey(one.at) < dayKey(now)) return vi ? 'Hẹn gọi lại từ ' + dayWords(dayKey(one.at)) : 'Callback due ' + dayWords(dayKey(one.at)); return vi ? 'Bạn đã hẹn sẽ *gọi lại hôm nay*.' : 'You said you would *ring again today*.'
    case 'off': return one.at > now ? (vi ? `Đã huỷ ${one.thing ?? 'lịch hẹn'} ngày ${dayWords(dayKey(one.at))}, *chưa có ngày mới*.` : `Called off ${one.thing ?? 'the visit'} on ${dayWords(dayKey(one.at))}, and there is *no new day* yet.`) : vi ? `Đã huỷ ${one.thing ?? 'lịch hẹn'} cách đây ${long}, *chưa có ngày mới*.` : `Called off ${one.thing ?? 'the visit'} ${long} ago, and there is *no new day* yet.`
    case 'paper': return vi ? `Chưa ký *${one.thing}*, gửi cách đây ${long}.` : `Has not signed *${one.thing}*, sent ${long} ago.`
    case 'care': return vi ? `Đến hạn *${one.thing}*.` : `*${one.thing}* is due.`
    case 'after': return vi ? `Đã nhận *${one.thing ?? 'hàng'}* cách đây ${long}, *chưa ai hỏi thăm*.` : `Got *${one.thing ?? 'their order'}* ${long} ago, and *nobody has asked how it is*.`
    case 'still': return vi ? `*${one.thing}*, và *${long}* rồi không có gì mới.` : `*${one.thing}*, and nothing has happened for *${long}*.`
    case 'quiet': return vi ? `Thường mua cách ${one.usual} ngày một lần. Lần cuối là *${long}* trước.` : `Usually buys every ${one.usual} days. The last time was *${long}* ago.`
  }
}
/** In a list there is room for three words. */
export function short(one: Due, lang: Lang, now = Date.now()): string {
  const long = since(one.at, now, lang), vi = lang === 'vi', sum = one.amount === undefined ? '' : minor(one.amount, one.currency ?? 'EUR')
  switch (one.why) {
    case 'fresh': case 'pending': case 'interested': case 'retry': case 'winBack': return reasonName(one.why, lang) + ' · ' + long
    case 'late': return vi ? `${sum}, trễ ${long}` : `${sum}, ${long} late`
    case 'word': return vi ? `${sum}, sai hẹn` : `${sum}, promised`
    case 'waits': return vi ? `Chờ ${long}` : `Waits for ${long}`
    case 'unhappy': return vi ? 'Chưa hài lòng' : 'Not happy'
    case 'again': return vi ? 'Hẹn gọi lại' : 'Ring again'
    case 'off': return vi ? 'Cần ngày mới' : 'Needs a new day'
    case 'paper': return one.thing ?? reasonName(one.why, lang)
    case 'care': return one.thing ?? reasonName(one.why, lang)
    case 'after': return vi ? 'Hỏi thăm sau khi mua' : 'Ask how it is'
    case 'still': return `${one.thing}, ${long}`
    case 'quiet': return vi ? `Lần cuối ${long} trước` : `Last time ${long} ago`
  }
}
/** Said by whoever does not like to ring people up: one sentence to begin with. */
export function opener(one: Due, me: Person, house: House, now = Date.now()): string {
  const vi = house.lang === 'vi', who = calledBy(one.ask ?? one.name), mine = calledBy(me.name), hello = vi ? `Chào ${who}, mình là ${mine} bên ${house.name}.` : `Hello ${who}, this is ${mine} from ${house.name}.`
  const more: Record<Why, [string, string]> = {
    fresh: ['How can we help?', 'Mình có thể giúp gì cho bạn?'],
    pending: ['Can I help with your open order?', 'Bạn cần hỗ trợ gì với đơn đang chờ không?'],
    interested: ['Have you had time to think it over?', 'Bạn đã có thời gian cân nhắc chưa?'],
    retry: ['Is now a good time to talk?', 'Bây giờ bạn tiện nghe máy không?'],
    winBack: ['How have things been since your last order?', 'Từ lần mua trước đến nay bạn thấy thế nào?'],
    late: ['Our invoice is still open. Is anything missing on it?', 'Hoá đơn bên mình vẫn chưa thanh toán. Có thiếu gì trên đó không ạ?'],
    word: ['You said it would be paid by now. Did something get in the way?', 'Bạn có hẹn thanh toán rồi. Có vướng gì không ạ?'],
    waits: ['You wrote to us, and I thought ringing is quicker.', 'Bạn có nhắn cho bên mình, nên mình gọi cho nhanh.'],
    unhappy: [`You told us you are not happy with the ${one.thing}. I would like to hear what happened.`, `Bạn có báo là chưa hài lòng với ${one.thing}. Mình muốn nghe bạn kể thêm ạ.`],
    again: ['I said I would ring again, so here I am.', 'Mình có hẹn sẽ gọi lại cho bạn.'],
    off: ['Shall we find you another day?', 'Mình tìm cho bạn một ngày khác nhé?'],
    paper: ['Have you had a chance to read what I sent? I am happy to go through it.', 'Bạn đã xem bản mình gửi chưa? Mình giải thích thêm được ạ.'],
    care: [`It is time for this: ${one.thing}. Shall I put it aside for you?`, `Đến lúc rồi ạ: ${one.thing}. Mình để sẵn cho bạn nhé?`],
    after: [`You got ${one.thing ?? 'your order'} a few days ago. Is everything as you hoped?`, `Mấy hôm trước bạn đã nhận ${one.thing ?? 'hàng'}. Mọi thứ ổn chứ ạ?`],
    still: ['Where do you stand, and is there anything you still need from us?', 'Bạn thấy sao rồi, còn cần gì từ bên mình không ạ?'],
    quiet: [`It has been ${since(one.at, now, 'en')}. How are you getting on?`, `Lâu rồi mình chưa gặp. Dạo này bạn thế nào?`],
  }
  return `${hello} ${more[one.why][vi ? 1 : 0]}`
}
