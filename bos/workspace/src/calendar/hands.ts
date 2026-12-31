// origin: siso build. Taking hold of something with a mouse, a finger or a pen. A mouse has it at the first move, a finger after a
// moment held still, so a list still scrolls. Escape puts it back.
import { useEffect, useRef, type RefObject } from 'react'

export { grip, type Held } from '@siso-blocks/bos'

/** What the arrow keys sent to another day is drawn anew there; the keys stay with it. */
export const stayWith = (page: HTMLElement | null, id: string) => { requestAnimationFrame(() => page?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.focus()) }
/** Shows the hours people work when the page opens. */
export function useOpensAt(hour: number): RefObject<HTMLDivElement | null> {
  const at = useRef<HTMLDivElement>(null)
  useEffect(() => { const page = at.current, grid = page?.querySelector<HTMLElement>('[data-hours]'); if (page && grid) page.scrollTop = parseFloat(getComputedStyle(page).getPropertyValue('--hour')) * hour }, [hour])
  // How tall the days' own head is, so a name can stay in sight just below it.
  useEffect(() => {
    const page = at.current, head = page?.querySelector<HTMLElement>(':scope > header'); if (!page || !head || typeof ResizeObserver === 'undefined') return
    const eye = new ResizeObserver(() => page.style.setProperty('--head', `${head.offsetHeight}px`)); eye.observe(head)
    return () => eye.disconnect()
  }, [])
  return at
}
