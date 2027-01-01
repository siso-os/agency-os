// origin: siso build. The evening live of the made-up shop, half an hour in: what is shown, what people wrote under it, who paid, and who has not yet. The
// comments go through the same reading as real ones, so the orders, the shelves and the money know of them.
import { Box } from '../../base/box.ts'
import { memorySource } from '../../base/browser.ts'
import type { Held, Lang, Shown } from '../../base/model.ts'
import { take } from '../../evening/take.ts'
import { bring, pay } from '../../order-rules/acts.ts'
import { sumOf } from '../../order-rules/order.ts'
import { goodsOf } from '../../till/goods.ts'
import { say, type Both } from './words.ts'
import { dayOf, midnight } from './year.ts'

const MIN = 60_000
/** What is shown, by how its name in the store begins: a part of the price that night, and how many at most. */
const SHOWS: [id: string, off?: number, most?: number][] = [['globe-table-lamp', .2], ['banded-vase', .15, 6], ['velvet-cushion', .25], ['plush-throw'], ['copper-mugs', .1], ['striped-lamp', .2]]
/** So many minutes ago, who, and what they wrote. */
const SAID: [ago: number, who: string, words: Both][] = [
  [41, 'Ines Moreau', ['A2 x5', 'chốt A2 x5']], [40, 'Theo Brandt', ['Hello from the coast!', 'Chào cả nhà!']], [26, 'Priya Nair', ['A1 mine', 'chốt A1']], [25, 'Jonas Weber', ['how much is A3?', 'A3 giá bao nhiêu?']], [24, 'Ola Lind', ['A3 x4, A4', 'A3 x4, A4']], [23, 'Marta Silva', ['A2', 'lấy A2']],
  [14, 'Theo Brandt', ['A1 x2', 'A1 x2']], [13, 'Yuki Mori', ['A3 2 pcs please', 'lấy A3 2 cái ạ']], [12, 'Jonas Weber', ['A2 for me too', 'mình lấy A2 nhé']], [11, 'Marta Silva', ['cancel A2, sorry', 'huỷ A2 giúp mình']], [9, 'Lea Fontaine', ['A5 x40', 'A5 x40']], [6, 'Priya Nair', ['A4 as well please', 'A4 nữa nhé']], [3, 'Sam Okoro', ['A5 x2', 'A5 x2']], [2, 'Jonas Weber', ['is A6 still there?', 'A6 còn không shop?']],
]
const PAID = ['Ola Lind', 'Yuki Mori']
export function eveningShop(held: Held, { now, lang }: { now: number; lang: Lang }): Held {
  // Nor is anything shown that nobody bought for three months: a task and a yes say so of it.
  const lately = new Set((held.order ?? []).filter((one) => one.state !== 'draft' && one.at > midnight(now, -90)).flatMap((one) => one.lines.map((line) => line.stock)))
  const box = new Box(memorySource(), held), goods = goodsOf(box).filter((one) => (one.left ?? 0) > 9 + Number(box.one('row', one.id)?.values.low ?? 0) && lately.has(one.id)), me = box.me
  // What is nearly sold out that day, or would have to be bought again after it, is not shown: the next thing with enough of it takes its place, so the evening always shows as much.
  const wanted = SHOWS.map(([id]) => goods.find((one) => one.price && one.id.startsWith(id))), spare = goods.filter((one) => one.price && !wanted.includes(one))
  const shows = SHOWS.flatMap(([, off, most], n): Shown[] => { const good = wanted[n] ?? spare.shift(); return good?.price ? [{ id: `show-${n + 1}`, code: `A${n + 1}`, good: good.id, ...(off ? { price: Math.round(good.price * (1 - off) / 100) * 100 } : {}), ...(most ? { most } : {}) }] : [] })
  box.put('evening', { id: 'live', name: say(lang, ['New lamps, live', 'Đèn mới, lên live']), net: 'facebook', state: 'on', shows, said: [], minutes: 30, most: 10, began: now - 45 * MIN, by: me, at: now - 26 * 60 * MIN })
  // The one of yesterday is over, and one question under it was never answered.
  const past = midnight(now, -1), last = Math.min(now - 60 * MIN, past + 15 * 60 * MIN)
  box.put('evening', { id: 'live-last', name: say(lang, ['Cushions and throws, live', 'Gối và chăn, lên live']), net: 'instagram', state: 'over', shows: shows.slice(2, 4), said: [{ id: 'last-1', who: 'Noor Haddad', words: say(lang, ['Can the velvet cushion go in the wash?', 'Gối nhung này giặt máy được không shop?']), at: last, is: 'asks' }], minutes: 30, most: 10, began: last - 20 * MIN, ended: last + 10 * MIN, by: me, at: last - 26 * 60 * MIN })
  // The box writes down the hour of the clock; here each thing happened at its minute of the evening, one after the other.
  const when = new Map<string, number>(), mine = () => new Set(box.all('order').flatMap((one) => (one.evening ? [one.id] : []))), names = () => { const those = mine(); return [...box.all('trip').filter((one) => those.has(one.order!)).map((one) => one.id), ...box.all('payment').filter((one) => those.has(one.order!)).map((one) => one.id), ...box.all('order').filter((one) => those.has(one.id)).flatMap((one) => one.steps.map((_, n) => `${one.id} ${n}`))] }
  const at = (ago: number, act: () => void) => { act(); names().filter((name) => !when.has(name)).forEach((name, n) => when.set(name, now - ago * MIN + n)) }
  SAID.forEach(([ago, who, words], n) => { at(ago, () => { take(box, 'live', [{ id: `said-${n + 1}`, who, words: say(lang, words), at: now - ago * MIN }], now - ago * MIN) }) })
  for (const [n, who] of PAID.entries()) { const order = box.all('order').find((one) => one.evening && one.who === who); if (order) at(9 - n, () => { pay(box, { order: order.id, way: 'transfer', amount: sumOf(order).all }); box.patch('order', order.id, { evening: { ...order.evening!, told: now - (9 - n) * MIN } }) }) }
  const back = box.all('order').find((one) => one.evening && one.who === 'Marta Silva' && one.state === 'confirmed'); if (back) at(5, () => { bring(box, back.id, 'cancelled') })
  const then = <T extends { id: string; at: number }>(one: T): T => { const own = when.get(one.id); return own === undefined ? one : { ...one, at: own, ...('on' in one ? { on: dayOf(own) } : {}) } }
  return { ...held, evening: box.all('evening'), order: box.all('order').map((one) => (one.evening ? { ...one, steps: one.steps.map((step, n) => ({ ...step, at: when.get(`${one.id} ${n}`) ?? step.at })) } : one)), payment: box.all('payment').map(then), trip: box.all('trip').map(then), row: box.all('row') }
}
