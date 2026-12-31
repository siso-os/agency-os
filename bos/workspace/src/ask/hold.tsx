// origin: siso build. A button that has to be held: for money, for words that leave the house and for what is deleted. A finger, a mouse or a key holds it, and it
// fills while it is held. Whoever cannot hold (a screen reader, a switch) presses twice, and is told so.
import { useRef, useState, type ReactNode } from 'react'
import { useBrief, useTimer } from '@siso-blocks/bos'

/** Long enough to be meant, short enough not to be waited for. */
export const HOLD = 900
export function HoldButton({ onDone, again, longer, children }: { onDone: () => void; /** Said after the first of two presses. */ again: string; /** Said when it was let go too soon. */ longer: string; children: ReactNode }) {
  const [held, setHeld] = useState(false), [armed, setArmed] = useBrief<boolean>(false, 5_000), [short, setShort] = useBrief<boolean>(false, 1_800), timer = useTimer(), by = useRef(false)
  const start = () => { setShort(false); setHeld(true); timer.start(() => { setHeld(false); navigator.vibrate?.(8); onDone() }, HOLD) }
  const stop = () => { if (held) setShort(true); timer.stop(); setHeld(false) }
  return <button type="button" className="ask-hold" data-held={held || undefined} onContextMenu={(event) => event.preventDefault()}
    onPointerDown={(event) => { if (event.button === 0) { by.current = true; event.currentTarget.setPointerCapture?.(event.pointerId); start() } }} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onBlur={stop}
    onKeyDown={(event) => { if (event.key !== ' ' && event.key !== 'Enter') { if (event.key === 'Escape' && held) { event.stopPropagation(); stop() } return } event.preventDefault(); if (!event.repeat) start() }} onKeyUp={(event) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); stop() } }}
    onClick={() => { if (by.current) { by.current = false; return } if (armed) { setArmed(false); onDone() } else setArmed(true) }}><span aria-live="polite">{armed ? again : short ? longer : children}</span></button>
}
