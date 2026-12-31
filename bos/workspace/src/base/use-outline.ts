// origin: siso build. When a page's outline shows: a load faster than the delay never flashes one, and the page takes its place the moment
// it can be drawn. With no delay it is there from the first draw.
import { useEffect, useState } from 'react'
import { OUTLINE_DELAY_MS } from './outline.ts'

export function useOutlineShow(waiting: boolean, delayMs = OUTLINE_DELAY_MS): boolean {
  const [due, setDue] = useState(delayMs <= 0)
  useEffect(() => {
    if (!waiting) return setDue(delayMs <= 0)
    if (delayMs <= 0) return
    const timer = setTimeout(() => setDue(true), delayMs)
    return () => clearTimeout(timer)
  }, [waiting, delayMs])
  return waiting && due
}
