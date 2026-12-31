// origin: siso build. When the card on a face opens and when it goes: one set of listeners for the whole app, so no page has to do anything.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Box } from '../base/box.ts'

/** A mouse is at rest when it moved less than this in `REST` ms. Away for `GONE` ms and the card goes; the way to it counts as being on it. A
    finger that stays `HOLD` ms gets it; it is made after `MAKE`, unseen, so that it is there at once when the time is up. */
const STILL = 5, REST = 40, GONE = 180, HOLD = 380, MAKE = 150
const OFF = '.ws-person .bos-person-head, .bos-face-pop, [data-no-card], [draggable="true"]:active'
export interface Open { id: string; at: DOMRect; from: Element; /** Where the page ends: above the places at the bottom of a phone, which the card leaves free. */ foot: number; /** Made, and not shown yet. */ waits?: boolean }
const footOf = () => { const bar = document.querySelector('.bos-thumb')?.getBoundingClientRect(); return bar?.height && bar.top > innerHeight / 2 ? bar.top : innerHeight }
/** How wide the card is, how tall at most, how near it may come to the edge, and how far it stands from the face. */
const WIDE = 304, TALL = 300, EDGE = 10, FROM = 8
/** Under the face where there is room, else over it. Where neither has enough it comes nearer, and still leaves the edge and the bar free. */
export function cardAt(at: Pick<DOMRect, 'top' | 'bottom' | 'left'>, foot: number, wide: number, high: number): { left: number; top: number } | { left: number; bottom: number } {
  const left = Math.max(EDGE, Math.min(at.left - 12, wide - Math.min(WIDE, wide - EDGE * 2) - EDGE)), below = foot - at.bottom
  return below >= TALL + FROM + EDGE || below >= at.top ? { left, top: Math.max(EDGE, Math.min(at.bottom + FROM, foot - EDGE - TALL)) } : { left, bottom: Math.min(high - at.top + FROM, high - EDGE - TALL) }
}
/** Whose face or name this is, if it is anybody's. */
function whose(target: EventTarget | null): { id: string; from: Element } | null {
  const node = target instanceof Element ? target : null; if (!node || node.closest(OFF)) return null
  const face = node.closest('[data-person]'); if (face) return { id: face.getAttribute('data-person')!, from: face }
  const link = node.closest('a[href*="#/people/"], a[href*="#/agents/"]'), id = link && /#\/(?:people|agents)\/([^/?]+)$/.exec(link.getAttribute('href')!)?.[1]
  return id ? { id: decodeURIComponent(id), from: link!.querySelector('[data-person], .bos-face') ?? link! } : null
}
export function useFaceCard(box: Box) {
  const [open, setOpen] = useState<Open | null>(null), card = useRef<HTMLDivElement>(null), now = useRef<Open | null>(null); now.current = open
  useEffect(() => {
    let rest = 0, leave = 0, hold = 0, last = { x: 0, y: 0 }, held = false, start = { x: 0, y: 0 }
    const show = (found: { id: string; from: Element }, waits?: boolean) => { if (!found.from.isConnected || !box.one('person', found.id) || found.id === now.current?.id && found.from === now.current.from && now.current.waits === waits) return; setOpen(now.current = { ...found, at: found.from.getBoundingClientRect(), foot: footOf(), waits }) }
    const shut = () => { clearTimeout(rest); clearTimeout(leave); clearTimeout(hold); setOpen(null) }
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.buttons) return
      if (card.current?.contains(event.target as Node)) { clearTimeout(leave); clearTimeout(rest); leave = 0; return }
      const found = whose(event.target), far = Math.hypot(event.clientX - last.x, event.clientY - last.y)
      if (found) { clearTimeout(leave); leave = 0; if (now.current?.from === found.from) return; if (far > STILL || !rest) { last = { x: event.clientX, y: event.clientY }; clearTimeout(rest); rest = window.setTimeout(() => { rest = 0; show(found) }, REST) } }
      else { clearTimeout(rest); rest = 0; if (now.current && !leave) leave = window.setTimeout(() => { leave = 0; setOpen(null) }, GONE) }
    }
    const down = (event: PointerEvent) => {
      if (card.current?.contains(event.target as Node)) return
      if (now.current) setOpen(null); clearTimeout(rest); rest = 0; held = false; if (event.pointerType === 'mouse') return
      const found = whose(event.target); start = { x: event.clientX, y: event.clientY }; if (found) hold = window.setTimeout(() => { show(found, true); hold = window.setTimeout(() => { held = true; show(found); navigator.vibrate?.(8) }, HOLD - MAKE) }, MAKE)
    }
    const up = () => { clearTimeout(hold); if (now.current?.waits) setOpen(null) }
    const slid = (event: PointerEvent) => { if (event.pointerType !== 'mouse' && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 9) up() }
    // The finger that held a face does not open its page as well, and no menu of the browser comes over the card.
    const click = (event: MouseEvent) => { if (held) { held = false; if (!card.current?.contains(event.target as Node)) { event.preventDefault(); event.stopPropagation() } } }
    const menu = (event: Event) => { if (held || (whose(event.target) && matchMedia('(pointer: coarse)').matches)) event.preventDefault() }
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && now.current) { event.stopPropagation(); shut() } }, scroll = (event: Event) => { if (now.current && !card.current?.contains(event.target as Node)) shut() }
    const on: [string, (event: never) => void, AddEventListenerOptions][] = [['pointermove', move, { passive: true }], ['pointermove', slid, { passive: true }], ['pointerdown', down, { capture: true, passive: true }], ['pointerup', up, { passive: true }], ['pointercancel', up, { passive: true }], ['click', click, { capture: true }], ['contextmenu', menu, { capture: true }], ['keydown', key, { capture: true }], ['scroll', scroll, { capture: true, passive: true }]]
    for (const [name, run, how] of on) document.addEventListener(name, run as EventListener, how); addEventListener('hashchange', shut)
    return () => { clearTimeout(rest); clearTimeout(leave); clearTimeout(hold); for (const [name, run, how] of on) document.removeEventListener(name, run as EventListener, how); removeEventListener('hashchange', shut) }
  }, [box])
  useLayoutEffect(() => { if (open && !open.waits && !card.current?.matches(':popover-open')) card.current?.showPopover?.() }, [open])
  return { open, card, shut: () => setOpen(null) }
}
