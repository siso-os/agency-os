// origin: siso build. Every number on every page is rung by the same kind of link. Before one goes through, the clock at the other end is looked at.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Box } from '../base/box.ts'
import type { Thread } from '../base/model.ts'
import { talkOf, thereOf, type There } from './there.ts'

export interface Woken { link: HTMLAnchorElement; there: There; thread?: Thread }
export function useNightCalls(box: Box) {
  const [asks, setAsks] = useState<Woken | null>(null), sure = useRef(false)
  useEffect(() => {
    // Before the page itself hears the press: it would count the call as made.
    const hear = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="tel:"]') : null
      if (!link || sure.current) return
      const phone = decodeURIComponent(link.getAttribute('href')!.slice(4)), thread = talkOf(box, phone), there = thereOf(box, { phone, ...(thread?.who.zone ? { zone: thread.who.zone } : {}) })
      if (!there || there.night === 'no') return
      event.preventDefault(); event.stopPropagation(); setAsks({ link, there, ...(thread ? { thread } : {}) })
    }
    window.addEventListener('click', hear, true)
    return () => window.removeEventListener('click', hear, true)
  }, [box])
  const ring = useCallback((one: Woken) => { sure.current = true; try { one.link.click() } finally { sure.current = false } setAsks(null) }, [])
  return { asks, ring, leave: useCallback(() => setAsks(null), []) }
}
