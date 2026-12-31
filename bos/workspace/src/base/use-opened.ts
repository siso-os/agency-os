// origin: siso build. Whether a thing is opened over its list (./opened.tsx): then the bar says that thing's name, and not the list's.
import { createContext, useContext, useLayoutEffect, useSyncExternalStore } from 'react'

let open = 0
const heard = new Set<() => void>(), tell = () => { for (const one of heard) one() }
const hear = (one: () => void) => { heard.add(one); return () => { heard.delete(one) } }

/** The page of a thing says so while it stands. */
export const InOpened = createContext(false)
export function useStanding(stands: boolean): void {
  useLayoutEffect(() => { if (!stands) return; open += 1; tell(); return () => { open -= 1; tell() } }, [stands])
}
/** Something is opened over this: its own name and buttons wait. */
export function useCovered(): boolean { const any = useSyncExternalStore(hear, () => open > 0, () => false); return !useContext(InOpened) && any }
