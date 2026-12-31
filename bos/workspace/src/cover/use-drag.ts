// origin: siso build. A face in the hand: whose it is, where it hangs, and which field lies under it.
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { grip } from '../calendar/hands.ts'

export interface InHand { who: string; /** The field it was taken from. */ from?: string; x: number; y: number; over?: string }
const fieldAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-field]')?.dataset.field
export function useDrag(onDrop: (held: InHand) => void) {
  const [held, setHeld] = useState<InHand | null>(null), last = useRef(onDrop), up = useRef(true); last.current = onDrop
  useEffect(() => { up.current = true; return () => { up.current = false } }, [])
  const set = (next: InHand | null) => { if (up.current) setHeld(next) }
  const take = (event: PointerEvent<HTMLElement>, who: string, from?: string) => {
    const base = { who, ...(from ? { from } : {}) }, at = { x: event.clientX, y: event.clientY }
    grip(event, { onHold: () => set({ ...base, ...at }), onMove: ({ x, y }) => { const over = fieldAt(x, y); set({ ...base, x, y, ...(over ? { over } : {}) }) }, onStop: () => set(null), onDrop: ({ x, y }) => { set(null); const over = fieldAt(x, y); if (over && over !== from) last.current({ ...base, x, y, over }) } })
  }
  return { held, take }
}
