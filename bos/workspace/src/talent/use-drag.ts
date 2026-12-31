// origin: siso build. A booking taken by the finger or the mouse and carried over the days: by how many it has moved is known at every moment, so what is in
// the way is seen while it is still in the hand.
import { useRef, useState, type PointerEvent } from 'react'

export interface Held { id: string; by: number }
/** `wide`: how wide one day is. `onDrop` hears of whole days only; a press that did not move is a press. */
export function useDrag(wide: () => number, onDrop: (held: Held) => void) {
  const [held, setHeld] = useState<Held | null>(null), from = useRef<{ x: number; id: string; went: boolean } | null>(null)
  const by = (event: PointerEvent) => Math.round((event.clientX - from.current!.x) / Math.max(1, wide()))
  return {
    held,
    /** Did this press move it? Then it is not a click. */
    moved: () => { const went = !!from.current?.went; from.current = null; return went },
    on: (id: string) => ({
      onPointerDown: (event: PointerEvent<HTMLElement>) => { if (event.button || event.pointerType === 'touch') return; from.current = { x: event.clientX, id, went: false }; event.currentTarget.setPointerCapture(event.pointerId) },
      onPointerMove: (event: PointerEvent<HTMLElement>) => { if (!from.current || from.current.id !== id || !event.buttons) return; if (Math.abs(event.clientX - from.current.x) > 4) from.current.went = true; if (from.current.went) { const now = by(event); setHeld((was) => (was?.id === id && was.by === now ? was : { id, by: now })) } },
      onPointerUp: (event: PointerEvent<HTMLElement>) => { if (!from.current || from.current.id !== id) return; const now = by(event); setHeld(null); if (from.current.went && now) onDrop({ id, by: now }) },
      onPointerCancel: () => { setHeld(null); from.current = null },
    }),
  }
}
