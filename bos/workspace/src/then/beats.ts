// origin: siso build. What happened on a day, for the bar under the page: all that "The day" tells, and the edits it leaves out because
// somebody changed the same thing again later.
import type { Box } from '../base/box.ts'
import type { Change, Kind, Lang } from '../base/model.ts'
import { piecesOf, type Piece } from '../hands/told.ts'
import { placeOf } from '../hands/where.ts'
import { happened } from '../story/happened.ts'
import type { Then } from './then.ts'

/** `path` is where it can be seen. */
export interface Beat { id: string; at: number; by?: string; name?: string; says: Piece[]; changes?: Change[]; quote?: string; path?: string; quiet?: boolean; many: number }
const TOLD = new Set<Kind>(['row', 'doc', 'day', 'board', 'table', 'list', 'card', 'goal', 'screen', 'post', 'rule'])
const SOON = 4 * 60_000

export function beatsOf(then: Then, lang: Lang): Beat[] {
  const { live, box, stretch: { from, until, steps } } = then, told = new Set<string>()
  const beats = happened(live, from, until + 1, lang).map((one): Beat => {
    for (const change of one.changes ?? []) told.add(change.id)
    const place = one.changes?.length ? placeOf(live, one.changes.at(-1)!) : null
    return { id: one.id, at: one.at, by: one.by, name: one.name, says: one.says, changes: one.changes, quote: one.quote, path: place?.path ?? one.href?.replace(/^#\//, '').split('/at/')[0], quiet: one.quiet, many: one.many ?? 1 }
  })
  const heaps = new Map<string, Change[]>()
  const shut = (key: string) => { const some = heaps.get(key); heaps.delete(key); if (some) add(some) }
  const add = (some: Change[]) => {
    const last = some.at(-1)!, says = piecesOf(live, some, lang)
    if (says.some((one) => one.name && one.words)) beats.push({ id: last.id, at: last.at, by: last.by, says, changes: some, path: (placeOf(live, last) ?? placeOf(box, last))?.path, many: some.length })
  }
  for (const step of steps) {
    if (!TOLD.has(step.of) || !step.was || !step.now || told.has(step.id) || (live.one(step.of, step.item) as { at?: number } | undefined)?.at === step.at || !live.one(step.of, step.item)) continue
    const key = `${step.by} ${step.of} ${step.item}`
    if (heaps.has(key) && step.at - heaps.get(key)!.at(-1)!.at > SOON) shut(key)
    heaps.set(key, [...(heaps.get(key) ?? []), step])
  }
  for (const key of [...heaps.keys()]) shut(key)
  return beats.sort((a, z) => a.at - z.at)
}
