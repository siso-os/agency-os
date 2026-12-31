// origin: siso build. What stands beside the helper now: the page in the address, and the rows that are ticked on it. What somebody takes away
// stays away until they go to another page.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useAll, useBox } from '../base/box.ts'
import { usePath } from '../base/words.ts'
import { nearOf, toldOf, type Picked } from './around.ts'

let picked: Picked | undefined
const hear = new Set<() => void>(), say = (next: Picked | undefined) => { picked = next; for (const one of hear) one() }, heard = (one: () => void) => { hear.add(one); return () => { hear.delete(one) } }
/** A table says which rows are ticked on it, for as long as they are. */
export function usePicked(table: string, ids: ReadonlySet<string>) { useEffect(() => { const own = { table, ids }; say(own); return () => { if (picked === own) say(undefined) } }, [table, ids]) }

export function useAround(label: string, says: Parameters<typeof nearOf>[4]) {
  const box = useBox(), path = usePath(), at = path.join('/'), ticked = useSyncExternalStore(heard, () => picked), [gone, setGone] = useState<{ at: string; ids: ReadonlySet<string> }>({ at, ids: new Set() })
  useAll('row')
  const ids = gone.at === at ? gone.ids : new Set<string>(), all = nearOf(box, path, label, ticked, says)
  return {
    all: all.filter((one) => !ids.has(one.id) && !ids.has('page')), some: all.length > 0, less: ids.size > 0,
    drop: (id: string) => setGone({ at, ids: new Set([...ids, id]) }), again: () => setGone({ at, ids: new Set() }),
    told: () => toldOf(box, path, all, ids, ticked, location.hash),
  }
}
