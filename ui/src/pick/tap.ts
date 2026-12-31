// origin: siso build. One tap of a finger opens the chooser at the moment the finger lifts, one press of a mouse at once. Waiting for the browser's own click loses it: the field takes the
// focus first, the page may move under the finger, and the click then lands on whatever slid there.
import { useRef, type MouseEvent, type TouchEvent } from 'react'

/** For the field itself. A swipe that started on it scrolls the page and opens nothing. `on` false: the browser does as it always does. */
export function useTap(press: () => void, on = true) {
  const from = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart: (event: TouchEvent<HTMLElement>) => { const one = event.touches[0]; from.current = on && one && event.touches.length === 1 ? { x: one.clientX, y: one.clientY } : null },
    onTouchEnd: (event: TouchEvent<HTMLElement>) => {
      const start = from.current, one = event.changedTouches[0]
      from.current = null
      if (!start || !one || !event.cancelable || Math.hypot(one.clientX - start.x, one.clientY - start.y) > 10) return
      event.preventDefault(); press()
    },
    /** A narrow window under a mouse. */
    onMouseDown: (event: MouseEvent<HTMLElement>) => { if (!on || event.button !== 0) return; event.preventDefault(); press() },
  }
}
