// origin: siso build. Who may change a price at the counter. By itself and small: the server asks it, and so does a page that has nothing else
// of the till open.
import { minorDigits } from '@siso-blocks/bos'
import type { Field, Order, OrderLine } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { isGift } from '../customers/points.ts'
import type { World } from '../base/line.ts'
import { dealOn } from '../goods-prices/deals.ts'

/** What one of it costs now, in cents: the price for these days when there is one, else what the table says; nothing when it says nothing. */
export function listed(here: Pick<World, 'one'>, id: string | undefined, at = Date.now()): number | undefined {
  const row = here.one('row', id), table = here.one('table', row?.table), field = table?.sell && table.fields.find((one) => one.id === table.sell!.price), value = field && row!.values[field.id], deal = field && dealOn(row!, field.id, at)
  return deal ? deal.cents : centsIn(here, field, value)
}
const centsIn = (here: Pick<World, 'one'>, field: Field | undefined | '' | 0, value: unknown) => (field && typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value * 10 ** minorDigits(field.currency ?? here.one('house', 'house')?.currency ?? 'USD')) : undefined)
/** What it costs when no price for some days runs. */
export function usually(here: Pick<World, 'one'>, id: string | undefined): number | undefined { const row = here.one('row', id), table = here.one('table', row?.table), field = table?.sell && table.fields.find((one) => one.id === table.sell!.price); return centsIn(here, field, field && row!.values[field.id]) }
/** A price that began or ended while the thing was in somebody's hands is still its price. */
const HAND = 3_600_000
/** What whoever buys it pays for one: a customer who buys all year has a price of their own (`trade/price.ts`). */
export type Theirs = (good: string | undefined, at: number) => number | undefined
/** It costs something else than the table says, or less. What the table has no price for is asked at the counter, by everybody. */
export const isCut = (here: Pick<World, 'one'>, line: OrderLine, theirs?: Theirs): boolean => { if (line.off) return true; if (theirs && [Date.now(), Date.now() - HAND].some((at) => theirs(line.stock, at) === line.price)) return false; const says = listed(here, line.stock); return says === undefined ? !line.stock || !here.one('row', line.stock) : says !== line.price && listed(here, line.stock, Date.now() - HAND) !== line.price }
/** An order of the counter in which somebody changed a price or took something off. */
export const cutsAt = (here: Pick<World, 'one'>, was: Order | null, now: Order | null, theirs?: Theirs): boolean => !!now?.drawer && ((!!now.off && !same(was?.off, now.off) && !isGift(here, now)) || now.lines.some((line) => !was?.lines.some((one) => same(one, line)) && isCut(here, line, theirs)))
