// origin: siso build. A panel that rises from the foot of a phone: it opens over the page, and goes when it is pulled down.
import { useLayoutEffect, type RefObject } from 'react'
import { pullDown } from '@siso-blocks/ui/pull'

/** Give this as a panel's `ref`: a finger pulls it down, and it is shut when it is let go far enough or fast enough. The kit's choosers and menus use the same. */
export const pulledDown = pullDown

/** The browser's own dialog, open while `open`: over everything, the keys kept in it, Escape and the phone's back shut it. */
export function useDialog(box: RefObject<HTMLDialogElement | null>, open: boolean) {
  useLayoutEffect(() => {
    const at = box.current
    if (!at || at.open === open) return
    if (open) { at.removeAttribute('data-leaving'); if (at.showModal) at.showModal(); else at.open = true } else if (at.close) at.close(); else at.open = false
  }, [box, open])
}
