// origin: siso build. The small true gestures of the signs on our buttons: the bin lifts its lid while it is pressed, a copy slides out from behind, the
// plane draws back and is gone only when the message is. They are the strokes of our own icons (bos/src/icons), moved: no page asks for it and no other
// picture is loaded. An icon that is not ours stands still. `lean`: held as long as the button is. `go`: played once when it is let go. `did`: only when
// it has been told that it went well, so no plane flies for a message that was never sent. ui/test/touch.test.tsx sees that the strokes are the ones named.
import { EASE, MOVE, still } from '../motion/time.ts'

interface Part { /** Which stroke, in the order the icon draws them. */ n: number | 'all'; /** What it turns round, in the sign's own 24 squares. */ round?: string; lean?: Keyframe; go?: Keyframe[]; did?: Keyframe[] }
export interface Sign { parts: Part[]; /** How long `go` takes. */ ms?: number; /** How long `did` takes. */ didMs?: number }
const at = (transform: string, rest: Keyframe = {}): Keyframe => ({ transform, ...rest }), HOME = at('none')

const PLANE = (back: string, out: string): Sign => ({ didMs: 300 /* drawn: it flies out at its own nose */, parts: [{ n: 'all', lean: at(`${back} scale(.92)`), did: [at(`${back} scale(.92)`, { opacity: 1 }), { opacity: 1, offset: .5 }, at(out, { opacity: 0 })] }] })
export const SIGNS: Readonly<Record<string, Sign>> = {
  // The lid turns on its right end; let go, it falls shut and jumps once.
  'trash-2': { ms: 320, parts: [{ n: 2, round: '20px 6.75px', lean: at('rotate(17deg) translateY(-1px)'), go: [at('rotate(17deg) translateY(-1px)', { easing: 'ease-in' }), at('none', { offset: .4, easing: 'ease-out' }), at('rotate(5deg)', { offset: .66, easing: 'ease-in' }), HOME] }] },
  send: PLANE('translate(-2.4px, 2.4px)', 'translate(15px, -15px) scale(.9)'),
  'send-horizontal': PLANE('translateX(-3px)', 'translateX(20px) scale(.9)'),
  copy: { ms: 240, parts: [{ n: 0, lean: at('translate(-3.4px, -3.4px)'), go: [at('translate(-5.25px, -5.25px)'), at('translate(.8px, .8px)', { offset: .6 }), HOME] }] },
  // The box gives a little and stands: what was laid in it is in.
  archive: { ms: 280, parts: [{ n: 'all', round: '12px 21px', lean: at('scaleY(.86)'), go: [at('scaleY(.86)', { easing: 'ease-out' }), at('scaleY(1.07)', { offset: .5 }), HOME] }] },
  star: { ms: 380, parts: [{ n: 0, round: '12px 12.4px', lean: at('scale(.78) rotate(-24deg)'), go: [at('scale(.78) rotate(-24deg)', { easing: 'ease-out' }), at('scale(1.2) rotate(9deg)', { offset: .5, easing: 'ease-in-out' }), HOME] }] },
  heart: { ms: 340, parts: [{ n: 0, round: '12px 13px', lean: at('scale(.8)'), go: [at('scale(.8)', { easing: 'ease-out' }), at('scale(1.18)', { offset: .5, easing: 'ease-in-out' }), HOME] }] },
  bookmark: { ms: 240, parts: [{ n: 0, round: '12px 2.75px', lean: at('scaleY(.8)'), go: [at('scaleY(.8)', { easing: 'ease-out' }), at('scaleY(1.09)', { offset: .55 }), HOME] }] },
  pin: { ms: 240, parts: [{ n: 'all', round: '12px 21px', lean: at('translateY(-2.5px) rotate(12deg)'), go: [at('translateY(-2.5px) rotate(12deg)', { easing: 'ease-in' }), at('translateY(1px)', { offset: .5 }), HOME] }] },
  download: { ms: 260, parts: [{ n: 1, lean: at('translateY(-3px)'), go: [at('translateY(-3px)', { easing: 'ease-in' }), at('translateY(1.8px)', { offset: .5 }), HOME] }] },
  save: { ms: 240, parts: [{ n: 'all', round: '12px 21px', lean: at('translateY(-2px)'), go: [at('translateY(-2px)', { easing: 'ease-in' }), at('scaleY(.93)', { offset: .5 }), HOME] }] },
  'rotate-ccw': { ms: 340, parts: [{ n: 'all', round: '12px 12px', lean: at('rotate(24deg)'), go: [at('rotate(24deg)'), at('rotate(-360deg)')] }] },
}
/** Only the button's own sign: a row does not lift the lid of the bin that lies in it. */
const OWNER = 'button, a, summary, [role=button], [role=menuitem]'
const signOf = (el: Element) => { if (el.matches(OWNER)) for (const svg of el.querySelectorAll<SVGElement>('svg[data-icon]')) { const sign = SIGNS[svg.dataset.icon!]; if (sign && svg.closest(OWNER) === el) return { svg, sign } } return undefined }
const strokes = (svg: Element, part: Part) => (part.n === 'all' ? [...svg.children] : [svg.children[part.n]]).filter((one): one is SVGElement => one instanceof SVGElement)
const held = new WeakMap<Element, Animation[]>()
const each = (el: Element, play: (stroke: SVGElement, part: Part, sign: Sign) => Animation | undefined): Animation[] => {
  const found = signOf(el); if (!found) return []
  return found.sign.parts.flatMap((part) => strokes(found.svg, part).flatMap((stroke) => {
    stroke.style.setProperty('transform-box', 'view-box'); stroke.style.setProperty('transform-origin', part.round ?? '12px 12px'); found.svg.style.overflow = 'visible'
    return play(stroke, part, found.sign) ?? []
  }))
}
/** The sign of a button that has just gone down. */
export function lean(el: Element) {
  if (still()) return
  held.set(el, each(el, (stroke, part) => part.lean && stroke.animate([part.lean], { duration: MOVE.press, easing: EASE.out, fill: 'forwards' })))
}
/** The same, let go. */
export function rest(el: Element) {
  const was = held.get(el); held.delete(el)
  if (!was) return
  each(el, (stroke, part, sign) => part.go ? stroke.animate(part.go, { duration: sign.ms ?? MOVE.grow, easing: EASE.out }) : part.lean && stroke.animate([part.lean, HOME], { duration: MOVE.room, easing: EASE.out }))
  for (const one of was) one.cancel()
}
/** Plays what only somebody who did it may show, and says how long the tick waits for it. A copy, too, is seen sliding out before it is ticked. */
export function gestureOf(el: Element): number {
  if (still()) return 0
  let wait = 0
  each(el, (stroke, part, sign) => { if (part.did) { wait = Math.max(wait, (sign.didMs ?? MOVE.grow) - MOVE.press); return stroke.animate(part.did, { duration: sign.didMs ?? MOVE.grow, easing: EASE.in, fill: 'backwards' }) } if (part.go) wait = Math.max(wait, MOVE.leave); return undefined })
  return wait
}
