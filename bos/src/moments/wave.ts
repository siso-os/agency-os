// uihub: siso:bos-wave
// One wave of light over the whole page: it starts where something was dropped or pressed, and behind its edge the page already wears
// what is new. `back` runs it the other way, into the point it came from. What was dropped may travel with it to its place on the new page.
// Plain CSS on the browser's own view transition, so nothing is drawn by hand and the page underneath is the real one. Still, or in a
// browser that has none, the new page is simply there.
import './wave.css'

export interface WaveOf {
  /** Where it starts, or for the way back where it ends: a place on the window. */
  from: { x: number; y: number }
  way?: 'out' | 'back'
  /** The colour of the line where the page is white. Left out: the page's own colour to act with. */
  tint?: string
  /** What travels: the thing as it lies now, and where it stands on the new page (asked once the page has changed). */
  carry?: { from: HTMLElement; to: () => HTMLElement | null | undefined }
}
/** As far as the furthest corner, and a little more, so the light has left the page when it ends. */
export const reachOf = ({ x, y }: WaveOf['from'], width: number, height: number) => Math.ceil(Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) * 1.06)
const THING = 'bos-wave-thing'
let last: object | undefined

/** `change` puts the new page there at once (React: inside `flushSync`). Settles when the light is gone. */
export async function wave(change: () => void | Promise<void>, { from, way = 'out', tint, carry }: WaveOf): Promise<void> {
  const root = document.documentElement
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return change()
  const mine = (last = {}), light = document.createElement('i'), reach = reachOf(from, innerWidth, innerHeight)
  const said: Record<string, string> = { '--wave-x': `${from.x}px`, '--wave-y': `${from.y}px`, '--wave-r': `${reach}px`, ...(tint ? { '--wave-tint': tint } : {}) }
  for (const [name, value] of Object.entries(said)) root.style.setProperty(name, value)
  root.dataset.wave = way
  light.className = 'bos-wave-light'; light.ariaHidden = 'true'
  if (carry) carry.from.style.viewTransitionName = THING
  let there: HTMLElement | null | undefined
  await document.startViewTransition(async () => {
    if (carry) carry.from.style.viewTransitionName = ''
    await change()
    there = carry?.to(); if (there) there.style.viewTransitionName = THING
    document.body.append(light)
  }).finished.catch(() => undefined)
  light.remove(); if (there) there.style.viewTransitionName = ''
  // Another one may have begun over this one: then the page is dressed for that.
  if (last !== mine) return
  delete root.dataset.wave
  for (const name of ['--wave-x', '--wave-y', '--wave-r', '--wave-tint']) root.style.removeProperty(name)
}
/** Where on the window a press or a drop was. For the keys: the middle of what they pressed. */
export function placeOf(event: { clientX?: number; clientY?: number; currentTarget?: EventTarget | null }): WaveOf['from'] {
  if (event.clientX || event.clientY) return { x: event.clientX ?? 0, y: event.clientY ?? 0 }
  const box = (event.currentTarget as Element | null | undefined)?.getBoundingClientRect?.()
  return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : { x: innerWidth / 2, y: innerHeight / 2 }
}
