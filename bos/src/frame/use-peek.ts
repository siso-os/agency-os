// origin: siso build. A nav that was shut away slides back over the page while the pointer rests on the page's edge.
import { useEffect, type RefObject } from 'react'

export function usePeek(gone: boolean, strip: RefObject<HTMLElement | null>) {
  useEffect(() => {
    let wait = 0
    const frame = strip.current?.closest<HTMLElement>('.osf'), nav = frame?.querySelector<HTMLElement>('.osf-side')
    if (!gone || !frame || !nav) return
    const show = (on: boolean, after: number) => { window.clearTimeout(wait); wait = window.setTimeout(() => frame.toggleAttribute('data-peek', on), after) }
    const over = () => show(true, 110), off = () => show(false, 0)
    // A menu opened from the nav stands outside it: the nav waits for the pointer to come back to the page itself.
    const leave = (event: Event) => { if ((event as PointerEvent).relatedTarget instanceof Node && frame.querySelector('.osf-main')?.contains((event as PointerEvent).relatedTarget as Node)) show(false, 180) }
    const stay = () => window.clearTimeout(wait)
    const press = (event: Event) => { if (!nav.contains(event.target as Node)) show(false, 0) }
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') show(false, 0) }
    const edge = strip.current!
    edge.addEventListener('pointerenter', over); edge.addEventListener('pointerleave', stay); nav.addEventListener('pointerenter', stay); nav.addEventListener('pointerleave', leave); nav.addEventListener('click', off)
    frame.querySelector('.osf-main')?.addEventListener('pointerdown', press); window.addEventListener('keydown', key)
    return () => {
      window.clearTimeout(wait); frame.removeAttribute('data-peek')
      edge.removeEventListener('pointerenter', over); edge.removeEventListener('pointerleave', stay); nav.removeEventListener('pointerenter', stay); nav.removeEventListener('pointerleave', leave); nav.removeEventListener('click', off)
      frame.querySelector('.osf-main')?.removeEventListener('pointerdown', press); window.removeEventListener('keydown', key)
    }
  }, [gone, strip])
}
