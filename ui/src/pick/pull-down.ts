// origin: siso build. A panel that rises from the foot of a phone goes when it is pulled down: on from where the finger let go, at the speed the finger had,
// and out at the foot of the glass. Let go too early, it springs back. With less motion set it fades where it stands. It is shut when it is out of sight, and
// not before: a browser's own dialog is gone at the moment it is shut, and any other loses the rules that hold it in its place.
import { EASE, MOST, MOVE, still } from '../motion/time.ts'

/** The nearest thing in `box` round `at` that is scrolled down: a pull there scrolls it back up first. */
const scrolled = (at: Element | null, box: HTMLElement) => { for (let one = at; one && box.contains(one); one = one.parentElement) if (one.scrollTop > 0) return true; return false }
/** What is moved by hand itself, so a pull on it is not meant for the panel. */
const OWN = 'input[type=range], canvas, [data-hold], [draggable=true]'
/** Pixels in a millisecond: a finger this fast throws the panel out; one that goes up again this fast wants to keep it. */
const THROWN = .5, KEPT = -.2
/** The speed is that of the last moments: a finger that came to rest before it let go has none. In milliseconds. */
const LATELY = 80
/** Where a finger holds it. A sheet kept in its place by a rule with `!important` is moved by this alone, so the browser has to know that it is a length. */
const PLACE = '--ws-drag'
let told = false
const tell = () => { if (told) return; told = true; try { CSS.registerProperty({ name: PLACE, syntax: '<length>', inherits: false, initialValue: '0px' }) } catch { /* It is known already, or the browser is too old: `translate` moves the rest. */ } }

/** A way of `far` pixels in `ms` that begins as fast as the finger was, in pixels a millisecond. */
export const curveFrom = (speed: number, far: number, ms: number) => `cubic-bezier(.3, ${Math.min(1, Math.max(0, (.3 * speed * ms) / far)).toFixed(3)}, .7, .7)`

/** Give this as a panel's `ref`: a finger pulls it down, and `shut` runs when it is let go far enough or fast enough. */
export function pullDown(shut: () => void) {
  return (box: HTMLElement | null) => {
    if (!box) return
    tell()
    let at: { x: number; y: number } | null = null, by = 0, from = 0, held = false, goes = false, moves: Animation[] = [], lately: { y: number; time: number }[] = []
    const put = (to: number) => { by = to; box.style.translate = `0 ${to}px`; box.style.setProperty(PLACE, `${to}px`) }
    const stop = () => { for (const one of moves) one.cancel(); moves = [] }
    const rest = () => { stop(); by = 0; goes = false; box.style.transition = ''; box.style.translate = ''; box.style.removeProperty(PLACE) }
    /** Where it is seen just now, on its way too. */
    const place = () => (moves.length ? parseFloat(getComputedStyle(box).translate.split(' ')[1] ?? '') || 0 : by)
    const go = (to: number, opacity: number[], timing: KeyframeAnimationOptions) => {
      const was = place(); stop(); put(to); box.style.transition = 'none'
      // Two, so that the first runs by itself while the page is at work. `transform`: what a panel does of its own as it goes would come on top.
      moves = [box.animate({ translate: [`0 ${was}px`, `0 ${to}px`], transform: ['none', 'none'], opacity }, { ...timing, fill: 'forwards' }), box.animate({ [PLACE]: [`${was}px`, `${to}px`] }, { ...timing, fill: 'forwards' })]
      return moves[0]!.finished
    }
    const back = () => { goes = false; if (still() || !box.animate) rest(); else void go(0, [1, 1], { duration: MOVE.room, easing: EASE.out }).then(rest, () => {}) }
    /** The dim behind it goes with it. */
    const dim = (timing: KeyframeAnimationOptions) => {
      const to = { opacity: [1, 0] }, how = { ...timing, fill: 'forwards' as const }, home = box.closest('[data-base-ui-portal]')
      for (const one of home?.children ?? []) if (one.getAttribute('role') === 'presentation' && !one.contains(box)) moves.push(one.animate(to, how))
      if (box instanceof HTMLDialogElement) try { moves.push(box.animate(to, { ...how, pseudoElement: '::backdrop' })) } catch { /* It goes with the dialog. */ }
    }
    const gone = () => !box.isConnected || box.matches('dialog:not([open]), [hidden]')
    /** Shut. Somebody may say no, because work in it is not kept yet: then it comes back. */
    const ends = () => {
      const since = performance.now()
      const look = () => {
        const long = performance.now() - since
        if (gone() || long > 1000) rest()
        else if (long > MOVE.room && !box.matches('[data-closed], [data-ending-style], [data-leaving]')) back()
        else requestAnimationFrame(look)
      }
      if (!gone()) shut()
      look()
    }
    const out = (speed: number) => {
      goes = true
      if (!box.animate) return ends()
      const far = still() ? 0 : Math.max(1, innerHeight - box.getBoundingClientRect().top), ms = far ? Math.min(MOST, Math.max(MOVE.leave, far / Math.max(speed, .01))) : MOVE.quick
      const timing = { duration: ms, easing: far ? curveFrom(speed, far, ms) : 'linear' }, left = go(by + far, far ? [1, 1, 1, 0] : [1, 0], timing)
      dim(timing); void left.then(ends, () => {})
    }
    const start = (event: TouchEvent) => {
      const [one, two] = event.touches, on = event.target as Element
      at = goes || !one || two || on.closest(OWN) || scrolled(on, box) ? null : { x: one.clientX, y: one.clientY }; held = false; lately = one ? [{ y: one.clientY, time: event.timeStamp }] : []
    }
    const move = (event: TouchEvent) => {
      const one = event.touches[0]
      if (!at || !one) return
      const down = one.clientY - at.y
      if (!held) { if (Math.hypot(down, one.clientX - at.x) < 8) return; if (down < 0 || Math.abs(one.clientX - at.x) > down) { at = null; return } held = true; from = place(); stop(); box.style.transition = 'none' }
      event.preventDefault()
      put(Math.max(0, from + down)); lately.push({ y: one.clientY, time: event.timeStamp }); if (lately.length > 24) lately.shift()
    }
    const end = (event: TouchEvent) => {
      if (!held || !at) return
      at = null; held = false
      const last = lately.at(-1)!, before = [...lately].reverse().find((one) => event.timeStamp - one.time >= LATELY) ?? lately[0]!, speed = (last.y - before.y) / Math.max(1, event.timeStamp - before.time)
      if (event.type !== 'touchcancel' && speed > KEPT && (by > Math.min(120, box.offsetHeight / 3) || (speed > THROWN && by > 24))) out(speed); else back()
    }
    box.addEventListener('touchstart', start, { passive: true }); box.addEventListener('touchmove', move, { passive: false }); box.addEventListener('touchend', end); box.addEventListener('touchcancel', end)
    return () => { box.removeEventListener('touchstart', start); box.removeEventListener('touchmove', move); box.removeEventListener('touchend', end); box.removeEventListener('touchcancel', end) }
  }
}
