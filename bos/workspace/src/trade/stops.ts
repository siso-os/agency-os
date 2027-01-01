import { wrongCredit } from './credit.ts'
import { dayIn } from '../calendar/times.ts'
import { onTheWay } from '../debts/way.ts'
import { wrongQuote, rateOf, worthOf, sellingStop, type PriceAudit } from '../order-rules/api.ts'
import { stopSays } from '../order-rules/say.ts'
// origin: siso build. What no source writes about a customer who buys all year, in the house's words: an agreement changed after it went out, a quote that
// was sent and says something else now, one side of an offset without the other, a code two customers would share. Asked by `people/refused.ts`.
import { same } from '../base/merge.ts'
import type { Accord, Bill, Buy, Buyer, Change, Deed, Lang, Order, Payment, Row, StoreSlip, Trip } from '../base/model.ts'
import { asksBy } from '../buying/owed.ts'
import { after } from '../debts/limit.ts'
import { billSum } from '../money/sums.ts'
import { potFor } from '../order-rules/pay.ts'
import { round3 } from '../stock/lots.ts'
import { accordSays, wrongAccord } from './accord.ts'
import { offsetSays, wrongOffset } from './offset.ts'
import { aheadSays, wrongAhead } from './ahead.ts'
import { wrongPaper } from './kind.ts'
import { wrongPeople } from './people.ts'
import { needsCompanyYes } from './company.ts'
import { groupsIn, type Here } from './price.ts'
import { sentStop } from './sent.ts'
import { minorDigits } from '@siso-blocks/bos'
import { money } from '../fields/values.ts'
import { wallSays, wrongJoin } from './walls.ts'
import { wrongVersions } from './versions.ts'
import { wrongMark } from '../money/moved.ts'

const SAYS = {
  moved: ['This says that no money moved, and nothing beside it says why.', 'Dòng này ghi là không có tiền chuyển, mà không có giấy nào nói vì sao.'],
  sent: ['What was sent stays as it was sent. Write a new version.', 'Bản đã gửi thì giữ nguyên. Hãy viết phiên bản mới.'], code: ['Another customer has that code.', 'Đã có khách khác dùng mã này.'], group: ['There is no such price group any more.', 'Nhóm giá này không còn nữa.'],
  days: ['Days to pay are a whole number, zero or more.', 'Số ngày trả phải là số nguyên, từ 0 trở lên.'], places: ['An address needs a name and a place.', 'Địa chỉ cần có tên và nơi giao.'],
  lacks: ['An invoice to a firm needs its legal name, tax number and address. Write them down on the customer first.', 'Hoá đơn cho công ty cần tên pháp lý, mã số thuế và địa chỉ. Hãy ghi vào khách hàng trước.'], paper: ['The invoice does not say who the firm is as it stands on the customer: legal name, tax number and address.', 'Hoá đơn chưa ghi đúng tên pháp lý, mã số thuế và địa chỉ của công ty như ở khách hàng.'],
  p_name: ['Everybody needs a name.', 'Mỗi người cần có tên.'], p_yes: ['Somebody is only kept when they said yes to it.', 'Chỉ lưu người đã đồng ý.'], p_main: ['Only one of them is the main one.', 'Chỉ một người là liên hệ chính.'], p_many: ['Twenty people at one customer is the most.', 'Mỗi khách tối đa hai mươi người.'], p_role: ['Choose buyer, approver or admin.', 'Hãy chọn người mua, người duyệt hoặc quản trị.'], p_limit: ['A spending limit is a whole number, zero or more.', 'Hạn mức chi tiêu phải là số nguyên từ 0 trở lên.'], p_admin: ['A company needs at least one active admin.', 'Công ty phải còn ít nhất một quản trị đang hoạt động.'],
  company: ['This order is still waiting for approval inside the buying company.', 'Đơn này vẫn đang chờ duyệt nội bộ bên công ty mua.'],
  saw: ['They sent it in as they saw it: a line may go or be fewer, and nothing on it costs more. Anything else is a new order they agree to.', 'Khách đã gửi đơn như họ thấy: có thể bỏ dòng hoặc giảm số lượng, không được tính thêm. Muốn khác thì lập đơn mới để khách đồng ý.'],
  invoice: ['An order they sent in is confirmed together with its invoice, for the same sum. Press the yes on the order.', 'Đơn khách gửi được xác nhận cùng lúc với hoá đơn, cùng số tiền. Hãy bấm đồng ý trên đơn.'],
  named: ['This purchase was paid, set off or agreed to. Take that back first.', 'Phiếu nhập này đã trả, đã cấn trừ hoặc đã duyệt chi. Hãy huỷ khoản đó trước.'], shelf: ['Goods go back when they leave the shelf in the same step. This says they went, and nothing left.', 'Hàng trả lại phải rời kệ cùng lúc. Phiếu này ghi đã trả nhưng kho chưa giảm.'], short: ['{part} is paid before it is packed. {left} is still missing.', 'Cần trả trước {part} rồi mới đóng hàng. Còn thiếu {left}.'],
} as const
function wrongBuyer(here: Here, was: Buyer | null, now: Buyer): keyof typeof SAYS | undefined {
  if (now.code && now.code !== was?.code && here.all('buyer').some((one) => one.id !== now.id && one.code === now.code)) return 'code'
  if (now.group && now.group !== was?.group && !groupsIn(here).some((one) => one.id === now.group)) return 'group'
  if (now.places?.some((one) => !one.name.trim() || !one.place.trim())) return 'places'
  const no = wrongPeople(was, now); if (no) return `p_${no}`
}
/** What they sent in is what they are held to. A line may go, or be fewer; nothing is added, and nothing on it costs more. That it was sent in at all stands on it for good. */
function wrongSaw(was: Order | null, now: Order): boolean {
  if (was?.saw && (was.row !== now.row || was.currency !== now.currency || was.from !== now.from || !!now.quote)) return true
  if (was && !same(was.saw, now.saw)) return true
  if (!was || !now.saw || same(was.lines, now.lines)) return false
  return now.lines.some((one) => { const sent = (now.saw!.lines ?? was.lines).find((each) => each.id === one.id); return !sent || one.price !== now.saw!.prices[one.id] || !!one.off || one.count > sent.count || one.words !== sent.words || one.stock !== sent.stock || rateOf(one.tax) !== rateOf(sent.tax) })
}
/** One yes makes both: the order, and an invoice for all of it. */
const lacksBill = (next: Here, was: Order | null, now: Order) => !!now.saw && was?.state === 'draft' && now.state === 'confirmed' && !next.all('bill').some((one: Bill) => one.order === now.id && one.way === 'in' && one.state !== 'void' && billSum(one).all === worthOf(next.one('order', now.id) ?? now))
/** Whose step this payment is: whoever writes it now, or whoever asked for it when this step is somebody else's yes to it. */
const asker = (changes: Change[], payment: Payment, by: string): string => changes.flatMap(({ of, was, now }) => {
  const asked = of === 'deed' ? was as Deed | null : null
  return asked?.gates && asked.state === 'asks' && (now as Deed | null)?.state === 'done' && asked.changes.some((one) => one.of === 'payment' && one.item === payment.id) ? [asked.by] : []
})[0] ?? by
/** What was paid for, or agreed to, stays a purchase that came in. */
const isNamed = (next: Here, was: Buy | null, now: Buy | null) => was?.state === 'in' && now?.state !== 'in' && (asksBy(next.all('bill')).get(was.id) ?? []).some((one) => one.state !== 'asked')
/** Goods that went back to a supplier lower what we owe, so they have to have left: as many, of each, for this very slip and in this step. */
function neverLeft(changes: Change[], was: StoreSlip | null, now: StoreSlip | null): boolean {
  if (now?.do !== 'out' || now.why !== 'back' || now.state !== 'done' || was?.state === 'done') return false
  const went = new Map<string, number>(), add = (row: string, n: number) => went.set(row, round3((went.get(row) ?? 0) + n)), said = new Map<string, number>()
  for (const { of, item, was: a, now: z } of changes) {
    if (of === 'trip' && !a && z) { const one = z as Trip; if (one.do === 'out' && one.order === now.id) add(one.row, one.n) }
    if (of === 'row' && z) { const had = new Set((a as Row | null)?.slips?.map((one) => one.id)); for (const one of (z as Row).slips ?? []) if (!had.has(one.id) && one.order === now.id) add(item, -one.n) }
  }
  for (const one of now.lines) said.set(one.row, round3((said.get(one.row) ?? 0) + one.n))
  return [...said].some(([row, n]) => n > (went.get(row) ?? 0))
}
export function wrongTrade(here: Here, changes: Change[], audit?: PriceAudit): string | undefined {
  const credit = wrongCredit(here, changes); if (credit) return credit
  const lang: Lang = here.one('house', 'house')?.lang ?? 'en', say = (key: keyof typeof SAYS) => SAYS[key][lang === 'vi' ? 1 : 0]
  for (const { of, was, now, by } of changes) {
    if (of === 'closing' && now && 'state' in now && now.state === 'closed') {
      const next = after(here, changes), zone = next.one('house', 'house')?.zone ?? 'UTC'
      if (next.all('drawer').some(one => !one.closed && dayIn(one.at, zone).slice(0, 7) <= now.id)) return lang === 'vi' ? 'Hãy đóng tất cả ca trong kỳ trước khi chốt sổ.' : 'Close every drawer opened in or before this month first.'
    }
    if (of === 'order' && now) {
      const before = was as Order | null, order = now as Order
      for (const back of order.back?.slice(before?.back?.length ?? 0) ?? []) {
        if (onTheWay(here).some(({ transit }) => transit.how === 'transfer' && (transit.order ?? here.one('bill', transit.bill)?.order) === order.id)) return stopSays('pendingTransfer', lang)
        if (!back.counter) continue
        if (!back.why?.trim()) return stopSays('why', lang)
        const drawer = here.one('drawer', back.counter.drawer)
        if (!drawer || drawer.closed || drawer.currency !== order.currency) return stopSays('drawer', lang)
        const next = after(here, changes)
        if (potFor(next, { order: order.id })?.spare) return stopSays('amount', lang)
        const refunds = changes.flatMap(change => change.of === 'payment' && !change.was && change.now ? [change.now as Payment] : [])
          .filter(payment => payment.dir === 'back' && payment.order === order.id)
        const counter = back.counter
        if (refunds.some((payment, i) => payment.key !== `return/${back.id}/${i}` || payment.drawer !== counter.drawer || payment.by !== asker(changes, payment, by) || (counter.way && payment.way !== counter.way))) return stopSays('entry', lang)
        if (back.counter.replacement) {
          const sold = next.one('order', back.counter.replacement)
          if (!sold || potFor(next, { order: sold.id })?.owes || sold.drawer !== drawer.id || sold.state !== 'over' || !changes.some(edit => edit.of === 'order' && edit.item === sold.id && (edit.now as Order | null)?.state === 'confirmed')) return stopSays('gone', lang)
        }
      }
    }
    if (of === 'order' && now) { const no = wrongQuote(here, was as Order | null, now as Order, by, audit); if (no) return stopSays(no, lang) }
    const selling = sellingStop(here, of, was, now, by, audit); if (selling) return selling
    if (of === 'accord') { const no = wrongAccord(here, was as Accord | null, now as Accord | null); if (no) return accordSays(no, lang) }
    if (of === 'buyer' && now) { const no = wrongBuyer(here, was as Buyer | null, now as Buyer); if (no) return say(no) }
    if (of === 'order' && wrongVersions(was as Order | null, now as Order | null)) return say('sent')
    if (of === 'order' && now && wrongSaw(was as Order | null, now as Order)) return say('saw')
    if (of === 'order' && now && was && (was as Order).state === 'draft' && (now as Order).state !== 'draft' && (now as Order).state !== 'cancelled' && needsCompanyYes(was as Order)) return say('company')
    if (of === 'order' && now && lacksBill(after(here, changes), was as Order | null, now as Order)) return say('invoice')
    if (of === 'bill') { const no = wrongPaper(after(here, changes), { of, was, now, by }); if (no) return say(no) }
    if (of === 'buy' && isNamed(after(here, changes), was as Buy | null, now as Buy | null)) return say('named')
    if (of === 'slip' && neverLeft(changes, was as StoreSlip | null, now as StoreSlip | null)) return say('shelf')
  }
  const join = wrongJoin(here, changes); if (join) return wallSays(join, lang)
  const sent = sentStop(here, changes, lang); if (sent) return sent
  const ahead = wrongAhead(here, changes)
  if (ahead) { const cents = (n: number, currency: string) => money(n / 10 ** minorDigits(currency), currency, true, true); return ahead.no === 'short' ? say('short').replace('{part}', cents(ahead.asked!.need, ahead.order!.currency)).replace('{left}', cents(ahead.asked!.left, ahead.order!.currency)) : aheadSays(ahead.no, lang) }
  if (wrongMark(here, changes)) return say('moved')
  const no = wrongOffset(here, changes); return no && offsetSays(no, lang)
}
