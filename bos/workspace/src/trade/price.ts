// origin: a partner's rules, taken over as code and set on the box. What a trade customer pays, how long they have, and how much they may owe: the
// one place that says it. The till, a quote, the web shop, their own page and the list of who owes all ask here. An agreement that is signed and in its
// days comes first, then what stands on the customer, then their group, then the house. Nothing is a real answer too: no days is "at once".
import { minorDigits } from '@siso-blocks/bos'
import { daysField, limitIn } from '../base/credit.ts'
import type { Accord, Buyer, OrderLine, PriceGroup, Row, Table } from '../base/model.ts'
import { cutOf } from '../order-rules/order.ts'
import type { World } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { listed, usually } from '../till/cuts.ts'

export { daysField }
export type Here = Pick<World, 'all' | 'one'>
/** Signed, not called off, and today is one of its days. */
export const inForce = (one: Accord, today: string) => one.state === 'signed' && one.from <= today && today <= one.until
/** Of two that hold today, the one signed last. */
export const accordFor = (here: Here, row: string | undefined, today = dayKey(Date.now())): Accord | undefined => (row ? here.all('accord').filter((one) => one.row === row && one.share === undefined && inForce(one, today)).sort((a, z) => z.signed!.at - a.signed!.at)[0] : undefined)
export const buyerOf = (here: Here, row: string | undefined): Buyer | undefined => here.one('buyer', row)
export const groupsIn = (here: Here): PriceGroup[] => here.one('house', 'house')?.groups ?? []
/** Their group. One that was taken away is none. */
export function groupFor(here: Here, row: string | undefined, today?: string): PriceGroup | undefined {
  const id = accordFor(here, row, today)?.group ?? buyerOf(here, row)?.group
  return id ? groupsIn(here).find((one) => one.id === id) : undefined
}
/** Every group they stand in: by the agreement that holds today, and by their record. */
export const groupIds = (here: Here, row: string): string[] => [here.one('buyer', row)?.group, accordFor(here, row)?.group].filter((one) => !!one) as string[]

const ownDays = (here: Here, row: Row | undefined): number | undefined => { const field = row && daysField(here.one('table', row.table)), value = field && row.values[field.id]; return typeof value === 'number' && value >= 0 ? value : undefined }
export type Whose = 'accord' | 'own' | 'group' | 'house'
/** How many days they have to pay, and who says so. Where nobody does it is due at once, and `says` is not there. */
export function termFor(here: Here, row: string | undefined, today?: string): { days: number; says?: Whose } {
  const accord = accordFor(here, row, today)?.days; if (accord !== undefined) return { days: accord, says: 'accord' }
  const own = ownDays(here, here.one('row', row)); if (own !== undefined) return { days: own, says: 'own' }
  const group = groupFor(here, row, today)?.days; if (group !== undefined) return { days: group, says: 'group' }
  const house = here.one('house', 'house')?.days
  return house === undefined ? { days: 0 } : { days: house, says: 'house' }
}
/** The most they may owe, in cents of this money; nothing when nobody wrote one down. */
export function mostFor(here: Here, id: string | undefined, currency: string, today?: string): number | undefined {
  const accord = accordFor(here, id, today); if (accord?.limit !== undefined && accord.currency === currency) return accord.limit
  const row = here.one('row', id), limit = row && limitIn(here.one('table', row.table), row)
  return limit === undefined ? undefined : Math.round(limit * 10 ** minorDigits(currency))
}

/** What one of it costs them, in cents. A price that was agreed on is that price; else the group's own, else so much less than the list. A price for a few
 *  days that is lower still is theirs as well: nobody who buys all year pays more than somebody from the street. */
export function priceFor(here: Here, row: string | undefined, good: string | undefined, at = Date.now()): number | undefined {
  const list = listed(here, good, at); if (!good || !row) return list
  const today = dayKey(at), agreed = accordFor(here, row, today)?.prices?.[good]; if (agreed !== undefined) return agreed
  const group = groupFor(here, row, today), usual = usually(here, good); if (!group || usual === undefined) return list
  const theirs = group.prices?.[good] ?? usual - cutOf(usual, { percent: group.less })
  return list === undefined ? theirs : Math.min(list, theirs)
}
/** The same lines for somebody else: what stands at its price in the list gets theirs. What somebody typed stays as they typed it. */
export function repriced(here: Here, lines: OrderLine[], from: string | undefined, to: string | undefined, at = Date.now()): OrderLine[] {
  return lines.map((one) => { if (!one.stock || one.price !== priceFor(here, from, one.stock, at)) return one; const price = priceFor(here, to, one.stock, at); return price === undefined || price === one.price ? one : { ...one, price } })
}
