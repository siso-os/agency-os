// origin: a partner's supplier page, taken over as code and set on the box. What a new thing of ours says, made from a line of
// a supplier's: `make.ts` makes them.
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { Field, Table } from '../base/model.ts'
import { shelves } from '../buying/find.ts'
import { stockOf } from '../stock/stock.ts'
import { gtin } from './match/codes.ts'
import { pairId, standsAt } from './pairs.ts'
import type { Supply } from './kinds.ts'
import type { Their } from './work.ts'

/** The table a new thing goes in: the one most of this supplier's things are in, else the first that sells, else the first with a shelf. */
export function homeOf(box: Box, theirs: readonly Their[], seller: string): Table | undefined {
  const all = shelves(box).filter((one) => one.fields[0]?.type === 'text'), many = new Map<string, number>()
  for (const one of theirs) if (one.held && one.seller === seller) { const table = box.one('row', one.held.row)?.table; if (table) many.set(table, (many.get(table) ?? 0) + 1) }
  return [...all].sort((a, z) => (many.get(z.id) ?? 0) - (many.get(a.id) ?? 0) || Number(!!z.sell) - Number(!!a.sell))[0]
}
const amount = (cents: number, currency: string) => cents / 10 ** minorDigits(currency)
/** What the new row says: only what the line says, and only where the table has a place for it. */
export function valuesOf(box: Box, table: Table, one: Their): Record<string, unknown> {
  const house = box.one('house', 'house')!.currency, { line } = one, { sell } = table, stock = stockOf(table), field = (id: string | undefined): Field | undefined => (id ? table.fields.find((each) => each.id === id) : undefined), out: Record<string, unknown> = { [table.fields[0]!.id]: line.name }
  const words = (id: string | undefined, said: string | undefined) => { const at = field(id); if (!at || !said) return; if (at.type === 'choice') { const option = at.options?.find((each) => each.label.toLowerCase() === said.toLowerCase()); if (option) out[at.id] = option.id } else if (at.type === 'text') out[at.id] = said }
  const money = (id: string | undefined, cents: number | undefined) => { const at = field(id); if (at && cents && one.currency === (at.currency ?? house)) out[at.id] = amount(cents, one.currency) }
  words(sell?.code, gtin(line.bars) ? line.bars!.trim() : line.model); words(sell?.brand, line.brand); words(sell?.group, line.group); words(stock?.unit, line.unit)
  // A supplier's suggested retail price (`line.sell`) never becomes our live selling price by itself; it waits for approval.
  money(stock?.cost, line.price)
  const from = field(stock?.from); if (from?.type === 'link' && box.one('row', one.seller)?.table === from.to) out[from.id] = [one.seller]
  return out
}
/** A cost somebody let through goes to the things made while it waited: only where none stands yet, a cost of ours is never written over. */
export function costsLetIn(box: Box, one: Supply, codes: ReadonlySet<string>): void {
  const house = box.one('house', 'house')!.currency
  for (const { code, price } of one.lines) {
    if (!price || !codes.has(code)) continue
    const row = box.one('row', standsAt(box.one('pair', pairId(one.seller, code))).held?.row), table = row && box.one('table', row.table), at = table?.fields.find((each) => each.id === stockOf(table)?.cost)
    if (!row || row.bin || !at || one.currency !== (at.currency ?? house) || ![undefined, null, ''].includes(row.values[at.id] as null)) continue
    box.patch('row', row.id, { values: { ...row.values, [at.id]: amount(price, one.currency) }, at: Date.now(), by: box.me })
  }
}
