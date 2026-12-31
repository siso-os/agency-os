// origin: siso build. First-page link and row-name helpers, without `base/facts.ts` or `numbers/names.ts`.
import type { Box } from './box.ts'
import { gatheredHref, gatheredName, type GatheredLinkedKind } from './gather.ts'
import { saidAt, type LinkBox } from './kind.ts'
import { to, when } from './words.ts'
import { say } from '../fields/values.ts'

export type On = { of: 'row' | 'room' | 'person' | 'job' | 'deed' | 'steps' | 'paper' | 'stay' | 'login' | 'hatch' | 'settings' | 'department' | GatheredLinkedKind; id: string; at?: string }
export function hrefOf(box: Box, on: On | undefined): string {
  if (!on) return to('home')
  const own = gatheredHref(on.of, on.id, box as unknown as LinkBox, on.at)
  if (own !== undefined) return own
  if (on.of === 'row') return saidAt(to('tables', box.one('row', on.id)?.table, 'row', on.id), on.at)
  if (on.of === 'room' && on.at) { const under = box.one('message', on.at)?.under; return under ? to('talk', on.id, under, 'at', on.at) : to('talk', on.id, 'at', on.at) }
  if (on.of === 'person' && box.one('person', on.id)?.agent) return to('agents', on.id)
  if (on.of === 'stay') return box.one('person', on.id) ? to('people', on.id, 'start') : to('people')
  if (on.of === 'paper') return to('paper')
  if (on.of === 'steps') return to('wins', 'road')
  if (on.of === 'deed' && box.one('deed', on.id)?.gates) return to('yes', on.id)
  if (on.of === 'settings') return to('settings', on.id)
  if (on.of === 'login') return to('people', 'logins', on.id)
  if (on.of === 'hatch') { const at = box.one('hatch', on.id)?.on; return at ? hrefOf(box, at) : to('home') }
  return to(({ room: 'talk', person: 'people', job: 'agents', deed: 'agents', department: 'dept' } as Record<string, string>)[on.of], on.id)
}
/** Short name of a thing for live presence, without loading document facts or chart titles. */
export const itemName = (box: Box) => (of: string, id: string): string => gatheredName(of, id, box as unknown as LinkBox) ?? (of === 'person' ? box.one('person', id)?.name : of === 'row' ? rowName(box, id) : of === 'day' ? when(Number(id)) : of === 'department' ? box.one('department', id)?.name : '') ?? ''
/** What a row is called: its first field. */
export function rowName(box: Box, id: string): string {
  const row = box.one('row', id), table = row && box.one('table', row.table), first = table?.fields[0]; if (!row || !first) return ''
  if (first.type === 'text') return String(row.values[first.id] ?? '')
  // A visit is called by its dog, and a dog by its name. Two that call each other by name end here.
  if (deep > 3) return ''
  deep += 1; try { return say(box, table, row, first) } finally { deep -= 1 }
}
let deep = 0
