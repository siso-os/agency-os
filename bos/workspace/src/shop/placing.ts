// origin: siso build. Placing an order: what a shopper filled in, what is wrong with it, what it comes to, and the order that is written down.
// Everything is worked out from the store at this moment; what the page sent only says which things, how many, where to and how it is paid.
import type { Box } from '../base/box.ts'
import type { Came, Off, Order, OrderLine, Placed, Site } from '../base/model.ts'
import { newKey } from '../doors/keys.ts'
import { addressOk, EMAIL, said, talkOf, tell, unknown } from '../booking/book.ts'
import { bring } from '../order-rules/acts.ts'
import { newLine, newOrder } from '../order-rules/new.ts'
import { sumOf, type Sum } from '../order-rules/order.ts'
import { daysOf as daysToWait, holdFor } from '../order-rules/waits.ts'
import { lineFor } from '../till/goods.ts'
import { ONCE } from '../server/once.ts'
import { ruleFor } from '../trade/terms.ts'
import { firmOf, lacksOf } from '../trade/terms.ts'
import { setBuyer } from '../trade/terms.ts'
import type { PromoResult } from '../goods-prices/promos.ts'
import { dayAt } from '../shop-brand/rewards.ts'
import { nextDay } from './perks.ts'
import { sayPerk } from './ui/perks/words.ts'
import type { Basket } from './lib/cart.ts'
import { sayOf } from '../shop-brand/front.ts'
import { allocateDiscount, codDue, currency as isoCurrency, minor, saleDay } from '../shop-rules/index.ts'
import { arrival, costOf, waysHere } from './lib/delivery.ts'
import { money, t } from './lib/i18n.ts'
import { own, shop, type Lang } from './lib/now.ts'
import type { Pay, Place, Way } from './settings.ts'

export interface Filled { name: string; phone: string; email: string; way: string; place: string; street: string; ward: string; city: string; post: string; pay: string; note: string; /** A name for this order, so that one sent twice counts once. */ once: string; /** What it came to on the page they said yes to, and what was in it. */ seen: string; goods: string; /** What an invoice calls their firm, where we do not know it yet. */ firm: string; tax: string; firmAt: string; /** A code for money off, as they typed it. */ promo: string; /** "yes": they want our letters too. One mail still asks whether it was them. */ letters: string }
export const FIELDS = ['name', 'phone', 'email', 'way', 'place', 'street', 'ward', 'city', 'post', 'pay', 'note', 'once', 'seen', 'goods', 'firm', 'tax', 'firmAt', 'promo', 'letters'] as const
const LONG: Partial<Record<keyof Filled, number>> = { name: 80, phone: 24, email: 120, street: 200, ward: 80, city: 80, post: 16, note: 500, goods: 4000, firm: 160, tax: 24, firmAt: 240, promo: 32, letters: 3 }
export type Wrong = 'name' | 'phone' | 'email' | 'street' | 'city' | 'pay' | 'firm' | 'tax' | 'firmAt' | 'promo'

/** A shop that says nothing about bringing things still takes an order: how it comes is agreed on. */
const TALK: Way = { id: 'talk', name: {} }
export const wayName = (lang: Lang, way: Way) => own(way.name, lang) || t(lang, 'wayTalk')
export const waysToGo = (): Way[] => { const all = waysHere(); return all.length ? all : [TALK] }
/** Card payment is offered only once Stripe is connected. */
export const paysHere = (): Pay[] => { const { set: { pays, bank, scan }, cardOn } = shop(), can = (one: Pay) => (one === 'transfer' ? !!(bank?.trim() || scan) : one === 'card' ? !!cardOn : one === 'delivery'); const all = (pays ?? (cardOn ? ['card', 'delivery', 'transfer'] : ['delivery', 'transfer'])).filter(can); return all.length ? all : ['delivery'] }
export const doors = (): Place[] => (shop().set.places ?? []).filter((one) => !one.store)

/** What the form brought, cut to size. What it did not bring stands as the shop would choose it. */
export function readFilled(form: URLSearchParams): Filled {
  const one = Object.fromEntries(FIELDS.map((name) => [name, (form.get(name) ?? '').replace(name === 'note' ? /[^\S\n]+/g : /\s+/g, ' ').trim().slice(0, LONG[name] ?? 64)])) as unknown as Filled, ways = waysToGo(), pays = paysHere(), places = doors(), { set, area } = shop(), near = set.areas?.[area]?.place
  const [way = '', place = ''] = one.way.split(':'), found = ways.find((each) => each.id === way) ?? ways[0]!
  const { firm } = shop()
  return { ...one, ...(firm ? { firm: one.firm || firm.name, tax: one.tax || firm.tax, firmAt: one.firmAt || firm.place } : {}), way: found.id, place: found.pickup ? (places.find((each) => each.id === (place || one.place || near)) ?? places[0])?.id ?? '' : '', pay: pays.includes(one.pay as Pay) ? one.pay : pays.length === 1 ? pays[0]! : '', once: ONCE.test(one.once) ? one.once : shop().once }
}
export const wayOf = (one: Filled): Way => waysToGo().find((each) => each.id === one.way) ?? waysToGo()[0]!
export const wrongIn = (one: Filled): Wrong[] => {
  const home = !wayOf(one).pickup, no = shop().firm ? lacksOf({ name: one.firm, tax: one.tax, place: one.firmAt }) : []
  return [(one.name.match(/\p{L}/gu)?.length ?? 0) < 2 && 'name', !addressOk(one.phone) && 'phone', !!one.email && !EMAIL.test(one.email) && 'email', home && one.street.length < 3 && 'street', home && one.city.length < 2 && 'city', !one.pay && 'pay', no.includes('name') && 'firm', (no.includes('tax') || no.includes('taxWrong')) && 'tax', no.includes('place') && 'firmAt'].filter((each): each is Wrong => !!each)
}
/** Where it goes, on one line. */
export const toLine = (one: Filled): string => [one.street, one.ward, [one.city, one.post].filter(Boolean).join(' ')].filter(Boolean).join(', ')

export interface Due { lines: OrderLine[]; sum: Sum; /** What they took for points or a promo code. */ off?: Off; promo?: { code: string; cents: number }; /** Nothing: it is told when the order is confirmed. */ fee?: number; all: number; taxIn: boolean }
/** What it comes to, brought this way: the same sum on the page and in the book. */
export function dueOf(basket: Basket, way: Way | undefined, promo?: { code: string; cents: number }): Due {
  const { house } = shop(), taxIn = house.till?.taxIn !== false, fee = way ? costOf(way, basket.goods) : 0
  const lines = [...basket.lines.map((one): OrderLine => ({ ...lineFor({ id: one.id, name: [one.product.name, one.variant.label].filter(Boolean).join(', '), tax: one.variant.tax, group: '', codes: [], weighed: false, ...(one.variant.piece && one.variant.stock ? { piece: one.variant.piece, stock: one.variant.stock } : {}), ...(one.variant.note ? { fault: one.variant.note } : {}) }, one.qty, one.variant.price!), ...(one.percent ? { off: { percent: one.percent } } : {}) })), ...(way && fee ? [newLine({ words: `${t(house.lang, 'delivery')}: ${wayName(house.lang, way)}`, price: fee }, house.till?.tax ?? '0')] : [])]
  const offCents = (basket.gift?.cents ?? 0) + (promo?.cents ?? 0)
  const off: Off | undefined = offCents > 0 ? { cents: offCents } : undefined, sum = sumOf({ lines, ...(off ? { off } : {}), taxIn })
  return { lines, sum, ...(off ? { off } : {}), ...(promo ? { promo } : {}), ...(fee === undefined ? {} : { fee }), all: sum.all, taxIn }
}
/** What the code they typed takes off the goods, or why it does not. `early`: they are still filling in who they are. */
export function codeOf(basket: Basket, one: Filled, early = false): PromoResult | undefined {
  const { code, buyer } = shop(); if (!code || !one.promo) return undefined
  const { lines, taxIn } = dueOf(basket, wayOf(one)); return code(one.promo, lines.slice(0, basket.lines.length), taxIn, [buyer, one.email, one.phone], early)
}
/** What it comes to with their code, where that holds. */
export const dueBy = (basket: Basket, one: Filled, early = false): Due => { const off = codeOf(basket, one, early); return dueOf(basket, wayOf(one), off?.ok ? { code: off.code, cents: off.cents } : undefined) }
/** When it comes, said on the day it is ordered. */
export const daysOf = (lang: Lang, way: Way): string => { const { now, set, zone } = shop(); return way.days ? arrival(lang, now, way.days, set.closes ?? 18, zone).days : '' }

/** Verifies checkout totals, discounts, currency, business sale day and COD math against shop-rules before persisting. */
export function validCheckout(due: Due, pay: string, code: string, at: number, zone: string): boolean {
  try {
    isoCurrency(code)
    if (zone?.trim()) saleDay(new Date(at).toISOString(), zone)
    if (!due.lines.length) return false
    const lineWorths: bigint[] = []
    for (const [i, line] of due.lines.entries()) {
      if (!Number.isSafeInteger(line.price) || !Number.isFinite(line.count) || line.count <= 0) return false
      minor(BigInt(line.price))
      const row = due.sum.lines[i]
      if (!row || !Number.isSafeInteger(row.full) || !Number.isSafeInteger(row.cut)) return false
      lineWorths.push(minor(BigInt(row.full - row.cut)))
    }
    if (due.off && 'cents' in due.off) {
      if (!Number.isSafeInteger(due.off.cents)) return false
      allocateDiscount(minor(BigInt(due.off.cents)), lineWorths)
    }
    if (due.fee !== undefined) {
      if (!Number.isSafeInteger(due.fee)) return false
      minor(BigInt(due.fee))
    }
    if (!Number.isSafeInteger(due.all)) return false
    const allMinor = minor(BigInt(due.all))
    if (pay === 'delivery' && due.fee !== undefined) {
      const feeMinor = minor(BigInt(due.fee))
      const goodsMinor = minor(allMinor - feeMinor)
      if (codDue(goodsMinor, 0n, feeMinor) !== allMinor) return false
    }
    return true
  } catch {
    return false
  }
}

/** Writes the order down: it stands in the book, its goods are kept for it, and whoever answers customers hears of it. */
/** `after`: the order this one comes again from: it goes where that one went. */
export function place(box: Box, site: Site, basket: Basket, one: Filled, lang: Lang, after?: Order, came?: Came): Order {
  const way = wayOf(one), due = dueBy(basket, one), now = shop().now, ours = shop().house.lang, door = doors().find((each) => each.id === one.place), to = after ? after.placed!.to ?? '' : way.pickup ? (door ? [own(door.name, ours), door.address].filter(Boolean).join(', ') : '') : toLine(one), contact = { name: one.name, phone: one.phone, ...(one.email ? { email: one.email } : {}), ...(came ? { came } : {}) }
  const { purse, zone } = shop(), { gift, again } = basket, next = again ? nextDay(after?.placed?.again?.next ?? dayAt(now, zone), again, dayAt(now, zone)) : ''
  if (!validCheckout(due, one.pay, shop().house.currency, now, zone)) throw new RangeError('Invalid checkout totals')
  const count = basket.count, note = [after ? sayPerk(ours, 'after', { n: after.number }) : '', again ? sayPerk(ours, 'againNote', { n: again, day: next }) : '', gift ? sayPerk(ours, 'giftNote', { name: sayOf(gift.name, ours), n: gift.points }) : '', `${t(ours, 'webOrder')}. ${wayName(ours, way)}${to ? `: ${to}` : ''}`, `${t(ours, 'phone')}: ${one.phone}${one.email ? `, ${one.email}` : ''}`, payWords(ours, one.pay as Pay, !!way.pickup), due.fee === undefined ? t(ours, 'tellFee') : '', one.note ? `“${one.note}”` : ''].filter(Boolean).join('\n')
  let order!: Order
  box.together(() => {
    // Where their firm is, they say themselves here: the part they pay ahead is the one we asked of them before that.
    const { buyer, firm } = shop(), ahead = ruleFor(box, shop().buyer)?.percent; if (buyer && firm) setBuyer(box, buyer, { firm: firmOf({ name: one.firm, tax: one.tax, place: one.firmAt }) })
    const thread = talkOf(box, contact, now), by = box.one('person', site.by) ? site.by : box.me, days = daysOf(lang, way)
    const placed: Placed = { way: way.id, ...(way.pickup ? { pickup: true } : {}), ...(to ? { to } : {}), phone: one.phone, ...(one.email ? { email: one.email } : {}), pay: one.pay as Pay, lang, thread: thread.id, ...(site.shop?.slug ? { shop: site.id } : {}), ...(due.fee === undefined ? { later: true } : { buyerFee: due.fee }), ...(days ? { days } : {}), ...(purse?.key ? { card: purse.key } : {}), ...(gift ? { gift: { id: gift.id, points: gift.points } } : {}), ...(again ? { again: { weeks: again, next } } : {}) }
    order = box.put('order', newOrder(box, { who: one.name, ...((shop().buyer ?? thread.row) ? { row: shop().buyer ?? thread.row } : {}), lines: due.lines, ...(due.off ? { off: due.off } : {}), ...(due.promo ? { promo: due.promo } : {}), taxIn: due.taxIn, currency: shop().house.currency, note, ...(ahead ? { ahead } : {}), web: { key: newKey(), by, at: now }, placed, from: 'web', ...(came ? { came } : {}), ...(to && !way.pickup ? { place: to } : {}), by, at: now }))
    if (shop().set.asks) holdFor(box, order.id, daysToWait(shop().set.asks), now); else bring(box, order.id, 'confirmed')
    order = box.one('order', order.id)!
    const words = `${t(ours, 'webOrder')} ${order.number}: ${t(ours, 'basketCount', { n: count })}, ${money(ours, due.all)}`
    said(box, thread, [words, unknown(thread, contact), one.note].filter(Boolean).join('\n'), now, { ours: !one.note })
    tell(box, thread.whose ?? by, words, thread.id, now)
  })
  return order
}
export const payWords = (lang: Lang, pay: Pay, pickup: boolean) => t(lang, pay === 'transfer' ? 'payTransfer' : pay === 'card' ? 'payCard' : pickup ? 'payThere' : 'payHome')
