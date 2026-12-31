// origin: siso build. What is being shown just now: an answer was found, its page is opened, and the button it speaks of is pointed at there.
import { useSyncExternalStore } from 'react'
import type { Doc } from '../base/model.ts'
import { go } from '../base/words.ts'

export type Shown = Pick<Doc, 'id' | 'title' | 'body' | 'shows'>
let now: Shown | undefined
const hears = new Set<() => void>()
const hear = (run: () => void) => { hears.add(run); return () => { hears.delete(run) } }
const set = (next: Shown | undefined) => { now = next; for (const run of [...hears]) run() }
/** Opens the page an answer is about. One that is about no page is opened itself. */
export function showMe(doc: Shown) { const [first, ...more] = doc.shows?.at.split('/') ?? []; if (!first) return go('docs', doc.id); go(first, ...more); set(doc) }
export const shownIt = () => set(undefined)
export const useShown = () => useSyncExternalStore(hear, () => now)
