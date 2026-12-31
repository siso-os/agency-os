// origin: a partner's rule for what only a supplier has, taken over and told again for the box. A thing we have none of can be sold as long as a supplier has it
// by a list no older than a day. Who it is bought from is picked by one rule, so whoever says yes can read why: who has it, has enough, is the cheapest, brought
// it last, stands first on our lists. One switch on a product beats all of it. Pure.
import type { Box } from '../base/box.ts'
import type { House, Row, SellsFrom, Supply } from '../base/model.ts'
import { rowName } from '../base/links.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { atHome, ratesOf, rateOn } from '../pay/abroad.ts'
import { homeOf } from '../stock/stock.ts'
import { standsAt } from './pairs.ts'
import { hasIt, linesOf } from './lines.ts'

/** So long their list counts: after a day nobody knows whether they still have it. */
export const LIST_FOR = 86_400_000
/** What is told of a product that is always sold, where we have fewer; and the most that is told of what only a supplier has. */
export const LOCKED = 5
export interface TheirOffer { colour?: string; seller: string; who: string; code: string; /** Left out: they only say that they have it. */ left?: number; /** One of it in our own money. Left out: no price, or no rate for theirs. */ cents?: number; /** Its place among our lists. */ at: number; read: number }
export type PickedBy = SellsFrom['by']
export type Here = Pick<Box, 'all' | 'one'>
export const tidy = (n: number) => Math.round(n * 1000) / 1000

/** Every one of our things some supplier has today, with all who have it. A code nobody matched says nothing, a list with prices only does not either. */
export type SupplierLine = TheirOffer & { list: string; row?: string; name: string; unit?: string; due?: string }
export function offersIn(here: Here, now: number, selected?: (offer: SupplierLine) => void, match?: (seller: string, code: string, row: string | undefined, name: string) => boolean): Map<string, TheirOffer[]> {
  const out = new Map<string, TheirOffer[]>(), house = here.one('house', 'house'), lists = here.all('supply').filter((one) => !one.off), bySeller = new Map<string, Supply[]>(); if (!house || !lists.length) return out
  for (const one of lists) bySeller.set(one.seller, [...(bySeller.get(one.seller) ?? []), one])
  const rows = new Map(here.all('pair').flatMap((one) => { const held = standsAt(one).held; return held ? [[`${one.seller} ${one.code}`, homeOf(here, held.row)] as const] : [] })), rates = ratesOf(here), day = dayIn(now, zoneOf(here)), order = [...lists].sort((a, z) => a.at - z.at || a.id.localeCompare(z.id)).map((one) => one.id)
  for (const [seller, lists] of bySeller) {
    // Narrow stock and price lists together so a price in a separate file still counts.
    let some = lists
    if (match) {
      const codes = new Set<string>()
      for (const list of lists) for (const line of list.lines) {
        if (match(seller, line.code, rows.get(`${seller} ${line.code}`), line.name)) codes.add(line.code)
      }
      some = lists.map(list => ({ ...list, lines: list.lines.filter(l => codes.has(l.code)) }))
    }
    for (const { code, line, lists: from, currency } of linesOf(some, now)) {
      const row = rows.get(`${seller} ${code}`), list = from[0]!; if ((!row && !selected) || list.prices || list.read === undefined || now - (line.seenAt ?? list.read) > LIST_FOR || hasIt(line) !== true) continue
      const rate = currency === house.currency ? undefined : rateOn(rates, currency, day), cents = line.price === undefined ? undefined : currency === house.currency ? line.price : rate && atHome(line.price, house.currency, rate)
      const one: TheirOffer = { seller, who: rowName(here as Box, seller) || list.name, code, ...(line.colour ? { colour: line.colour } : {}), ...(line.left === undefined ? {} : { left: line.left }), ...(cents === undefined ? {} : { cents }), at: order.indexOf(list.id), read: line.seenAt ?? list.read }
      selected?.({ ...one, list: list.id, ...(line.due ? { due: line.due } : {}), ...(row ? { row } : {}), name: line.name, ...(line.unit ? { unit: line.unit } : {}) })
      if (row && !selected) out.set(row, [...(out.get(row) ?? []), one])
    }
  }
  return out
}
/** Who brought it last. */
export const lastFrom = (here: Here, row: string): string | undefined => here.all('buy').filter((one) => one.state === 'in' && one.from && one.lines.some((line) => line.stock === row)).sort((a, z) => z.day.localeCompare(a.day) || z.at - a.at)[0]?.from
/** The rule. Where nobody has enough of it everybody who has some stays in; one without a price comes after all that have one. */
export function pickFrom(offers: readonly TheirOffer[], need: number, last?: string): { offer: TheirOffer; by: PickedBy; of: number } | undefined {
  const of = new Set(offers.map((one) => one.seller)).size, one = (some: readonly TheirOffer[], by: PickedBy) => (new Set(some.map((each) => each.seller)).size === 1 ? { offer: [...some].sort(better)[0]!, by, of } : undefined)
  if (!offers.length) return undefined
  const enough = offers.filter((each) => each.left === undefined || each.left >= need), able = enough.length ? enough : offers, least = Math.min(...able.map((each) => each.cents ?? Infinity)), cheap = able.filter((each) => (each.cents ?? Infinity) === least)
  return one(offers, 'only') ?? one(able, 'enough') ?? one(cheap, 'price') ?? one(cheap.filter((each) => each.seller === last), 'last') ?? { offer: [...cheap].sort((a, z) => a.at - z.at)[0]!, by: 'list', of }
}
const better = (a: TheirOffer, z: TheirOffer) => (a.cents ?? Infinity) - (z.cents ?? Infinity) || a.at - z.at

/** What of it is spoken for already since they said how many they have. */
const taken = (here: Here, row: string, offer: TheirOffer) => here.all('buy').reduce((n, one) => (one.sells && one.state !== 'off' && one.from === offer.seller && one.at > offer.read ? n + one.lines.reduce((sum, line) => (line.stock === row && (!line.supplierCode || line.supplierCode === offer.code) ? sum + line.count : sum), 0) : n), 0)
/** Whether it can be sold while we have none. `n`: at most so many of one, where that is known. The switch on it comes first: `always` needs no list and no rule. */
export function fromThem(here: Here, house: Pick<House, 'sellsTheirs'> | undefined, row: Pick<Row, 'id' | 'theirs'>, offers: ReadonlyMap<string, TheirOffer[]>): { n?: number } | undefined {
  if (row.theirs) return row.theirs === 'always' ? {} : undefined
  const some = house?.sellsTheirs ? (offers.get(row.id) ?? []).map((one) => (one.left === undefined ? Infinity : tidy(one.left - taken(here, row.id, one)))).filter((n) => n >= 1) : []
  return some.length ? { ...(some.includes(Infinity) ? {} : { n: Math.max(...some) }) } : undefined
}
/** How many another shop is told, where we have `ours` to sell. Always sold: the larger of ours and five. By the rule: what they have, five at the most, and only when we have none. */
export const toldOf = (ours: number, row: Pick<Row, 'theirs'>, them: { n?: number } | undefined): number => (row.theirs === 'always' ? Math.max(ours, LOCKED) : ours > 0 || !them ? ours : Math.min(LOCKED, Math.floor(them.n ?? LOCKED)))

/** The same for many of them, with the lists read once. */
export function themFor(here: Here, now = Date.now()): (row: Pick<Row, 'id' | 'theirs'>) => { n?: number } | undefined {
  const house = here.one('house', 'house'), offers = house?.sellsTheirs ? offersIn(here, now) : new Map<string, TheirOffer[]>(); return (row) => fromThem(here, house, row, offers)
}
export const setTheirs = (box: Pick<Box, 'patch'>, id: string, theirs: Row['theirs']) => box.patch('row', id, { theirs })
