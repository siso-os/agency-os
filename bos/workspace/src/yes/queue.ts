// origin: siso build. Everything that waits for a yes as one queue: what it is, what it comes to, what a yes does, and what is in it. Pure: the
// screen only shows it.
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Bill, Deed, Order } from '../base/model.ts'
import { lastOf } from '../base/need.ts'
import { fold } from '../base/words.ts'
import { agree, deedWaits, isSent } from '../hands/answer.ts'
import { deedSays } from '../hands/told.ts'
import type { Ask } from '../modules.tsx'
import { askedWith } from '../money/agree.ts'
import { billSum, lineSum, minor } from '../money/sums.ts'
import { bringsBack, figuresOf, sumOf, type Sum } from '../order-rules/api.ts'
import { apart, thingIn } from '../today/board.ts'
import { isJoin, toBeRead } from './gate.ts'
import { turnSays } from './held.ts'

type Lang = 'en' | 'vi'
const DAY = 86_400_000
/** `of`: the module that asks. `held`: a deed that waits for somebody else's yes, not for this person's. */
export interface Item extends Ask { of: string; words: string; sum?: string; who?: string; deed?: Deed; held?: 'own' | 'rest'; long: boolean; /** The last moment it can wait, when that is today or gone already. */ last?: number }
/** Somebody has stood still for two days, or tomorrow it is of no use any more. */
export const isLong = (one: Pick<Ask, 'at' | 'until'>, now: number) => now - one.at > 2 * DAY || (one.until !== undefined && one.until < now + DAY)
/** What has to be answered today stands first, the earliest on top; the rest as it came, whoever waits longest first. */
const byLast = (a: Item, z: Item) => (a.last ?? Infinity) === (z.last ?? Infinity) ? 0 : (a.last ?? Infinity) - (z.last ?? Infinity)
export function queueOf(box: Box, asks: (Ask & { of: string })[], lang: Lang, now: number): { mine: Item[]; held: Item[] } {
  const item = (one: Ask & { of: string }, more: Partial<Item> = {}): Item => { const { title, sum, line } = apart(box, one), deed = box.one('deed', one.id), last = more.held ? undefined : lastOf(one, now, box.me); return { ...one, words: title, line, sum: sum ?? sumOfAsk(box, one.id), who: one.by ? box.one('person', one.by)?.name : undefined, deed, long: isLong(one, now) || last !== undefined, ...(last === undefined ? {} : { last }), ...more } }
  // What the modules ask, and every deed held for a yes, whether or not a module has spoken for it.
  // What only has to be done is agreed to by nobody.
  const said = asks.filter((one) => one.yes && !one.yes.now), there = new Set(said.map((one) => one.id)), open = box.all('deed').filter((one) => one.state === 'asks' && !!one.gates && !there.has(one.id)).sort((a, z) => a.at - z.at)
  const ask = (one: Deed) => ({ id: one.id, of: 'yes', at: one.at, by: one.by, title: deedSays(box, one, lang), line: [turnSays(box, one), one.why].filter(Boolean).join('. '), href: `#/yes/${one.id}` }), waits = (one: Deed) => deedWaits(box, one).includes(box.me)
  const yes = (deed: Deed) => ({ label: lang === 'vi' ? 'Duyệt' : 'Yes', run: () => agree(box, deed) })
  // Elsewhere the button of a cost only leads here. Here it is the yes.
  const here = (one: Ask & { of: string }) => { const deed = box.one('deed', one.id); return deed && toBeRead(deed) ? { ...one, yes: yes(deed) } : one }
  return { mine: [...said.map((one) => item(here(one))), ...open.filter(waits).map((one) => item({ ...ask(one), yes: yes(one) }))].sort(byLast), held: open.filter((one) => !waits(one)).map((one) => item(ask(one), { held: one.by === box.me ? 'own' : 'rest' })) }
}
export interface Sieve { text: string; long: boolean; of: string; by: string }
export const ALL: Sieve = { text: '', long: false, of: '', by: '' }
export function sift(items: Item[], { text, long, of, by }: Sieve): Item[] {
  const said = fold(text).split(/\s+/).filter(Boolean)
  return items.filter((one) => (!long || one.long) && (!of || one.of === of) && (!by || one.by === by) && (!said.length || said.every((word) => fold(`${one.title} ${one.line ?? ''} ${one.who ?? ''}`).includes(word))))
}
/** Several at once: never what is about money, has costs to be read or goes to a customer, and never what opens a page of its own. */
export const mayTogether = (one: Item) => !one.sum && !(one.deed && toBeRead(one.deed)) && !one.yes?.opens && !one.held && one.of !== 'posts' && !(one.deed && isSent({ ...one.deed, state: 'done' }))
/** What opens once this one is answered: the one after it, else the one before. */
export function nextTo(items: Pick<Item, 'id'>[], id: string): string | undefined { const at = items.findIndex((one) => one.id === id); return at < 0 ? items[0]?.id : (items[at + 1] ?? items[at - 1])?.id }

export interface Lines { /** It is several bills under one question, a line each. */ bills?: true; /** It is what comes back of a sale, and why. */ back?: string; lines: { id: string; words: string; count: number; price: number; cents: number; note?: string }[]; off: number; /** Only when it comes on top. */ tax: number; all: number; currency: string }
const fromSum = (of: Pick<Order | Bill, 'lines' | 'currency' | 'taxIn'>, sum: Sum): Lines => ({ lines: of.lines.map((one, n) => { const line = sum.lines[n]!; return { id: one.id, words: one.words, count: one.count, price: one.price, cents: line.full - line.cut, ...('note' in one && one.note ? { note: one.note } : {}) } }), off: sum.lines.reduce((n, one) => n + one.share, 0), tax: of.taxIn ? 0 : sum.tax, all: sum.all, currency: of.currency })
/** The order a lower price is asked for ("price <id>"). The question is about its prices, so an owner sees every line of it. */
const lowOrder = (box: Pick<Box, 'one'>, id: string): Order | undefined => { const one = id.startsWith('price ') ? box.one('priceException', id.slice(6)) : undefined; return one?.forOrder ? box.one('order', one.forOrder) : undefined }
/** What a question of ours about money comes to, where its name is no order's and no bill's. With a sum it is never answered in a heap. */
function sumOfAsk(box: Pick<Box, 'one'>, id: string): string | undefined {
  const order = lowOrder(box, id), three = id.startsWith('three ') ? box.one('triOffset', id.slice(6)) : undefined
  return order ? minor(sumOf(order).all, order.currency) : three && minor(three.cents, three.currency)
}
/** Each line beside what it is listed at, the least it may go for and what it cost: what an owner weighs before they let it go cheaper. */
function lowLines(box: Pick<Box, 'one' | 'all'>, order: Order): Lines {
  const vi = box.one('house', 'house')?.lang === 'vi', is = fromSum(order, sumOf(order)), parts = figuresOf(box, order), sum = (n: number) => minor(n, order.currency)
  return { ...is, lines: is.lines.map((line, n) => { const { price, net, list, least, cost } = parts[n]!; return { ...line, note: [list === undefined ? '' : `${vi ? 'Niêm yết' : 'List'} ${sum(list)}`, net === price ? '' : `${vi ? 'chưa thuế' : 'without tax'} ${sum(net)}`, least === undefined ? '' : `${vi ? 'thấp nhất' : 'lowest'} ${sum(least)}`, cost === undefined ? '' : `${vi ? 'giá vốn' : 'cost'} ${sum(cost)}`].filter(Boolean).join(' · ') } }) }
}
/** The order or the invoice it is about, line by line, as it would stand. */
export function linesIn(box: Pick<Box, 'one' | 'all'>, id: string): { of: 'order' | 'bill'; thing: Order | Bill; lines: Lines } | undefined {
  const deed = box.one('deed', id)
  // Two customers put together: which order comes first in the step says nothing.
  if (deed && isJoin(deed.changes)) return undefined
  const change = deed?.changes.find((one) => one.of === 'order' || one.of === 'bill'), order = change?.of === 'order' ? ((change.now ?? change.was) as Order) : box.one('order', thingIn(id)), bill = change?.of === 'bill' ? ((change.now ?? change.was) as Bill) : box.one('bill', id)
  const low = lowOrder(box, id)
  if (low) return { of: 'order', thing: low, lines: lowLines(box, low) }
  const back = change?.of === 'order' ? bringsBack(change.was as Order | null, change.now as Order | null) : undefined
  if (order && back) return { of: 'order', thing: order, lines: { back: back.why, lines: back.lines.map(({ id, words, count, price, cents }) => ({ id, words, count, price, cents })), off: 0, tax: 0, all: back.all, currency: order.currency } }
  if (order) return { of: 'order', thing: order, lines: fromSum(order, sumOf(order)) }
  if (!bill) return undefined
  const run = change ? [bill] : askedWith(box, bill)
  if (run.length > 1) { const lines = run.map((one) => { const cents = billSum(one).all; return { id: one.id, words: one.who, count: 1, price: cents, cents, note: one.number } }); return { of: 'bill', thing: bill, lines: { bills: true, lines, off: 0, tax: 0, all: lines.reduce((n, one) => n + one.cents, 0), currency: bill.currency } } }
  const rich = bill.off || bill.taxIn || bill.lines.some((one) => one.off || one.tax !== undefined), sum = billSum(bill)
  return { of: 'bill', thing: bill, lines: rich ? fromSum(bill, sumOf({ ...bill, lines: bill.lines.map((one) => ({ ...one, tax: one.tax ?? bill.tax })) })) : { lines: bill.lines.map((one) => ({ id: one.id, words: one.words, count: one.count, price: one.price, cents: lineSum(one) })), off: 0, tax: sum.tax, all: sum.all, currency: bill.currency } }
}

const DOES: Record<string, [en: string, vi: string]> = {
  sent: ['It goes out at once, and what went out cannot be called back.', 'Gửi đi ngay, và đã gửi thì không gọi lại được.'],
  deed: ['It is done at once. You can still take it back afterwards.', 'Được làm ngay. Sau đó bạn vẫn rút lại được.'],
  draft: ['The order is confirmed, and what it needs is kept for it on the shelf.', 'Đơn được xác nhận, hàng trên kệ được giữ cho đơn này.'],
  confirmed: ['The order stands with those to hand over.', 'Đơn chuyển sang nhóm cần giao.'],
  ready: ['The order is theirs, and what was kept for it leaves the shelf.', 'Đơn đã giao, hàng giữ cho đơn được trừ khỏi kệ.'],
  money: ['It may be paid.', 'Khoản này được phép trả.'],
  leave: ['The days are free, and {who} is told.', 'Những ngày này được nghỉ, {who} sẽ được báo.'],
  week: ['The week is agreed, and {who} is told.', 'Tuần làm việc được duyệt, {who} sẽ được báo.'],
  rota: ['The shift changes hands.', 'Ca làm được đổi người.'],
  outside: ['The time is theirs, and it stands in the calendar.', 'Giờ đó là của họ, và nằm trong lịch.'],
  posts: ['It is ready to go out at its hour, with the price as it stands now.', 'Bài sẵn sàng lên đúng giờ, giá giữ như lúc này.'],
  words: ['The words stand on the product at once.', 'Mô tả lên sản phẩm ngay.'],
  price: ['They may confirm this order at these prices, once. A lower price or more pieces has to be asked again.', 'Họ được xác nhận đơn này với đúng các giá này, một lần. Giá thấp hơn hoặc nhiều hàng hơn phải xin lại.'],
  three: ['Both debts go down by this sum at once, and no money moves. An owner can undo it.', 'Hai khoản nợ giảm ngay số tiền này, không có tiền chuyển đi. Chủ có thể huỷ sau.'],
  job: ['The work goes on from here.', 'Công việc được làm tiếp.'],
}
/** One sentence for what a yes does. Nothing when that is plain from the button. */
export function ifYes(box: Box, item: Item, lang: Lang): string | undefined {
  const { deed } = item, say = (key: string) => DOES[key]![lang === 'vi' ? 1 : 0].replace('{who}', called(box.one('person', item.by), lang) || (lang === 'vi' ? 'họ' : 'whoever asked'))
  if (deed) { const more = (deed.needs ?? 1) - (deed.yes?.length ?? 0) - 1; return more > 0 ? (lang === 'vi' ? `Còn cần thêm ${more} người duyệt nữa thì mới làm.` : `It is done once ${more} more ${more === 1 ? 'person has' : 'people have'} said yes.`) : say(isSent({ ...deed, state: 'done' }) ? 'sent' : 'deed') }
  if (lowOrder(box, item.id)) return say('price')
  if (item.id.startsWith('three ')) return say('three')
  const order = box.one('order', thingIn(item.id))
  return order ? (DOES[order.state] ? say(order.state) : undefined) : box.one('bill', item.id) ? say('money') : box.one('leave', item.id) ? say('leave') : box.one('week', item.id) ? say('week') : box.one('job', item.id) ? say('job') : DOES[item.of] && !item.yes?.opens ? say(item.of) : undefined
}
/** Several answered at once: how many went, and the first that did not. */
export function tally(out: { ok: boolean }[]): { went: number; left: number } { const went = out.filter((one) => one.ok).length; return { went, left: out.length - went } }
