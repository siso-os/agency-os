// origin: siso build. What happened to a row: the edits as they were kept, told as moments. One person's edits within ten minutes are
// one moment, and a value that went there and back in it is nothing.
import type { Box } from '../base/box.ts'
import { same, slim } from '../base/merge.ts'
import type { Change, Deed, Field, Row, Table } from '../base/model.ts'
import { empty, fixed, setValues } from '../fields/api.ts'

export interface Bit { field: Field; was: unknown; now: unknown; /** So many came or went: it is not another value, and there is none to put back. */ moved?: true }
export interface Moment { id: string; by: string; at: number; bits: Bit[]; how?: 'made' | 'binned' | 'back' | 'wrote'; /** What the agent was told, and where that is kept. */ deed?: Deed }
const NEAR = 600_000
type Part = Partial<Row> | null

/** Newest first. */
export function momentsOf(table: Table, changes: Change[], deeds: Deed[] = []): Moment[] {
  const by = new Map(table.fields.map((one) => [one.id, one])), of = new Map(deeds.flatMap((deed) => deed.changes.map((one) => [one.id, deed] as const))), out: Moment[] = []
  for (const { id, by: who, at, was, now } of [...changes].sort((a, z) => a.at - z.at)) {
    const a = (was as Part)?.values ?? {}, z = (now as Part)?.values ?? {}, deed = of.get(id), last = out.at(-1), row = now as Part
    const how = !was ? 'made' : row && 'bin' in row && row.bin ? 'binned' : was && 'bin' in was && (was as Row).bin && !row?.bin ? 'back' : row && 'body' in row && (!('table' in row) || !same(row.body, (was as Row).body)) ? 'wrote' : undefined
    const bits = !was ? [] : [...new Set([...Object.keys(a), ...Object.keys(z)])].flatMap((key): Bit[] => { const field = by.get(key); return field && !fixed(field) && !same(a[key], z[key]) && !(empty(a[key]) && empty(z[key])) ? [{ field, was: a[key], now: z[key] }] : [] })
    // What was put on a shelf or taken off it, by hand.
    const stock = by.get(table.stock?.field ?? ''), moved = stock && (now as Part)?.slips ? (now as Row).slips!.filter((one) => !(was as Part)?.slips?.some((had) => had.id === one.id)) : []
    if (stock && was) for (const { n, why } of moved) bits.push({ field: stock, was: undefined, now: { add: n, ...(why ? { why } : {}) }, moved: true })
    if (!bits.length && !how) continue
    if (last && last.by === who && at - last.at < NEAR && last.deed === deed && (last.how === how || !how || !last.how) && how !== 'made') {
      last.at = at; last.id = id; last.how ??= how
      for (const bit of bits) { const had = bit.moved ? undefined : last.bits.find((one) => one.field.id === bit.field.id && !one.moved); if (had) had.now = bit.now; else last.bits.push(bit) }
    } else out.push({ id, by: who, at, bits, how, deed })
  }
  return out.flatMap((one) => { const bits = one.bits.filter((bit) => !same(bit.was, bit.now)); return bits.length || one.how ? [{ ...one, bits }] : [] }).reverse()
}
/** The values as they were just after a moment: what came later is taken off again, one edit after the other. */
export function valuesAt(row: Row, moments: Moment[], id: string): Row['values'] {
  const values = { ...row.values }
  for (const one of moments) { if (one.id === id) break; for (const { field, was, moved } of one.bits) if (!moved) values[field.id] = was }
  return values
}
export const putBack = (box: Box, row: Row, values: Row['values']) => { const now = box.one('row', row.id); if (now) setValues(box, now, { ...now.values, ...values }) }

const WIDE = 2_000
/** As little of an edit as tells what happened: no whole page of writing, and no picture kept inside a value. */
export function lean(change: Change): Change {
  const light = (part: Part): Part => part && { ...('bin' in part ? { bin: part.bin } : {}), ...('body' in part ? { body: [] } : {}), ...(part.slips ? { slips: part.slips } : {}), ...(part.values ? { values: Object.fromEntries(Object.entries(part.values).map(([key, value]) => [key, typeof value === 'string' && value.length > WIDE ? `${value.slice(0, WIDE)}…` : value])) } : {}) }
  const { was, now } = slim(change.was as Part, change.now as Part)
  return { ...change, was: light(was) as Change['was'], now: light(now) as Change['now'] }
}
/** What this page has seen of a row since it opened, for a source that keeps no history. */
export const seenHere = (box: Box, id: string): Change[] => box.changes.filter((one) => one.of === 'row' && one.item === id)
