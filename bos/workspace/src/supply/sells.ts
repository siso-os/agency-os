// origin: a partner's drafts for a sale beyond the shelf, taken over and told again for the box. What a confirmed order lacks and only a supplier has is written down
// as a purchase that hangs on the order, in the minute after the yes to the customer. It waits for a yes of its own: nothing is ordered by itself.
import type { Box } from '../base/box.ts'
import { newId, type Buy, type BuyLine, type Order, type SellsFrom } from '../base/model.ts'
import { rowName } from '../base/links.ts'
import { cancel, today, writeBuy } from '../buying/acts.ts'
import { keptFor } from '../stock/goods.ts'
import { leftOf } from '../order-rules/api.ts'
import { homeOf, lotsOf, stockOf } from '../stock/stock.ts'
/** The product a joined one now is, for those that read a supplier's line (`supply/shares.ts`). */
export { homeOf }
import { sellable } from '../stock/word.ts'
import { lastFrom, offersIn, offersToBuy, pickFrom, tidy, type Here, type TheirOffer } from './theirs.ts'

/** Who said yes to the order: the draft stands in their name. */
const yesBy = (order: Order) => order.steps.findLast((one) => one.to === 'confirmed')?.by ?? order.by
const isOpen = (buy: Buy) => !!buy.sells && buy.state === 'draft' && !buy.placed
/** Since when this shop has a purchase written for whatever it sells beyond its stock, the counter included. Nothing: it does not. What was sold before is left alone. */
const shortSince = (here: Here): number | undefined => here.one('house', 'house')?.sellingPolicy?.buyShort || undefined
/** A draft this file wrote for a sale beyond the stock. What a seller bought for one sale (`orders/buy-for-sale.ts`) has `sells` too, but it is theirs: never changed here. */
const isShort = (buy: Buy) => !!buy.sells?.itself
/** The row and its table when it is sold from a supplier by itself: counted here, and nobody said never. */
function byItself(here: Here, id: string) {
  const row = here.one('row', id), table = row && here.one('table', row.table)
  return row && !row.bin && table && stockOf(table) && row.theirs !== 'never' && (row.theirs || here.one('house', 'house')?.sellsTheirs || shortSince(here)) ? { row, table } : undefined
}
/** A line a seller asked for by hand, of something that is not bought by itself: a product that still waits for a yes, or one nobody counts here.
 *  It stands as long as its sale does, or what a customer paid for would never be ordered and nobody would hear of it. */
function byHand(here: Here, buy: Buy, stock: string): boolean {
  const order = buy.order ? here.one('order', buy.order) : undefined; if (order?.state !== 'confirmed') return false
  const waits = order.lines.find((one) => stock === `proposal:${one.id}`); if (waits) return here.one('productProposal', waits.id)?.state === 'pending'
  const row = here.one('row', homeOf(here, stock))
  return !!row && !row.bin && row.theirs !== 'never' && !byItself(here, row.id) && order.lines.some((one) => one.stock === stock)
}
type Lack = { order: Order; row: string; n: number; offers: TheirOffer[] }
/** The same for a shop that buys whatever it sold short: also what left before it was here, as the stock itself says (`lots.ts` `open`). So goods that came by a receipt typed
 *  by hand, a return and a cancelled sale count by themselves. What is ordered already, or stands on a purchase typed by hand, is not asked for twice: it goes to the
 *  oldest sale first, as the goods will. A sale whose seller bought for it is left alone whole, or its goods would be bought twice. `short`: every order that still waits for goods, ordered or not. */
function lacksSince(here: Here, since: number, now: number): { lacks: Lack[]; short: ReadonlySet<string> } {
  const coming = new Map<string, number>(), short = new Set<string>(), bought = new Set<string>(), found: Omit<Lack, 'offers'>[] = [], key = (order: string, row: string) => `${order} ${row}`
  for (const buy of here.all('buy')) {
    if (buy.order && buy.sells && !isShort(buy)) bought.add(buy.order)
    if (buy.state !== 'draft' || (isOpen(buy) && isShort(buy)) || (buy.night && !buy.placed)) continue
    for (const line of buy.lines) { const row = homeOf(here, line.stock), to = buy.order ? key(buy.order, row) : row; coming.set(to, tidy((coming.get(to) ?? 0) + line.count)) }
  }
  const take = (from: string, n: number) => { const had = coming.get(from) ?? 0, some = Math.min(had, n); if (some > 0) coming.set(from, tidy(had - some)); return tidy(n - some) }
  const add = (order: Order, row: string, n: number) => { if (order.supplierBuys?.length || bought.has(order.id)) return; const had = found.find((one) => one.order.id === order.id && one.row === row); if (had) had.n = tidy(had.n + n); else found.push({ order, row, n }) }
  for (const id of new Set(here.all('trip').flatMap((one) => (one.do === 'out' && one.order && one.at >= since ? [one.row] : [])))) {
    const its = byItself(here, id); if (!its) continue
    for (const { trip, n } of lotsOf(here, its.table, its.row)?.open ?? []) {
      const order = here.one('order', trip.order), left = take(id, order ? take(key(order.id, id), n) : n)
      if (!order || trip.at < since || order.state === 'cancelled') continue
      short.add(order.id); if (left > 0) add(order, id, left)
    }
  }
  const free = new Map<string, number>()
  for (const order of here.all('order').filter((one) => one.state === 'confirmed').sort((a, z) => a.at - z.at || a.id.localeCompare(z.id))) {
    const wants = new Map<string, number>(); for (const line of order.lines) if (line.stock && line.count > 0) { const id = homeOf(here, line.stock); wants.set(id, tidy((wants.get(id) ?? 0) + line.count)) }
    for (const [id, n] of wants) {
      const its = byItself(here, id); if (!its) continue
      const has = free.get(id) ?? Math.max(0, sellable(here, its.table, its.row) ?? 0), lacks = tidy(n - keptFor(here as Box, id, order.id)), use = Math.max(0, Math.min(has, lacks)); free.set(id, tidy(has - use))
      if (lacks - use <= 0) continue
      const left = take(id, take(key(order.id, id), tidy(lacks - use))); if ((order.steps.findLast((one) => one.to === 'confirmed')?.at ?? order.at) < since) continue
      short.add(order.id); if (left > 0) add(order, id, left)
    }
  }
  const offers = found.length ? offersToBuy(here, now) : undefined
  return { lacks: found.map((one) => ({ ...one, offers: offers!.get(one.row) ?? [] })), short }
}
/** What whoever sold it may know of its goods: ordered, or here. Never from whom, nor for how much. */
function markSupplied(box: Box, short: ReadonlySet<string>): number {
  const some = new Map<string, Buy[]>(); for (const buy of box.all('buy')) if (buy.order && isShort(buy)) some.set(buy.order, [...(some.get(buy.order) ?? []), buy])
  // What did not come of one is a purchase of its own.
  for (const buy of box.all('buy')) if (buy.rest && buy.order && !isShort(buy)) some.get(buy.order)?.push(buy)
  let n = 0
  for (const [id, buys] of some) {
    const order = box.one('order', id); if (!order) continue
    const says = order.state === 'cancelled' || order.lines.every((line) => leftOf(order, line) <= 0) ? undefined : buys.some((one) => one.state === 'draft' && one.placed) ? 'ordered' : short.has(id) ? undefined : 'here'
    if (order.supplied !== says) { box.patch('order', id, { supplied: says }); n += 1 }
  }
  return n
}
/** What confirmed orders still lack of things that are sold from a supplier, the oldest order first: neither kept for them, nor free on the shelf, nor on its way already. */
export function lacksOf(here: Here, now: number): Lack[] {
  const since = shortSince(here); if (since) return lacksSince(here, since, now).lacks
  const house = here.one('house', 'house'), orders = here.all('order').filter((one) => one.state === 'confirmed').sort((a, z) => a.at - z.at || a.id.localeCompare(z.id)); if (!orders.length || (!house?.sellsTheirs && !here.all('row').some((one) => one.theirs === 'always'))) return []
  const offers = offersIn(here, now), free = new Map<string, number>(), buys = here.all('buy'), coming = (row: string) => buys.reduce((n, one) => (one.state === 'draft' && one.placed && !one.order ? n + one.lines.reduce((sum, line) => (line.stock === row ? sum + line.count : sum), 0) : n), 0)
  return orders.flatMap((order) => {
    const wants = new Map<string, number>(); for (const line of order.lines) if (line.stock && line.count > 0) { const id = homeOf(here, line.stock); wants.set(id, tidy((wants.get(id) ?? 0) + line.count)) }
    return [...wants].flatMap(([id, n]) => {
      const its = byItself(here, id); if (!its) return []
      const { row, table } = its
      const has = free.get(id) ?? Math.max(0, sellable(here, table, row) ?? 0) + coming(id), short = tidy(n - keptFor(here as Box, id, order.id)), use = Math.max(0, Math.min(has, short)); free.set(id, tidy(has - use))
      const left = tidy(short - use); return left > 0 ? [{ order, row: id, n: left, offers: offers.get(id) ?? [] }] : []
    })
  })
}
/** Writes for each confirmed order what it lacks as a draft that hangs on it, one for each supplier that was picked. A draft waits for a yes; it follows its order until
 *  then, and goes when the order does or the goods came another way. What somebody said no to, or bought for it by hand, is left alone. Gives how many it wrote or changed.
 *  Where sellers buy for a sale by hand nothing is written by itself, unless the shop asked for that (`buyShort`). */
export function buyTheirs(box: Box, now = Date.now()): number {
  const since = shortSince(box); if (!since && box.one('house', 'house')?.settings?.rules?.buyToSell) return 0
  const all = since ? lacksSince(box, since, now) : undefined, lacks = all?.lacks ?? lacksOf(box, now), open = box.all('buy').filter((one) => isOpen(one) && (!since || isShort(one))); if (!all && !lacks.length && !open.length) return 0
  /** Nothing new is written beside these. In a shop that buys what it sold short, goods on their way are counted off already: only its own draft, or a no of somebody, stands. */
  const stands = (one: Buy) => (since ? isShort(one) && (isOpen(one) || one.state === 'off' && one.steps.at(-1)?.by !== box.me) : one.state !== 'off' || !!one.sells)
  const want = new Map(lacks.map((one) => [`${one.order.id} ${one.row}`, one.n])), by = new Map<string, { order: Order; from: TheirOffer; pick: SellsFrom; lines: BuyLine[] }>(); let n = 0
  for (const { order, row, n: count, offers } of lacks) {
    if (box.all('buy').some((one) => one.order === order.id && stands(one) && one.lines.some((line) => line.stock === row))) continue
    const picked = pickFrom(offers, count, lastFrom(box, row)); if (!picked) continue
    const key = `${order.id} ${picked.offer.seller}`, had = by.get(key) ?? { order, from: picked.offer, pick: { by: picked.by, of: picked.of }, lines: [] }
    had.lines.push({ id: newId(), stock: row, words: rowName(box, row), count, ...(picked.offer.cents === undefined ? {} : { price: picked.offer.cents }) }); by.set(key, had)
  }
  box.together(() => {
    for (const buy of open) {
      const lines = buy.lines.flatMap((line) => { const count = want.get(`${buy.order} ${line.stock}`); return count ? [count === line.count ? line : { ...line, count }] : byHand(box, buy, line.stock) ? [line] : [] })
      if (!lines.length) { cancel(box, buy.id); n += 1 } else if (lines.length !== buy.lines.length || lines.some((line, k) => line !== buy.lines[k])) { box.patch('buy', buy.id, { lines }); n += 1 }
    }
    for (const { order, from, pick, lines } of by.values()) { writeBuy(box, { from: from.seller, who: from.who, day: today(), lines, order: order.id, sells: since ? { ...pick, itself: true, sale: order.number } : pick, by: yesBy(order) }); n += 1 }
    if (all) n += markSupplied(box, all.short)
  })
  return n
}
