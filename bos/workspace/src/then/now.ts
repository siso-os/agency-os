// origin: siso build. Whether the page shows now or an hour that is over. Little enough to be there from the start; what does the work
// comes when somebody goes back (then.ts).
import { useSyncExternalStore } from 'react'
import type { Box } from '../base/box.ts'
import { today } from '../base/words.ts'
import type { Then } from './then.ts'

let on: { then: Then; box: Box } | null = null
const hears = new Set<() => void>()
const set = (next: typeof on) => { on = next; today.now = next ? next.then.now : () => Date.now(); for (const hear of [...hears]) hear() }
const hear = (run: () => void) => { hears.add(run); return () => { hears.delete(run) } }
/** The past that is on the page, and the box it is read from: another one for every day. */
export const useThen = () => useSyncExternalStore(hear, () => on)
export const canGoBack = (box: Box) => !!box.source.stretch
/** To an hour. Left out: into the last day something happened, and the page runs back there before your eyes. */
export async function goBack(live: Box, at?: number): Promise<void> {
  const { Then } = await import('./then.ts'), then = await Then.open(live, at)
  then.turned = () => { if (on?.then === then) set({ then, box: then.box }) }
  set({ then, box: then.box })
}
export const comeBack = () => { if (on) set(null) }
