// origin: a partner's shop, its rule taken over as code. Who besides the owner may say yes to a selling price somebody else asked for.
import { minorDigits } from '@siso-blocks/bos'
import { isDeputy, isOwner, samePerson, type World } from '../base/line.ts'
import { fold } from '../base/fold.ts'
import type { Deed, Row } from '../base/model.ts'
import { costFor, currencyOf } from '../prices/door.ts'

/** The one thing a deputy answers in the owner's place: other people's new selling prices, each inside the owner's band around today's price, above
 *  cost and not under the floor. It is asked when they say yes, not when it was asked for, as both may have moved since.
 *  `unsure`: no cost is known here. In a browser that can be a cost they may not see, so they may try; the server reads every cost, and there it stays the owner's. */
export function deputyPrice(here: World, who: string, deed: Deed): 'yes' | 'unsure' | 'no' {
  const me = here.one('person', who), by = here.one('person', deed.by), band = here.one('house', 'house')?.ownAi?.priceBandPct
  if (deed.tool !== 'price.change' || deed.state !== 'asks' || !band || !deed.changes.length || !isDeputy(here, me) || !by || samePerson(me, by) || (by.agent && by.boss === who)) return 'no'
  let unsure = false
  for (const change of deed.changes) {
    const was = change.was as Row | null, now = change.now as Row | null, table = now && here.one('table', now.table), field = table?.sell?.price, row = here.one('row', change.item)
    if (change.of !== 'row' || !was || !now || !table || !field || !row || row.bin || row.erased) return 'no'
    const keys = new Set([...Object.keys(was.values), ...Object.keys(now.values)])
    for (const key of keys) if (key !== field && JSON.stringify(was.values[key]) !== JSON.stringify(now.values[key])) return 'no'
    const scale = 10 ** minorDigits(currencyOf(here, table)), cents = (value: unknown) => Math.round(Number(value) * scale), old = cents(row.values[field]), next = cents(now.values[field])
    if (!(old > 0) || !(next > 0) || Math.abs(next - old) * 100 > band * old) return 'no'
    const least = table.fields.find((one) => ['gia_san', 'floor_price'].includes(fold(one.name).replace(/\s+/g, '_'))), floor = least ? cents(row.values[least.id]) : 0
    if (floor > 0 && next < floor) return 'no'
    const cost = costFor(here, table, row)
    if (cost === undefined || !(cost > 0)) unsure = true
    else if (next <= cost) return 'no'
  }
  return unsure ? 'unsure' : 'yes'
}
/** On the server: nobody but the owner may say yes, though a browser could not tell. */
export const ownersPrice = (here: World, who: string, deed: Deed) => deed.to === 'owner' && deed.state === 'asks' && !isOwner(here.one('person', who)) && deputyPrice(here, who, deed) !== 'yes'
