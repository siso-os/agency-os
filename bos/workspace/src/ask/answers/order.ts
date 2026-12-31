// origin: siso build. "Where is order W1530?", "Where is Dev Birch's order?": the order itself, how far it has come and what still has to happen. A number
// that is not here is said to be not here, and the nearest one is never passed off for it.
import { fold } from '../../base/fold.ts'
import type { Order } from '../../base/model.ts'
import { count, to } from '../../base/words.ts'
import { sum } from '../../base/money-say.ts'
import { dayKey, dayWords, isLate, needOf, tillOf, standWords } from '../from.ts'
import { longSays } from '../days.ts'
import { firstOf, pick, type Answers, type Asked, type RowsPart } from '../answer.ts'
import { closedTo } from '../../roles/sees.ts'
import { othersWith, OWN_ORDERS } from '../sight.ts'

const EN = /\b(where|status|track|tracking|shipped|sent|arrived?|arriving|when|what happened|how far|show|find|open)\b.*\b(orders?|parcel|delivery)\b|\borders?\b.*\b(status|where|arrive|shipped|sent|ready|at|now)\b|\border\s+#?\s*[a-z]{0,3}-?\d{2,}/
const VI = /\bdon( hang)?\b.*\b(o dau|toi dau|den dau|the nao|xong chua|giao chua|toi chua|den chua|khi nao)\b|\b(don|don hang)\s+(cua\s|#?\s*[a-z]{0,3}-?\d{2,})/
/** What looks like a number of an order: "W1530", "#1530", "1530", and "2-0007" from the second till. */
const codesIn = (plain: string) => plain.match(/(?<![a-z0-9-])[a-z0-9]{0,4}-?\d{3,}\b/g) ?? []
const matches = (order: Order, code: string) => { const own = fold(order.number).replace(/[^a-z0-9]/g, ''), said = code.replace(/[^a-z0-9]/g, ''); return own === said || (/^\d+$/.test(said) && own.replace(/^[a-z]+/, '') === said) }
/** Whose order: every word of the name, or a word of it that only one customer has. */
function byName(orders: readonly Order[], plain: string): Order[] {
  const said = new Set(plain.replace(/'s\b/g, '').split(' ')), names = [...new Set(orders.map((one) => one.who).filter(Boolean))], wordsOf = (name: string) => fold(name).split(/\s+/).filter((one) => one.length > 1)
  const whole = names.filter((name) => { const all = wordsOf(name); return all.length > 0 && all.every((one) => said.has(one)) }); if (whole.length) return orders.filter((one) => whole.includes(one.who))
  const some = names.filter((name) => wordsOf(name).some((one) => one.length > 2 && said.has(one))); return some.length === 1 ? orders.filter((one) => one.who === some[0]) : some.length <= 4 ? orders.filter((one) => some.includes(one.who)) : []
}
export const order: Answers = {
  id: 'order', who: ['customer', 'person', 'supplier'], many: true, place: 'orders', kinds: ['order', 'bill', 'payment', 'row', 'trip'], whole: { kinds: ['order'], own: OWN_ORDERS }, at: ['orders'],
  is: (plain, vi) => !/\bhow (do|to|can|should)\b|\bwhat (do|does|should|can|must) (we|i|you|they|one|somebody) do\b|\bwhat happens (if|when)\b|\bcach\b|\b(lam gi|lam sao|xu ly)\b/.test(plain) && (EN.test(plain) || (vi && VI.test(plain))) && !/\b(what|which|how many|any)\b.*\borders\b.*\b(late|today)\b|\b(unpaid|not paid|n't paid|best|top)\b/.test(plain),
  offer: ({ about, box, lang }) => { const one = about?.order ? box.one('order', about.order) : undefined; return one ? { words: pick(lang, `Where is order ${one.number}?`, `Đơn ${one.number} tới đâu rồi?`), line: standWords(one.state, lang).label } : undefined },
  answer: (asked: Asked) => {
    const { box, lang, plain, today, about, now } = asked, w = <T,>(en: T, vi: T) => pick(lang, en, vi), all = box.all('order'), codes = codesIn(plain), from = [{ id: 'orders', title: w('Orders', 'Đơn hàng'), href: to('orders') }], read = [{ what: w('order|orders', 'đơn hàng'), n: all.length }]
    const byCode = codes.length ? all.filter((one) => codes.some((code) => matches(one, code))) : [], named = byCode.length || codes.length ? [] : byName(all, plain), mine = byCode.length || named.length ? [] : about?.order && !codes.length ? all.filter((one) => one.id === about.order) : about?.customer && !codes.length ? all.filter((one) => one.row ? one.row === about.customer!.row : one.who === about.name) : []
    const found = [...(byCode.length ? byCode : named.length ? named : mine)].sort((a, z) => z.at - a.at), till = tillOf(box)
    if (!found.length) return { itself: true, say: codes.length && asked.part ? `${w(`${codes[0]!.toUpperCase()} is not among your own orders.`, `${codes[0]!.toUpperCase()} không nằm trong đơn của riêng bạn.`)} ${othersWith(asked.part.with, lang === 'vi')}` : codes.length ? w(`There is no order ${codes[0]!.toUpperCase()} here.`, `Ở đây không có đơn ${codes[0]!.toUpperCase()}.`) : w('Which order? Give me its number, or the name of the customer.', 'Đơn nào? Cho tôi số đơn hoặc tên khách.'), read, from }
    const says = (one: Order) => standWords(one.state, lang).label, since = (one: Order) => one.steps.at(-1)?.at ?? one.at
    const row = (one: Order): RowsPart['rows'][number] => { const pot = till.order(one), old = isLate(one, today); return { id: one.id, title: found.length > 1 && new Set(found.map((each) => each.who)).size === 1 ? one.number : one.who || one.number, line: [one.number, says(one), one.day ? w(`for ${dayWords(one.day)}`, `hẹn ${dayWords(one.day)}`) : ''].filter((each, n) => each && !(n === 0 && found.length > 1 && new Set(found.map((every) => every.who)).size === 1)).join(' · '), value: sum(pot.worth, one.currency), ...(old ? { tone: 'late' as const } : {}), ...(one.who ? { face: { name: one.who, is: 'contact' as const } } : {}), href: to('orders', one.id) } }
    const ago = (at: number) => (now - at < 86_400_000 ? w(`${longSays(now - at, lang)} ago`, `${longSays(now - at, lang)} trước`) : w(`on ${dayWords(dayKey(at))}`, `ngày ${dayWords(dayKey(at))}`))
    const [first] = found, pot = till.order(first!), needs = needOf(first!, pot), next = (needs === 'owe' || needs === 'spare') && closedTo(box, asked.me.id, ['bill', 'payment'], true) ? undefined : needs
    if (found.length === 1 || byCode.length) {
      const NEXT = { confirm: w('It still has to be confirmed.', 'Đơn còn chờ xác nhận.'), make: w('Next, it has to be made ready.', 'Tiếp theo là chuẩn bị hàng.'), hand: w('Next, it has to be handed over.', 'Tiếp theo là giao cho khách.'), owe: w(`${sum(pot.owes, first!.currency)} of it is still to be paid.`, `Còn ${sum(pot.owes, first!.currency)} chưa trả.`), spare: w(`${sum(pot.spare, first!.currency)} too much was paid.`, `Khách trả dư ${sum(pot.spare, first!.currency)}.`) } as const
      return { itself: true, say: [w(`${first!.who ? `${first!.who}'s order` : 'Order'} ${first!.number} is **${says(first!).toLowerCase()}**. That was ${ago(since(first!))}.`, `Đơn ${first!.number}${first!.who ? ` của ${first!.who}` : ''}: **${says(first!)}**, từ ${ago(since(first!))}.`), isLate(first!, today) ? w(`It was wanted for ${dayWords(first!.day)}, so it is late.`, `Hẹn ngày ${dayWords(first!.day)} nên đã trễ.`) : first!.day && ['draft', 'confirmed', 'ready'].includes(first!.state) ? w(`It is wanted for ${first!.day === today ? 'today' : dayWords(first!.day)}.`, `Hẹn ${first!.day === today ? 'hôm nay' : dayWords(first!.day)}.`) : '', next ? NEXT[next] : ''].filter(Boolean).join(' '), parts: [{ is: 'rows', rows: found.slice(0, 5).map(row) }], read, from }
    }
    const open = found.filter((one) => ['draft', 'confirmed', 'ready'].includes(one.state)), who = [...new Set(found.map((one) => one.who))]
    return { say: who.length === 1 ? w(`${who[0]} has **${count(found.length, 'order|orders', lang)}** here, ${open.length ? `${open.length} not handed over yet` : 'all of them finished'}. The newest, ${first!.number}, is ${says(first!).toLowerCase()}.`, `${who[0]} có **${found.length} đơn**, ${open.length ? `${open.length} đơn chưa giao` : 'tất cả đã xong'}. Đơn mới nhất ${first!.number}: ${says(first!)}.`) : w(`More than one customer is called that. These are their newest orders.`, 'Có nhiều khách trùng tên. Đây là các đơn mới nhất.'), parts: [{ is: 'rows', ...firstOf(lang, [...open, ...found.filter((one) => !open.includes(one))], 5, (one) => [row(one)], { href: to('orders'), vi: 'đơn' }) }], read, from }
  },
}
