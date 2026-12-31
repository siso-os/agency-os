// origin: siso build. What a question comes to, all of it together, in the house's smallest coin. Over the sum the owner set a chat only opens
// the workspace, so what cannot be told as a sum is more than any sum.
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { GATHERED_WORTH } from '../base/gather-said.ts'
import { same } from '../base/merge.ts'
import type { Bill, Change, Kind, Offset, Order, Row } from '../base/model.ts'
import { billSum } from '../money/sums.ts'
import { sumOf } from '../order-rules/order.ts'
import { isAmount } from '../roles/api.ts'

/** `free`: no money in it. `sum`: it is added up below. `any`: it may be any sum. A new kind does not build until somebody has said which. */
const COMES_TO: Record<Kind, 'free' | 'sum' | 'any'> = {
  row: 'sum',
  remark: 'free', message: 'free', later: 'free', notice: 'free', room: 'free', snag: 'free', copy: 'free', deed: 'free', department: 'free',
  login: 'any', hatch: 'any', table: 'any', person: 'any', house: 'any', job: 'any', stay: 'any', gate: 'any', role: 'any', outlet: 'any', pitch: 'any', advert: 'any', letter: 'any', route: 'any',
  ...GATHERED_WORTH,
}
/** All sums in it added up. Nothing: there is no money in it at all. */
export function worthOf(box: Pick<Box, 'one'>, changes: readonly Pick<Change, 'of' | 'was' | 'now'>[]): number | undefined {
  const own = box.one('house', 'house')!.currency; let all: number | undefined
  const put = (n: number, currency = own) => { all = (all ?? 0) + (currency === own && Number.isFinite(n) ? Math.abs(n) : Infinity) }
  for (const { of, was, now } of changes) {
    const item = now ?? was, is = COMES_TO[of]
    if (is === 'free') continue
    if (of === 'bill') put(billSum(item as Bill).all, (item as Bill).currency)
    else if (of === 'order') put(sumOf(item as Order).all, (item as Order).currency)
    else if (of === 'offset') put((item as Offset).cents, (item as Offset).currency)
    else if (of === 'row') {
      const table = box.one('table', (item as Row).table), had = was as Row | null, next = now as Row | null
      if (!table) { put(Infinity); continue }
      for (const field of table.fields) { const a = had?.values[field.id], z = next?.values[field.id]; if (isAmount(field) && !same(a, z)) put(Math.max(Math.abs(Number(a) || 0), Math.abs(Number(z) || 0)) * 10 ** minorDigits(field.currency ?? own), field.currency ?? own) }
      // How many there are, what each cost, and a price for some days, is money too.
      if (table.stock && ([table.stock.field, table.stock.cost].some((id) => id && !same(had?.values[id], next?.values[id])) || (['slips', 'coming', 'lots', 'deals'] as const).some((key) => !same(had?.[key], next?.[key])))) put(Infinity)
    } else put(Infinity)
  }
  return all
}
