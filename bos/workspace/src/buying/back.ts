// origin: siso build. Goods that went back to whoever sold them lower what we owe. Nothing is written for it: it is read off the slips that sent them back, so
// a slip that is called off takes it away again, and it is never there twice. What went back is taken from the last purchases with that supplier, never more
// of a thing than was bought, at what each came to on its paper: its part of what came off all of it and of the tax, but not of the van. Pure.
import type { Buy, StoreSlip } from '../base/model.ts'
import { round3 } from '../stock/lots.ts'
import { dayKey } from '../fields/values.ts'
import { lineSum } from './sums.ts'

export interface Back { slip: string; number: string; day: string; row: string; n: number; cents: number }
type Here = { all(of: 'buy'): readonly Buy[]; all(of: 'slip'): readonly StoreSlip[] }
const plain = (name: string) => name.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase(), whole = (n: number) => BigInt(Math.round(n * 1000))
/** What each line comes to on the paper, to the last cent: the parts together are the paper without the van. */
export function onPaper(buy: Pick<Buy, 'lines' | 'off' | 'vat'>): number[] {
  const own = buy.lines.map((one) => { try { return lineSum(one) ?? 0 } catch { return 0 } }), goods = own.reduce((n, one) => n + one, 0), all = Math.max(0, goods - (buy.off ?? 0) + (buy.vat ?? 0)); let upTo = 0, given = 0
  return own.map((one) => { upTo += one; const to = goods ? Number((BigInt(all) * BigInt(upTo) * 2n + BigInt(goods)) / (BigInt(goods) * 2n)) : 0, is = to - given; given = to; return is })
}
/** So much of a line, after so many of it went back before: all of them together are the line. */
const partOf = (cents: number, from: number, to: number, count: number) => { const at = (n: number) => Number((BigInt(cents) * whole(n) * 2n + whole(count)) / (whole(count) * 2n)); return at(to) - at(from) }
/** Purchase → what went back of it. */
export function backsBy(here: Here): Map<string, Back[]> {
  const out = new Map<string, Back[]>(), went = here.all('slip').flatMap((slip) => { const at = slip.do === 'out' && slip.why === 'back' && slip.state === 'done' && slip.who?.trim() ? slip.steps.findLast((one) => one.to === 'done')?.at : undefined; return at === undefined ? [] : [{ slip, at }] }).sort((a, z) => a.at - z.at || a.slip.id.localeCompare(z.slip.id))
  if (!went.length) return out
  const came = here.all('buy').flatMap((buy) => { const at = buy.state === 'in' ? buy.steps.findLast((one) => one.to === 'in')?.at : undefined; return at === undefined ? [] : [{ buy, at, sums: onPaper(buy), used: buy.lines.map(() => 0) }] }).sort((a, z) => z.at - a.at || z.buy.id.localeCompare(a.buy.id))
  for (const { slip, at } of went) for (const line of slip.lines) {
    let open = line.n
    for (const one of came) if (one.at <= at && plain(one.buy.who) === plain(slip.who!)) for (const [n, each] of one.buy.lines.entries()) {
      const some = each.stock === line.row ? round3(Math.min(open, each.count - one.used[n]!)) : 0; if (some <= 0) continue
      const from = one.used[n]!, to = round3(from + some), cents = partOf(one.sums[n]!, from, to, each.count); one.used[n] = to; open = round3(open - some)
      out.set(one.buy.id, [...(out.get(one.buy.id) ?? []), { slip: slip.id, number: slip.number, day: dayKey(at), row: line.row, n: some, cents }])
    }
  }
  return out
}
export const backSum = (backs: readonly Back[] = []) => backs.reduce((n, one) => n + one.cents, 0)
