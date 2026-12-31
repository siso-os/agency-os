// origin: siso build. A page's code comes when it is first wanted. On a fine pointer the places in sight come quietly before that: once the first page stands,
// they are fetched one by one while nothing else happens. Any other comes when somebody reaches for a link to it, so the press opens at once.
import { createElement, lazy, useEffect, useRef, useState, type ComponentProps, type FunctionComponent } from 'react'
import { whenReloadReady } from './hold.ts'

/** A piece of the page that is not there any more, and that loading the page again did not bring back. */
export class Missing extends Error {}

/** A new version went up while this page stood open, and took the old pieces away. The page is loaded anew, at most twice a minute and
 *  only when the house answers: without a connection it would be lost, with all that is not sent yet. */
async function anew(error: unknown): Promise<never> {
  const last = Number(sessionStorage.getItem('ws-anew')), there = Date.now() - last > 30_000 && (await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' }).then((one) => one.ok, () => false))
  if (!there) throw new Missing(String(error))
  whenReloadReady(() => { sessionStorage.setItem('ws-anew', String(Date.now())); location.reload() })
  return new Promise(() => {})
}

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
/** A piece that did not come is asked for again before the page is given up: right after a new version goes up, and on a line that drops for a moment, it is there a
 *  breath later. The waiting page stands meanwhile. Without any connection there is nothing to wait for. */
async function patient<T>(get: () => Promise<T>): Promise<T> {
  for (const ms of [300, 1_200, 3_000]) {
    try { return await get() } catch (error) { if (typeof navigator !== 'undefined' && navigator.onLine === false) throw error }
    await pause(ms)
  }
  return get()
}
/** Optional `?slow=<ms>`: every piece comes that much later, also one fetched before its press. For testing a slow line; 0 in normal use. */
const slowMs = () => {
  if (typeof location === 'undefined') return 0
  const n = Number(new URLSearchParams(location.search).get('slow'))
  return Number.isFinite(n) && n > 0 ? Math.min(n, 2_000) : 0
}

/** Whatever `lazy` takes. */
type Page = Parameters<typeof lazy>[0] extends () => Promise<{ default: infer Any }> ? Any : never
/** Every piece not marked `large`, in the order it was named: what a page's own code names while that page is fetched joins the line behind it. */
const pieces: (() => Promise<unknown>)[] = []
/** `lazy`, fetched ahead of time. What is there already is drawn at once. `large` is left until somebody reaches for it. */
export function late<C extends Page>(load: () => Promise<{ default: C }>, large?: 'large'): FunctionComponent<ComponentProps<C>> & { /** Fetches it now. */ ready: () => Promise<unknown> } {
  let had: ReturnType<typeof load> | undefined, here: C | undefined
  const get = () => (had ??= load().then(async (all) => {
    const extra = slowMs()
    if (extra) await pause(extra)
    here = all.default
    return all
  }, (error: unknown) => { had = undefined; throw error }))
  const Later = lazy(() => patient(get).catch(anew))
  if (!large) pieces.push(get)
  return Object.assign(function Late(props: ComponentProps<C>) { const [Now] = useState(() => here ?? Later); return createElement(Now as FunctionComponent, props) }, { ready: get, ahead: large ? undefined : get })
}

const idle = (run: () => void) => { if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 4_000 }); else setTimeout(run, 120) }
/** One after another. What a piece brings with it (the editor of a page) joins the end of the line. */
function fetchAhead(line: (() => Promise<unknown>)[]) {
  const next = line.shift()
  if (!next) return
  idle(() => {
    const known = pieces.length, on = () => { line.push(...pieces.slice(known)); fetchAhead(line) }
    next().then(on, on)
  })
}
const sparing = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData
/** `pages` are those whose places are in sight, in that order. The rest of the menu comes by `useWarm`. */
export function useAhead(pages: readonly unknown[]) {
  const menu = useRef(pages); menu.current = pages
  useEffect(() => {
    if (window.matchMedia?.('(pointer: coarse)').matches || sparing() || slowMs() > 0) return
    const wait = setTimeout(() => { fetchAhead(menu.current.flatMap((one) => (one as { ahead?: () => Promise<unknown> }).ahead ?? [])) }, 1_200)
    return () => clearTimeout(wait)
  }, [])
}

/** A pointer that only passes over a menu fetches nothing: it has to rest this long. */
const REST_MS = 65
/** Every link to a place of ours is heard, wherever it stands: a pointer rests on it, the keyboard comes to it, a finger goes down on it. `sure`: it is being pressed. */
export function useWarm(warm: (place: string, sure: boolean) => void) {
  const last = useRef(warm); last.current = warm
  useEffect(() => {
    let rest: ReturnType<typeof setTimeout> | undefined
    const reach = (event: Event) => {
      clearTimeout(rest)
      const place = event.target instanceof Element ? event.target.closest('a[href^="#/"]')?.getAttribute('href')?.slice(2).split(/[/?]/)[0] : undefined
      if (!place) return
      if (event.type === 'pointerdown') { const { button, metaKey, ctrlKey, shiftKey } = event as PointerEvent; if (!button && !metaKey && !ctrlKey && !shiftKey) last.current(place, true) }
      else if (!sparing()) rest = setTimeout(() => last.current(place, false), event.type === 'pointerover' ? REST_MS : 0)
    }
    const ways = ['pointerover', 'focusin', 'pointerdown']
    for (const way of ways) document.addEventListener(way, reach, { passive: true })
    return () => { clearTimeout(rest); for (const way of ways) document.removeEventListener(way, reach) }
  }, [])
}
