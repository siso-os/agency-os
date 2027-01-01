// origin: siso build. What a buyer of an evening live sees behind the link in their message: what is theirs, until when, and where the money goes. Once it
// is paid it says so; once its time is over it says that too, and asks for nothing any more.
import { vietQrPayload, vnBankBin } from '@siso-blocks/bos'
import { stripDiacritics } from '../base/fold.ts'
import { normalizeLocaleTag, resolveLang } from '../base/kind.ts'
import type { House, Lang, Order } from '../base/model.ts'
import { safe } from '../docs/html.ts'
import type { Pot } from '../order-rules/pay.ts'
import { code, codePath } from '../doors/qr.ts'
import type { Shopfront } from '../shop/settings.ts'
import { slipOf, sumIn, type Slip } from '../till/slip.ts'

const SAYS: Record<Lang, Record<'order' | 'until' | 'pay' | 'scan' | 'sum' | 'note' | 'to' | 'ask' | 'paid' | 'late' | 'over' | 'overWhy', string>> = {
  en: { order: 'Order', until: 'We keep it for you until {at}.', pay: 'How to pay', scan: 'Scan this with the app of your bank.', sum: 'Amount', note: 'Write with it', to: 'To', ask: 'Ask us where to pay. We will write you.', paid: 'It is paid. Thank you!', late: 'Its time is over. Ask us whether it is still there before you pay.', over: 'This order is off', overWhy: 'It was not paid in time, or somebody took it back. Please do not send money for it. Write to us if you still want it.' },
  vi: { order: 'Đơn hàng', until: 'Shop giữ hàng cho bạn đến {at}.', pay: 'Cách thanh toán', scan: 'Quét mã này bằng ứng dụng ngân hàng.', sum: 'Số tiền', note: 'Nội dung chuyển khoản', to: 'Chuyển đến', ask: 'Hãy hỏi shop chuyển khoản vào đâu. Shop sẽ nhắn bạn.', paid: 'Đã thanh toán. Cảm ơn bạn!', late: 'Đã hết giờ giữ hàng. Hãy hỏi shop còn hàng không trước khi chuyển tiền.', over: 'Đơn này đã huỷ', overWhy: 'Đơn chưa được thanh toán đúng hẹn, hoặc đã được rút lại. Bạn đừng chuyển tiền cho đơn này. Nếu vẫn muốn mua, hãy nhắn cho shop.' },
}
export const isClaim = (order: Order): boolean => !!order.evening && order.state !== 'over' && order.state !== 'draft'
export function claimPage(house: House, order: Order, pot: Pick<Pot, 'entries' | 'owes'>, set: Pick<Shopfront, 'bank' | 'scan'>, now: number): { slip: Slip; more: string } {
  const lang = resolveLang(house.lang), t = SAYS[lang], slip = slipOf(house, order, pot, lang), sum = sumIn(order.currency, lang)(pot.owes), title = `${t.order} ${order.number}`, say = (words: string) => `<p>${safe(words)}</p>`
  if (order.state === 'cancelled') return { slip: { ...slip, title: t.over, when: title, rows: [], foot: '' }, more: say(t.overWhy) }
  if (pot.owes <= 0) return { slip: { ...slip, title, foot: '' }, more: say(t.paid) }
  const until = order.evening?.until, late = until !== undefined && until <= now && order.state === 'confirmed', note = stripDiacritics(order.number).replace(/[^A-Za-z0-9 ]+/g, ' ').trim(), at = until === undefined ? '' : new Date(until).toLocaleTimeString(normalizeLocaleTag(house.lang), { hour: '2-digit', minute: '2-digit', timeZone: house.zone })
  if (late) return { slip: { ...slip, title, foot: '' }, more: say(t.late) }
  const bin = vnBankBin(set.scan?.bin), sent = set.scan?.account && bin && order.currency === 'VND' ? vietQrPayload({ bankBin: bin, account: set.scan.account, amount: pot.owes, purpose: note }) : null, grid = sent ? code(sent) : null, wide = grid ? grid.length + 8 : 0, to = set.bank?.trim() || (set.scan?.account ? [set.scan.name, set.scan.account].filter(Boolean).join(', ') : '')
  const row = (left: string, right: string) => `<div><dt>${safe(left)}</dt><dd>${safe(right).replace(/\n/g, '<br>')}</dd></div>`
  return { slip: { ...slip, title, foot: '' }, more: `${at && order.state === 'confirmed' ? say(t.until.replace('{at}', at)) : ''}<h2>${safe(t.pay)}</h2>${grid ? `<svg viewBox="0 0 ${wide} ${wide}" role="img" aria-label="QR" shape-rendering="crispEdges"><rect width="${wide}" height="${wide}" fill="#fff"/><path d="${codePath(grid)}" fill="#000"/></svg>${say(t.scan)}` : ''}${to ? `<dl>${row(t.sum, sum)}${row(t.note, note)}${row(t.to, to)}</dl>` : say(t.ask)}` }
}
