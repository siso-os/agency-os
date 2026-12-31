// origin: a partner's rules, taken over and set on the box. Letting something through without its paper: who, why, and who looked at it since.
import { isOwner } from '../base/line.ts'
import type { Box } from '../base/box.ts'
import { newId, type Entry, type Odd } from '../base/model.ts'
import { looseOf, type Paper } from './check.ts'

/** Fewer letters than this is no reason. */
export const mayPass = (box: Box) => isOwner(box.one('person', box.me)) || box.one('house', 'house')?.exceptionKeeper === box.me
export const WORDS = 5
export const enough = (why: string) => why.trim().length >= WORDS
const odd = (box: Box, on: Odd['on'], cents: number, currency: string, day: string, why: string): Odd => ({ id: newId(), on, why: why.trim(), cents, currency, day, by: box.me, at: Date.now() })
/** Everything of a paper that nothing shows is let through at once. */
export function letThrough(box: Box, paper: Paper, day: string, why: string): number {
  const loose = looseOf(paper); if (!mayPass(box) || !enough(why) || !day) return 0
  box.together(() => { for (const one of loose) box.put('odd', odd(box, { of: one.of, id: one.id }, one.cents, paper.currency, day, why)) })
  return loose.length
}
/** A line of the bank nobody understands: it still waits, and says why. */
export const flagLine = (box: Box, entry: Entry, why: string) => box.put('odd', odd(box, { of: 'entry', id: entry.id }, entry.cents, box.one('account', entry.account)!.currency, entry.on, why))
export const flagOf = (all: readonly Odd[], entry: string) => all.find((one) => !one.off && one.on.of === 'entry' && one.on.id === entry)
export const withdraw = (box: Box, some: readonly Odd[]) => box.together(() => { for (const one of some) box.patch('odd', one.id, { off: { by: box.me, at: Date.now() } }) })
export const lookedAt = (box: Box, ids: readonly string[], words: string) => box.together(() => { for (const id of ids) if (!box.one('odd', id)?.seen) box.patch('odd', id, { seen: { by: box.me, at: Date.now(), ...(words.trim() ? { words: words.trim() } : {}) } }) })
