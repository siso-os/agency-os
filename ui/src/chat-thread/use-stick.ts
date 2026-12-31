// uihub: siso:use-stick
// A conversation stays at its newest line only for somebody who is there. One notch of the wheel upwards, a finger that pulls down or a key lets go of it at
// once, and `below` says that more has come meanwhile. The shape is use-stick-to-bottom's (stackblitz-labs, MIT, https://github.com/stackblitz-labs/use-stick-to-bottom):
// a height that is watched, and a hand that always wins; written small, without its spring.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

/** This close to the end counts as being at the end, in pixels. */
const NEAR = 40

/** `until`: how far down it may follow by itself, so a long answer never pushes its own question out of sight. Beyond that it is the reader who goes on. */
export function useStick(scroller: RefObject<HTMLElement | null>, content: RefObject<HTMLElement | null>, until?: () => HTMLElement | null | undefined): { below: boolean; toEnd: (smooth?: boolean) => void; follow: () => void } {
  const stuck = useRef(true), whole = useRef(false), [below, setBelow] = useState(false), stop = useRef(until); stop.current = until
  const toEnd = useCallback((smooth = false) => {
    const node = scroller.current; if (!node) return
    stuck.current = true; whole.current = true; setBelow(false)
    node.scrollTo?.({ top: node.scrollHeight, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' })
  }, [scroller])
  /** Something new was asked: it is followed again, from its question on. */
  const follow = useCallback(() => { stuck.current = true; whole.current = false; setBelow(false) }, [])
  useEffect(() => {
    const node = scroller.current, inside = content.current; if (!node || !inside) return
    let top = node.scrollTop, height = inside.offsetHeight
    const most = () => { const end = node.scrollHeight - node.clientHeight, last = whole.current ? null : stop.current?.(); return last ? Math.min(end, Math.max(0, last.getBoundingClientRect().top - inside.getBoundingClientRect().top)) : end }
    const near = () => node.scrollHeight - node.scrollTop - node.clientHeight < NEAR
    const lets = () => { if (node.scrollHeight > node.clientHeight + 1) stuck.current = false }
    const onWheel = (event: WheelEvent) => { if (event.deltaY < 0) lets() }
    const onKey = (event: KeyboardEvent) => { if (['ArrowUp', 'PageUp', 'Home'].includes(event.key) && event.target === node) lets() }
    const onScroll = () => { if (node.scrollTop < top - 1 && !near()) stuck.current = false; else if (near()) { stuck.current = true; whole.current = true; setBelow(false) } top = node.scrollTop }
    const grows = () => { const now = inside.offsetHeight; if (stuck.current) node.scrollTop = most(); const rest = node.scrollHeight - node.scrollTop - node.clientHeight; if (rest < node.clientHeight / 2) setBelow(false); // less than half a screen is not worth a sign
      else if (now > height) setBelow(true); height = now; top = node.scrollTop }
    node.addEventListener('wheel', onWheel, { passive: true }); node.addEventListener('keydown', onKey); node.addEventListener('scroll', onScroll, { passive: true })
    const seen = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(grows); seen?.observe(inside); seen?.observe(node)
    node.scrollTop = most()
    return () => { seen?.disconnect(); node.removeEventListener('wheel', onWheel); node.removeEventListener('keydown', onKey); node.removeEventListener('scroll', onScroll) }
  }, [scroller, content])
  return { below, toEnd, follow }
}
