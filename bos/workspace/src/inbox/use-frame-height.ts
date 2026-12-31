// origin: siso build. A frame as tall as what is in it, up to a height where it scrolls by itself. Pictures that come later make it grow.
import { useEffect, useState, type RefObject } from 'react'

export function useFrameHeight(frame: RefObject<HTMLIFrameElement | null>, most: number, of: string): number {
  const [height, setHeight] = useState(48)
  useEffect(() => {
    const at = frame.current
    if (!at) return
    let watch: ResizeObserver | undefined
    const cleanups: (() => void)[] = []
    const measure = () => {
      const doc = at.contentDocument
      const body = doc?.body
      if (!doc || !body) return
      const update = () => {
        const next = Math.max(24, Math.ceil(Math.max(body.scrollHeight, body.getBoundingClientRect().height)))
        setHeight(Math.min(most, next))
      }
      watch?.disconnect()
      watch = new ResizeObserver(update)
      watch.observe(body)
      for (const img of body.querySelectorAll('img')) {
        img.addEventListener('load', update)
        img.addEventListener('error', update)
        cleanups.push(() => {
          img.removeEventListener('load', update)
          img.removeEventListener('error', update)
        })
      }
      update()
    }
    at.addEventListener('load', measure)
    measure()
    return () => {
      at.removeEventListener('load', measure)
      watch?.disconnect()
      for (const fn of cleanups) fn()
    }
  }, [frame, most, of])
  return height
}
