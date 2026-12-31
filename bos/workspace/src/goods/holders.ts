import type { Box } from '../base/box.ts'
import { KINDS, type Kind, type Row } from '../base/model.ts'

export interface Holder { of: Kind; id: string; table?: string }
/** What only tells what happened holds nothing. */
const TELLS = new Set<Kind>(['productRun', 'haul', 'deed', 'past', 'amend', 'notice', 'ran', 'house', 'snag'])
/** What was built on these things since: a row that points at one, an order, a bill, a remark. The first of each. */
export function holdersOf(box: Pick<Box, 'all'>, ids: ReadonlySet<string>): Map<string, Holder> {
  const found = new Map<string, Holder>(), look = (value: unknown, by: Holder): void => { if (typeof value === 'string') { if (ids.has(value) && !found.has(value)) found.set(value, by) } else if (Array.isArray(value)) for (const one of value) look(one, by); else if (value && typeof value === 'object') for (const one of Object.values(value)) look(one, by) }
  if (ids.size) for (const of of KINDS) if (!TELLS.has(of)) for (const item of box.all(of)) { const row = of === 'row' ? item as Row : undefined; if (row && (ids.has(row.id) || row.bin)) continue; look(item, { of, id: item.id, ...(row ? { table: row.table } : {}) }) }
  return found
}
