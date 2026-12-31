// origin: siso build. Space held down anywhere on the page speaks to Ask. A short press still turns the page, as Space always did: only what is held is taken.
import { isField } from '@siso-blocks/bos'

/** So long Space is down before it means speaking. */
export const HELD = 360
let down = false
const runs = new Set<() => void>()
export const spoken = { subscribe: (run: () => void) => { runs.add(run); return () => { runs.delete(run) } }, now: () => down, set(next: boolean) { if (down === next) return; down = next; for (const run of runs) run() } }

/** The line of Ask itself, with nothing in it yet: a space means nothing there. */
const isEmpty = (at: EventTarget | null) => at instanceof HTMLTextAreaElement && !at.value && !!at.closest('.ask')
/** Whether Space means something else where the caret is: a button, a menu, a player, a field, a dialog that is open. */
export const spaceIsFree = (at: EventTarget | null) => isEmpty(at) || at instanceof Element && !isField(at) && !at.closest('a, button, summary, audio, video, [role]:not([role="main"], [role="region"], [role="list"], [role="listitem"], [role="article"], [role="group"]), [contenteditable]') && !document.querySelector('dialog[open], [aria-modal="true"]')
/** What Space would have moved: the nearest part around the caret or the middle of the page that has more below. */
export function turnPage(at: EventTarget | null, back: boolean) {
  if (isEmpty(at)) return
  const from = at instanceof Element && at !== document.body ? at : document.elementFromPoint(innerWidth / 2, innerHeight / 2)
  for (let one = from as Element | null; one; one = one.parentElement) if (one.scrollHeight > one.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(one).overflowY)) return one.scrollBy({ top: one.clientHeight * (back ? -.875 : .875), behavior: 'smooth' })
  document.scrollingElement?.scrollBy({ top: innerHeight * (back ? -.875 : .875), behavior: 'smooth' })
}
