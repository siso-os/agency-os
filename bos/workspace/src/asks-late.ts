// origin: siso build. What waits is worked out with a little of every module (`asks.ts`). The page stands first, and the figures come a moment
// later. Home uses the same subscription. A part that did not come is said to be missing: it is not "nothing waits".
import { useSyncExternalStore } from 'react'
import type { Box } from './base/box.ts'
import type { Ask } from './modules.tsx'

type Whole = typeof import('./asks.ts')
type Made = ReturnType<Whole['asksFor']>
let whole: Whole | undefined, had: Promise<Whole> | undefined, came = 0, coming = 0
const ears = new Set<() => void>(), lost = new Set<object>(), made: Partial<Record<'en' | 'vi', Made>> = {}, WHOLE = {}
const tell = () => { came++; for (const one of [...ears]) one() }
export const asksAre = (all: Whole) => { whole = all; lost.delete(WHOLE); tell(); return all }
export const bringAsks = () => (had ??= import('./asks.ts').then(asksAre, (error: unknown) => { had = undefined; lost.add(WHOLE); tell(); throw error }))
const hear = (run: () => void) => { ears.add(run); void bringAsks().catch(() => {}); return () => { ears.delete(run) } }
/** What waits in a part that is fetched only where a house has it: nothing yet, until it is there. One that did not come is not asked for again by itself. */
export function brought<T>(bring: () => Promise<T>): () => T | undefined {
  let all: T | undefined, on = false; const own = {}
  return () => {
    if (!all && !on && !lost.has(own)) { on = true; coming++; void bring().then((got) => { all = got }, () => { lost.add(own) }).then(() => { on = false; coming--; tell() }) }
    return all
  }
}
/** Whether every part that is asked is there. */
export const asksStand = (): { is: 'here' | 'coming' | 'lost' } => ({ is: lost.size ? 'lost' : !whole || coming ? 'coming' : 'here' })
export const asksCame = () => came
/** Fetches what did not come once more. */
export function asksAgain() { lost.clear(); tell(); void bringAsks().catch(() => {}) }
/** Draws its part once more when they are there. */
export const useAsksHere = () => useSyncExternalStore(hear, () => came, () => 0)
/** A module that is off for most keeps its own to itself: they are fetched the first time something of it is there, and nothing waits until they are. */
export function askApart(there: (box: Box) => boolean, bring: () => Promise<(box: Box, lang: 'en' | 'vi') => Ask[]>) {
  const own = brought(bring)
  return (box: Box, lang: 'en' | 'vi'): Ask[] => (there(box) ? own()?.(box, lang) ?? [] : [])
}
/** One module's. Nothing waits yet while they are on their way. */
export const askIn = <K extends keyof Made>(lang: 'en' | 'vi', of: K) => (box: Box): Ask[] => (whole ? (made[lang] ??= whole.asksFor(lang))[of](box) : [])
/** How many are to be rung today. A guest rings nobody. */
export const callsNow = (box: Box): number => (box.one('person', box.me)?.access === 'guest' ? 0 : whole?.todayFor(box).next.length ?? 0)
/** What waits beside the questions: one's own tasks, and what agents have in hand. */
export const extraNow = (): Pick<Whole, 'tasks' | 'agents'> => whole ?? { tasks: () => [], agents: () => [] }
/** The leading stock request comes from the same loaded module as its pictures. */
export const restockNow = (box: Box, id: string) => whole?.restockPreview(box, id)
