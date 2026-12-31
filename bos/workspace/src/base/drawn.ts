// origin: siso build. A long list is drawn as far as somebody reads it, and it stays that far while the app is open: back from one
// of its things, the list stands where it stood.
import { useCallback, useRef, useSyncExternalStore } from 'react'

const STEP = 40
const hears = new Set<() => void>(), tell = () => { for (const hear of hears) hear() }, listen = (hear: () => void) => { hears.add(hear); return () => { hears.delete(hear) } }
const drawn = new Map<string, number>()
/** How many rows of a list are drawn; the ref is for whatever stands at its end, and draws more when that comes near. */
export function useDrawn(list: string): [number, (end: HTMLElement | null) => void] {
  const many = useSyncExternalStore(listen, () => drawn.get(list) ?? STEP), watch = useRef<IntersectionObserver>(undefined)
  return [many, useCallback((end) => {
    watch.current?.disconnect(); if (!end) return
    if (typeof IntersectionObserver === 'undefined') { drawn.set(list, Infinity); tell(); return }
    watch.current = new IntersectionObserver(([one]) => { if (one?.isIntersecting) { drawn.set(list, (drawn.get(list) ?? STEP) + STEP); tell() } }, { rootMargin: '600px' }); watch.current.observe(end)
  }, [list, many])]
}

/** Far enough down for one row of it: to bring it into sight. */
export const drawTo = (list: string, row: number) => { if (row >= (drawn.get(list) ?? STEP)) { drawn.set(list, row + STEP); tell() } }
