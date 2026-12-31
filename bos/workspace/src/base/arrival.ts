// origin: siso build. Whether what stands on the page is what the address says. After a press the page before it stands on until the new
// one can be drawn (useStands in ./turn.ts), so whoever acts on the new page waits for it here.

import { STANDS_MS } from './outline.ts'

/** `waits`: the page before still stands. `outline`: the new one is slow, and its outline stands. `here`: the page itself. */
export type Arrival = 'here' | 'outline' | 'waits'
/** The slide of a phone and a script that goes somewhere wait no longer than this. */
const MOST_MS = 1_000

let now: Arrival = 'here'
const heard = new Set<() => void>()
export const arrival = () => now
/** The pictures at the head of the page that comes, and how long that page may wait for them: never so long that its outline is due. */
const PICTURE_MS = 120, held = new Map<string, Promise<void>>()
let until = 0
/** Keep the same promise even after decode or timeout: React must read it again when it retries the suspended page. */
export function pictured(url: string): Promise<void> | undefined {
  const had = held.get(url)
  if (now === 'here' || typeof Image === 'undefined' || !Image.prototype.decode) return
  if (had) return had
  const left = until - performance.now()
  if (left <= 0) return
  const picture = new Image(); picture.src = url
  const wait: Promise<void> = Promise.race([picture.decode().catch(() => undefined), new Promise<void>((done) => { setTimeout(done, left) })])
  held.set(url, wait)
  return wait
}
/** The workspace says it, each time it has drawn. */
export const arrive = (how: Arrival) => { if (how === now) return; now = how; held.clear(); until = performance.now() + (how === 'waits' ? STANDS_MS - 40 : PICTURE_MS); for (const one of [...heard]) one() }
/** Runs once the page itself is there: now, where it is. With `outline`, its outline will do. */
export function whenHere(run: () => void, outline = false) {
  const there = () => now === 'here' || (outline && now === 'outline')
  if (there()) return run()
  const look = () => { if (there()) { heard.delete(look); run() } }
  heard.add(look)
}
/** The page or its outline is there. */
export const arrived = () => new Promise<void>((done) => { whenHere(done, true); setTimeout(done, MOST_MS) })

/** What a page fetches or measures for itself comes in this long after it, and is still part of the same arrival. */
const LATE_MS = 300
/** Comes in from nothing, once, and stays. What flashes up and goes again plays as it was drawn. A light that breathes for ever, and what follows the scroll, is no entrance. */
const fadesIn = (one: Animation) => {
  const effect = one.effect as KeyframeEffect | null, steps = effect?.getKeyframes?.() ?? [], from = steps[0]?.opacity, to = steps.at(-1)?.opacity ?? 1
  return from !== undefined && Number(from) < Number(to) && one.timeline === document.timeline && Number.isFinite(effect!.getComputedTiming().endTime)
}
/** A page arrives whole: the cards and pictures in it that would each fade in from nothing are there at once, whatever module drew them, and the page
 *  makes its one move. A row, a dialog or a panel that comes later keeps its own entrance. Gives back what ends it. */
export function whole(main: Element) {
  if (!main.getAnimations) return () => {}
  const settle = () => { for (const one of main.getAnimations({ subtree: true })) if (fadesIn(one)) one.finish() }
  settle()
  const watch = new MutationObserver(settle), end = () => { watch.disconnect(); clearTimeout(rest) }, rest = setTimeout(end, LATE_MS)
  watch.observe(main, { childList: true, subtree: true })
  return end
}
