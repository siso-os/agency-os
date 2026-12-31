// origin: siso build. What the hand feels, on a phone that can (Android; an iPhone gives a page no such thing). Only what has happened is felt: a switch
// that turned, a tick that was set, something done or refused. An ordinary press is not, or the phone never stops.
const BEAT = { tick: 8, done: 12, no: [14, 50, 14] } as const
export type Feel = keyof typeof BEAT
export function feel(what: Feel) {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function' || typeof matchMedia === 'undefined' || !matchMedia('(pointer: coarse)').matches) return
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
  navigator.vibrate(BEAT[what] as number | number[])
}
/** Every switch, tick and round choice of the page, by its own change. Gives back what ends it. */
export function feelChanges(): () => void {
  if (typeof document === 'undefined') return () => {}
  const change = (event: Event) => { if (event.isTrusted && event.target instanceof HTMLInputElement && /checkbox|radio/.test(event.target.type)) feel('tick') }
  const click = (event: Event) => { if (event.isTrusted && event.target instanceof Element && event.target.closest('[role=switch], [role=checkbox]')) feel('tick') }
  document.addEventListener('change', change, { capture: true, passive: true }); document.addEventListener('click', click, { capture: true, passive: true })
  return () => { document.removeEventListener('change', change, { capture: true }); document.removeEventListener('click', click, { capture: true }) }
}
