// origin: siso build. What a press feels like. Whatever is pressed goes down one pixel and a hair smaller towards the very point that was touched,
// stays down as long as it is held, and springs back when it is let go. One listener does it for every button, tab, row and card, so no part and
// no page says anything about it. It moves `scale` and `translate` on top of what a part has of its own and never its `transform`, and the browser
// does it off the page's own thread. What a pressed thing looks like (its light, its ground) belongs to its own sheet: `:is(:active, [data-down])`.
import { EASE, MOST, MOVE, still } from '../motion/time.ts'
import { lean, rest } from './signs.ts'

const CONTROL = 'button, summary, a[href], [role=button], [role=tab], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=option], [role=radio], [role=link], [data-press]'
const ROW = 'tr, li, article, [data-card]'
/** What answers in its own way, or is not to be pressed. */
const NOT = '[data-press=none], :disabled, [aria-disabled=true], [role=switch], [contenteditable=true] *'
const OWN = 'input, select, textarea, label, [contenteditable=true], canvas, video, iframe'
/** A finger that lands on a row, or on a button as wide as one, may be about to scroll. Longer than this nobody waits for an answer. */
const FINGER_MS = 45
/** Further than this the finger drags or scrolls, and nothing is pressed any more. */
const SLIP = 8

/** What answers when `target` is touched at this point. A link that lies over its whole card answers as the card. */
export function pressable(target: Element, x: number, y: number): HTMLElement | undefined {
  const control = target.closest<HTMLElement>(CONTROL)
  if (control) {
    if (control.matches(NOT)) return
    const box = control.getBoundingClientRect(), over = x < box.left - 1 || x > box.right + 1 || y < box.top - 1 || y > box.bottom + 1
    if (over) return control.closest<HTMLElement>(ROW) ?? undefined
    return getComputedStyle(control).display === 'inline' ? undefined : control
  }
  if (target.closest(OWN)) return
  const row = target.closest<HTMLElement>(ROW)
  return row && !row.matches(NOT) && getComputedStyle(row).cursor === 'pointer' ? row : undefined
}

export interface Dent { scale: number; x: number; y: number }
/** How far it goes down. No edge moves more than three pixels, however large the thing is, and the point that was touched stays under the finger. */
export function dentOf(box: { left: number; top: number; width: number; height: number }, x: number, y: number): Dent {
  const scale = Math.max(.96, 1 - 3 / Math.max(box.width, box.height, 1)), off = 1 - scale
  return { scale, x: off * (x - box.left - box.width / 2), y: off * (y - box.top - box.height / 2) + 1 }
}
const pose = ({ scale, x, y }: Dent, much = 1) => ({ scale: `${1 - (1 - scale) * much}`, translate: `${x * much}px ${y * much}px` })

/** A spring as one line the browser can play by itself: a weight that swings a little over and settles inside the time. */
export function springOf(damping: number, settles = 5, steps = 28): string {
  const speed = settles / damping, swing = speed * Math.sqrt(1 - damping * damping)
  const at = (t: number) => 1 - Math.exp(-damping * speed * t) * (Math.cos(swing * t) + (damping * speed / swing) * Math.sin(swing * t))
  return `linear(${Array.from({ length: steps + 1 }, (_, n) => n === steps ? 1 : +at(n / steps).toFixed(4)).join(', ')})`
}
let line: string | undefined
export const spring = () => line ??= typeof CSS !== 'undefined' && CSS.supports?.('animation-timing-function', 'linear(0, 1)') ? springOf(.46) : EASE.out

interface Held { el: HTMLElement; dent: Dent; x: number; y: number; since: number; down?: Animation; waits?: number }
let held: Held | undefined

/** A sheet that writes `background: none` for its row wipes the shade away: then it is laid over it again, and round words that have no room of their own it
 *  reaches a little further out. In a table it lies on the cells, for the one that stays while the others scroll has a ground of its own. */
function shade(el: HTMLElement) {
  if (el.matches('tr')) return el.setAttribute('data-down', 'cells')
  el.setAttribute('data-down', 'on')
  const look = getComputedStyle(el); if (look.backgroundImage !== 'none' || el.matches('.kit-button')) return // our Button says in its own sheet how it looks held down
  const bare = look.boxShadow === 'none' && look.borderTopLeftRadius === '0px' && look.borderTopStyle === 'none' && parseFloat(look.paddingLeft) < 6
  el.setAttribute('data-down', bare ? 'round' : 'over')
}
function goDown(one: Held) {
  one.waits = undefined; one.since = performance.now(); shade(one.el); lean(one.el)
  if (!still()) one.down = one.el.animate(pose(one.dent), { duration: MOVE.press, easing: EASE.out, fill: 'forwards', composite: 'add' })
}
function comeUp({ el, dent, down }: Held) {
  el.removeAttribute('data-down'); rest(el)
  if (!down) return
  const far = Number(down.effect?.getComputedTiming().progress ?? 1)
  el.animate([pose(dent, far), pose(dent, 0)], { duration: MOST, easing: spring(), composite: 'add' }); down.cancel()
}
/** Lets go. `tap`: it was a press and not the start of a drag, so even the quickest one is seen going down. */
function letGo(tap: boolean) {
  const one = held; held = undefined
  if (!one) return
  if (one.waits) { cancelAnimationFrame(one.waits); if (!tap) return; goDown(one) }
  const left = tap ? one.since + MOVE.press - performance.now() : 0
  if (left > 4) setTimeout(comeUp, left, one); else comeUp(one)
}
/** Counted in drawn frames: until a finger has said whether it taps or scrolls, Chrome on a phone holds every timer back, and a press would only be seen
 *  when it is over. */
function wait(one: Held) { one.waits = requestAnimationFrame(() => { if (performance.now() - one.since < FINGER_MS) wait(one); else goDown(one) }) }
function take(el: HTMLElement, x: number, y: number, waits: boolean) {
  letGo(false)
  const one: Held = { el, dent: dentOf(el.getBoundingClientRect(), x, y), x, y, since: performance.now() }
  held = one
  if (waits) wait(one); else goDown(one)
}

const mayScroll = (el: HTMLElement) => !el.matches('button, [role=button]') || (el.offsetWidth > innerWidth * .6 && !!el.closest(ROW))

/** Starts it for the whole page. Gives back what ends it. */
export function answerPresses(): () => void {
  if (typeof document === 'undefined' || typeof Element.prototype.animate !== 'function') return () => {}
  const down = (event: PointerEvent) => {
    if (!event.isPrimary || event.button || !(event.target instanceof Element)) return
    const el = pressable(event.target, event.clientX, event.clientY); if (el) take(el, event.clientX, event.clientY, event.pointerType === 'touch' && mayScroll(el))
  }
  const move = (event: PointerEvent) => { if (held && Math.hypot(event.clientX - held.x, event.clientY - held.y) > SLIP) letGo(false) }
  const up = () => letGo(true), away = () => letGo(false)
  const key = (event: KeyboardEvent) => {
    if (event.repeat || (event.key !== 'Enter' && event.key !== ' ') || event.isComposing || !(event.target instanceof HTMLElement) || !event.target.matches(CONTROL) || event.target.matches(NOT)) return
    const box = event.target.getBoundingClientRect(); take(event.target, box.left + box.width / 2, box.top + box.height / 2, false)
  }
  const said: [string, (event: never) => void][] = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', away], ['dragstart', away], ['contextmenu', away], ['keydown', key], ['keyup', up], ['blur', away]]
  for (const [name, hear] of said) window.addEventListener(name, hear as EventListener, { capture: true, passive: true })
  // Without anybody who listens for it, an iPhone does not say that something is pressed.
  const none = () => {}; document.addEventListener('touchstart', none, { passive: true })
  document.documentElement.setAttribute('data-touch', '')
  return () => { away(); for (const [name, hear] of said) window.removeEventListener(name, hear as EventListener, { capture: true }); document.removeEventListener('touchstart', none); document.documentElement.removeAttribute('data-touch') }
}
