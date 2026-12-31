// origin: siso build. A page outside, in the workspace: to click through as a customer, or small, as a picture of itself that is never old.
import { useRef } from 'react'
import { useScale, useWindow, type Showing } from '../doors/use-window.ts'

export function Window({ className, ...showing }: Showing & { className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  useWindow(host, showing)
  return <div ref={host} className={['ws-out-window', className].filter(Boolean).join(' ')} />
}
/** `tall` in the same measure as `wide`: 1440 by 900 is a desk, 390 by 760 a phone. */
export function Small({ wide, tall, className, ...showing }: Pick<Showing, 'to' | 'draw'> & { wide: number; tall: number; className?: string }) {
  const frame = useRef<HTMLDivElement>(null)
  useScale(frame, wide)
  return <div ref={frame} inert aria-hidden="true" className={['ws-out-small', className].filter(Boolean).join(' ')} style={{ aspectRatio: `${wide} / ${tall}` }}><div style={{ inlineSize: wide, blockSize: tall }}><Window still {...showing} /></div></div>
}
