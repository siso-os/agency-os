// origin: siso build. Whether a box has been in sight yet. A chart draws itself once: it waits with that until somebody can see it, and a page with six
// charts does not draw the five below its edge while it opens. Printed, they are all there.
import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

export function useSeen() {
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined'), watch = useRef<IntersectionObserver | null>(null)
  const ref = useCallback((box: HTMLElement | null) => {
    watch.current?.disconnect(); watch.current = null
    if (!box || seen) return
    const at = box.getBoundingClientRect()
    if (!at.height || (at.top < innerHeight && at.bottom > 0)) return setSeen(true) // in sight from the start: no frame without it. Not laid out at all: nothing to wait for
    watch.current = new IntersectionObserver((all) => { if (all.some((one) => one.isIntersecting)) setSeen(true) }); watch.current.observe(box)
  }, [seen])
  useEffect(() => {
    if (seen) return
    const all = () => flushSync(() => setSeen(true)); window.addEventListener('beforeprint', all)
    return () => window.removeEventListener('beforeprint', all)
  }, [seen])
  return [ref, seen] as const
}
