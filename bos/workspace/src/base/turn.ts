// origin: siso build. How one page becomes the next: where you came from, the way back, where each page was scrolled to, and on a phone
// the slide. A step into something comes in from the side, a step back goes out the way it came, and a press in the bar just changes it.
// The page before stands until the next one can be drawn: nobody ever looks at an empty page.
import { use, useDeferredValue, useEffect, useLayoutEffect, useState, useSyncExternalStore, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { useNow } from '@siso-blocks/bos'
import { hourIn } from '../calendar/clock.ts'
import { arrival, arrive, arrived, pictured, whenHere, whole } from './arrival.ts'
import { closeUp } from '@siso-blocks/ui/touch'
import { useHouse } from './box.ts'
import { STANDS_MS } from './outline.ts'
import { partsOf, turning, useLeaving, usePath } from './words.ts'

const PHONE = '(max-width: 520px)', STILL = '(prefers-reduced-motion: reduce)'
const phone = typeof matchMedia === 'undefined' ? undefined : matchMedia(PHONE)
/** As narrow as a phone. */
export const usePhone = () => useSyncExternalStore((told) => { phone?.addEventListener('change', told); return () => phone?.removeEventListener('change', told) }, () => !!phone?.matches)
/** The hour on the clock of the business, 0 to 23: "Good morning" where it is, not where this screen is. */
export const useHourHere = () => hourIn(useNow(60_000), useHouse().zone)

/** How far in an address is: 0 is a place of the bar. The workspace says which first words are a module's own tabs and no step. */
export type Level = (path: string[]) => number
const where = (hash: string) => { const path = partsOf(hash), at = path.indexOf('at'); return at > 1 ? path.slice(0, at) : path }
/** What the turn from one address to another looks like. `back`: it was gone to by going back. */
export function turnOf(from: string, to: string, back: boolean, level: Level): 'in' | 'out' | null {
  const old = where(from), next = where(to), was = level(old), is = level(next), same = old[0] === next[0]
  if (old.join('/') === next.join('/')) return null
  if (back) return was > (same ? is : 0) ? 'out' : null
  return is > (same ? was : 0) ? 'in' : same && is < was ? 'out' : null
}

interface Stop { hash: string; /** What was scrolled, by its class, and how far. */ down?: { box: string; top: number } }
/** The addresses of this window, in the order they were gone to. The browser keeps the number with each, so its own back and forward are known. */
const trail: Stop[] = []
let at = 0, level: Level = (path) => path.length - 1, moved: Element | null = null, own = false
/** A talk stands at what was said last, and sees to that itself. */
const PANE = '.ws-main', OWN = '.ws-talk-main, .ws-inbox-talk'

const keep = () => { const box = moved, stop = trail[at]; if (stop) stop.down = box?.isConnected && box.scrollTop > 0 && box.classList[0] ? { box: box.classList[0], top: box.scrollTop } : undefined; moved = null }
/** Puts a page back where it was scrolled to: now, and once more when what loads late has come. */
function settle(stop: Stop | undefined, tries = 6) {
  const { down } = stop ?? {}, box = down && document.querySelector(`${PANE} .${CSS.escape(down.box)}`)
  if (!down || trail[at] !== stop) return
  if (box) box.scrollTop = down.top
  if (tries && (!box || box.scrollTop < down.top - 1)) requestAnimationFrame(() => settle(stop, tries - 1))
}
/** Reads the browser's number for where we are now. A page without one is new: it is given the next. */
function step(): { back: boolean; new?: true } {
  const n = numbered(), was = at
  if (n === undefined) { note(location.hash); history.replaceState({ ...(history.state as object | null), ws: at }, ''); return { back: false, new: true } }
  at = n; trail[at] = { ...trail[at], hash: location.hash }
  return { back: n < was }
}
const numbered = () => (history.state as { ws?: number } | null)?.ws, note = (hash: string) => { at += 1; trail.length = at; trail[at] = { hash } }
/** Which step of the way we stand on. The way back comes to the same one, a new tap makes another, even to the same page. */
export const stepNow = () => at
/** A page that changes its own address without being drawn anew says so here, so that the way back still counts right. */
export const went = (hash: string) => { note(hash); history.pushState({ ws: at }, '', hash) }

let last: ViewTransition | undefined, returned = false
const turn = (tell: () => void) => {
  // The browser tells of one step twice, by `popstate` and by `hashchange`. The second is no turn: it would draw the next page before the one that
  // leaves is photographed for its slide, and forget how far down the page it comes back to was scrolled.
  if (numbered() === at && trail[at]?.hash === location.hash) { own = false; return }
  const from = trail[at]?.hash ?? '', drawn = own
  own = false; keep()
  const now = step(); returned = now.back
  const stop = trail[at], how = turnOf(from, location.hash, now.back, level), root = document.documentElement, change = () => { flushSync(tell); if (!now.new) whenHere(() => settle(stop)) }
  if (!how || drawn || !phone?.matches || !document.startViewTransition || matchMedia(STILL).matches) return change()
  root.dataset.turn = how
  // What opens beside the page comes in by itself, and a slide would be drawn over it.
  const slide = last = document.startViewTransition(async () => { change(); await arrived(); if (document.querySelector('dialog[open]')) slide.skipTransition() }), done = () => { if (last === slide) delete root.dataset.turn }
  // Another turn cuts this one short, and that is no fault.
  slide.finished.then(done, done); slide.ready.catch(() => {})
}
/** Two addresses: `pressed` at once, for what lights up under the finger, and `stands`, for everything that belongs to the page. React draws the
 *  next page while the one before stays as it is, usable. One that takes longer than STANDS_MS is `outlined`: then `stands` is the pressed one, and
 *  its outline is drawn instead of a page. `drawn` is the last whose page and rows are here. */
export function useStands() {
  const pressed = usePath(), drawn = useDeferredValue(pressed), waits = pressed !== drawn, [slow, setSlow] = useState(false), outlined = waits && slow
  // Tied to the wait and not to the address: another press while an outline stands shows the outline of that one, and never the first page again.
  useEffect(() => { if (!waits) return setSlow(false); const timer = setTimeout(() => setSlow(true), STANDS_MS); return () => clearTimeout(timer) }, [waits])
  useLayoutEffect(() => arrive(outlined ? 'outline' : waits ? 'waits' : 'here'))
  useLayoutEffect(() => () => arrive('here'), [])
  return { pressed, drawn, stands: outlined ? pressed : drawn, outlined }
}
/** The picture at the head of a page that is on its way: the page before stands until it can be painted, so no page comes with a hole where its picture goes. */
export function usePictured(url: string | undefined) {
  const wait = useLeaving() || !url ? undefined : pictured(url)
  if (wait) use(wait)
}
/** Stands beside a page, so it is there from the frame the page is there: after a press, after an outline, and when the app is opened. */
export function Arrives({ within }: { within: RefObject<Element | null> }) {
  useLayoutEffect(() => (within.current ? whole(within.current) : undefined), [within])
  useLayoutEffect(() => { if (within.current instanceof HTMLElement) comes(within.current) }, [within])
  return null
}
const opened = new Set<string>()
/** What a page does as it comes: its title and its rows close up the first time this window opens it. Not where one only goes back to it, and not while the
 *  whole page is on its way already: on a phone it slides in, and a row that was pressed grows into it. */
export function comes(main: HTMLElement) {
  const page = where(location.hash)[0] ?? 'home', first = !opened.has(page), { turn: slides, grows } = document.documentElement.dataset
  opened.add(page)
  if (first && !returned && !slides && !grows) closeUp(main)
}
/** The way back as it was when the page that stands was drawn. */
export function useBefore(of: string[], pressed: string[]) {
  const [kept, keepIt] = useState<ReturnType<typeof before>>(), leaving = of !== pressed, from = leaving ? kept : before(), said = `${from?.hash}|${from?.steps}`
  useLayoutEffect(() => { if (!leaving) keepIt(from) }, [leaving, said])
  return from
}
/** Begins the count of pages, and says how deep each address is. */
export function useTurns(deep: Level) {
  level = deep
  useEffect(() => {
    at = numbered() ?? 0; trail[at] = { hash: location.hash }; history.replaceState({ ...(history.state as object | null), ws: at }, '')
    const scrolled = (event: Event) => { const box = event.target; if (arrival() === 'here' && box instanceof Element && box.clientHeight > innerHeight / 2 && box.closest(PANE) && !box.closest(OWN)) moved = box }
    // The browser drew the slide itself: a finger from the edge of the glass.
    const popped = (event: PopStateEvent) => { own = !!(event as { hasUAVisualTransition?: boolean }).hasUAVisualTransition }
    window.addEventListener('scroll', scrolled, { capture: true, passive: true }); window.addEventListener('popstate', popped)
    turning.by = turn; turning.same = (hash) => { trail[at] = { ...trail[at], hash } }; document.addEventListener('click', upward)
    return () => { window.removeEventListener('scroll', scrolled, { capture: true }); window.removeEventListener('popstate', popped); turning.by = turning.same = undefined; document.removeEventListener('click', upward) }
  }, [])
}
/** The page before this one, when we came from inside, and how many steps back it is: a jump inside one page is none. */
export function before(): { hash: string; steps: number } | undefined {
  const here = where(trail[at]?.hash ?? '').join('/')
  for (let steps = 1; trail[at - steps]; steps += 1) if (where(trail[at - steps]!.hash).join('/') !== here) return { hash: trail[at - steps]!.hash, steps }
}
/** The way back: to where we came from, else to the place this page belongs to (a page says it with `data-up` on its own link there). */
export const goBack = (home: string) => {
  const from = before()
  if (from) return history.go(-from.steps)
  swap(home)
}
/** Another page on the same step, such as the next row of a list in place of the one before: the way back leads out of both at once. */
export function swap(hash: string) {
  moved = null; history.replaceState({ ws: at }, '', hash); window.dispatchEvent(new HashChangeEvent('hashchange'))
}
/** A link in a page that leads up to the page we came from goes back to it: that one stands as it was left, scrolled and filtered, and not anew
 *  from the top. A link that names a filter of its own or one thing on that page (`/at/…`: a message in a talk), or that opens elsewhere, stays a link,
 *  and so does every place in the bar. */
function upward(event: MouseEvent) {
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>(`${PANE} a[href^="#"]`) : null, from = link && before()
  if (!link || !from || link.target || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const to = where(link.hash), whole = partsOf(link.hash), one = whole.length > to.length && whole.join('/') !== partsOf(from.hash).join('/')
  if (to.join('/') !== where(from.hash).join('/') || (!('up' in link.dataset) && (one || link.hash.includes('?') || level(to) >= level(where(location.hash))))) return
  event.preventDefault(); history.go(-from.steps)
}
