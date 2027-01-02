// origin: siso build. What a thing costs, wherever somebody types it: a purchase that comes in, a lot, a lot put right, the column of a table, a list of a
// supplier. A cost that moves by more than the shop lets one person move it (`shop-rules/price-swing.ts`) waits for somebody else (`yes/gate.ts`), because
// it also moves the least a thing may be sold at. Pure: the server and a page ask the same here.
import type { World } from '../base/line.ts'
import type { Batch, Buy, Change, Row, SupplyLine, Trip } from '../base/model.ts'
import { costs } from '../buying/sums.ts'
import { centsIn } from '../goods/door.ts'
import { MAX_SWING_BPS } from '../shop-rules/index.ts'
import { canRelease, homeOf, sharesOf, standsAt, type Shares } from '../supply/door.ts'
import { currencyOf, latestLot } from './guard.ts'

type Edited = Pick<Change, 'of' | 'item' | 'was' | 'now'>
export interface Swing { row: string; was: number; now: number }
const far = (was: number, now: number) => was > 0 && Math.abs(now - was) * 10_000 > was * Number(MAX_SWING_BPS)

/** A purchase without what is taken off it or comes on top as a whole. */
const plain = (buy: Buy): Buy => { const { off: _off, extra: _extra, tops: _tops, ...rest } = buy; return rest }

/** The costs in this step that moved too far, each beside the one that is in use. The first cost of a thing has nothing to stand beside. */
export function swingsIn(here: World, step: readonly Edited[], by: string): Swing[] {
  const home = here.one('house', 'house')?.currency, out: Swing[] = [], bought = new Set<string>(), rows = new Set<string>()
  const tableOf = (row: Row | undefined) => row && here.one('table', row.table)
  /** What is in use now: the newest lot, else what the column says. */
  const known = (id: string): number | undefined => {
    const row = here.one('row', id), table = tableOf(row)
    if (!row || !table || !home) return
    if (currencyOf(here, table) === home) { const lot = latestLot(here, table, row); if (lot !== undefined) return lot }
    const field = table.fields.find((one) => one.id === table.stock?.cost)
    return field && (field.currency ?? home) === home ? centsIn(row.values[field.id], home) : undefined
  }
  let shares: Shares | undefined
  const agreed = (row: string): number[] => here.all('pair').flatMap((pair) => {
    const held = standsAt(pair).held?.row, holder = held && homeOf(here, held); if (!held || !holder) return []
    // A colour reads the price of the line it was parted from.
    const reads = (line: SupplyLine) => held === row || (shares ??= sharesOf(here, new Set(here.all('pair').flatMap((one) => { const at = standsAt(one).held?.row; return at ? [homeOf(here, at)] : [] }))))(holder, line).others.includes(row)
    return here.all('supply').flatMap((list) => (list.seller === pair.seller && !list.off && list.currency === home ? list.lines.flatMap((line) => (line.code === pair.code && line.price !== undefined && reads(line) ? [line.price] : [])) : []))
  })
  const look = (row: string, now: number | undefined, was = known(row)) => { if (now !== undefined && was !== undefined && far(was, now) && !agreed(row).some((price) => !far(price, now))) out.push({ row, was, now }) }
  for (const { of, was, now } of step) {
    if (of !== 'buy' || !now) continue
    const buy = now as Buy, had = was as Buy | null, each = costs(buy)
    if (buy.state === 'in') for (const line of buy.lines) { if (line.batch) bought.add(line.batch); rows.add(line.stock) }
    // Looked at once it is ordered or in, not while its writer still types. In somebody else's purchase a cost is looked at as soon as it is changed.
    const counts = (one: Buy | null) => !!one && (one.state === 'in' || !!one.placed), theirs = !!had && had.by !== by
    if (buy.state === 'off' || buy.currency !== home || !(counts(buy) || theirs)) continue
    // What stood before needs no second look: it was looked at then, or somebody who may decide it wrote it and this one only books it in.
    const seen = (one: Buy | null | undefined) => !!one && (counts(one) || (one.by !== by && (!counts(buy) || mayAgree(here, one.by))))
    // What did not come yet goes on in a purchase of its own, on the same terms.
    const from = had ?? (buy.rest ? step.find((one) => one.of === 'buy' && one.item === buy.rest)?.was as Buy | null | undefined : undefined), then = seen(from) ? from! : undefined
    const whole = !!then && (!had || ((then.extra ?? 0) === (buy.extra ?? 0) && (then.off ?? 0) === (buy.off ?? 0))), stood = then && costs(then), bare = costs(plain(buy)), alone = then && costs(plain(then))
    buy.lines.forEach((line, n) => {
      const old = then ? then.lines.findIndex((one) => one.id === line.id || (!had && one.stock === line.stock)) : -1
      if (old >= 0 && (stood![old] === each[n] || (whole && alone![old] === bare[n]))) return
      look(line.stock, each[n], had?.state === 'in' && old >= 0 ? stood![old] ?? known(line.stock) : known(line.stock))
    })
  }
  for (const { of, item, was, now } of step) {
    if (!now) continue
    if (of === 'batch' && !bought.has(item)) {
      const lot = now as Batch, had = was as Batch | null
      if (lot.cents !== undefined && lot.cents !== had?.cents) look(lot.row, lot.cents, had?.cents ?? known(lot.row))
      else if (lot.total !== undefined && lot.total !== had?.total) {
        const n = had?.total === undefined ? step.reduce((sum, one) => { const trip = one.of === 'trip' && !one.was ? one.now as Trip | null : null; return trip?.batch === item && trip.do === 'in' ? sum + trip.n : sum }, 0) : 0
        if (had?.total !== undefined) look(lot.row, lot.total, had.total); else if (n > 0) look(lot.row, Math.round(lot.total / n))
      }
    }
    if (of === 'trip' && !was && (now as Trip).do === 'cost' && !bought.has((now as Trip).batch)) look((now as Trip).row, (now as Trip & { cents?: number }).cents, here.one('batch', (now as Trip).batch)?.cents ?? known((now as Trip).row))
    if (of === 'row' && was && !rows.has(item)) {
      const a = was as Row, z = now as Row, table = tableOf(z), field = table?.fields.find((one) => one.id === table.stock?.cost)
      if (field) { const money = field.currency ?? home ?? '', before = centsIn(a.values[field.id], money), next = centsIn(z.values[field.id], money); if (before !== undefined && next !== before) look(item, next ?? 0, before) }
    }
  }
  return out
}
/** Who may say yes to it: whoever may let a price of a supplier through. Never whoever asks (`yes/gate.ts`). */
export const mayAgree = (here: World, who: string) => !here.one('person', who)?.agent && canRelease(here, here.one('person', who))
