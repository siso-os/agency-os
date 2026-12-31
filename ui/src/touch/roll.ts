// origin: siso build. A figure that rolls to what it is now. The page holds the plain figure all the time, so it can be read out, copied and found; the
// digits that are different roll in a picture laid over it, and the picture is gone when they stand. Only what changed moves: from $1,204 to $1,250 the
// last two turn. It goes up when the figure grows and down when it shrinks, it is right with a sign before or behind ($, đ, −, %), and nothing is wider
// for it. A figure nobody can see just now does not roll.
import { EASE, still } from '../motion/time.ts'
import { inkless } from './ink.ts'

export interface Slot { /** What stands there now. */ now: string; /** The digit that stood there, when it was another. None: it is new, and comes in. */ was?: string; rolls: boolean }
const isDigit = (c: string) => c >= '0' && c <= '9'
/** What is before the first digit and behind the last, and how many digits stand after the last point: two figures with the same are of one kind. */
const kindOf = (text: string) => { const tail = /[^\d]*$/.exec(text)![0], cut = /[.,](\d+)[^\d]*$/.exec(text)?.[1]?.length ?? 0; return `${tail.trim()}|${cut === 3 ? 0 : cut}` }

/** Which places roll, from the right, so that units stand under units. Two figures of different kinds ($940 and $1.2k) have no places in common. */
export function slotsOf(was: string, now: string): Slot[] {
  const old = [...was].filter(isDigit).reverse(), same = kindOf(was) === kindOf(now), total = [...now].filter(isDigit).length
  let n = 0
  return [...now].map((c) => {
    if (!isDigit(c)) return { now: c, rolls: false }
    const place = total - 1 - n++, from = same ? old[place] : undefined
    return from === undefined ? { now: c, rolls: true } : from === c ? { now: c, rolls: false } : { now: c, was: from, rolls: true }
  })
}
/** The digits that pass, in the order they lie on the strip from top to bottom. */
export function stripOf(was: string, now: string, up: boolean): string[] {
  const a = Number(was), b = Number(now), steps = up ? (b - a + 10) % 10 : (a - b + 10) % 10
  const all = Array.from({ length: steps + 1 }, (_, n) => String((a + (up ? n : -n) + 100) % 10))
  return up ? all : all.reverse()
}
const sizeOf = (text: string) => { const digits = text.replace(/[^\d]/g, ''); return (/^\s*[^\d]*[-−]/.test(text) ? -1 : 1) * Number(digits || 0) }

export const ROLL_MS = 420
const APART_MS = 28 // a drawing: it is looked at, and nobody waits for it
const running = new WeakMap<HTMLElement, () => void>()
/** In sight, and somebody is looking. */
const seen = (el: HTMLElement) => { if (document.visibilityState === 'hidden') return false; const box = el.getBoundingClientRect(); return box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth }

/** `el` holds `now` already. `up`: which way, when the words alone do not say it. It only looks, and gives back what starts it (see `change`). */
export function roll(el: HTMLElement, was: string, now: string, up = sizeOf(now) >= sizeOf(was)): (() => void) | undefined {
  if (was === now || !/\d/.test(now) || still() || typeof el.animate !== 'function' || !seen(el)) return
  const slots = slotsOf(was, now), count = slots.filter((one) => one.rolls).length
  return count ? () => turn(el, slots, count, up) : undefined
}
function turn(el: HTMLElement, slots: Slot[], count: number, up: boolean) {
  running.get(el)?.()
  const over = document.createElement('span'); over.setAttribute('aria-hidden', 'true'); over.setAttribute('data-touch-roll', '')
  let left = count
  const moves: Animation[] = []
  for (const slot of slots) {
    const cell = document.createElement('span'); over.append(cell)
    if (!slot.rolls) { cell.textContent = slot.now; continue }
    const strip = document.createElement('span'), delay = Math.min(--left, 6) * APART_MS, all = slot.was === undefined ? [slot.now] : stripOf(slot.was, slot.now, up)
    for (const c of all) { const one = document.createElement('span'); one.textContent = c; strip.append(one) }
    cell.setAttribute('data-touch-reel', ''); cell.append(strip)
    const far = ((all.length - 1) / all.length) * 100, timing = { duration: ROLL_MS, delay, easing: EASE.out, fill: 'both' as const }
    moves.push(slot.was === undefined ? strip.animate({ translate: [`0 ${up ? 90 : -90}%`, '0 0'], opacity: [0, 1] }, timing) : strip.animate({ translate: up ? ['0 0', `0 ${-far}%`] : [`0 ${-far}%`, '0 0'] }, timing))
  }
  // The figure itself is not seen meanwhile. It is there all the same.
  const inked = inkless(el); el.append(over)
  const ends = () => { running.delete(el); for (const one of moves) one.cancel(); inked(); over.remove() }
  running.set(el, ends); moves[0]!.onfinish = ends
  for (const one of moves) if (Number(one.effect?.getComputedTiming().endTime) > Number(moves[0]!.effect?.getComputedTiming().endTime)) { moves[0]!.onfinish = null; one.onfinish = ends; break }
}
