// origin: siso build. The next request travels from its own row. Keep the lake for a clear desk.
import { useRef, type ReactNode } from 'react'
import { Deck } from '@siso-blocks/bos/scenery/deck'
import { useHouse } from '../base/box.ts'
import { skyOf } from '../base/sky/hour.ts'
import './spotlight.css'

export function ClearDeck({ now, children }: { now: number; children: ReactNode }) {
  const { zone } = useHouse(), { sun, rising } = skyOf(now, zone)
  const light = sun.height < -5 ? 'night' : rising ? 'morning' : sun.height < 28 ? 'evening' : 'day'
  return <Deck light={light}><div className="ws-first-rest">{children}</div></Deck>
}

export function useArrival() {
  const start = useRef<DOMRect | undefined>(undefined)
  const from = (id?: string) => {
    const row = [...document.querySelectorAll<HTMLElement>('.ws-heaps [data-row]')].find(el => el.dataset.row === id)
    start.current = (row?.querySelector('.ws-ask-face') ?? row?.closest('.ws-heap')?.querySelector('.ws-heap-face') ?? row)?.getBoundingClientRect()
  }
  const arrive = (el: HTMLDivElement | null) => {
    if (!el || !start.current) return
    const at = start.current; start.current = undefined
    if (!el.animate || !at.width || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const to = el.getBoundingClientRect(), dx = at.left + at.width / 2 - to.left - to.width / 2
    // Follow the line from the row, starting just inside this panel so the figures stay readable.
    const dy = at.top + at.height / 2 - to.top - to.height / 2
    const edge = el.closest('.ws-first-one')?.getBoundingClientRect() ?? to
    const travel = Math.max(0, Math.min(edge.bottom, to.bottom) - to.top - to.height * .65)
    const scale = Math.min(1, travel / Math.max(1, Math.abs(dy)))
    el.animate([{ transform: `translate(${dx * scale}px,${dy * scale}px) scale(.3)` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.22,.8,.24,1)' })
  }
  return { from, arrive }
}
