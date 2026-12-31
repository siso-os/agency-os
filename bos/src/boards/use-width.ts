// The width a drawing really has, so a chart is drawn at its own size: letters stay 11 px on a phone and on a wall, and a
// wide chart gets more dates along the bottom instead of bigger ones.
import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react'

export function useWidth<T extends Element>(first = 640, least = 240): [RefObject<T | null>, number] {
  const ref = useRef<T | null>(null)
  const [width, setWidth] = useState(first)
  const measure = useCallback(() => {
    const seen = ref.current?.getBoundingClientRect().width ?? 0
    if (seen > 0) setWidth(Math.max(least, Math.round(seen)))
  }, [least])
  useLayoutEffect(() => {
    measure()
    if (!ref.current || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(measure)
    watch.observe(ref.current)
    return () => watch.disconnect()
  }, [measure])
  return [ref, width]
}
