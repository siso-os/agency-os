// origin: siso build. The round through every page: whether it is on. `?walk` in the address begins it, so one link does. It outlives a reload and ends with its tab.
import { useSyncExternalStore } from 'react'

/** What an example adds to it. In a real house there is nothing to add: the round is whoever's own menu. */
export interface Round {
  /** It opens with the question whose round it is: the owner's own, or that of one of the team. */
  greet?: boolean
  /** It is the round of this job, from a link made for whoever has it: it begins there, without the question, and stops there. */
  job?: string
  /** The link for one job, where a link may open the app as somebody: only in an example. */
  link?: (job: string) => string
  /** Which part of it was chosen, for its tick at the end. */
  part?: string
  /** What the example says about itself under the question, as that its numbers are made up. */
  note?: string
  /** The folder with a voice that says the cards (`voice.ts`). */
  voice?: string
  /** Somebody else's job is being put on. Until it is, there is no card: it would say what the one before does. */
  turns?: boolean
  /** These pages and no others, in the order of the round. */
  only?: string[]
  /** How many went before, in another example. */
  before?: number
  /** Pages that stand empty here, and full in the next example: they are left for it. */
  leave?: string[]
  /** Where a page opens that has nothing to show by itself, such as one of its papers. */
  start?: Record<string, string[]>
  /** Also the pages that stand in no menu. */
  all?: boolean
  /** Another example, for the pages this one has no use for. */
  next?: { label: string; href: (rest: string[], before: number) => string }
  /** The same page of the round in the other language. */
  other?: { label: string; lang: string; href: () => string }
}
const KEPT = 'ws-every-page', listeners = new Set<() => void>()
const address = () => new URLSearchParams(typeof location === 'undefined' ? '' : location.search)
const kept = () => { try { return sessionStorage.getItem(KEPT) === '1' } catch { return false } }
let round: Round | null = address().has('walk') || kept() ? {} : null

function put(next: Round | null) {
  round = next
  try { if (next) sessionStorage.setItem(KEPT, '1'); else sessionStorage.removeItem(KEPT) } catch { /* A private window goes without. */ }
  for (const run of listeners) run()
}
export const useRound = () => useSyncExternalStore((run) => { listeners.add(run); return () => { listeners.delete(run) } }, () => round, () => null)
export const beginRound = (how: Round = {}) => put(how)
/** The same round, a little different: other pages, or the question again. */
export const turnRound = (part: Partial<Round>) => { if (round) put({ ...round, ...part }) }
export function endRound() {
  const q = address()
  if (q.has('walk')) { for (const one of ['walk', 'before', 'job']) q.delete(one); const rest = q.toString().replace(/=(?=&|$)/g, ''); history.replaceState(history.state, '', `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`) }
  put(null)
}
