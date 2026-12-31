// origin: siso build. An answer between the press and the deed. For a few seconds it is given and nothing has happened: the question is out of every list and
// every figure, and still as it was in the book. Then it goes, but only to the very words that were read, and what became of it is read from the book
// afterwards. No page says "done" of itself.
import { useSyncExternalStore } from 'react'
import type { Box } from './base/box.ts'

export type Say = 'yes' | 'no'
/** `in`: theirs is in, and so many more have to say yes. `asks`: a rule of the house wants somebody's yes first. `before`: it was answered already. `moved`: it is
 *  not what was read. `stuck`: it still waits. `refused`: the others did not take it. `kept`: on this device until there is a connection. */
export type End = { is: 'done' | 'asks' | 'before' | 'moved' | 'stuck' | 'kept' } | { is: 'in'; more: number } | { is: 'refused'; why: string }

const going = new WeakMap<Box, Map<string, Say>>(), gone = new WeakMap<Box, Set<string>>(), ears = new Set<() => void>()
let beat = 0, last = 0
const NONE: ReadonlyMap<string, Say> = new Map()
const hear = () => { beat++; for (const one of [...ears]) one() }
/** What was answered here and is not done yet. */
export const goingOf = (box: Box): ReadonlyMap<string, Say> => going.get(box) ?? NONE
export function setGoing(box: Box, ids: readonly string[], say?: Say) {
  const had = going.get(box) ?? new Map<string, Say>()
  for (const id of ids) if (say) had.set(id, say); else had.delete(id)
  going.set(box, had); const past = gone.get(box); if (past) for (const id of ids) past.delete(id)
  hear()
}
/** It has left: there is no way back any more, and it is not done yet either. */
export const hasLeft = (box: Box, id: string) => !!gone.get(box)?.has(id)
export function setLeft(box: Box, ids: readonly string[]) { gone.set(box, new Set([...(gone.get(box) ?? []), ...ids])); hear() }
export const answeringBeat = () => beat
export const useAnswering = () => useSyncExternalStore((run) => { ears.add(run); return () => { ears.delete(run) } }, answeringBeat, () => 0)
/** When something was last answered from here: an empty list a moment later is this person's own work. */
export const lastAnswered = () => last
export const answeredNow = () => { last = Date.now() }

/** What was answered here in this sitting, and what came of it: a row that still stands there says so, and never "done" before it is. */
const told = new WeakMap<Box, Map<string, { say: Say; is?: End['is'] }>>()
export const saidOf = (box: Box, id: string) => told.get(box)?.get(id)
export function tell(box: Box, id: string, say: Say, is?: End['is']) { const had = told.get(box) ?? new Map<string, { say: Say; is?: End['is'] }>(); had.set(id, { say, is }); told.set(box, had) }
