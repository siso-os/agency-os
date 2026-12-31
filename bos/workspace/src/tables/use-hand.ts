// origin: siso build. What a phone needs to hold a table: whether the glass is that narrow, how many rows are drawn so far, and which
// tables somebody would rather see as a sheet on it. How far a list was read stays while the page is open, so back from a row stands
// where it stood.
import { useEffect, useRef, useSyncExternalStore } from 'react'
export { drawTo, useDrawn } from '../base/drawn.ts'

const narrow = typeof window === 'undefined' ? undefined : window.matchMedia?.('(max-width: 620px)')
export const useNarrow = () => useSyncExternalStore((told) => { narrow?.addEventListener('change', told); return () => narrow?.removeEventListener('change', told) }, () => !!narrow?.matches)

const KEY = 'ws-sheets'
const hears = new Set<() => void>(), tell = () => { for (const hear of hears) hear() }, listen = (hear: () => void) => { hears.add(hear); return () => { hears.delete(hear) } }
/** Brings a row of the list into sight once it is drawn. What comes back calls that off. */
export const showRow = (id: string) => { const wait = requestAnimationFrame(() => document.querySelector(`.ws-hand li[data-row="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' })); return () => cancelAnimationFrame(wait) }
/** Once for each one that was just written down, when it is on the page. */
export const useCame = (came: { id: string } | undefined, then: (id: string) => void | (() => void)) => useEffect(() => (came ? then(came.id) : undefined), [came])

let sheets: ReadonlySet<string> | undefined
const read = () => (sheets ??= new Set((() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[] } catch { return [] } })()))
/** One person's own wish on this phone: this table as a sheet, with all its columns. */
export function useSheet(table: string): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(listen, () => read().has(table))
  return [on, (next) => { const all = new Set(read()); if (next) all.add(table); else all.delete(table); sheets = all; try { localStorage.setItem(KEY, JSON.stringify([...all])) } catch { /* it lasts for this page then */ } tell() }]
}
const PUSHED = 'ws-pushed'
let shown = false
/** Whether to show, once, that a row can be pushed: not to whoever has done it, and no more than three times. */
export function useHint(): [boolean, () => void] {
  const had = () => { try { return Number(localStorage.getItem(PUSHED)) || 0 } catch { return 9 } }, put = (n: number) => { try { localStorage.setItem(PUSHED, String(n)) } catch { /* nothing to keep it in */ } }
  const first = useRef<boolean>(undefined); if (first.current === undefined) { first.current = !shown && had() < 3; if (first.current) { shown = true; put(had() + 1) } }
  return [first.current, () => put(9)]
}
