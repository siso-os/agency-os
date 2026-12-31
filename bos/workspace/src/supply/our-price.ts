// origin: siso build. What we sell a supplier's goods for, changed beside their line. Every new price is weighed by the rules of the price batches
// (`prices/batch.ts`) and goes into the same ledger, so it keeps the same floors, the same record and the same way back as one changed in Products.
import type { Box } from '../base/box.ts'
import type { Row, Table } from '../base/model.ts'
import { centsIn, type Thing } from '../goods/door.ts'
import { readNumber } from '../base/number.ts'
import { conflict, preview, reverse, type Preview, type PriceRun } from '../prices/door.ts'
import type { Good } from './work.ts'

export type Stop = Preview['held'][number]['why']
export type MayPrice = (table: Table, row: Row, field: string) => boolean
/** One product and what its price becomes. `why`: it stays as it is, and for what reason. `unread`: what was typed is no amount. */
export interface PriceLine { one: Thing; was?: number; cents?: number; why?: Stop | 'unread'; same?: true }
export interface Weighed { lines: PriceLine[]; run: PriceRun; /** Moves by more than the shop lets through unasked. */ large: number; stopped: number }

const shopPrice = (one: Thing) => one.prices[0]
/** What the shop asks for it, whatever deal runs today. */
export const wasOf = (one: Thing): number | undefined => { const at = shopPrice(one); return at?.usual ?? at?.cents }

/** What was typed for each, weighed line by line. An empty box keeps today's price. `large` lets through those that move a lot; nothing lets one under its floor. */
export function weighPrices(box: Box, things: readonly Thing[], typed: ReadonlyMap<string, string>, { reason, large, may }: { reason: string; large: boolean; may: MayPrice }): Weighed {
  const asked: { code: string; one: Thing; cents: number }[] = [], lines = things.map((one): PriceLine => {
    const was = wasOf(one), text = typed.get(one.id)?.trim() ?? '', line: PriceLine = { one, ...(was === undefined ? {} : { was }) }
    if (!text) return { ...line, same: true }
    const cents = /\d/.test(text) ? centsIn(readNumber(text), one.currency) : undefined
    if (cents === undefined) return { ...line, why: 'unread' }
    const ask = { code: one.code, one, cents }, plan = preview(box, [one], shopPrice(one)?.id ?? '', [ask], reason, false, may), why = plan.held[0]?.why
    if (plan.same) return { ...line, cents, same: true }
    if (!why || (why === 'large' && large)) asked.push(ask)
    return { ...line, cents, ...(why ? { why } : {}) }
  })
  const big = lines.filter((one) => one.why === 'large').length
  const { run } = preview(box, asked.map((each) => each.one), 'price', asked, reason, large && big > 0, may)
  return { lines, run, large: big, stopped: lines.filter((one) => one.why && one.why !== 'large').length }
}

/** What suppliers say it sells for in a shop, where all who say it agree. One that may not be the same thing after all does not count. */
export function theirRetail(good: Pick<Good, 'theirs'>, currency: string): { cents?: number; why?: 'none' | 'apart' | 'doubt' } {
  const say = good.theirs.filter((one) => one.line.sell && one.currency === currency && !one.old), sure = say.filter((one) => one.heap !== 'doubt' && !one.doubts), all = new Set(sure.map((one) => one.line.sell!))
  return all.size === 1 ? { cents: [...all][0]! } : { why: all.size ? 'apart' : say.length ? 'doubt' : 'none' }
}

/** The way back for the last change of this one price, while there is one: made by a batch of theirs (an owner: anybody's), untouched since, in the last seven days. */
export function lastChange(box: Box, row: string): { run: PriceRun; back: PriceRun } | undefined {
  const id = box.one('row', row)?.priceSign?.id, run = id ? box.one('priceRun', id) : undefined
  if (!run || run.undo) return
  const back = reverse(run, box.me, new Set([row]))
  return conflict(box, back) ? undefined : { run, back }
}
