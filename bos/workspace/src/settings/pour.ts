// origin: siso build. How a new look comes over the page: from where it was picked, dropped or agreed to.
import { flushSync } from 'react-dom'
import { wave } from '@siso-blocks/bos/moments'
import type { Deed } from '../base/model.ts'
import { dressedIn } from '../hands/foresee.ts'

/** The new look runs out over the page in one wave of light, from where it was picked. Still, or in a browser that cannot, it is simply
 *  there. `then` leads to another page, and that one runs out in the new look. */
export const pour = (from: { x: number; y: number }, change: () => void, then?: () => Promise<void>) => void wave(() => { flushSync(change); return then?.() }, { from })
/** To another page, and what stands on both (it says so in its CSS, under `data-carry`) goes from its old place to its new one. */
export function carry(change: () => Promise<void>) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return void change()
  const root = document.documentElement; root.dataset.carry = ''
  const over = () => { delete root.dataset.carry }
  document.startViewTransition(change).finished.then(over, over)
}
/** Where on the page a press or a drop was; for the keys, the middle of what they pressed. */
export const spot = (event: { clientX?: number; clientY?: number; currentTarget: EventTarget | null }) => { if (event.clientX || event.clientY) return { x: event.clientX ?? 0, y: event.clientY ?? 0 }; const at = (event.currentTarget as HTMLElement).getBoundingClientRect(); return { x: at.left + at.width / 2, y: at.top + at.height / 2 } }
/** A yes to a new look, or one taken back: it runs out from the button. Any other answer is only given. */
export const putOn = (deed: Deed, from: EventTarget | null, change: () => void) => (dressedIn(deed.changes) && from ? pour(spot({ currentTarget: from }), change) : change())
