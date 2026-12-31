// origin: siso build. Where a customer's thread stands and whose it is: all that the figure in the menu needs. The rest is in `threads.ts`.
import type { Thread } from '../base/model.ts'

export type Heap = Thread['state']
export const HEAPS: Heap[] = ['open', 'waiting', 'later', 'done']
/** Where it stands now: what was put off comes back by itself when its time is there. */
export const heapOf = (one: Thread, now = Date.now()): Heap => (one.state === 'later' && (one.until ?? 0) <= now ? 'open' : one.state)
/** Written by them after I last looked. */
export const isFresh = (one: Thread, me: string) => Math.max(one.heard ?? 0, one.knock ?? 0) > (one.read[me] ?? 0)
/** Mine, or nobody's yet. */
export const isMine = (one: Thread, me: string) => !one.whose || one.whose === me
/** The inbox badge counts unread open threads for me or the whole team. */
export const unreadFor = (threads: readonly Thread[], me: string) => threads.filter(one => heapOf(one) === 'open' && isMine(one, me) && isFresh(one, me)).length
