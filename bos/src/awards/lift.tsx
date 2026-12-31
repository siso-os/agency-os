// uihub: siso:bos-lift
// A thing that is taken out of its place: a copy of it goes from where it stood to where it is looked at, in one move, and the real one is
// there when the copy arrives. It measures both ends, so it is right wherever the page was scrolled to. With less motion asked for it is just there.
import { useState, type ReactNode } from 'react'
import { Arrives, liftTakes, useLift } from './use-lift.ts'

export function LiftOut({ from, children, className }: { /** What was pressed; the thing in it is the first `.aw-trophy`, else all of it. */ from: HTMLElement | null; children: ReactNode; className?: string }) {
  const place = useLift(from), [takes] = useState(() => liftTakes(from))
  return <Arrives value={takes}><div ref={place} className={className}>{children}</div></Arrives>
}
