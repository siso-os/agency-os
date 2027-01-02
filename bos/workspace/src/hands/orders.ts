// origin: siso build. Orders for agents: read them, write one, bring it on and take what is paid. Every step is the one a person takes.
import type { Box } from '../base/box.ts'
import { minorDigits } from '@siso-blocks/bos'
import type { Off, Order, OrderState, PayWay } from '../base/model.ts'
import { major } from '../base/money-say.ts'
import { pay } from '../order-rules/acts.ts'
import { newLine, newOrder } from '../order-rules/new.ts'
import { NEEDS, bySoon, isLate, needOf } from '../order-rules/heaps.ts'
import { backOf, rateOf, sumOf, type Stop } from '../order-rules/api.ts'
import { potNow, tillInBites, type Till } from '../order-rules/pay.ts'
import { stopSays } from '../order-rules/say.ts'
import { dayKey } from '../fields/values.ts'
import { onTo } from '../trade/acts.ts'
import { nameOf } from '../base/links.ts'
import { openPapers, worked, type Bites } from '../base/bites.ts'
import { paperBy, Wrong } from './names.ts'

const NEXT = { confirm: 'To confirm', make: 'To make ready', hand: 'To hand over', owe: 'Not paid', spare: 'Money to give back' }, MOST = 60
const no = (stop: Stop | undefined) => { if (stop) throw new Wrong(stopSays(stop, 'en')) }
function orderWords(box: Box, order: Order, pot = potNow(box, order)): string {
  const sum = (n: number) => major(n, order.currency)
  return `${order.who || 'Nobody yet'} ${order.number}, ${order.state}${order.day ? `, due ${order.day}${order.time ? ` ${order.time}` : ''}` : ''}, ${sum(sumOf(order).all)} ${order.currency}${order.state === 'cancelled' && !pot.paid ? '' : pot.spare ? `, ${sum(pot.spare)} to give back` : pot.owes ? `, ${sum(pot.owes)} not paid` : ', paid'} (order/${order.id})`
}
/** How many wait for a step, for the page an agent begins with. */
/** What each order waits for. Every `yield` is a place where the server lets somebody's save in (`base/bites.ts`). */
const needsNow = (box: Box) => worked(box, 'needs of orders', function* (): Bites<{ order: Order; pot: ReturnType<Till['order']>; need: ReturnType<typeof needOf> }[]> {
  const papers = openPapers(box), till = yield* tillInBites(papers), out: { order: Order; pot: ReturnType<typeof till.order>; need: ReturnType<typeof needOf> }[] = []
  yield
  for (const order of papers.all('order')) { const pot = till.order(order); out.push({ order, pot, need: needOf(order, pot) }); if (out.length % 500 === 0) yield }
  return out
})
export function ordersToday(box: Box, today: string): string {
  const all = needsNow(box), late = all.filter((one) => isLate(one.order, today)).length, needs = all.map((one) => one.need)
  const some = NEEDS.flatMap((need) => { const many = needs.filter((one) => one === need).length; return many ? [`${many} ${NEXT[need].toLowerCase()}`] : [] })
  return some.length ? `Orders: ${some.join(', ')}${late ? `; ${late} late` : ''} (order)` : ''
}
export function wholeOrder(box: Box, order: Order): string {
  const sums = sumOf(order), pot = potNow(box, order), sum = (n: number) => major(n, order.currency), day = (at: number) => dayKey(at), who = (id: string) => nameOf(box)('person', id)
  return [
    `# Order ${orderWords(box, order, pot)}`,
    ...order.lines.map((one, n) => `- ${one.words}, ${one.count} x ${sum(one.price)}${one.off ? `, less ${'percent' in one.off ? `${one.off.percent}%` : sum(one.off.cents)}` : ''}, tax ${rateOf(one.tax)}%: ${sum(sums.lines[n]!.all)}${backOf(order, one.id) ? `, ${backOf(order, one.id)} came back` : ''}`),
    `Before tax ${sum(sums.net)}, tax ${sum(sums.tax)}, all ${sum(sums.all)} ${order.currency}. Paid ${sum(pot.paid)}, not paid ${sum(pot.owes)}${pot.spare ? `, too much ${sum(pot.spare)}` : ''}`,
    ...order.steps.map((one) => `${day(one.at)} ${one.to} by ${who(one.by)}${one.why ? `: ${one.why}` : ''}`),
    ...pot.entries.map((one) => `${day(one.at)} ${one.dir === 'in' ? 'paid' : 'given back'} ${sum(one.amount)}, ${one.way}, written by ${who(one.by)}${one.turns ? ', takes back a wrong one' : ''}${one.why ? `: ${one.why}` : ''}`),
    ...pot.bills.map((one) => `Invoice ${one.number}, ${one.state} (bill/${one.id})`),
    order.note ?? '',
  ].filter(Boolean).join('\n')
}
function listed(box: Box): string {
  const all = [...needsNow(box)].sort((a, z) => bySoon(a.order, z.order))
  const heaps = NEEDS.flatMap((need) => { const some = all.filter((one) => one.need === need); return some.length ? [`## ${NEXT[need]}: ${some.length}\n${some.slice(0, MOST).map((one) => orderWords(box, one.order, one.pot)).join('\n')}${some.length > MOST ? `\nand ${some.length - MOST} more` : ''}`] : [] })
  return heaps.length ? heaps.join('\n\n') : 'No order waits for anything.'
}

interface Given { order?: string; who?: string; lines?: { words: string; count?: number; price: number; off?: string; tax?: string; stock?: string }[]; off?: string; tax_in?: boolean; day?: string; note?: string; state?: OrderState; pay?: { amount?: number; way: PayWay; back?: boolean }; why?: string }
export function putOrder(box: Box, raw: Record<string, unknown>): string {
  const given = raw as Given, was = given.order ? paperBy(box, 'order', given.order) : undefined
  const writes = given.who !== undefined || !!given.lines || given.off !== undefined || given.tax_in !== undefined, more = given.day !== undefined || given.note !== undefined
  if (!was && !writes) { if (given.state || given.pay || more) throw new Wrong('Say which order: its address or its number.'); return listed(box) }
  if (was && was.state !== 'draft' && writes) no('closed')
  const currency = was?.currency ?? newOrder(box).currency, whole = (n: number | undefined, what: string) => { if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) throw new Wrong(`${what} is an amount in whole money, such as 120 or 89.50.`); return Math.round(n * 10 ** minorDigits(currency)) }
  const offOf = (said: string | undefined): Off | undefined => (!said?.trim() ? undefined : said.includes('%') ? { percent: rateOf(said) } : { cents: whole(Number(said.replace(',', '.')), 'A discount') })
  if (given.day && !/^\d{4}-\d{2}-\d{2}$/.test(given.day)) throw new Wrong(`“${given.day}” is not a day. Write it as 2026-12-24.`)
  const usual = was?.lines[0]?.tax ?? newOrder(box).lines[0]!.tax
  const lines = given.lines?.map((one) => { const stock = one.stock?.replace(/^row\//, ''); if (stock && !box.one('row', stock)) throw new Wrong(`There is no row/${stock}.`); const off = offOf(one.off); return newLine({ words: one.words.trim(), count: one.count ?? 1, price: whole(one.price, `The price of ${one.words}`), tax: one.tax === undefined ? usual : rateOf(one.tax), ...(off ? { off } : {}), ...(stock ? { stock } : {}) }) })
  const part: Partial<Order> = { ...(given.who === undefined ? {} : { who: given.who.trim(), row: undefined }), ...(lines ? { lines } : {}), ...(given.off === undefined ? {} : { off: offOf(given.off) }), ...(given.tax_in === undefined ? {} : { taxIn: given.tax_in || undefined }), ...(given.day === undefined ? {} : { day: given.day || undefined }), ...(given.note === undefined ? {} : { note: given.note || undefined }) }
  if (!was && (!part.who || !lines?.length)) throw new Wrong('Say who it is for, and at least one line with words and a price.')
  const id = was?.id ?? box.put('order', newOrder(box, part)).id
  if (was && Object.keys(part).length) box.patch('order', id, part)
  if (given.state && given.state !== box.one('order', id)!.state) no(onTo(box, id, given.state, given.state === 'cancelled' || given.state === 'draft' ? given.why : undefined))
  let took = ''
  if (given.pay) {
    const pot = potNow(box, box.one('order', id)!), back = !!given.pay.back, amount = given.pay.amount === undefined ? (back ? pot.spare : pot.owes) : whole(given.pay.amount, 'The payment')
    if (!amount) throw new Wrong(back ? 'Nothing has to go back. Say how much.' : 'Nothing is owed on it.')
    const done = pay(box, { order: id, way: given.pay.way, amount, back, why: given.why })
    if (typeof done === 'string') no(done)
    took = `${back ? 'Gave back' : 'Took'} ${major(amount, currency)} ${currency}, ${given.pay.way}. `
  }
  return `${took}${was ? (took && !writes && !given.state && !more ? '' : 'Changed ') : 'Made '}${orderWords(box, box.one('order', id)!)}`
}
