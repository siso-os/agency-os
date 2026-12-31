// origin: siso build. How words change. A word that becomes another crosses over in its place. Words that are still being written settle from pale to full.
// The words themselves stand in the page all the time: they can be read out, copied and found while they move, and nothing has to wait for them.
import { EASE, MOVE, still } from '../motion/time.ts'
import { inkless } from './ink.ts'
import { roll } from './roll.ts'

const can = (el: Element) => typeof el.animate === 'function' && !still()
const running = new WeakMap<HTMLElement, () => void>()
/** The old words go up and out, the new ones come from below into the same place. */
export function cross(el: HTMLElement, was: string, now: string): (() => void) | undefined {
  return can(el) && el.getClientRects().length === 1 ? () => swap(el, was, now) : undefined
}
function swap(el: HTMLElement, was: string, is: string) {
  running.get(el)?.()
  const over = document.createElement('span'), layer = (text: string) => { const one = document.createElement('span'); one.textContent = text; over.append(one); return one }
  over.setAttribute('aria-hidden', 'true'); over.setAttribute('data-touch-cross', '')
  const old = layer(was), now = layer(is), moves: Animation[] = []
  const inked = inkless(el); el.append(over)
  moves.push(old.animate({ translate: ['0 0', '0 -.4em'], opacity: [1, 0] }, { duration: MOVE.quick, easing: EASE.out, fill: 'both' }))
  moves.push(now.animate({ translate: ['0 .4em', '0 0'], opacity: [0, 1] }, { duration: MOVE.leave, delay: 40, easing: EASE.out, fill: 'both' }))
  const ends = () => { running.delete(el); for (const one of moves) one.cancel(); inked(); over.remove() }
  running.set(el, ends); moves[1]!.onfinish = ends
}
const bare = (text: string) => text.replace(/[\d.,\s]/g, '')
/** Only the figure in it is another ("3 to do", "2 to do"), or it is a figure and nothing else. */
export const isFigure = (was: string, now: string) => /\d/.test(was) && /\d/.test(now) && (bare(was) === bare(now) || (bare(was).length <= 3 && bare(now).length <= 3))
/** A dash stands where a figure is not read yet, or is held back: that is no word, and what comes in its place stands there at once. */
const says = (text: string) => /[\p{L}\d]/u.test(text)
/** `el` holds the new words already. Figures roll, words cross over. It only looks, and gives back what starts it: whoever changes several asks for all of
 *  them first and starts them then, for a look after a change makes the browser work out the page again, and a slow machine is held up by each. */
export function change(el: HTMLElement, was: string, up?: boolean): (() => void) | undefined {
  const now = [...el.childNodes].filter((one) => one instanceof Text).map((one) => one.textContent).join('')
  if (was === now || !says(was) || !says(now)) return
  return isFigure(was, now) ? roll(el, was, now, up) : cross(el, was, now)
}

const AGES = [80, 160, 260] as const, NAME = 'touch-new-'
interface Fresh { from: number; to: number; born: number }
/** Words that are still coming (an answer that is being written) settle from pale to full where they stand. It changes nothing in the page: the browser
 *  only colours the newest letters, so a table or a list that is written this way stays what it is. Gives back what ends it. */
export function settle(el: HTMLElement): () => void {
  const lights = typeof CSS !== 'undefined' && 'highlights' in CSS ? CSS.highlights : undefined
  if (!lights || still() || typeof Highlight === 'undefined') return () => {}
  let had = el.textContent?.length ?? 0, fresh: Fresh[] = [], frame = 0
  const mine = AGES.map((_, n) => { const name = `${NAME}${n + 1}`; let one = lights.get(name); if (!one) lights.set(name, one = new Highlight()); return { one, ranges: [] as Range[] } })
  const clear = () => { for (const { one, ranges } of mine) for (const range of ranges.splice(0)) one.delete(range) }
  const paint = () => {
    frame = 0; clear()
    const now = performance.now(); fresh = fresh.filter((one) => now - one.born < AGES[2])
    if (!fresh.length) return
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let node = walk.nextNode() as Text | null, at = 0; node; node = walk.nextNode() as Text | null) {
      const end = at + node.length
      for (const { from, to, born } of fresh) if (from < end && to > at) { const range = new Range(); range.setStart(node, Math.max(0, from - at)); range.setEnd(node, Math.min(node.length, to - at)); const level = mine[AGES.findIndex((ms) => now - born < ms)]!; level.one.add(range); level.ranges.push(range) }
      at = end
    }
    frame = requestAnimationFrame(paint)
  }
  const watch = new MutationObserver(() => { const long = el.textContent?.length ?? 0; if (long > had) fresh.push({ from: had, to: long, born: performance.now() }); else fresh = []; had = long; frame ||= requestAnimationFrame(paint) })
  watch.observe(el, { childList: true, subtree: true, characterData: true })
  return () => { watch.disconnect(); cancelAnimationFrame(frame); clear() }
}
