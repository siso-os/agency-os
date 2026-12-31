// origin: siso build. The app that runs behind, held in our window: its pages stand in a frame, and this is all that goes over the edge of it.
// The address bar is one for both ("/boats/7" there is "#/shop/boats/7" here), and so are the way back, the name in the browser's tab, the
// keys that are ours, and a press that shuts an open menu. Each page of it says that it has come (`own-page`, ../server/frame.ts) before
// anything of its own runs, so its router never sees another history than the one it is given here.
import { hereOf, isBare, placeOf, thereOf, type Claims } from './where.ts'
import { learn, menuOf } from './screens.ts'

/** A page of that app as it comes. `go` opens an address in it, in its own name. */
interface Page { win: Window & typeof globalThis; why?: string; go: (to: string) => void }
/** What a step of the address bar says of the page in the frame. */
interface Step { /** What its router wrote down. */ there?: unknown; /** Which of our steps this is, so that the same one is not taken twice. */ n?: number; /** How far down the page was. */ y?: number }
export interface Told { /** The page that is open, by its own name. */ title(name: string): void; /** It stands, or this is why it does not. */ came(why?: string): void }

const COARSE = '(pointer: coarse)'
const stepOf = () => (history.state as Step | null) ?? {}, addressOf = ({ location: { pathname, search, hash } }: { location: Pick<Location, 'pathname' | 'search' | 'hash'> }) => pathname + search + hash
const tell = () => { window.dispatchEvent(new HashChangeEvent('hashchange')) }
export function hold(frame: HTMLIFrameElement, id: string, person: string, away: () => string | undefined, places: () => Claims[], told: Told): { /** What is out of sight has changed. */ dress(): void; stop(): void } {
  let page: Page | undefined, put: (state: unknown, to: string) => void = () => {}, routed = false, shown = false, n = 0, many = Date.now(), stop: (() => void) | undefined, late: ReturnType<typeof setTimeout> | undefined
  const here = (at: string) => `/${hereOf(at, places()) ?? `#/${id}${at}`}`
  const teach = () => { clearTimeout(late); late = setTimeout(() => { if (page) learn(person, menuOf(page.win.document)) }, 1_200) }
  /** The address bar follows a step the app has taken. */
  const follow = (how: 'pushState' | 'replaceState', at: string, there: unknown) => {
    if (!shown) return
    const next = here(at), changed = next !== `/${location.search}${location.hash}`
    if (how === 'pushState') { const { scrollY } = page!.win; if (scrollY) history.replaceState({ ...stepOf(), y: scrollY }, ''); history.pushState({ there, n: n = ++many } satisfies Step, '', next) } else history.replaceState({ ...stepOf(), there, n: n = ++many }, '', next)
    if (changed) tell()
    teach()
  }
  /** The keys go to its page, once a dialog of ours that led there has gone. */
  const focus = (tries = 10) => { if (!shown || !page || matchMedia(COARSE).matches) return; if (!document.querySelector('[role=dialog]')) page.win.focus(); else if (tries) setTimeout(() => focus(tries - 1), 120) }

  let hides: CSSStyleSheet | undefined
  const dress = () => { hides?.replaceSync(away() ?? '') }
  const came = (event: Event) => {
    const next = (event as CustomEvent<Page>).detail; if (next.win !== frame.contentWindow) return
    stop?.(); page = next; routed = false
    const { win } = next, { history: steps, document: sheet } = win, push = steps.pushState, replace = steps.replaceState; put = (state, to) => replace.call(steps, state, '', to)
    // Signed out in the meantime: the whole window asks them in. Only just loaded, that would go round in a circle.
    if (next.why === 'door' && performance.now() > 5_000) return location.reload()
    told.came(next.why); if (next.why) return
    // The frame itself stays at one step, and every step it takes is one of the window's.
    steps.pushState = (state: unknown, _: string, url?: string | URL | null) => { routed = true; replace.call(steps, state, '', url); follow('pushState', addressOf(win), state) }
    steps.replaceState = (state: unknown, _: string, url?: string | URL | null) => { routed = true; replace.call(steps, state, '', url); follow('replaceState', addressOf(win), state) }
    // A page without a router, a jump inside one, and a step the browser took in the frame by itself.
    const moved = () => { if (shown && here(addressOf(win)) !== `/${location.search}${location.hash}`) follow('replaceState', addressOf(win), steps.state) }
    const clicked = (event: MouseEvent) => {
      const link = event.composedPath().find((one): one is HTMLAnchorElement => (one as Element).tagName === 'A' && !!(one as HTMLAnchorElement).href)
      if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.hasAttribute('download') || !/^(|_self|_top|_parent)$/.test(link.target) || !/^https?:$/.test(link.protocol)) return
      const at = link.pathname + link.search + link.hash, found = placeOf(link.pathname, places())
      // Out of the app altogether: that is the whole window's to do, as it is there.
      if (link.origin !== location.origin) { event.preventDefault(); location.href = link.href }
      else if (found && !found.one.runs) { event.preventDefault(); location.hash = here(at).slice(1) }
      else if (link.target && link.target !== '_self') { event.preventDefault(); next.go(at) }
    }
    const pressed = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase(); if (!event.ctrlKey && !event.metaKey) return
      const ours = () => { event.preventDefault(); window.dispatchEvent(new KeyboardEvent('keydown', { key: event.key, ctrlKey: true, shiftKey: true, cancelable: true })) }
      if (key === 'k' && event.shiftKey) { event.stopImmediatePropagation(); ours() }
      // Ctrl K and Ctrl . are the app's as long as it does something with them: it is asked last.
      else if ((key === 'k' || key === '.') && !event.shiftKey) win.addEventListener('keydown', (last) => { if (last === event && !event.defaultPrevented) ours() }, { once: true })
    }
    const touched = () => { document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })) }
    const named = () => { if (shown && page === next) told.title(sheet.title) }, watch = new MutationObserver(named)
    hides = new win.CSSStyleSheet(); sheet.adoptedStyleSheets = [...sheet.adoptedStyleSheets, hides]; dress()
    if (sheet.head) watch.observe(sheet.head, { childList: true, characterData: true, subtree: true })
    const loaded = () => { named(); focus(); teach() }
    win.addEventListener('hashchange', moved); win.addEventListener('popstate', moved); win.addEventListener('click', clicked); win.addEventListener('keydown', pressed, { capture: true }); win.addEventListener('pointerdown', touched, { capture: true, passive: true }); win.addEventListener('load', loaded)
    stop = () => { watch.disconnect(); steps.pushState = push; steps.replaceState = replace }
    moved()
  }
  /** Puts the page back where it was scrolled to, as the browser would have. */
  const down = (y: number, tries = 12) => { const { win } = page!; win.scrollTo(0, y); if (tries && Math.abs(win.scrollY - y) > 1) requestAnimationFrame(() => down(y, tries - 1)) }
  const sync = (popped = false) => {
    const was = shown, said = thereOf(location.hash, places()), to = said && addressOf({ location: new URL(said, location.origin) }); shown = to !== null
    if (to === null || !page) return
    if (page.why) { if (to !== addressOf(page.win)) page.go(to); return }
    const { win } = page, at = addressOf(win), step = stepOf(), found = placeOf(new URL(to, location.origin).pathname, places())
    // An address of a screen that has moved over, from a link of before.
    if (found && !found.one.runs) { shown = false; history.replaceState(null, '', here(to)); return tell() }
    // The place itself, and not one page of it: it stands as it was left.
    const back = !was && !popped && step.n === undefined && isBare(location.hash) && placeOf(new URL(at, location.origin).pathname, places())?.one.id === found?.one.id
    if (back) follow('replaceState', at, win.history.state)
    else if (to !== at || (popped && step.n !== n)) {
      n = step.n ?? n
      if (!routed) { if (to !== at) page.go(to) } else {
        const old = win.location.href, state = step.there ?? null; put(state, to)
        win.dispatchEvent(new win.PopStateEvent('popstate', { state })); if (old.split('#')[0] === win.location.href.split('#')[0] && old !== win.location.href) win.dispatchEvent(new win.HashChangeEvent('hashchange', { oldURL: old, newURL: win.location.href }))
        if (popped && win.history.scrollRestoration !== 'manual') down(step.y ?? 0)
      }
    }
    if (!was) told.title(win.document.title)
    focus()
    teach()
  }
  // A new address is told as a step back is, but nothing was kept with it yet.
  const heard = () => sync(), popped = (event: PopStateEvent) => sync(event.state !== null)
  window.addEventListener('own-page', came); window.addEventListener('popstate', popped); window.addEventListener('hashchange', heard)
  sync()
  return { dress, stop: () => { stop?.(); clearTimeout(late); window.removeEventListener('own-page', came); window.removeEventListener('popstate', popped); window.removeEventListener('hashchange', heard) } }
}
