// origin: siso build. Which groups of a view are folded. It is how one person looks at it, so it stays in this page: nobody else's
// view folds with it, and it is still so when they come back from a row.
import { useCallback, useSyncExternalStore } from 'react'

const folded = new Map<string, ReadonlySet<string>>(), hears = new Set<() => void>(), NONE: ReadonlySet<string> = new Set()
const subscribe = (hear: () => void) => { hears.add(hear); return () => { hears.delete(hear) } }
export function useFolds(view: string): [ReadonlySet<string>, (next: string[]) => void] {
  const shut = useSyncExternalStore(subscribe, () => folded.get(view) ?? NONE)
  return [shut, useCallback((next: string[]) => { folded.set(view, new Set(next)); for (const hear of hears) hear() }, [view])]
}
