// origin: a partner's drafts for a sale beyond the shelf, taken over and told again for the box. What a confirmed order lacks and only a supplier has is written down
// as a purchase that hangs on the order, in the minute after the yes to the customer. It waits for a yes of its own: nothing is ordered by itself.
import type { Box } from '../base/box.ts'
import { newId, type Buy, type BuyLine, type Order, type SellsFrom } from '../base/model.ts'
import { rowName } from '../base/links.ts'
import { cancel, today, writeBuy } from '../buying/acts.ts'
import { keptFor } from '../stock/goods.ts'
import { homeOf, stockOf } from '../stock/stock.ts'
import { sellable } from '../stock/word.ts'
import { lastFrom, offersIn, pickFrom, tidy, type Here, type TheirOffer } from './theirs.ts'

/** Who said yes to the order: the draft stands in their name. */
const yesBy = (order: Order) => order.steps.findLast((one) => one.to === 'confirmed')?.by ?? order.by
const isOpen = (buy: Buy) => !!buy.sells && buy.state === 'draft' && !buy.placed
/** The row and its table when it is sold from a supplier by itself: counted here, and nobody said never. */
function byItself(here: Here, id: string) {
  const row = here.one('row', id), table = row && here.one('table', row.table)
  return row && !row.bin && table && stockOf(table) && row.theirs !== 'never' && (row.theirs || here.one('house', 'house')?.sellsTheirs) ? { row, table } : undefined
}
/** A line a seller asked for by hand, of something that is not bought by itself: a product that still waits for a yes, or one nobody counts here.
 *  It stands as long as its sale does, or what a customer paid for would never be ordered and nobody would hear of it. */
function byHand(here: Here, buy: Buy, stock: string): boolean {
  const order = buy.order ? here.one('order', buy.order) : undefined; if (order?.state !== 'confirmed') return false
  const waits = order.lines.find((one) => stock === `proposal:${one.id}`); if (waits) return here.one('productProposal', waits.id)?.state === 'pending'
  const row = here.one('row', homeOf(here, stock))
  return !!row && !row.bin && row.theirs !== 'never' && !byItself(here, row.id) && order.lines.some((one) => one.stock === stock)
}
/** What confirmed orders still lack of things that are sold from a supplier, the oldest order first: neither kept for them, nor free on the shelf, nor on its way already. */
export function lacksOf(here: Here, now: number): { order: Order; row: string; n: number; offers: TheirOffer[] }[] {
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
 *  then, and goes when the order does or the goods came another way. What somebody said no to, or bought for it by hand, is left alone. Gives how many it wrote or changed. */
export function buyTheirs(box: Box, now = Date.now()): number {
  if (box.one('house', 'house')?.settings?.rules?.buyToSell) return 0
  const lacks = lacksOf(box, now), open = box.all('buy').filter(isOpen); if (!lacks.length && !open.length) return 0
  const want = new Map(lacks.map((one) => [`${one.order.id} ${one.row}`, one.n])), by = new Map<string, { order: Order; from: TheirOffer; pick: SellsFrom; lines: BuyLine[] }>(); let n = 0
  for (const { order, row, n: count, offers } of lacks) {
    if (box.all('buy').some((one) => one.order === order.id && (one.state !== 'off' || one.sells) && one.lines.some((line) => line.stock === row))) continue
    const picked = pickFrom(offers, count, lastFrom(box, row)); if (!picked) continue
    const key = `${order.id} ${picked.offer.seller}`, had = by.get(key) ?? { order, from: picked.offer, pick: { by: picked.by, of: picked.of }, lines: [] }
    had.lines.push({ id: newId(), stock: row, words: rowName(box, row), count, ...(picked.offer.cents === undefined ? {} : { price: picked.offer.cents }) }); by.set(key, had)
  }
  box.together(() => {
    for (const buy of open) {
      const lines = buy.lines.flatMap((line) => { const count = want.get(`${buy.order} ${line.stock}`); return count ? [count === line.count ? line : { ...line, count }] : byHand(box, buy, line.stock) ? [line] : [] })
      if (!lines.length) { cancel(box, buy.id); n += 1 } else if (lines.length !== buy.lines.length || lines.some((line, k) => line !== buy.lines[k])) { box.patch('buy', buy.id, { lines }); n += 1 }
    }
    for (const { order, from, pick, lines } of by.values()) { writeBuy(box, { from: from.seller, who: from.who, day: today(), lines, order: order.id, sells: pick, by: yesBy(order) }); n += 1 }
  })
  return n
}
