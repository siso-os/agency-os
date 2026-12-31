// What one person set about their own screen: how wide the side nav is, what they pinned, light or dark, which look. Kept
// in this browser under one key per business, never sent anywhere. A private window simply forgets it.
import { useCallback, useEffect, useState } from 'react'
import { MODES, SHUTS, SIDES, isLook, wearMode, type Look, type Mode, type Shut, type Side } from './looks.ts'
import { wearLook, type Rest } from './own-look.ts'

export interface FramePrefs {
  /** The side nav's width in pixels. */
  width?: number
  /** Ids of pinned places, in the order they were pinned. */
  pins?: string[]
  /** Fold ids this person left open or shut. */
  folds?: Record<string, boolean>
  mode?: Mode
  side?: Side
  /** Shut, the side nav keeps its icons, or goes away and comes back when the pointer meets the page's edge. */
  shut?: Shut
  /** false once they have shut it: it is still shut when they come back. */
  open?: boolean
  /** The person's own look, over the business's. */
  look?: Look
}
export const SIDE_MIN = 212, SIDE_MAX = 380, SIDE_BASE = 252
export const clampSide = (width: number) => Math.min(SIDE_MAX, Math.max(SIDE_MIN, Math.round(width)))

const name = (store: string) => `bos-frame:${store}`
export function readPrefs(store: string): FramePrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(name(store)) ?? '{}') as Record<string, unknown>
    return {
      width: typeof raw.width === 'number' ? clampSide(raw.width) : undefined,
      pins: Array.isArray(raw.pins) ? raw.pins.filter((id) => typeof id === 'string') : undefined,
      folds: raw.folds && typeof raw.folds === 'object' ? raw.folds as Record<string, boolean> : undefined,
      mode: MODES.find((mode) => mode === raw.mode), side: SIDES.find((side) => side === raw.side), shut: SHUTS.find((shut) => shut === raw.shut), look: isLook(raw.look) ? raw.look : undefined,
      open: typeof raw.open === 'boolean' ? raw.open : undefined,
    }
  } catch { return {} }
}
const CHANGED = 'bos-frame-prefs'
export function savePrefs(store: string, prefs: FramePrefs): void {
  try { localStorage.setItem(name(store), JSON.stringify(prefs)) } catch { /* a private window: it lasts until the page goes */ }
  window.dispatchEvent(new CustomEvent(CHANGED, { detail: { store, prefs } }))
}
/** The settings and a way to change some of them. Every reader of the same store on the page follows. */
export function useFramePrefs(store: string): [FramePrefs, (change: Partial<FramePrefs>) => void] {
  const [prefs, setPrefs] = useState(() => readPrefs(store))
  useEffect(() => {
    setPrefs(readPrefs(store))
    const on = (event: Event) => { const { detail } = event as CustomEvent<{ store: string; prefs: FramePrefs }>; if (detail.store === store) setPrefs(detail.prefs) }
    window.addEventListener(CHANGED, on)
    return () => window.removeEventListener(CHANGED, on)
  }, [store])
  const change = useCallback((next: Partial<FramePrefs>) => savePrefs(store, { ...readPrefs(store), ...next }), [store])
  return [prefs, change]
}
/** Before the first draw: the business's look with this person's own choices over it, so nothing flashes. */
export function dressPage(store: string, look?: string, letters?: string, rest?: Rest): void {
  const prefs = readPrefs(store)
  wearLook(prefs.look ?? look, letters, rest)
  wearMode(prefs.mode)
}
