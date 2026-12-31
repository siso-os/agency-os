// origin: siso build. How wide a box is, now and after it changes.
import { useCallback, useRef, useState } from 'react'

export function useWidth(start = 560) {
  const [width, setWidth] = useState(start), watch = useRef<ResizeObserver | null>(null)
  const ref = useCallback((box: HTMLElement | null) => {
    watch.current?.disconnect()
    if (!box || typeof ResizeObserver === 'undefined') return
    watch.current = new ResizeObserver(([entry]) => { const next = Math.round(entry!.contentRect.width); if (next > 0) setWidth(next) }); watch.current.observe(box)
  }, [])
  return [ref, width] as const
}
