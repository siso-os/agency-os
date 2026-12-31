import { approvedBy, atSubmit, balanceAfter, pendingBalance, submitted, type Consent } from './credit.ts'
import { quoteStop, quoteDay } from '../order-rules/quotes.ts'
// origin: siso build. What a customer does on their own page: says yes to the quote they read, signs what was agreed, orders again. Each is asked here
// once more, whatever the page they pressed it on said: whose it is, whether it still holds, and what it costs today. They name things and how many, and
// never a price.
import type { Box } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import type { BuyerPerson, Order, OrderState, Person, QuoteVersion } from '../base/model.ts'
import { overLimit } from '../debts/limit.ts'
import { billFor, bring, keepersOf } from '../order-rules/acts.ts'
import { newLine, newOrder } from '../order-rules/new.ts'
import { mayBe, sumOf, worthOf, type Stop } from '../order-rules/order.ts'
import { tillOf } from '../order-rules/pay.ts'
import { oursOf } from '../print/sheet.ts'
import { goodsOf, lineFor } from '../till/goods.ts'
import { newId } from '../base/model.ts'
import { sign as signed } from './accord.ts'
import { needsCompanyYes, overSpend } from './company.ts'
import { lacksFor } from './kind.ts'
import { accordOf, isSold, orderOf, placesOf, pricesOf } from './mine.ts'
import { priceFor } from './price.ts'
import { isOver, laid, newest } from './versions.ts'

export type Said = 'moved' | 'gone' | 'old' | 'over' | 'closed' | 'name' | 'none' | 'yes' | 'took' | 'signed' | 'company'
const isName = (name: string) => [...name.trim()].length >= 2
/** Whoever looks after them hears of it. */
function tell(box: Box, order: Order, en: string, vi: string) { const words = box.one('house', 'house')!.lang === 'vi' ? vi : en; for (const to of keepersOf(box, order)) { const one: Person | undefined = box.one('person', to); if (one && !one.left && !one.agent) box.put('notice', { id: newId(), to, by: box.me, at: Date.now(), words: `${words} ${order.number}`, on: { of: 'order', id: order.id } }) } }
/** Yes to the version they read, and to no other. It is an order at once, but for one that takes them over what they may owe: that waits for us.
 *  When signed in as one person with a spending limit, a quote above that limit needs an internal yes from another approver in their company first
 *  (and if a newer version raises the total above what was approved, it asks for that yes again). */
export function take(box: Box, row: string, id: string, { n, name, actor }: { n: number; name: string; actor?: BuyerPerson }, now = Date.now()): Said {
  const one = box.one('order', id), last = one && newest(one), day = quoteDay(box, now)
  if (!one || !last || one.row !== row) return 'gone'
  if (one.state !== 'draft' || one.quote!.step === 'no' || one.quote!.took) return 'closed'
  if (last.n !== n) return 'old'
  if (isOver(last, day)) return 'over'
  if (quoteStop(box, { ...one, ...laid(last, day), quote: { ...one.quote!, took: { n, name, at: now } } }, day)) return 'closed'
  if (!isName(name)) return 'name'
  if (actor && overSpend(actor, last.all)) {
    const ok = !!one.company?.yes && one.company.yes.by !== actor.id && one.company.yes.total >= last.all
    if (!ok) {
      box.quietly(() => {
        box.patch('order', id, { company: { by: one.company?.by ?? actor.id, name: one.company?.name ?? actor.name, need: true, ...(one.company?.yes ? { yes: one.company.yes } : {}) } })
      })
      return 'company'
    }
  }
  const took = { n, name: name.trim(), at: now }, what = laid(last, day), next: Order = { ...one, ...what, state: 'confirmed' }
  if (mayBe({ ...one, ...what }, 'confirmed')) return 'closed'
  if (overLimit(box, [{ of: 'order', item: id, was: one, now: next }])) { box.quietly(() => { box.patch('order', id, { quote: { ...one.quote!, took } }); tell(box, one, 'They said yes, and it takes them over their limit:', 'Khách đã đồng ý, nhưng vượt hạn mức công nợ:') }); return 'took' }
  box.quietly(() => { box.patch('order', id, { ...what, quote: { ...one.quote!, step: 'yes', at: now, took } }); bring(box, id, 'confirmed'); tell(box, one, 'They said yes on their page:', 'Khách đã đồng ý trên trang của họ:') })
  return 'yes'
}
export function sign(box: Box, row: string, id: string, { seal, name, from, on }: { seal: string; name: string; from: string; on?: string }, now = Date.now()): Said {
  if (!accordOf(box, row, id)) return 'gone'
  if (!isName(name)) return 'name'
  const no = signed(box, id, { seal, name: name.trim(), from, ...(on ? { on } : {}) }, now)
  return no === 'over' ? 'over' : no === 'closed' ? 'old' : no ? 'closed' : 'signed'
}
/** An order they sent in, waiting for one of us. Orders still awaiting internal approval inside the buying company are not ready for us yet. */
export const isAsked = (one: Order) => submitted(one) && !needsCompanyYes(one)
/** One of us says yes, once: it is an order at the prices they saw, and it has its invoice. The invoice goes by the name of the order, so however often this
 *  is pressed, and by however many, there is one. It stays a draft while it could not go out: no account of ours on it, or no details of theirs. */
export function sayYes(box: Box, id: string, consent?: Consent): Stop | 'sent' | 'draft' {
  const one = box.one('order', id); if (!one || !(one.from === 'trade' && !one.quote)) return 'gone'
  if (needsCompanyYes(one)) return 'road'
  if (!isAsked(one)) return 'twice'
  const held = pendingBalance(box, one)?.held
  const approval = held ? approvedBy(box, box.me, consent) : undefined
  if (held && !approval) return 'creditLimit'
  const stop = mayBe(one, 'confirmed'); if (stop) return stop
  const house = box.one('house', 'house')!, bill = { ...billFor(box, one), id: `yes-${id}` }, state = house.payto && !lacksFor(box, bill).length ? 'sent' as const : 'draft' as const
  let no: Stop | undefined
  box.quietly(() => { no = bring(box, id, 'confirmed', undefined, approval); if (!no && !tillOf(box).order(one).bills.length) box.put('bill', { ...bill, state, ...(state === 'sent' && oursOf(house) ? { ours: oursOf(house) } : {}) }) })
  return no ?? state
}
/** On to another state, by whichever button or whoever does it for them: the yes to an order sent in is always the one that makes its invoice. */
export function onTo(box: Box, id: string, to: OrderState, why?: string): Stop | undefined {
  const one = box.one('order', id); if (!one || to !== 'confirmed' || !submitted(one)) return bring(box, id, to, why)
  const done = sayYes(box, id); return done === 'sent' || done === 'draft' ? undefined : done
}
const sawOf = (lines: Order['lines'], at: number): Order['saw'] => ({ at, prices: Object.fromEntries(lines.map((one) => [one.id, one.price])), lines })
export const MOST = 9_999, BULK_MOST = 1_000_000
/** The same things once more, so many of each, at what they pay today. It is a draft: we look at it and confirm it. `as`: said twice, it is one order. */
export function again(box: Box, row: string, id: string, { counts, seen, place, as, actor }: { counts: Map<string, number>; seen?: Map<string, number>; place?: string; as?: string; actor?: BuyerPerson }, now = Date.now()): Said | Order {
  const had = orderOf(box, row, id), was = box.one('order', id); if (!had || !was) return 'gone'
  const twice = as && box.one('order', as); if (twice) return twice.row === row ? twice : 'gone'
  const lines = was.lines.flatMap((one) => { const count = counts.get(one.id), price = one.stock && isSold(box, one.stock) ? priceFor(box, row, one.stock, now) : undefined; return price === undefined || !count || !Number.isInteger(count) || count < 1 || count > MOST ? [] : [newLine({ words: one.words, count, price, stock: one.stock! }, one.tax)] })
  if (!lines.length) return 'none'
  if (seen && had.lines.some((one) => counts.has(one.id) && one.again !== undefined && seen.has(one.id) && seen.get(one.id) !== one.again)) return 'moved'
  const to = placesOf(box, row).find((one) => one.id === place), whose = was.whose
  const draft = newOrder(box, { ...(as ? { id: as } : {}), who: rowName(box, row), row, lines, saw: sawOf(lines, now), off: undefined, taxIn: was.taxIn, currency: box.one('house', 'house')!.currency, from: 'trade', ...(whose ? { whose } : {}), ...(to ? { place: to.place, to: { name: to.who ?? to.name, ...(to.phone ? { phone: to.phone } : {}) } } : was.place ? { place: was.place, ...(was.to ? { to: was.to } : {}) } : {}) })
  const need = actor ? overSpend(actor, worthOf(draft)) : false
  const company = actor ? { by: actor.id, name: actor.name, ...(need ? { need: true } : {}) } : undefined
  let made!: Order
  box.quietly(() => {
    made = box.put('order', atSubmit(box, company ? { ...draft, company } : draft))
    if (!need) tell(box, made, 'Ordered again on their page:', 'Khách đặt lại trên trang của họ:')
  })
  return made
}
function pricedLines(box: Box, row: string, counts: Map<string, number>, seen?: Map<string, number>, most = MOST) {
  const prices = new Map(pricesOf(box, row).map((one) => [one.id, one.price])), goods = new Map(goodsOf(box).map((one) => [one.id, one])), asked = [...counts].filter(([id, count]) => prices.has(id) && Number.isInteger(count) && count >= 1 && count <= most && Number.isSafeInteger(count * prices.get(id)!))
  if (!asked.length) return 'none'
  if (seen && asked.some(([id]) => seen.get(id) !== prices.get(id))) return 'moved'
  const lines = asked.map(([id, count]) => { const good = goods.get(id); return good ? { ...lineFor(good, count, prices.get(id)!), count } : newLine({ words: rowName(box, id), count, price: prices.get(id)!, stock: id }, box.one('house', 'house')!.till?.tax) })
  return lines
}

export function previewBalance(box: Box, row: string, counts: Map<string, number>, most = MOST) {
  const lines = counts.size ? pricedLines(box, row, counts, undefined, most) : 'none', house = box.one('house', 'house')!
  const increase = typeof lines === 'string' ? 0 : sumOf({ lines, taxIn: house.till?.taxIn !== false }).all
  return balanceAfter(box, row, house.currency, increase)
}

/** An order put together from their prices. They name things, how many, and the price they read; where that is not the price any more nothing is written and they read
 *  it again. What stands on the order is our price of this moment, so it is the one they saw. */
export function send(box: Box, row: string, { counts, seen, place, note, as, most = MOST, actor }: { counts: Map<string, number>; seen: Map<string, number>; place?: string; note?: string; as?: string; most?: number; actor?: BuyerPerson }, now = Date.now()): Said | Order {
  const twice = as && box.one('order', as); if (twice) return twice.row === row ? twice : 'gone'
  const lines = pricedLines(box, row, counts, seen, most)
  if (typeof lines === 'string') return lines
  const house = box.one('house', 'house')!, to = placesOf(box, row).find((one) => one.id === place)
  const draft = newOrder(box, { ...(as ? { id: as } : {}), who: rowName(box, row), row, lines, saw: sawOf(lines, now), off: undefined, taxIn: house.till?.taxIn !== false ? true : undefined, currency: house.currency, from: 'trade', ...(note?.trim() ? { note: note.trim() } : {}), ...(to ? { place: to.place, to: { name: to.who ?? to.name, ...(to.phone ? { phone: to.phone } : {}) } } : {}) })
  const need = actor ? overSpend(actor, worthOf(draft)) : false
  const company = actor ? { by: actor.id, name: actor.name, ...(need ? { need: true } : {}) } : undefined
  let made!: Order
  box.quietly(() => {
    made = box.put('order', atSubmit(box, company ? { ...draft, company } : draft))
    if (!need) tell(box, made, 'Ordered on their page, waits for your yes:', 'Khách đặt trên trang của họ, chờ bạn đồng ý:')
  })
  return made
}
