// origin: siso build. The page's half of being held by another app (`holder.ts`). We say when we are ready, which page stands and when somebody
// moved on; it says where to go, whether it is light or dark, and when its search key was pressed. Everything else, and everything from anywhere
// else, is not heard.
import { useEffect, useSyncExternalStore } from 'react'
import type { Holder } from './holder.ts'

interface Route { path: string; search: string }
type Said = { type: 'ready'; app: string } | { type: 'title'; title: string; crumbs: { label: string; route?: Route }[] } | { type: 'route'; route: Route } | { type: 'error'; message: string }

let holder: Holder | null = null, answers: string | null = null, mode: 'light' | 'dark' | null = null, listens: ((event: MessageEvent) => void) | null = null
const last = new Map<Said['type'], Said>(), seeks = new Set<() => void>()
const root = () => document.documentElement

/** Whether another app draws the menu and the bar round this page. It is so from the first draw or not at all. */
export const isHeld = () => holder !== null
export const useHeld = () => useSyncExternalStore(() => () => {}, isHeld, () => false)

export function hold(by: Holder | undefined): void {
  if (holder || !by || window.parent === window) return
  holder = by
  root().dataset.held = by.app
  // Only the apps named in HELD_BY are heard, whoever else has a window of ours.
  window.addEventListener('message', listens = (event) => { if (by.by.some((one) => event.origin === one)) hear(event) })
  // What this person chose for our own frame does not count here: day and night are those of the app round us.
  new MutationObserver(() => { if (mode && root().dataset.mode !== mode) root().dataset.mode = mode }).observe(root(), { attributes: true, attributeFilter: ['data-mode'] })
  tell({ type: 'ready', app: by.app })
}
/** For a test: as if this page had just been opened. */
export function letGo(): void { if (listens) window.removeEventListener('message', listens); listens = null; holder = null; answers = null; mode = null; last.clear() }

export function tell(said: Said): void {
  if (!holder) return
  last.set(said.type, said)
  const above = answers ?? window.location.ancestorOrigins?.[0]
  for (const to of above && holder.by.includes(above) ? [above] : holder.by) window.parent.postMessage({ protocol: holder.protocol, ...said }, to)
}

/** "#/people/ann?tab=pay" as the two speak of it. */
export function routeOf(hash: string): Route {
  const [path = '', search = ''] = hash.replace(/^#/, '').split(/\?(.*)/s)
  return { path: /^\/(home)?$/.test(path) || !path.startsWith('/') ? '/' : path.replace(/\/$/, ''), search: search ? `?${search}` : '' }
}
const isRoute = (one: unknown): one is Route => {
  const { path, search } = (one ?? {}) as Partial<Route>
  return typeof path === 'string' && path.length <= 200 && /^(\/[\w.~%@:-]+)*\/?$/.test(path) && !path.includes('..') && typeof search === 'string' && search.length <= 2000
}

function hear(event: MessageEvent): void {
  if (!holder || event.source !== window.parent) return
  const said = event.data as { protocol?: string; type?: string; route?: unknown; mode?: unknown; key?: unknown } | null
  if (!said || typeof said !== 'object' || said.protocol !== holder.protocol) return
  answers = event.origin
  if (said.type === 'hello') { for (const one of [{ type: 'ready', app: holder.app } as Said, ...last.values()]) tell(one) }
  else if (said.type === 'theme' && (said.mode === 'light' || said.mode === 'dark')) { mode = said.mode; root().dataset.mode = mode }
  else if (said.type === 'shortcut' && said.key === 'k') for (const seek of seeks) seek()
  else if (said.type === 'navigate' && isRoute(said.route)) {
    const search = new URLSearchParams(said.route.search)
    search.delete('embed')
    const more = search.toString(), to = `#${/^\/?$/.test(said.route.path) ? '/home' : said.route.path}${more ? `?${more}` : ''}`
    // The app round us has written this step down already: a second one would make its way back stand still.
    if (to !== window.location.hash) window.location.replace(to)
  }
}

/** The page that stands, told to the app round us: its bar says the name, and its address is this one. */
export function useTold(called: string, page: string | undefined, stands: readonly string[]): void {
  const at = stands.join('/')
  useEffect(() => {
    if (!isHeld()) return
    const route = routeOf(window.location.hash), up = `/${stands[0] ?? ''}`
    tell({ type: 'route', route })
    if (called) tell({ type: 'title', title: called.slice(0, 120), crumbs: page && page !== called ? [{ label: page.slice(0, 120), route: { path: up, search: '' } }, { label: called.slice(0, 120) }] : [{ label: called.slice(0, 120) }] })
  }, [called, page, at])
}
/** Its search key opens our search while a page of ours is open there. */
export function useSought(open: () => void): void { useEffect(() => { seeks.add(open); return () => { seeks.delete(open) } }, [open]) }
