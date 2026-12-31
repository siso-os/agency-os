// origin: siso build. Real addresses for a block whose screens were written for them. Such a screen lives at "/m/debt?tab=late", ours at
// "#/debt". While it is open the whole address is "/?tab=late#/debt": what it reads from `location.search` and what it writes with `history`
// hold, a reload finds the page, and the frame goes on reading the hash. The block gives what comes back to its own router.
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { now } from './block.ts'
import { OWN } from './find.ts'
import { hereOf, placeOf } from './where.ts'

const ears = new Set<() => void>(), tell = () => { for (const one of [...ears]) one() }, plugged = new Map<string, string>()
const bare = () => location.hash.split('?')[0]!.replace(/^#\/?/, '')
/** What the block's own app calls the page that is open: "/m/debt". */
const here = () => { const at = bare(), under = plugged.get(at.split('/')[0]!); return under === undefined ? null : `${under}${at}` }
/** Its own screen, not moved over yet: the app that runs behind draws it (running.ts). */
const running = (path: string) => !!(placeOf(path, now.all)?.one.runs)
const known = (path: string) => { if (running(path)) return null; for (const [id, under] of plugged) if (path === under + id || path.startsWith(`${under}${id}/`)) return path.slice(under.length); for (const under of plugged.values()) if (path.startsWith(under) && OWN.has(path.slice(under.length).split('/')[0]!)) return path.slice(under.length); return null }
const parted = (to: string) => { const at = new URL(to, `${location.origin}${here() ?? '/'}`); return at.pathname === '/' ? { path: here() ?? '/', search: at.search } : { path: at.pathname, search: at.search } }
/** An address of theirs as the browser has it. One of no block here is a page of the app that runs behind, else one of ours. */
const whole = (to: string) => { const { path, search } = parted(to), at = known(path); return at === null ? `/${hereOf(path + search, now.all) ?? `#${path === '/' ? '/home' : path}`}` : `/${search}#/${at}` }
/** The same for a link, where "/" is that app's first page. (`history` is given it by whoever read it out of `location`, and means the page that is open.) */
export const wholeOf = (to: string) => (/^\/(?:[?#]|$)/.test(to) && running('/') ? `/${hereOf(to, now.all)}` : whole(to))

let plain: { push: typeof history.pushState; replace: typeof history.replaceState } | undefined, cold = true
const marked = (state: unknown, path: string) => ({ ...(state && typeof state === 'object' ? state : {}), own: path })
function guard() {
  if (plain) return
  plain = { push: history.pushState, replace: history.replaceState }
  for (const [name, was] of [['pushState', plain.push], ['replaceState', plain.replace]] as const) history[name] = function (this: History, state, title, url) {
    const words = url === undefined || url === null ? '' : String(url)
    if (!words || words.includes('#/') || here() === null) return was.call(this, state, title, url)
    was.call(this, marked(state, parted(words).path), title, whole(words)); tell()
  }
}
/** What stands after the "?" is one page's: kept on a reload, on the way back and from a link, gone on the way to another page. */
function settle(path: string) {
  const asked = location.hash.split('?')[1], own = (history.state as { own?: string } | null)?.own === path, next = `/${asked ? `?${asked}` : own || cold ? location.search : ''}#/${bare()}`
  cold = false
  if (!own || next !== `${location.pathname}${location.search}${location.hash}`) plain!.replace.call(history, marked(history.state, path), '', next)
}
function go(to: string, how: 'push' | 'replace' = 'push') {
  const from = location.hash, { path } = parted(to), next = wholeOf(to)
  plain![how].call(history, known(path) === null || next !== whole(to) ? null : marked(null, path), '', next); tell()
  if (location.hash !== from) window.dispatchEvent(new HashChangeEvent('hashchange'))
}
const hear = (told: () => void) => { ears.add(told); addEventListener('popstate', told); addEventListener('hashchange', told); return () => { ears.delete(told); removeEventListener('popstate', told); removeEventListener('hashchange', told) } }

/** `under` is what its addresses begin with: "/m/". Give `path` and `search` to its router, and `go` for its steps. */
export function useAddress(id: string, path: string[], under = '/m/') {
  const at = `${under}${[id, ...path].join('/')}`
  // Before the page draws: it reads `location` as it opens.
  useMemo(() => { plugged.set(id, under); guard(); settle(at) }, [id, under, at])
  useEffect(() => { const again = () => { if (here() === at) { settle(at); tell() } }; addEventListener('hashchange', again); return () => removeEventListener('hashchange', again) }, [at])
  useEffect(() => () => { setTimeout(() => { if (here() === null && location.search) plain!.replace.call(history, history.state, '', `/${location.hash}`) }) }, [])
  return { path: at, search: useSyncExternalStore(hear, () => location.search), go }
}
