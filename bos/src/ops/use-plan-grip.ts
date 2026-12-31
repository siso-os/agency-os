// origin: siso build. Calendar and timeline share the same 360 ms touch hold, scroll and Escape behaviour.
import { useEffect, useLayoutEffect, useRef, type RefObject, type PointerEvent } from 'react'

export interface Held { x: number; y: number; dx: number; dy: number }
interface Grip { onMove: (at: Held) => void; onDrop: (at: Held) => void; onStop: () => void; /** It is held now. */ onHold?: () => void }
const STILL = 360, EDGE = 44
export function grip(event: PointerEvent<HTMLElement>, { onMove, onDrop, onStop, onHold }: Grip) {
  if (event.button !== 0 || !event.isPrimary) return
  const { clientX, clientY, pointerId, pointerType } = event, from = event.currentTarget, scroller = from.closest<HTMLElement>('[data-scroll]'), top = scroller?.scrollTop ?? 0, touch = pointerType !== 'mouse', ear = new AbortController(), { signal } = ear
  let held = false, last: Held = { x: clientX, y: clientY, dx: 0, dy: 0 }, turn = 0
  const at = (x: number, y: number): Held => ({ x, y, dx: x - clientX, dy: y - clientY + (scroller?.scrollTop ?? 0) - top })
  const hold = () => { held = true; onHold?.(); if (touch) navigator.vibrate?.(8); getSelection()?.removeAllRanges(); document.body.dataset.held = '' }
  const wait = touch ? setTimeout(hold, STILL) : undefined
  const end = () => { clearTimeout(wait); cancelAnimationFrame(turn); ear.abort(); delete document.body.dataset.held; if (held) addEventListener('click', (click) => { click.preventDefault(); click.stopPropagation() }, { capture: true, once: true, signal: AbortSignal.timeout(60) }) }
  const stop = () => { end(); onStop() }
  // Near the edge of what scrolls, it goes on by itself.
  const roll = () => { cancelAnimationFrame(turn); if (!held || !scroller) return; const box = scroller.getBoundingClientRect(), by = last.y < box.top + EDGE ? -8 : last.y > box.bottom - EDGE ? 8 : 0, was = scroller.scrollTop; if (!by) return; scroller.scrollTop += by; if (scroller.scrollTop !== was) { last = at(last.x, last.y); onMove(last) } turn = requestAnimationFrame(roll) }
  addEventListener('pointermove', (move) => { if (move.pointerId !== pointerId) return; last = at(move.clientX, move.clientY); if (!held) { const far = Math.hypot(move.clientX - clientX, move.clientY - clientY); if (touch) { if (far > 9) stop(); return } if (far < 4) return; hold() } onMove(last); roll() }, { signal })
  addEventListener('pointerup', (up) => { if (up.pointerId !== pointerId) return; const was = held; end(); if (was) onDrop(at(up.clientX, up.clientY)); else onStop() }, { signal })
  addEventListener('pointercancel', stop, { signal })
  addEventListener('keydown', (key) => { if (key.key === 'Escape') { key.preventDefault(); key.stopPropagation(); stop() } }, { signal, capture: true })
  addEventListener('touchmove', (move) => { if (held) move.preventDefault() }, { signal, passive: false })
  addEventListener('contextmenu', (menu) => menu.preventDefault(), { signal })
}

/** Only a modified wheel over the timeline zooms it. Ordinary scroll remains native. */
export function usePlanWheel(ref: RefObject<HTMLElement | null>, turn: (step: number, x: number) => void) {
  const latest = useRef(turn)
  latest.current = turn
  useEffect(() => {
    const pane = ref.current
    if (!pane) return
    let last = -Infinity
    const wheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !event.deltaY) return
      event.preventDefault()
      if (event.timeStamp - last < 140) return
      last = event.timeStamp
      latest.current(Math.sign(event.deltaY), event.clientX)
    }
    pane.addEventListener('wheel', wheel, { passive: false })
    return () => pane.removeEventListener('wheel', wheel)
  }, [ref])
}

/** The newly planned row may sort below the fold, or be the new first date in the calendar. */
export function useArrival(pane: RefObject<HTMLElement | null>, x: (day: number) => number, side: number, head: number) {
  const pending = useRef<{ id: string; day: number } | undefined>(undefined)
  useLayoutEffect(() => {
    const chart = pane.current, placed = pending.current
    if (!chart || !placed) return
    pending.current = undefined
    const row = Array.from(chart.querySelectorAll<HTMLElement>('[data-plan-row]')).find(node => node.dataset.planRow === placed.id)
    if (!row) return
    if (row.offsetTop < chart.scrollTop + head || row.offsetTop + row.offsetHeight > chart.scrollTop + chart.clientHeight) {
      chart.scrollTop = row.offsetTop - chart.clientHeight / 2
    }
    const left = x(placed.day) - chart.scrollLeft
    if (left < side || left > chart.clientWidth) chart.scrollLeft = x(placed.day) - side - (chart.clientWidth - side) * .37
  })
  return (id: string, day: number) => { pending.current = { id, day } }
}
