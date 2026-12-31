// origin: siso build. What a deed changed, looked at closely: the fields that are not what they were, a page before beside the page now, and
// deeds that are one piece of work told as one.
import type { Box } from '../base/box.ts'
import type { Change, Deed, Field, Row, Table } from '../base/model.ts'
import { fixed } from '../fields/values.ts'
import { setsUp } from './foresee.ts'
import { heapsOf } from './told.ts'

/** The fields of a row that are not what they were. */
export const fieldsChanged = (box: Box, change: Change): { table: Table; field: Field }[] => {
  const now = change.now as Row | null, was = change.was as Row | null, table = box.one('table', (now ?? was)?.table)
  return table ? table.fields.filter((field) => !fixed(field) && JSON.stringify(now?.values[field.id] ?? null) !== JSON.stringify(was?.values[field.id] ?? null) || (field.id === table.stock?.field && (now?.slips?.length ?? 0) !== (was?.slips?.length ?? 0))).map((field) => ({ table, field })) : []
}

export interface Line { how: ' ' | '+' | '-'; words: string }
/** What went and what came, in the order of the page: the longest run of lines both have in common stays. */
export function linesOf(was: string, now: string): Line[] {
  const a = was ? was.split('\n') : [], z = now ? now.split('\n') : []
  let head = 0, tail = 0
  while (head < a.length && head < z.length && a[head] === z[head]) head += 1
  while (tail < a.length - head && tail < z.length - head && a[a.length - 1 - tail] === z[z.length - 1 - tail]) tail += 1
  const old = a.slice(head, a.length - tail), fresh = z.slice(head, z.length - tail), wide = fresh.length + 1, middle: Line[] = []
  // Two long texts with nothing in common are told as one gone and one come: a table of them would be millions of cells.
  if (old.length * fresh.length > 1_000_000) middle.push(...old.map((words): Line => ({ how: '-', words })), ...fresh.map((words): Line => ({ how: '+', words })))
  else {
    const best = new Uint16Array((old.length + 1) * wide)
    for (let i = old.length - 1; i >= 0; i--) for (let j = fresh.length - 1; j >= 0; j--) best[i * wide + j] = old[i] === fresh[j] ? best[(i + 1) * wide + j + 1]! + 1 : Math.max(best[(i + 1) * wide + j]!, best[i * wide + j + 1]!)
    for (let i = 0, j = 0; i < old.length || j < fresh.length;) {
      if (i < old.length && j < fresh.length && old[i] === fresh[j]) { middle.push({ how: ' ', words: old[i]! }); i += 1; j += 1 }
      else if (i < old.length && (j >= fresh.length || best[(i + 1) * wide + j]! >= best[i * wide + j + 1]!)) { middle.push({ how: '-', words: old[i]! }); i += 1 }
      else { middle.push({ how: '+', words: fresh[j]! }); j += 1 }
    }
  }
  return [...a.slice(0, head).map((words): Line => ({ how: ' ', words })), ...middle, ...a.slice(a.length - tail).map((words): Line => ({ how: ' ', words }))]
}

/** Deeds that are one piece of work: the same thing done to the same place, one soon after the other. */
const SOON = 20 * 60_000
export function runsOf(box: Box, deeds: Deed[]): Deed[][] {
  const runs: { key: string; deeds: Deed[] }[] = []
  for (const one of deeds) {
    const heap = heapsOf(box, one.changes)[0], key = setsUp(one.changes) ? one.id : `${one.by}/${one.state}/${heap?.says}/${heap?.at}`, last = runs.at(-1)
    if (last && last.key === key && one.state !== 'asks' && last.deeds.at(-1)!.at - one.at < SOON) last.deeds.push(one); else runs.push({ key, deeds: [one] })
  }
  return runs.map((one) => one.deeds)
}
