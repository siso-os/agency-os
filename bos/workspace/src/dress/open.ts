// origin: siso build. The way in to dressing the app, from any button: `openDress()`, and `useDressOpen()` for its `aria-expanded`.
// Small on purpose, for it stands in the first page: what it opens is fetched when it is wanted.
import { useSyncExternalStore } from 'react'
import { partsOf } from '../base/words.ts'
import { arrange, arrangement } from '../home-board/index.ts'

export type Side = 'home' | 'menu' | 'look'
/** Which side stands open is kept here and not in the panel, for a new look can draw the whole frame anew, and the panel with it. */
interface Now { open: boolean; side: Side }
let now: Now = { open: false, side: 'home' }
/** How far the panel was rolled. */
export const rolled = { to: 0 }
const ears = new Set<() => void>()
const set = (next: Now) => {
  if (now.open === next.open && now.side === next.side) return
  // The cards of Home are lifted while its side stands open, and only then.
  now = next; rolled.to = 0; arrange(next.open && next.side === 'home'); for (const ear of [...ears]) ear()
}
const hear = (ear: () => void) => { ears.add(ear); return () => { ears.delete(ear) } }
/** What fits the page they are on: on Home its cards, or the menu where the first page has none to lay; elsewhere the look. */
const fits = (): Side => ((partsOf(location.hash)[0] ?? 'home') !== 'home' ? 'look' : arrangement().board ? 'home' : 'menu')
export const openDress = (side: Side = fits()) => set({ open: true, side })
export const closeDress = () => set({ open: false, side: now.side })
/** A press on the one button: open when it is shut, shut when it is open. */
export const turnDress = () => (now.open ? closeDress() : openDress())
export const useDressOpen = (): boolean => useSyncExternalStore(hear, () => now.open)
export const useSide = (): Side => useSyncExternalStore(hear, () => now.side)
