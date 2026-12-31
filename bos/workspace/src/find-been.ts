// origin: siso build. Where this person was last, newest first, so the search can open on it. Kept on this device under their own name: on a shared
// till nobody sees where somebody else was. Only the address is kept, never a name: what a page is called is read when it is shown, by the rights of that moment.
import type { Box } from './base/box.ts'

export interface Been { href: string; at: number }
const MOST = 24
/** Everybody passes these, and nobody goes back to them. */
const NOT = new Set(['home', 'door', 'settings', 'print', 'begin'])
const keyOf = (box: Pick<Box, 'me' | 'one'> & { source?: { installationId?: string } }) => `ws-been ${box.source?.installationId ?? box.one('house', 'house')?.name ?? ''} ${box.me}`
const isBeen = (one: unknown): one is Been => typeof (one as Been)?.href === 'string' && (one as Been).href.startsWith('#/') && typeof (one as Been).at === 'number'

export function beenBy(box: Parameters<typeof keyOf>[0]): Been[] {
  try { const kept: unknown = JSON.parse(localStorage.getItem(keyOf(box)) ?? '[]'); return Array.isArray(kept) ? kept.filter(isBeen) : [] } catch { return [] }
}
/** They stood here. The same place again moves to the front. */
export function noteBeen(box: Parameters<typeof keyOf>[0], path: readonly string[], now = Date.now()): void {
  const [place] = path
  if (!place || NOT.has(place)) return
  const href = `#/${path.map(encodeURIComponent).join('/')}`
  try { localStorage.setItem(keyOf(box), JSON.stringify([{ href, at: now }, ...beenBy(box).filter((one) => one.href !== href)].slice(0, MOST))) } catch { /* A browser that keeps nothing: the search opens on their places instead. */ }
}
