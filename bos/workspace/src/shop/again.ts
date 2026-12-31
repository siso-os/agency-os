// origin: siso build. An order that comes again: on its day the same things go into the book as a new order, by the prices and the stock of that day. No money is
// taken by itself. When something is not there nothing is sent; whoever serves the customer hears it once, and it is tried again every day.
import type { Box } from '../base/box.ts'
import type { Order } from '../base/model.ts'
import { newKey } from '../doors/keys.ts'
import { said, tell } from '../booking/book.ts'
import { dayAt } from '../shop-brand/rewards.ts'
import { goodsIn } from './goods.ts'
import { basketOf } from './lib/cart.ts'
import { inShop, type Shop } from './lib/now.ts'
import { goesOn, skipAgain, stopAgain } from './perks.ts'
import { readShop } from './settings.ts'
import { faceOf, pathOf, shopOf } from './shops.ts'
import { FIELDS, place, waysToGo, type Filled } from './placing.ts'
import { sayPerk } from './ui/perks/words.ts'

/** Makes what is due, and gives how many. */
export function comeAgain(box: Box, now = Date.now()): number {
  const family = box.one('house', 'house'); if (!family) return 0
  const today = dayAt(now, family.zone), due = box.all('order').filter((one) => goesOn(one) && one.placed!.again!.next <= today && one.placed!.again!.held !== today).sort((a, z) => a.at - z.at); let made = 0
  for (const order of due) {
    const placed = order.placed!, again = placed.again!, its = shopOf(box, placed.shop), site = its?.on ? its : undefined, set = readShop(site?.shop), house = faceOf(family, set)
    const here: Shop = { house, ...(site ? { site } : {}), set, goods: goodsIn(box, set), lang: placed.lang, langs: set.langs?.length ? set.langs : [house.lang], base: pathOf(site), path: '', pic: () => undefined, cart: order.lines.flatMap((one) => (one.stock ? [{ id: one.stock, qty: one.count }] : [])), later: [], seen: [], area: 0, now, zone: house.zone, once: newKey(), again: again.weeks, ...(placed.card ? { purse: { key: placed.card } } : {}) }
    const next = site && inShop(here, () => {
      const basket = basketOf(); if (!basket.ready || basket.again !== again.weeks || !waysToGo().some((one) => one.id === placed.way)) return undefined
      const filled = { ...Object.fromEntries(FIELDS.map((name) => [name, ''])), name: order.who, phone: placed.phone, email: placed.email ?? '', way: placed.way, pay: placed.pay, once: here.once } as unknown as Filled
      let one!: Order; box.together(() => { one = place(box, site, basket, filled, placed.lang, order); box.patch('order', order.id, { placed: { ...placed, again: { ...again, then: one.id, held: undefined } } }) }); return one
    })
    if (next) { made += 1; continue }
    box.together(() => { box.patch('order', order.id, { placed: { ...placed, again: { ...again, held: today } } }); if (!again.held) hears(box, order, sayPerk(house.lang, 'cannot', { n: order.number }), now) })
  }
  return made
}
/** Whoever serves them hears of it, and it stands in their talk. */
function hears(box: Box, order: Order, words: string, now: number) { const thread = box.one('thread', order.placed!.thread); if (!thread) return; said(box, thread, words, now, { ours: true }); tell(box, thread.whose ?? order.by, words, thread.id, now) }
/** From the page of the order. */
export function change(box: Box, order: Order, what: string | null, now = Date.now()): boolean {
  let done = false
  box.together(() => {
    done = what === 'stop' ? stopAgain(box, order) : what === 'skip' ? skipAgain(box, order) : false; if (!done) return
    const lang = box.one('house', 'house')!.lang, last = box.all('order').find((one) => one.id === order.id)!, next = box.one('order', last.placed!.again!.then) ?? last
    hears(box, order, what === 'stop' ? sayPerk(lang, 'stoppedNote', { n: order.number }) : sayPerk(lang, 'skippedNote', { n: order.number, day: next.placed!.again!.next }), now)
  })
  return done
}
