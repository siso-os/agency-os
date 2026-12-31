// origin: siso build. The one move that takes a thing out of its place: a copy goes from where it stood to where it is looked at. Both ends are
// measured when the place is there and before it is seen, so it is right wherever the page was scrolled to.
import { createContext, useLayoutEffect, useRef } from 'react'

const TOOK = 280, OVER = 60
/** How long what is lifted out has to keep still until it has arrived. */
export const Arrives = createContext(0)
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const thingOf = (from: HTMLElement | null) => from?.querySelector<HTMLElement>('.aw-trophy') ?? from
export const liftTakes = (from: HTMLElement | null) => (from?.isConnected && !calm() ? TOOK + OVER : 0)
/** Where something is once the window around it has finished opening. */
function restOf(one: HTMLElement): DOMRect {
  const around = one.closest<HTMLElement>('[role="dialog"]'); if (!around) return one.getBoundingClientRect()
  for (const key of ['animation', 'transition']) around.style.setProperty(key, 'none', 'important')
  const at = one.getBoundingClientRect(); for (const key of ['animation', 'transition']) around.style.removeProperty(key)
  return at
}
/** Put it on the place where the thing arrives. `from` is what was pressed; the thing in it is the first `.aw-trophy`, else all of it. */
export function useLift(from: HTMLElement | null) {
  const place = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const here = place.current, thing = thingOf(from)
    if (!here || !thing?.isConnected || !here.animate || calm()) return
    const a = thing.getBoundingClientRect(), b = restOf(here.querySelector<HTMLElement>('.aw-trophy') ?? here); if (!a.width || !b.width) return
    // The copy is as large as it will be and begins small, so it is sharp when it arrives.
    const copy = document.createElement('div'); copy.className = 'aw-lift'; copy.setAttribute('aria-hidden', 'true'); copy.dataset.finish = thing.closest<HTMLElement>('[data-finish]')?.dataset.finish ?? ''
    copy.style.cssText = `inset:${b.top}px auto auto ${b.left}px;inline-size:${b.width}px;--aw-size:${b.width}px`; copy.append(thing.cloneNode(true)); document.body.append(copy)
    const small = `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${Math.min(a.width / b.width, a.height / b.height)})`
    const going = copy.animate([{ transform: small }, { transform: 'none' }], { duration: TOOK, easing: 'cubic-bezier(.22, .9, .3, 1)', fill: 'both' })
    // The real one is the same picture on the same spot: it is there when the copy goes, and nobody sees which is which.
    const meets = here.animate([{ opacity: 0 }, { opacity: 0 }], { duration: TOOK }), stays = copy.animate([{ opacity: 1 }, { opacity: 1 }], { duration: TOOK + OVER / 2 }); stays.onfinish = () => copy.remove()
    return () => { going.cancel(); meets.cancel(); stays.cancel(); copy.remove() }
  }, [])
  return place
}
