// origin: siso build. The page whose three steps are being shown on the page itself.
import { useSyncExternalStore } from 'react'

let now: string | undefined
const hears = new Set<() => void>(), set = (next: string | undefined) => { now = next; for (const run of [...hears]) run() }
/** Shows how a page is used, step by step, with a light on the button each step speaks of. */
export const showHow = (id: string) => set(id)
export const howOver = () => set(undefined)
export const howIs = () => now
export const useHow = () => useSyncExternalStore((run) => { hears.add(run); return () => { hears.delete(run) } }, () => now, () => undefined)
/** What a step names, as it stands in the app: “Later”. */
export const namesIn = (step: string) => [...step.matchAll(/“([^”]+)”/g)].map((one) => one[1]!)
