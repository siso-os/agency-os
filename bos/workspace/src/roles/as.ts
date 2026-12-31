// origin: siso build. Whose eyes the page is seen through at this moment. Little enough to be there from the start; what does the work comes
// when an owner asks for it (open.ts).
import { useSyncExternalStore } from 'react'
import type { Box } from '../base/box.ts'

export interface As { box: Box; /** The real signed-in owner's box, kept so the profile menu stays theirs and switching targets needs no exit. */ live: Box; name: string; /** Somebody, and not only a role. */ person?: string; /** A role preview. */ role?: string; back: string; /** How often something was tried that only looks here. */ tries: number }
let on: As | null = null, over: (() => Promise<void>) | undefined, clock: ReturnType<typeof setTimeout> | undefined
const hears = new Set<() => void>(), set = (next: As | null) => { on = next; for (const hear of [...hears]) hear() }
const hear = (run: () => void) => { hears.add(run); return () => { hears.delete(run) } }
export const useAs = () => useSyncExternalStore(hear, () => on)
/** The page as somebody with this role, or this person, has it. On a server the server checks it and returns their view first: when it cannot, nobody looks. */
export async function seeAs(live: Box, whose: { role: string } | { person: string }): Promise<void> {
  const root = on?.live ?? live, back = on?.back ?? location.hash, { looks } = root.source
  const { asBox, asThem } = await import('./open.ts')
  const name = 'role' in whose ? root.one('role', whose.role)?.name : root.one('person', whose.person)?.name
  if (!name) return
  let given: { box: Box; name: string; person?: string; role?: string } | null = null
  if (looks) {
    const res = await looks.begin(whose)
    clearTimeout(clock)
    over = () => looks.end().catch(() => {})
    clock = setTimeout(() => void backToMe(), Math.max(1000, res.until - res.at))
    addEventListener('pagehide', gone)
    given = res.held ? asBox(root, res.held, name, 'role' in whose ? { role: whose.role } : { person: whose.person }) : asThem(root, whose)
  } else {
    given = asThem(root, whose)
  }
  if (!given) return
  given.box.still = () => { if (on) set({ ...on, tries: on.tries + 1 }) }
  set({ ...given, live: root, back, tries: 0 }); location.hash = '#/home'
}
const leave = () => { const back = on?.back; set(null); if (back) location.hash = back }
/** The page goes: nothing waits for an answer any more. */
function gone() { void end(); leave() }
function end(): Promise<void> | undefined { clearTimeout(clock); removeEventListener('pagehide', gone); const ends = over; over = undefined; return ends?.() }
/** The server is told first, so that what is drawn next is asked for as oneself. */
export async function backToMe(): Promise<void> { await end(); leave() }
