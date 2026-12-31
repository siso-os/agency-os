// origin: siso build. The ink of the letters alone. Letters without it are still there: they are read out, copied and found, and they hold their room.
// The colour of the letters has a name no animation knows (it bears a browser's mark, and an animation takes such a name for none and says nothing). So the
// sheet colours the letters of what is `data-inkless` by --touch-ink, and that is what moves.
import { EASE } from '../motion/time.ts'

const held = new WeakMap<Element, object>()
/** Takes the ink out of the letters of `el`, at once or over `ms`. Gives back what brings it back, at once or over the time it is told. */
export function inkless(el: HTMLElement, ms = 0): (back?: number) => void {
  const mine = {}, ink = () => getComputedStyle(el).color; held.set(el, mine)
  const goes = ms ? el.animate({ '--touch-ink': [ink(), 'transparent'] }, { duration: ms, easing: EASE.out }) : undefined
  el.setAttribute('data-inkless', '')
  return (back = 0) => {
    goes?.cancel(); if (held.get(el) !== mine) return
    const ends = () => { if (held.get(el) === mine) { held.delete(el); el.removeAttribute('data-inkless') } }
    if (!back) return ends()
    const comes = el.animate({ '--touch-ink': ['transparent', ink()] }, { duration: back, easing: EASE.out, fill: 'forwards' }); comes.onfinish = () => { ends(); comes.cancel() }
  }
}
