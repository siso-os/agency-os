import { minorDigits } from '@siso-blocks/bos'
import { isOwner, type World } from '../base/line.ts'
import type { Change, Row, Table } from '../base/model.ts'
import { centsIn, marginFloorFor, pricesOf } from '../goods/door.ts'
import { unitCostOf } from '../making/cost.ts'
import { lotsOf, tripsOf } from '../stock/stock.ts'
import { Receipt, minAllowedPrice, minor, receiptFloor } from '../shop-rules/index.ts'
import { goodLimits } from './alerts.ts'
import { nearest } from './round.ts'

export const DEFAULT_LIMIT = 30
export type Rule = NonNullable<Row['priceRule']>
export type Answer = Pick<NonNullable<Row['priceSign']>, 'large' | 'reason'>
export type Stop = 'invalid' | 'floor' | 'reason' | 'cost' | 'large' | 'owner'
export const valid = (n: unknown): n is number => {
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) return false
  try { minor(BigInt(n)); return true } catch { return false }
}
export const priceField = (table: Table, field: string) => table.sell?.price === field || !!table.sell?.channels?.some(c => c.field === field)
export const currencyOf = (here: World, table: Table) => table.fields.find(f => f.id === table.sell?.price)?.currency ?? here.one('house', 'house')!.currency

/** Use the normal book even during a deal. A blank channel inherits the retail rule. */
export function book(table: Table, row: Row, currency: string) {
  return pricesOf(table, { ...row, deals: undefined }, '', currency)
}

/** Posted stock, including cost corrections, before a manually entered cost.
 * Work only with the caller's view. Never attach this number to a price edit. */
export function latestLot(here: World, table: Table, row: Row) {
  const latest = lotsOf(here, table, row)?.lots.filter(lot => valid(lot.cents))
    .sort((a, b) => b.batch.came.localeCompare(a.batch.came) || b.batch.at - a.batch.at)[0]
  if (!latest) return
  // Like a posted receipt, reserve the residual minor unit on indivisible lots via shop-rules.
  if (valid(latest.batch.total)) {
    const trips = tripsOf(here, row).filter(t => t.batch === latest.batch.id)
    const arrivals = trips.filter(t => t.do === 'in')
    if (!trips.some(t => t.do === 'cost') && arrivals.length === 1 && arrivals[0]!.n > 0) {
      const qty = arrivals[0]!.n
      if (Number.isSafeInteger(qty) && qty > 0 && latest.batch.total > 0) {
        try {
          const receipt = new Receipt({
            lines: [{ lineId: latest.batch.id, valueMinor: BigInt(latest.batch.total), quantity: BigInt(qty) }],
            charges: [],
          })
          receipt.post()
          return Number(receiptFloor(receipt, latest.batch.id, row.id, currencyOf(here, table), 0n).floor_minor)
        } catch { /* fall back to thousandths math for non-standard codes */ }
      }
      const n = BigInt(Math.round(qty * 1000))
      if (n > 0n) return Number((BigInt(latest.batch.total) * 1000n + n - 1n) / n)
    }
  }
  return latest.cents
}
export function costFor(here: World, table: Table, row: Row) {
  const currency = currencyOf(here, table), home = here.one('house', 'house')!.currency
  if (currency === home) {
    if (row.make?.parts.length) {
      const recipe = unitCostOf(here, row)
      return recipe.known ? recipe.total : undefined
    }
    const lot = latestLot(here, table, row)
    if (lot !== undefined) return lot
  }
  const field = table.fields.find(f => f.id === table.stock?.cost)
  return field && (field.currency ?? home) === currency ? centsIn(row.values[field.id], currency) : undefined
}

/** The margin over cost an owner asked for, in basis points: of this product, its category or the whole shop. The house's suggested percentage
 *  binds nobody until the shop saves its own floors. Nothing asked for is no margin, never no cost. */
export function marginBps(here: World, table: Table, row: Row): bigint | undefined {
  const house = here.one('house', 'house'), floor = marginFloorFor(house, table, row)
  if (house?.marginFloors?.warns) return
  return floor.source === 'default' && !house?.marginFloors ? undefined : BigInt(Math.round(floor.pct * 100))
}
/** The least one may be listed at. `hard`: no reason lets this person go under it. */
export interface Least { cents: number; hard: boolean }
export function leastFor(here: World, table: Table, row: Row, cost: number | undefined, by: string | undefined): Least | undefined {
  const bps = marginBps(here, table, row)
  if (!bps || !valid(cost)) return
  return { cents: Number(minAllowedPrice(BigInt(cost), bps)), hard: !isOwner(here.one('person', by)) }
}

export function generatedFloor(lot: number | undefined, rule: Row['priceRule'], factor: number, step: number, overwrite = false) {
  if (!valid(lot) || !lot || !Number.isFinite(factor) || factor <= 1 || factor > 10 || (rule && !overwrite)) return
  const floor = nearest(BigInt(lot) * BigInt(Math.round(factor * 1e6)), 1_000_000n, step)
  return valid(floor) ? { ...rule, floor } : undefined
}

export function impact(old: number | undefined, next: number, cost?: number) {
  const pct = (price?: number) => price ? (price - cost!) * 100 / price : undefined
  return {
    ...(old ? { delta: (next - old) * 100 / old } : {}),
    ...(cost === undefined ? {} : { before: pct(old), after: pct(next) }),
  }
}

export function guard(old: number | undefined, next: number, cost: number | undefined, rule?: Rule, answer: Answer = {}, batch = false, least?: Least, owner = false): Stop | undefined {
  if (!valid(next)) return 'invalid'
  if (rule && next < rule.floor) {
    if (batch || !rule.soft) return 'floor'
    if (typeof answer.reason !== 'string' || !answer.reason.trim()) return 'reason'
  }
  const said = typeof answer.reason === 'string' && !!answer.reason.trim()
  // Under what it cost: only an owner, one price at a time, who says why.
  if (cost !== undefined && (!valid(cost) || next < cost)) {
    if (!valid(cost) || batch || !owner) return 'cost'
    if (!said) return 'reason'
  }
  // Under the margin: the same.
  if (least && next < least.cents) {
    if (batch || least.hard) return 'floor'
    if (!said) return 'reason'
  }
  if (old && valid(old) && BigInt(Math.abs(next - old)) * 100n > BigInt(old) * BigInt(rule?.limit ?? DEFAULT_LIMIT) && answer.large !== true) return 'large'
}

export function checkRow(table: Table, was: Row | null, row: Row, currency: string, cost: number | undefined, answer: Answer = {}, batch = false, least?: Least, owner = false): Stop | undefined {
  const before = was ? book(table, was, currency) : [], after = book(table, row, currency)
  const stops: Stop[] = []
  for (const price of after) {
    const field = price.field!, raw = row.values[field], prior = before.find(one => one.field === field)?.cents
    if (raw === was?.values[field] && prior === price.cents) continue
    if (raw != null && raw !== '' && (!valid(price.cents) || raw !== price.cents / 10 ** minorDigits(currency))) return 'invalid'
    if (price.cents === undefined) continue // removing a listing, never a sale for zero
    const stop = guard(prior, price.cents, cost, row.priceRule, answer, batch, least, owner)
    if (stop) stops.push(stop)
  }
  return stops.find(stop => stop !== 'large') ?? stops[0]
}

/** Called under the workspace's serial write lock, after permissions and merge, before any commit. `pressed`: whoever is signed in did it on their own
 *  screen. An app, an import or a job that has an owner's sign-in is no owner here, and never goes under cost. */
export function wrongPrice(here: World, changes: readonly Change[], pressed = false): Stop | undefined {
  const edits = changes.filter(c => c.of === 'row' && c.now)
  for (const c of edits) {
    const was = c.was as Row | null, row = c.now as Row, table = here.one('table', row.table)
    const rule = row.priceRule, who = here.one('person', c.by)
    if (JSON.stringify(row.rivalRules) !== JSON.stringify(was?.rivalRules)) {
      if (!isOwner(who)) return 'owner'
      if (row.rivalRules !== undefined && !goodLimits(row.rivalRules)) return 'invalid'
    }
    if (JSON.stringify(rule) !== JSON.stringify(was?.priceRule)) {
      if (!isOwner(who)) return 'owner'
      if (!table?.sell || (rule !== undefined && (!rule || !valid(rule.floor) || (rule.soft !== undefined && typeof rule.soft !== 'boolean') ||
        (rule.limit !== undefined && (!valid(rule.limit) || rule.limit < 1 || rule.limit > 100))))) return 'invalid'
    }
    if (!table?.sell) continue
    const fields = [table.sell.price, ...(table.sell.channels ?? []).map(p => p.field)]
    const changed = fields.filter(field => row.values[field] !== was?.values[field])
    const added = row.deals?.filter(deal => !was?.deals?.some(old => old.id === deal.id && old.cents === deal.cents)) ?? []
    if (!changed.length && !added.length) continue
    const cost = costFor(here, table, row), least = leastFor(here, table, row, cost, c.by)
    for (const deal of added) {
      const stop = guard(undefined, deal.cents, cost, rule, {}, true, least)
      if (stop) return stop
    }
    const sign = row.priceSign, manual = !changes.some(edit => edit.of === 'priceRun') && !who?.agent && edits.length === 1 && changed.length === 1
    const answer = sign && sign.id && sign.id !== was?.priceSign?.id && changed.includes(sign.field) && !who?.agent ? sign : {}
    const stop = checkRow(table, was, row, currencyOf(here, table), cost, answer, !manual, least, pressed && isOwner(who))
    if (stop) return stop
  }
}
