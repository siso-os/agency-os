// origin: siso build. Whether a table fits in the width of its box. One that fits needs no scrolling of its own, and then its head stays at the top of the
// page while the rows go by: a column of figures without its name says nothing. A wider one keeps scrolling in its box.
import { useCallback } from 'react'

/** The room a page keeps free above what it scrolls. A head that stays stops below it, and rows would go by over the head: so it is lifted by as much. */
function roomAbove(box: HTMLElement): number {
  for (let one = box.parentElement; one; one = one.parentElement) { const look = getComputedStyle(one); if (/auto|scroll/.test(look.overflowY)) return parseFloat(look.paddingTop) || 0 }
  return 0
}
/** Goes on the box as `ref`: it says `data-fits` as long as nothing in it is wider than it is and no height is set for it to scroll in. */
export function useFits() {
  return useCallback((box: HTMLElement | null) => {
    if (!box || typeof ResizeObserver === 'undefined') return undefined
    const seen = new WeakSet<Element>(), look = () => {
      const fits = box.scrollWidth <= box.clientWidth && getComputedStyle(box).maxHeight === 'none', room = fits ? roomAbove(box) : 0
      if (fits !== box.hasAttribute('data-fits')) box.toggleAttribute('data-fits', fits)
      // On the head alone: on the box, every cell of the table would get its style anew.
      const head = box.querySelector<HTMLElement>('thead'), top = `${-room}px`; if (head && (head.style.getPropertyValue('--kit-dt-top') || '0px') !== top) head.style.setProperty('--kit-dt-top', top)
      for (const one of box.children) if (!seen.has(one)) { seen.add(one); watch.observe(one) } // rows come later than their box
    }
    const watch = new ResizeObserver(look); watch.observe(box)
    return () => watch.disconnect()
  }, [])
}
