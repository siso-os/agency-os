// origin: siso build. What the home shop has not agreed to yet: orders from its web page nobody has looked at, things people asked for, and quotes at
// every step. Each is an order that is still a draft, so none of it is sold, owed or taken out of the store.
import type { Batch, Bill, Buy, Lang, Order, OrderLine, Quote } from '../../base/model.ts'
import type { Item } from './goods.ts'
import type { Around } from './shapes.ts'
import { say, type Both } from './words.ts'
import { midnight, type Year } from './year.ts'

const HOUR = 3_600_000
/** Hours ago, and how many of what. */
const WEB: [ago: number, buyer: number, ...counts: number[]][] = [[17, 8, 1, 2], [5, 31, 1], [2, 54, 2, 1, 1]]
const ASKED: [step: Quote['step'], ago: number, buyer: number, by: string, title: Both, note: Both][] = [
  ['new', 3, 12, 'suki', ['A runner for a long hall', 'Thảm dài cho hành lang'], ['Four metres at least, nothing light', 'Ít nhất bốn mét, đừng màu sáng']],
  ['new', 26, 40, 'lena', ['The round table, but in black', 'Bàn tròn nhưng màu đen'], ['Saw it at the Quayside shop', 'Đã xem ở cửa hàng Quayside']],
  ['new', 80, 77, 'duc', ['Six chairs that stack', 'Sáu ghế xếp chồng được'], ['', '']],
  ['talk', 30, 5, 'bram', ['Lamps for eight bedrooms', 'Đèn cho tám phòng ngủ'], ['Warm light, with the switch on the cord', 'Ánh sáng ấm, công tắc trên dây']],
  ['talk', 120, 90, 'suki', ['A sofa that fits a bay window', 'Sofa vừa ô cửa lồi'], ['They send the measures this week', 'Tuần này họ gửi số đo']],
]
/** How near each of them is, and what they looked at. */
const ASKS: Partial<Quote>[] = [{ heat: 'warm', advert: 'run-5' }, { heat: 'later' }, {}, { heat: 'warm', advert: 'run-4' }, { heat: 'cold' }]
/** The newest delivery nobody asked the money for yet came without a price at one thing, so what lies on the shelf of it has no cost either. */
export function unpricedIn({ buy, bill, batch }: { buy: Buy[]; bill: Bill[]; batch: Batch[] }): { buy: Buy[]; batch: Batch[] } {
  const asked = new Set(bill.flatMap((one) => one.lines.map((line) => line.buy))), open = buy.filter((one) => one.state === 'in' && !one.order && !one.paid && !asked.has(one.id)).sort((a, z) => z.at - a.at), last = open.find((one) => one.lines.length > 1) ?? open[0], unsaid = last?.lines.at(-1)
  return {
    buy: buy.map((one) => (one === last ? { ...one, lines: one.lines.map((line) => { const { price: _, ...rest } = line; return line === unsaid ? rest : line }) } : one)),
    batch: batch.map((one) => { const { cents: _, ...rest } = one; return unsaid?.batch && one.id === unsaid.batch ? rest : one }),
  }
}
/** The orders that wait, and those already there that began as a quote. */
export function waitingOf(year: Year, around: Around, { lang, currency }: { lang: Lang; currency: string }): Order[] {
  const { now, items, levels, held } = year, home = year.buyers.filter((one) => !one.trade), full = items.filter((one) => (levels.get(one.id) ?? 0) > 6), tax = held.order[0]?.lines[0]?.tax ?? '0'
  let paper = Math.max(0, ...held.order.map((one) => Number(/^[A-Z](\d+)$/.exec(one.number)?.[1] ?? 0)))
  const line = (item: Pick<Item, 'id' | 'name' | 'price'>, count: number, n: number): OrderLine => ({ id: `l${n + 1}`, words: item.name, count, price: item.price, tax, stock: item.id })
  const draft = (id: string, mark: string, part: Pick<Order, 'who' | 'lines' | 'by' | 'at'> & Partial<Order>): Order => ({ id, number: `${mark}${++paper}`, taxIn: true, currency, state: 'draft', steps: [], ...part })
  const web = WEB.map(([ago, buyer, ...counts], n) => { const who = home[buyer]!; return draft(`w-new-${n + 1}`, 'W', { who: who.name, row: who.id, lines: counts.map((count, k) => line(full[(n * 31 + k * 17 + 3) % full.length]!, count, k)), from: 'web', place: `${12 + n * 9} Mill Lane, ${who.town}`, by: 'pip', at: now - ago * HOUR }) })
  const asked = ASKED.map(([step, ago, buyer, by, title, note], n) => { const who = home[buyer]!, at = now - ago * HOUR; return draft(`ask-${n + 1}`, 'T', { who: who.name, row: who.id, lines: [], ...(say(lang, note) ? { note: say(lang, note) } : {}), from: 'chat', by, at, quote: { step, title: say(lang, title), at, ...ASKS[n] } }) })
  const quotes = around.quotes.filter((one) => !one.order).map((one) => {
    const step = one.state === 'over' ? 'sent' as const : one.state === 'draft' ? 'talk' as const : one.state
    return draft(`o-${one.id}`, 'T', { who: one.who, row: one.row, by: one.by, at: one.at, from: 'trade', lines: one.lines.map((each, n) => line({ id: each.product, name: each.words, price: each.price }, each.count, n)), ...(one.off ? { off: { percent: String(one.off) } } : {}), quote: { step, until: one.until, ...(step === 'talk' ? {} : { told: one.at }), ...(one.why ? { why: one.why } : {}), at: step === 'no' ? Math.min(now, midnight(one.at, 3) + 15 * HOUR) : one.at } })
  })
  // One quote is still talked about: nobody knows yet what its last thing costs.
  const open = quotes.find((one) => one.quote?.step === 'talk' && one.lines.length > 1) ?? quotes.find((one) => one.quote?.step === 'talk'); if (open) open.lines = open.lines.map((one, n) => (n === open.lines.length - 1 ? { ...one, price: 0 } : one))
  const agreed = new Map(around.quotes.flatMap((one) => (one.order ? [[one.order, one] as const] : [])))
  return [...held.order.map((one) => { const from = agreed.get(one.id); return from ? { ...one, quote: { step: 'yes' as const, until: from.until, told: from.at, at: one.at } } : one }), ...quotes, ...asked, ...web]
}
/** What customers said some days after a sale, from those who agreed to be asked: how good, and their words. Nothing: they have not answered. */
const SAID: [score?: number, words?: Both][] = [[5, ['It fits as if it was made for the room', 'Vừa phòng như đặt riêng']], [4], [2, ['There is a scratch on one side', 'Một bên bị trầy']], [], [5, ['Lovely, and the people in the shop took their time', 'Rất ưng, nhân viên tư vấn kỹ']], [5], [3, ['Nice, but the colour is darker than on the picture', 'Đẹp, nhưng màu tối hơn trong ảnh']], [], [4], [1, ['It was damaged when I opened the box', 'Mở hộp ra thì đã bị hỏng']], [5, ['We are coming back for the chairs', 'Mình sẽ quay lại mua ghế']], [4], [], [5]]
export function askedOf(orders: Order[], mayAsk: (row: string) => boolean, { lang, now }: { lang: Lang; now: number }): Order[] {
  const DAY = 24 * HOUR, over = (one: Order) => (one.state === 'over' && one.row && !one.market && !one.back?.length && mayAsk(one.row) ? one.steps.findLast((step) => step.to === 'over')?.at ?? one.at : 0), had = new Set<string>(), out = new Map<string, Order>()
  for (const one of orders.filter((each) => now - over(each) > 6 * DAY && now - over(each) < 60 * DAY).sort((a, z) => over(z) - over(a))) {
    const said = SAID[out.size]; if (!said) break
    if (had.has(one.row!)) continue
    had.add(one.row!); const at = over(one) + 2 * DAY + 3 * HOUR, [score, words] = said
    out.set(one.id, { ...one, asked: { key: `how-was-it-${one.id}`.padEnd(24, '-'), by: one.by, at, ...(score ? { score, got: Math.min(now - HOUR, at + (3 + out.size * 5) * HOUR), ...(words ? { words: say(lang, words) } : {}) } : {}) } })
  }
  return orders.map((one) => out.get(one.id) ?? one)
}
