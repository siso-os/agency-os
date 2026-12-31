// origin: siso build. Not read is not zero. A figure is one of three things, and each looks different: it was read (and 0 is 0), it could not be read
// (a dash, since when, and a way to try again), or this person may not see it (nothing, or whom it is with). `reading.tsx` draws them.
import { useSyncExternalStore } from 'react'
import { useBox, type Box } from './box.ts'
import type { Kind } from './model.ts'

/** `with`: whoever has all of it, by first name. `of`: what it adds up. `lacks`: the first of these they are not given whole, a part of it or none. */
export interface Closed { is: 'closed'; with?: string; of?: readonly Kind[]; lacks?: { of: Kind; some: boolean } }
export type Reading<T> = { is: 'read'; value: T } | { is: 'unread'; since?: number } | Closed
export const known = <T,>(value: T): Reading<T> => ({ is: 'read', value })
/** Works a figure out. What breaks on the way was not read; so was a number that is none. */
export function reading<T>(work: () => T, since?: number): Reading<T> {
  try { const value = work(); return value === undefined || value === null || (typeof value === 'number' && !Number.isFinite(value)) ? { is: 'unread', since } : known(value) } catch { return { is: 'unread', since } }
}
/** A figure as it is written says nothing but nought: "0", "$0", "0,00 ₫". */
export const isNought = (said: string) => /0/.test(said) && !/[1-9]/.test(said)
/** What was read before the line went is still what it was then. A nought and "all clear" are not: something may have come since. */
export const heldBack = (said: string, since: number | null): Reading<string> => (since !== null && isNought(said) ? { is: 'unread', since } : known(said))

/** Since when nothing was heard from whoever keeps the workspace; null while the line stands, and for a page that keeps its own. */
export const quietSince = (box: Box): number | null => box.source.line?.since() ?? null
const NEVER = () => () => {}
export function useQuietSince(): number | null { const box = useBox(); return useSyncExternalStore(box.source.line?.hear ?? NEVER, () => quietSince(box), () => null) }
/** The tabs of a page for somebody who sees a part of it: one that would only say so goes, and the one they stand on stays. */
export const openTabs = <T extends { id: string } | { value: string }>(all: readonly T[], at: string, shut: Partial<Record<string, boolean>>): T[] => all.filter((one) => { const id = 'id' in one ? one.id : one.value; return id === at || !shut[id] })
