// origin: a partner's rules, taken over and set on our own box. Every change of a price or a cost of one product, read from what is written down anyway:
// the edits of its row, the prices for some days that stand on it, its batches and what was put right in them. No second log is kept, so none can differ.
import type { Box } from '../base/box.ts'
import type { Change, Row } from '../base/model.ts'
import { isOver } from '../stock/lots.ts'
import { dayAt } from '../fields/values.ts'
import { momentsOf } from '../tables/past.ts'
import { endOf } from '../goods-prices/deals.ts'
import { centsIn, type Thing } from './list.ts'

/** What of it changed: what one costs us, or a price by its place ('price' is the one over the counter). */
export type What = 'cost' | (string & {})
/** `hand`: somebody typed it. `file`: it stood in a file that was brought in. `rule`: one of the house's own rules. `days`: only for some days. `bought`: what the last ones
 *  cost. `after`: what they cost after all. `first`: what it began with. */
export type How = 'hand' | 'file' | 'rule' | 'days' | 'bought' | 'after' | 'first'
export interface Turn { id: string; what: What; how: How; at: number; by: string; was?: number; /** Left out: the price was taken away. */ now?: number; /** The file, the rule, the reason or the supplier. */ words?: string
  /** For some days: until then, and whether it was called off. */ until?: number; off?: true; buy?: { id: string; number: string }; /** Who said yes to it, when somebody else asked. */ yes?: string }
type Look = Pick<Box, 'one' | 'all'>
const NEAR = 600_000, SAME = 5_000

/** What each batch cost, in the order they came, and what was put right in one afterwards. */
function costTurns(box: Look, { row }: Thing): Turn[] {
  // What came over from the same product under another name was not bought now.
  const over = new Set(box.all('trip').flatMap((one) => (one.row === row.id && one.do === 'in' && isOver(one.order) ? [one.batch] : []))), batches = box.all('batch').filter((one) => one.row === row.id && !over.has(one.id)), trips = box.all('trip').filter((one) => one.row === row.id && one.do === 'cost' && one.cents !== undefined), out: Turn[] = [], own = new Map<string, number>()
  const buys = new Map(box.all('buy').flatMap((buy) => buy.lines.flatMap((line) => (line.batch && line.stock === row.id ? [[line.batch, buy] as const] : []))))
  let last: number | undefined
  const all = [...batches.map((batch) => ({ at: batch.first ? batch.at : Math.max(dayAt(batch.came), 0), batch, trip: undefined })), ...trips.map((trip) => ({ at: trip.at, batch: undefined, trip }))].sort((a, z) => a.at - z.at || Number(!!a.trip) - Number(!!z.trip))
  for (const { at, batch, trip } of all) {
    const buy = buys.get((batch?.id ?? trip?.batch)!), of = buy ? { buy: { id: buy.id, number: buy.number } } : {}
    if (trip) { const was = own.get(trip.batch); own.set(trip.batch, trip.cents!); if (was === trip.cents) continue; const fix = buy?.fixes?.find((one) => Math.abs(one.at - trip.at) < SAME), why = trip.why ?? fix?.why; out.push({ id: trip.id, what: 'cost', how: 'after', at, by: trip.by, ...(was === undefined ? {} : { was }), now: trip.cents!, ...(why ? { words: why } : {}), ...of }); if (last === was) last = trip.cents; continue }
    if (batch!.cents === undefined) continue
    own.set(batch!.id, batch!.cents); if (batch!.cents === last) continue
    out.push({ id: batch!.id, what: 'cost', how: last === undefined ? 'first' : 'bought', at, by: batch!.by, ...(last === undefined ? {} : { was: last }), now: batch!.cents, ...(batch!.from ? { words: batch!.from } : {}), ...of }); last = batch!.cents
  }
  return out
}
/** The newest first. `changes`: the edits of its row, as they were kept (`tables/use-past.ts`). What somebody may not see is in none of them. */
export function turnsOf(box: Look, one: Thing, changes: readonly Change[]): Turn[] {
  const { table, row } = one, places = new Map(one.prices.flatMap((price) => (price.field ? [[price.field, price.id] as const] : []))), cost = table.fields.find((each) => each.id === table.stock?.cost), hauls = box.all('haul').filter((haul) => haul.table === table.id), out: Turn[] = []
  const cents = (value: unknown) => centsIn(value, one.currency), counts = (field: string, at: number) => (field === cost?.id ? !row.lots || at < row.lots.at : places.has(field)), what = (field: string): What => (field === cost?.id ? 'cost' : places.get(field)!)
  for (const moment of momentsOf(table, [...changes], box.all('deed'))) for (const { field, was, now } of moment.bits) {
    if (!counts(field.id, moment.at)) continue
    const a = cents(was), z = cents(now); if (a === z) continue
    const haul = hauls.find((each) => Math.abs(each.at - moment.at) < NEAR && each.lines.some((line) => line.row === row.id && cents(line.now[field.id]) === z && field.id in line.now)), ran = haul ? undefined : box.all('ran').find((each) => each.on?.id === row.id && Math.abs(each.at - moment.at) < SAME && each.did.some((did) => did.do === 'set')), rule = ran && box.one('rule', ran.rule), deed = moment.deed
    const yes = deed?.said?.by
    out.push({ id: `${moment.id}.${field.id}`, what: what(field.id), how: haul ? 'file' : rule ? 'rule' : 'hand', at: moment.at, by: moment.by, ...(a === undefined ? {} : { was: a }), ...(z === undefined ? {} : { now: z }), ...(haul ? { words: haul.file } : rule ? { words: rule.name ?? '' } : deed?.why ? { words: deed.why } : {}), ...(yes && yes !== moment.by ? { yes } : {}) })
  }
  const made = changes.find((change) => !change.was && change.now) as { now: Row; by: string; at: number; id: string } | undefined
  if (made) for (const [field] of [...places, ...(cost ? [[cost.id, 'cost'] as const] : [])]) { const now = cents(made.now.values?.[field]); if (now !== undefined && counts(field, made.at)) out.push({ id: `${made.id}.${field}`, what: what(field), how: 'first', at: made.at, by: made.by, now }) }
  for (const deal of row.deals ?? []) { const price = one.prices.find((each) => each.field === deal.field); if (price && endOf(deal) > deal.from) out.push({ id: deal.id, what: price.id, how: 'days', at: deal.from, by: deal.by, now: deal.cents, until: endOf(deal), ...(deal.off ? { off: true as const } : {}), words: deal.off?.why ?? deal.why }) }
  // Before a batch had a cost nobody could see one here: no line, and no empty one either.
  const all = [...out, ...(row.lots ? costTurns(box, one) : [])].sort((a, z) => z.at - a.at || (a.id < z.id ? 1 : -1))
  for (const turn of all) if (turn.how === 'days') { const was = usualAt(all, turn.what, turn.at) ?? one.prices.find((each) => each.id === turn.what)?.usual; if (was !== undefined) turn.was = was }
  return all
}
/** The price that holds without one for some days: what the last change before it said, or what the first one after it began from. */
function usualAt(all: readonly Turn[], what: What, at: number): number | undefined {
  const own = all.filter((one) => one.what === what && one.how !== 'days'), before = own.find((one) => one.at <= at)
  return before ? before.now : own.findLast((one) => one.at > at)?.was
}
export interface Point { at: number; cents: number }
/** What it was from one moment until the next, for a line that stays level between two changes. Prices for some days are in it. Ends now, at what holds now. */
export function lineOf(turns: readonly Turn[], what: What, now: number, holds: number | undefined): Point[] {
  const own = turns.filter((one) => one.what === what && one.at <= now), days = own.filter((one) => one.how === 'days'), first = own.findLast((one) => one.how !== 'days'); if (holds === undefined && !own.length) return []
  const at = (when: number) => days.filter((one) => one.at <= when && when < one.until!).at(-1)?.now ?? usualAt(turns, what, when)
  const edges = [...new Set([...own.map((one) => one.at), ...days.map((one) => one.until!)])].filter((one) => one <= now).sort((a, z) => a - z), out: Point[] = []
  if (first?.was !== undefined && (edges[0] ?? now) >= first.at) out.push({ at: first.at - 30 * 86_400_000, cents: first.was })
  for (const edge of edges) { const cents = at(edge); if (cents !== undefined && cents !== out.at(-1)?.cents) out.push({ at: edge, cents }) }
  const end = holds ?? out.at(-1)?.cents; if (end === undefined) return []
  // Nothing about this one is written down: it stood as it stands since the first thing that is.
  if (out.at(-1)?.cents !== end) out.push({ at: out.length ? now : Math.min(now - 30 * 86_400_000, ...turns.map((one) => one.at)), cents: end })
  return [...out, { at: now, cents: end }]
}
