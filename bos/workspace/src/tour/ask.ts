// origin: siso build. Help can be opened on Home itself, where changing the route alone would do nothing.
import { useSyncExternalStore } from 'react'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { beginRound } from '../every-page/api.ts'
import { useT } from './say.ts'

const listeners = new Set<() => void>()
const subscribe = (run: () => void) => { listeners.add(run); return () => { listeners.delete(run) } }
/** Without a key it is for whoever is here: an address can ask for the round before anybody is. */
let request: { key?: string; origin: string; from?: string } | null = null
function announce(next: typeof request) { request = next; for (const run of listeners) run() }
export const useRequest = () => useSyncExternalStore(subscribe, () => request, () => null)
export const heardIt = () => announce(null)
/** Begins the round once the app is there, also for somebody who has had it. */
export const showRound = () => announce({ origin: location.hash })

export function remember(key: string, id?: string) {
  try { if (id) localStorage.setItem(key, id); else localStorage.removeItem(key) } catch { /* Private browsing can prevent storage. */ }
}
function saved(key: string) {
  try { return localStorage.getItem(key) || undefined } catch { return undefined }
}
export function useTourKey() {
  const house = useHouse()
  return `ws-tour:${encodeURIComponent(house.name)}:${house.me}`
}

export function useTourActions() {
  const box = useBox(), me = useMe(), key = useTourKey(), t = useT(), from = saved(key)
  if (box.still || me.agent || me.left || me.access === 'guest') return []
  const start = (id?: string) => announce({ key, origin: location.hash, from: id })
  return [...(from ? [{ label: t.resume, run: () => start(from) }] : []), { label: from ? t.again : t.start, run: () => start() }, { label: t.every, run: () => beginRound({ greet: true }) }]
}
