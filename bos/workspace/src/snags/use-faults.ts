// origin: partner. Errors nobody drew a page for: something that broke while a button was pressed, a call that came back with nothing. Told
// like a page that breaks, once a minute for the same one, and no more than fifty from one tab.
import { useEffect, useRef } from 'react'
import type { Box } from '../base/box.ts'

export const MOST = 50, MINUTE = 60_000
interface Count { n: number; last: Record<string, number> }
/** Kept with the tab, so a page that loads itself again and again does not begin anew. */
export function counts(store: Pick<Storage, 'getItem' | 'setItem'> | null, now = Date.now) {
  let here: Count = { n: 0, last: {} }
  const read = (): Count => { try { const kept = JSON.parse(store?.getItem('ws-faults') ?? 'null') as Count | null; return kept && typeof kept.n === 'number' && kept.last ? kept : here } catch { return here } }
  return (fault: string): boolean => {
    const had = read(), at = now()
    if (had.n >= MOST || at - (had.last[fault] ?? -MINUTE) < MINUTE) return false
    here = { n: had.n + 1, last: { ...Object.fromEntries(Object.entries(had.last).filter(([, last]) => at - last < MINUTE)), [fault]: at } }
    try { store?.setItem('ws-faults', JSON.stringify(here)) } catch { /* a tab that keeps nothing counts for itself */ }
    return true
  }
}
const mine = () => { try { return sessionStorage } catch { return null } }
let may: ReturnType<typeof counts> | undefined
/** Which build of the pages this is: the mark in the name of the script it began with. Beside a page that is worked on there is none. */
const builtAs = () => /-([\w-]{6,12})\.js$/.exec(document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src ?? '')?.[1]
/** The server was there and fell over it. What stands before it says 502 to 504 when it is only off for a moment. */
const fell = (status = 0) => status >= 500 && (status < 502 || status > 504)
/** A file that did not get there is a fault too, whoever sent it from wherever: it is seen where all of them pass. No net, or no right to, is none. */
export function minds(box: Box, title: () => string | undefined): () => void {
  const { source } = box, real = source.keepFile
  if (!real) return () => {}
  const mine: typeof real = async (id, file) => { try { await real.call(source, id, file) } catch (error) { const { status } = (error ?? {}) as { status?: number }, { isOurs } = await import('./fault.ts'); if (status === 413 || fell(status) || isOurs(error)) void tellOf(box, `Upload${status ? ` ${status}` : ''}`, title()); throw error } }
  source.keepFile = mine
  return () => { if (source.keepFile === mine) source.keepFile = real }
}
/** Never breaks what it tells of, and nobody waits for it. */
export async function tellOf(box: Box, error: unknown, title?: string, hash = location.hash): Promise<void> {
  const version = builtAs()
  try {
    const [{ noticed }, { faultOf, isOurs, routeOf }] = await Promise.all([import('./snags.ts'), import('./fault.ts')]), route = routeOf(hash)
    if (isOurs(error) && (may ??= counts(mine()))(`${route} ${faultOf(error)}`)) noticed(box, 'broke', route, error, title, undefined, undefined, version ? { version } : {})
  } catch { /* what could not be told is in the console of whoever looks */ }
}
export function useFaults(box: Box, title: string | undefined): void {
  const now = useRef(title)
  useEffect(() => { now.current = title }, [title])
  useEffect(() => {
    let leaves = false
    const tell = (error: unknown) => { if (!leaves && navigator.onLine) void tellOf(box, error, now.current) }
    const broke = (event: ErrorEvent) => { if (event.error) tell(event.error) }, threw = (event: PromiseRejectionEvent) => { tell(event.reason) }, goes = () => { leaves = true }, back = () => { leaves = false }
    addEventListener('error', broke); addEventListener('unhandledrejection', threw); addEventListener('pagehide', goes); addEventListener('pageshow', back); const files = minds(box, () => now.current)
    return () => { removeEventListener('error', broke); removeEventListener('unhandledrejection', threw); removeEventListener('pagehide', goes); removeEventListener('pageshow', back); files() }
  }, [box])
}
