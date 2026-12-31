// origin: siso build. The conversations of one person on this device, so tomorrow they are still there: the last few, for two weeks, and gone when they sign out.
// What is kept is what was said. A yes keeps what came of it, never the records it changed, so there is nothing to take back from here.
import type { Box } from '../base/box.ts'
import type { Acted, Turn } from './talk.ts'

/** Cleared with everything else of theirs when they sign out (`forget` in base/server.ts). */
const KEY = 'ws-ask', MOST = 5, TURNS = 20, FOR = 14 * 86_400_000
const keyOf = (box: Box) => `${KEY}:${box.one('house', 'house')?.name ?? ''}:${box.me}`
/** One that was cut off by leaving the page was not finished, and says so. */
const plain = (turn: Turn): Turn => {
  const { did, ...rest } = turn, over = Object.entries(did ?? {}).flatMap(([id, one]): [string, Acted][] => (one.end && !one.back ? [[id, { plan: { ...one.plan, rows: [] }, end: one.end, at: one.at }]] : []))
  return { ...rest, ...(turn.state === 'reading' || turn.state === 'saying' ? { state: 'stopped' as const, steps: turn.steps.filter((one) => one.state === 'done') } : {}), ...(over.length ? { did: Object.fromEntries(over) } : {}) }
}
/** Newest first. A sample that begins anew has no yesterday. */
export function readTalks(box: Box, now = Date.now()): Turn[][] {
  try {
    if (new URLSearchParams(location.search).has('fresh')) return []
    const all = JSON.parse(localStorage.getItem(keyOf(box)) ?? '[]') as Turn[][]
    return Array.isArray(all) ? all.filter((one) => Array.isArray(one) && one.length && one.every((turn) => typeof turn?.asked === 'string' && Array.isArray(turn.steps) && Array.isArray(turn.found)) && now - one.at(-1)!.at < FOR).slice(0, MOST) : []
  } catch { return [] }
}
export function writeTalks(box: Box, talks: readonly (readonly Turn[])[]): void {
  try { const all = talks.filter((one) => one.length).slice(0, MOST).map((one) => one.slice(-TURNS).map(plain)); if (all.length) localStorage.setItem(keyOf(box), JSON.stringify(all)); else localStorage.removeItem(keyOf(box)) } catch { /* A device that is full, or keeps nothing: it is there until the page is left. */ }
}
