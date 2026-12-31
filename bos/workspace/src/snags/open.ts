// origin: siso build. Whether "What is not right?" stands open: the menu, a page that broke and the page of problems all open the same one.
import { useSyncExternalStore } from 'react'

let open = false
const hears = new Set<() => void>()
const hear = (run: () => void) => { hears.add(run); return () => { hears.delete(run) } }
export const askWhat = (now: boolean) => { open = now; for (const run of [...hears]) run() }
export const useAskWhat = () => useSyncExternalStore(hear, () => open)
