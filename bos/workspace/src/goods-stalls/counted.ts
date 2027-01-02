// origin: siso build. How many of our products have a price of somebody else, and why the others have none. Every product is in exactly one group, so the
// groups always add up to all of them. The page and the assistant read the same count from here.
import type { Box } from '../base/box.ts'
import type { Rival } from '../base/model.ts'
import { shopTables, type Thing } from '../goods/door.ts'
import { buildSearchQuery, fourNumbers, resolveSearchConfig, searchStateOf } from '../prices/door.ts'
import { allows, limitsOf, mayRival, seesCell } from '../roles/api.ts'
import { shelfOf, standOf, type Stand } from './others.ts'

export type RivalGroup = /** a price that counts, from a page of theirs or from the search */ 'priced' | /** somebody sells it, but its price says nothing yet: to look at, too old, not read, none left */ 'waiting'
  | /** searched, and no shop with the same one */ 'nothing' | /** nobody searched for it yet */ 'unasked' | /** its name has no code to search for */ 'nocode'
export const MISSING = ['waiting', 'nothing', 'unasked', 'nocode'] as const satisfies readonly RivalGroup[]
export interface RivalCounts { total: number; priced: number; /** All but `priced`. */ missing: number; waiting: number; nothing: number; unasked: number; nocode: number }

/** Whether this person is shown what others ask. Somebody who is not would count too few, so they get no count at all. */
export function seesRivals(box: Box): boolean {
  if (!mayRival(box, box.one('person', box.me), 'see')) return false
  const limits = limitsOf(box, box.one('person', box.me))
  return !limits.length || (allows(box, limits, 'rival', { id: '', row: '', shop: '', seen: [], by: '', at: 0 } satisfies Rival, () => true) && shopTables(box).every((one) => seesCell(box, limits, one.id, one.sell!.price!)))
}
export function rivalGroupOf(thing: Thing, stand: Stand | undefined, ownDomains: readonly string[]): RivalGroup {
  const saved = thing.row.rivalSearch, search = searchStateOf(saved, !!buildSearchQuery(thing.name, thing.brand), fourNumbers(saved?.results ?? [], ownDomains).shops)
  if (stand?.count.length || search === 'co_so') return 'priced'
  // One that somebody said is something else, or that plainly is, is no find.
  if (stand?.all.some((one) => one.judged.fit !== 'other')) return 'waiting'
  return search === 'khong_dem' ? 'nothing' : search === 'chua_tim' ? 'unasked' : 'nocode'
}
/** The group of each product. `standFor` is given by a page that worked the stands out already. */
export function rivalGroups(box: Box, things: readonly Thing[], now = Date.now(), standFor?: (one: Thing) => Stand): Map<string, RivalGroup> {
  const rivals = new Map<string, Rival[]>(), { ownDomains } = resolveSearchConfig(box.one('house', 'house')?.rivalSearch)
  for (const one of box.all('rival')) { const had = rivals.get(one.row); if (had) had.push(one); else rivals.set(one.row, [one]) }
  const index = rivals.size && !standFor ? shelfOf(box) : undefined
  return new Map(things.map((one) => { const theirs = rivals.get(one.id); return [one.id, rivalGroupOf(one, theirs && (standFor?.(one) ?? standOf(index!, one, theirs, now)), ownDomains)] }))
}
export function countGroups(groups: Iterable<RivalGroup>): RivalCounts {
  const out: RivalCounts = { total: 0, priced: 0, missing: 0, waiting: 0, nothing: 0, unasked: 0, nocode: 0 }
  for (const one of groups) { out.total += 1; out[one] += 1; if (one !== 'priced') out.missing += 1 }
  return out
}
