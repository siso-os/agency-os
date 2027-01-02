// origin: siso build. An agent brings what another shop asks for one of our things today. Whether it is the same thing is worked out from what they call it; what
// is not sure waits for a person, and an agent never says it is.
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { minor } from '../base/money-say.ts'
import { bringPrice, judge, pageOf, shelfOf, standOf } from '../goods-stalls/others.ts'
import { thingsOf } from '../goods/list.ts'
import { Wrong, rowBy } from './names.ts'

export function othersFor(box: Box, given: { product?: string; url?: string; name?: string; code?: string; price?: number; currency?: string }): string {
  const row = rowBy(box, given.product), thing = thingsOf(box).find((one) => one.id === row.id); if (!thing) throw new Wrong('product: something that is sold.')
  const url = pageOf(given.url ?? ''); if (!url) throw new Wrong('url: the page of it at the other shop, https://…'); if (!given.name?.trim()) throw new Wrong('name: what they call it, in full, with its code, size and colour.')
  if (given.price !== undefined && !(Number.isFinite(given.price) && given.price > 0)) throw new Wrong('price: more than 0; left out when they have none.')
  const currency = (given.currency ?? thing.currency).toUpperCase(); if (!/^[A-Z]{3}$/.test(currency)) throw new Wrong('currency: EUR.')
  const one = bringPrice(box, row.id, { url, title: given.name.trim().slice(0, 300), ...(given.code ? { code: String(given.code).slice(0, 60) } : {}), ...(given.price === undefined ? {} : { cents: Math.round(given.price * 10 ** minorDigits(currency)) }), currency }), index = shelfOf(box), { fit, points, unsaid } = judge(index, thing, one), stand = standOf(index, thing, box.all('rival').filter((each) => each.row === row.id), Date.now())
  const about = [...points.map((each) => `${each.fact ?? each.of}: ${each.theirs.join(', ') || 'not said'} there, ${each.ours.join(', ') || 'not said'} here`), ...unsaid.map((each) => `“${each}” is not said`)].join('; ')
  return `${fit === 'same' ? 'Kept, it is the same.' : fit === 'ask' ? `Kept, but it does not count until a person says it is the same${about ? ` (${about})` : ''}.` : `Kept, but it is something else${about ? ` (${about})` : ''}, so it does not count.`} ${stand.cheapest && stand.gap !== undefined ? `The cheapest is ${stand.cheapest.one.shop}, ${minor(stand.cheapest.last!.cents!, thing.currency)}: we are ${Math.abs(stand.gap / 100).toFixed(1)}% ${stand.gap < 0 ? 'below' : 'above'} it.` : ''}`.trim()
}
