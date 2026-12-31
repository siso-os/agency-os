// origin: siso build. A field that adds itself up from what happens elsewhere: the hours clocked on a row, what they cost, what was
// invoiced and paid, what is left. What was clocked on a task counts for the project it points at, and for that project's customer.
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { Bill, Field, Row, Shift, Table } from '../base/model.ts'
import { billSum } from '../base/bill-sum.ts'
import { isOwner } from '../base/line.ts'
import { MINUTE } from '../time/hours.ts'

export const LIVE = ['hours', 'cost', 'invoiced', 'paid', 'left'] as const
/** Everything but the hours is money, and that is for whoever sees all of it. */
export const seesLive = (box: Pick<Box, 'one' | 'me'>, field: Field) => (field.live ?? 'hours') === 'hours' || isOwner(box.one('person', box.me))

/** Kept as long as the list it was made from is the same one. */
function once<T extends object, R>(make: (from: T, box: Pick<Box, 'one' | 'all'>) => R) { const kept = new WeakMap<T, R>(); return (from: T, box: Pick<Box, 'one' | 'all'>): R => { let had = kept.get(from); if (had === undefined) kept.set(from, had = make(from, box)); return had } }
const clocked = once((shifts: Shift[]) => { const by = new Map<string, { minutes: number; open: Shift[] }>(); for (const one of shifts) { if (!one.on) continue; let at = by.get(one.on); if (!at) by.set(one.on, at = { minutes: 0, open: [] }); if (one.end === undefined) at.open.push(one); else at.minutes += Math.max(0, (one.end - one.start) / MINUTE - (one.rest ?? 0)) } return by })
const billed = once((bills: Bill[]) => { const by = new Map<string, Bill[]>(); for (const one of bills) if (one.row && one.way === 'in' && (one.state === 'sent' || one.state === 'paid')) { const at = by.get(one.row); if (at) at.push(one); else by.set(one.row, [one]) } return by })
const links = once((tables: Table[]) => new Map(tables.map((one) => [one.id, one.fields.filter((field) => field.type === 'link').map((field) => field.id)])))
const inside = once((rows: Row[], box) => {
  const by = new Map<string, string[]>(), at = links(box.all('table'), box)
  for (const row of rows) if (!row.bin) for (const field of at.get(row.table) ?? []) { const value = row.values[field]; if (Array.isArray(value)) for (const id of value as string[]) { const had = by.get(id); if (had) had.push(row.id); else by.set(id, [row.id]) } }
  return by
})
/** The row, the rows that point at it, and the rows that point at those. */
export function reach(box: Pick<Box, 'one' | 'all'>, id: string): Set<string> {
  const by = inside(box.all('row'), box), seen = new Set([id])
  let edge = [id]
  for (let deep = 0; deep < 2 && edge.length; deep++) edge = edge.flatMap((one) => (by.get(one) ?? []).filter((next) => { if (seen.has(next)) return false; seen.add(next); return true }))
  return seen
}
/** The clocks that run on it now. */
export const runningOn = (box: Pick<Box, 'one' | 'all'>, id: string): Shift[] => { const by = clocked(box.all('shift'), box); return by.size ? [...reach(box, id)].flatMap((one) => by.get(one)?.open ?? []) : [] }
export interface Living { value: number | undefined; /** What it is measured against, in the same unit. */ of?: number; /** Of that, how much is used: 0 to 1, and over it. */ part?: number }
export function living(box: Box, row: Row, field: Field, now = Date.now()): Living {
  const what = field.live ?? 'hours'
  if (!seesLive(box, field)) return { value: undefined }
  const all = reach(box, row.id), of = field.of ? Number(row.values[field.of]) || undefined : undefined, against = (used: number) => (of ? { of, part: used / of } : {})
  if (what === 'invoiced' || what === 'paid') {
    const by = billed(box.all('bill'), box), money = field.currency ?? box.one('house', 'house')?.currency, sum = (paid: boolean) => { let n = 0; for (const id of all) for (const bill of by.get(id) ?? []) if (bill.currency === money && (!paid || bill.state === 'paid')) n += billSum(bill).all; return n / 10 ** minorDigits(money ?? 'USD') }
    const invoiced = sum(false), value = what === 'paid' ? sum(true) : invoiced
    return { value: invoiced ? value : undefined, ...(what === 'paid' && !of && invoiced ? { of: invoiced, part: value / invoiced } : against(value)) }
  }
  const by = clocked(box.all('shift'), box)
  let minutes = 0, any = false
  for (const id of all) { const at = by.get(id); if (!at) continue; any = true; minutes += at.minutes; for (const one of at.open) minutes += Math.max(0, (now - one.start) / MINUTE - (one.rest ?? 0)) }
  const hours = minutes / 60, cost = hours * (field.rate ?? 0)
  if (what === 'left') return of === undefined ? { value: undefined } : { value: of - cost, ...against(cost) }
  return { value: any ? (what === 'hours' ? hours : cost) : undefined, ...against(what === 'hours' ? hours : cost) }
}
