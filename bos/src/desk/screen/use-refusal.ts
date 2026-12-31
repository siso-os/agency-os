// origin: siso build. Which refusal of a page is the one to draw (./refusal.tsx says the rules).
import { createContext, useContext, useId, useLayoutEffect, useSyncExternalStore } from 'react'

/** One refusal drawn on the page: `part` said so itself; `region` is the drawer or tab it is in (null: the page). */
type Entry = { id: string; part: boolean; region: string | null }
export type Scope = { ids: Entry[]; listeners: Set<() => void>; subscribe: (fn: () => void) => () => void; set: (ids: Entry[]) => void }
export const ScopeContext = createContext<Scope | null>(null)
/** Whether a read of the page's own answered (RefusalScope's `answered`). */
export const AnsweredContext = createContext(false)
/** The drawer or tab a refusal is drawn in (RefusalRegion), or null. */
export const RegionContext = createContext<string | null>(null)
/** The page is refused: nothing of its own answered and a refusal that is not a declared part is drawn. */
export const pageRefused = (ids: Entry[], answered: boolean) => !answered && ids.some((e) => !e.part)

const none = () => () => {}
/**
 * True when this refusal is the one to draw (or always, outside a scope). A refused page draws its first refusal only;
 * a page that is not refused draws the first refusal of each region (the page itself is one). `part`: declared one band.
 */
export function useFirstRefusal(part: boolean): boolean {
  const scope = useContext(ScopeContext)
  const answered = useContext(AnsweredContext)
  const region = useContext(RegionContext)
  const id = useId()
  useLayoutEffect(() => {
    if (!scope) return
    scope.set([...scope.ids, { id, part, region }])
    return () => scope.set(scope.ids.filter((x) => x.id !== id))
  }, [scope, id, part, region])
  const draws = () => {
    if (!scope) return true
    const first = pageRefused(scope.ids, answered) ? scope.ids.find((e) => !e.part) : scope.ids.find((e) => e.region === region)
    return first?.id === id
  }
  return useSyncExternalStore(scope?.subscribe ?? none, draws, () => true)
}
