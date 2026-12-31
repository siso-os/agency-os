// origin: siso build. What the grid needs from the page around it: a drag that goes on past the edge and pulls the sheet with it, and
// what a row of buttons under a finger is.
import { useEffect, useRef, type RefObject } from 'react'

const EDGE = 44
/** While `on`: hears the pointer wherever it goes, and scrolls faster the further it is past an edge. `under` is how much of the top is the head. */
export function useDrag(on: boolean, box: RefObject<HTMLElement | null>, under: () => { top: number; left: number }, move: (x: number, y: number, event?: PointerEvent) => void, end: (event: PointerEvent) => void) {
  const now = useRef({ under, move, end })
  now.current = { under, move, end }
  useEffect(() => {
    if (!on) return
    let x = -1, y = -1, frame = 0
    const past = (at: number, from: number, to: number) => (at < from + EDGE ? (at - from - EDGE) / 3 : at > to - EDGE ? (at - to + EDGE) / 3 : 0)
    const run = () => {
      frame = requestAnimationFrame(run)
      const one = box.current
      if (!one || x < 0) return
      const at = one.getBoundingClientRect(), { top, left } = now.current.under(), down = past(y, at.top + top - EDGE + 8, at.bottom), over = past(x, at.left + left - EDGE + 8, at.right), was = [one.scrollTop, one.scrollLeft]
      if (down) one.scrollTop += Math.max(-60, Math.min(60, down))
      if (over) one.scrollLeft += Math.max(-40, Math.min(40, over))
      if (one.scrollTop !== was[0] || one.scrollLeft !== was[1]) now.current.move(x, y)
    }
    const go = (event: PointerEvent) => { x = event.clientX; y = event.clientY; now.current.move(x, y, event) }, stop = (event: PointerEvent) => now.current.end(event)
    frame = requestAnimationFrame(run)
    window.addEventListener('pointermove', go); window.addEventListener('pointerup', stop); window.addEventListener('pointercancel', stop)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('pointermove', go); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop) }
  }, [on, box])
}
/** Always the newest of some functions, behind one that never changes: rows that take it are not drawn again for it. */
export function useSteady<T extends (...args: never[]) => unknown>(run: T): T {
  const now = useRef(run), steady = useRef<T | null>(null)
  now.current = run
  return (steady.current ??= ((...args: never[]) => now.current(...args)) as T)
}
