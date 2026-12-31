// origin: siso build. A drawing you move with the hand: wheel and two fingers, a drag on the empty part, a pinch; and a drag that starts
// on somebody carries them. A finger has to rest a moment first, so moving the page never moves a person.
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { zoomAt, type View } from './chart.ts'

export interface Size { w: number; h: number }
/** How large something is, as it changes. Nothing until it has been measured. */
export function useSize() {
  const [size, setSize] = useState<Size | null>(null), watch = useRef<ResizeObserver | null>(null)
  const ref = useCallback((box: HTMLElement | null) => {
    watch.current?.disconnect()
    if (!box) return
    const read = () => { const w = box.clientWidth, h = box.clientHeight; if (w && h) setSize((was) => (was?.w === w && was.h === h ? was : { w, h })) }
    read(); watch.current = new ResizeObserver(read); watch.current.observe(box)
  }, [])
  return [ref, size] as const
}
export interface Held { id: string; x: number; y: number; /** Whoever is under the pointer. */ over?: string }
const FAR_ENOUGH = 6, REST = 380
export function useMap(first: () => View, onDrop: (id: string, over: string) => void) {
  const [view, setView] = useState(first), [moving, setMoving] = useState(false), [held, setHeld] = useState<Held | null>(null), frame = useRef<HTMLDivElement | null>(null)
  const fingers = useRef(new Map<number, { x: number; y: number }>()), start = useRef<{ id?: string; x: number; y: number; carries: boolean; moved: boolean; rest?: number } | null>(null), late = useRef<Held | null>(null)
  useEffect(() => {
    const box = frame.current
    if (!box) return
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const at = box.getBoundingClientRect(), line = event.deltaMode === 1 ? 24 : 1
      setMoving(true)
      setView((was) => (event.ctrlKey || event.metaKey ? zoomAt(was, was.k * Math.exp(-Math.max(-60, Math.min(60, event.deltaY * line)) * .008), event.clientX - at.x, event.clientY - at.y) : { ...was, x: was.x - (event.shiftKey ? event.deltaY : event.deltaX) * line, y: was.y - (event.shiftKey ? 0 : event.deltaY) * line }))
    }
    box.addEventListener('wheel', wheel, { passive: false })
    return () => box.removeEventListener('wheel', wheel)
  }, [])
  /** A move that is watched: the drawing flies there. */
  const fly = useCallback((next: View | ((was: View) => View)) => { setMoving(false); setView(next) }, [])
  const carry = (part: Held | null) => { late.current = part; setHeld(part) }
  const spotAt = (x: number, y: number, not: string) => document.elementsFromPoint(x, y).map((one) => one.closest<HTMLElement>('[data-person]')?.dataset.person).find((id) => id && id !== not)
  const point = (event: { clientX: number; clientY: number }) => { const at = frame.current!.getBoundingClientRect(); return { x: event.clientX - at.x, y: event.clientY - at.y } }
  const drop = () => { clearTimeout(start.current?.rest); start.current = null; carry(null) }
  const on = {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (event.button || (event.target as HTMLElement).closest('[data-still]')) return
      const at = point(event), id = (event.target as HTMLElement).closest<HTMLElement>('[data-carry]')?.dataset.carry
      fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (fingers.current.size > 1) { drop(); return }
      const mine: NonNullable<typeof start.current> = { id, x: event.clientX, y: event.clientY, carries: event.pointerType !== 'touch' && !!id, moved: false }
      if (id && !mine.carries) mine.rest = window.setTimeout(() => { mine.carries = true; mine.moved = true; carry({ id, ...at }) }, REST)
      start.current = mine
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const was = fingers.current.get(event.pointerId), from = start.current
      if (!was) return
      const all = [...fingers.current.values()], other = all.find((one) => one !== was), now = { x: event.clientX, y: event.clientY }
      if (other) {
        const box = frame.current!.getBoundingClientRect(), by = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y)), mid = { x: (now.x + other.x) / 2 - box.x, y: (now.y + other.y) / 2 - box.y }
        setMoving(true); setView((one) => { const next = zoomAt(one, one.k * by, mid.x, mid.y); return { ...next, x: next.x + (now.x - was.x) / 2, y: next.y + (now.y - was.y) / 2 } })
      } else if (from) {
        if (!from.moved && Math.hypot(now.x - from.x, now.y - from.y) < FAR_ENOUGH) return
        if (!from.moved) { from.moved = true; clearTimeout(from.rest); event.currentTarget.setPointerCapture(event.pointerId) }
        if (from.carries && from.id) carry({ id: from.id, ...point(event), over: spotAt(event.clientX, event.clientY, from.id) })
        else { setMoving(true); setView((one) => ({ ...one, x: one.x + now.x - was.x, y: one.y + now.y - was.y })) }
      }
      fingers.current.set(event.pointerId, now)
    },
    onPointerUp(event: PointerEvent<HTMLDivElement>) { const one = late.current; fingers.current.delete(event.pointerId); if (start.current?.moved) justMoved.current = event.timeStamp; drop(); if (one?.over) onDrop(one.id, one.over) },
    onPointerCancel(event: PointerEvent<HTMLDivElement>) { fingers.current.delete(event.pointerId); drop() },
    /** What ends a drag is not a click on whoever it ended over. */
    onClickCapture(event: { timeStamp: number; preventDefault: () => void; stopPropagation: () => void }) { if (event.timeStamp - justMoved.current < 60) { event.preventDefault(); event.stopPropagation() } },
  }
  const justMoved = useRef(-1000)
  return { view, fly, moving, held, frame, on, letGo: drop }
}
/** The keys follow the drawing, once whoever they went to has been drawn. */
export const focusOn = (frame: HTMLElement | null, id: string) => requestAnimationFrame(() => frame?.querySelector<HTMLElement>(`[data-person="${CSS.escape(id)}"] > a`)?.focus({ preventScroll: true }))
