import type { Box } from '../base/box.ts'
import { isOwner, type World } from '../base/line.ts'
import type { Rival, Row } from '../base/model.ts'
import { thingOf } from '../goods/door.ts'
import { shelfOf, standOf } from '../goods-stalls/others.ts'

import { newest, defaults, transition } from './alerts.ts'

/** The server owns time and delivery. An edit of notes cannot replay a reading or supply an alert. */
export function observed(box: Box, here: World, was: Rival | null, next: Rival, now: number): Rival {
  const { position: _ignore, ...clean } = next
  const last = next.seen.at(-1)
  const reset = !!was && next.url !== was.url
  const unchanged = !last || (was && JSON.stringify(last) === JSON.stringify(was.seen.at(-1)))
  const keep = was?.position && !reset ? { ...clean, position: was.position } : clean
  if (unchanged || last.cents === undefined || last.at > now + 60000) return keep
  const row = here.one('row', next.row), house = here.one('house','house'), table = row && here.one('table', row.table)
  if (!row || row.bin || !house || !table?.sell) return keep
  const one = thingOf(box, house, table, row)
  if (!one?.price) return keep
  const others = here.all('rival').filter(r => r.row === row.id && r.id !== next.id)
  const policy = row.rivalRules ?? defaults
  const stand = standOf(shelfOf(box), one, [...others, clean], now, policy.outlier)
  if (!stand.cheapest || !stand.count.some(r => r.one.id === next.id)) return keep
  const previous = reset ? undefined : newest(was ? [...others, was] : others)
  const market = { low: stand.cheapest.last!.cents!, sources: stand.count.length, shop: stand.cheapest.one.shop }
  const position = transition(previous, now, one.price, row.priceCheckedAt ?? row.made, market, policy)
  return { ...clean, position }
}

/** Price freshness follows a real retail edit or an owner's explicit check, never unrelated edits. */
export function priceClock(here: World, who: string, was: Row | null, next: Row, now: number): Row {
  const field = here.one('table', next.table)?.sell?.price
  const checked = field && (was?.values[field] !== next.values[field] ||
    (isOwner(here.one('person',who)) && next.priceCheckedAt && next.priceCheckedAt !== was?.priceCheckedAt))
  const time = checked ? now : was?.priceCheckedAt
  if (time === next.priceCheckedAt) return next
  const { priceCheckedAt: _ignored, ...rest } = next
  return time ? { ...rest, priceCheckedAt: time } : rest
}
