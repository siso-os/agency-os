// origin: HEY's Screener (hey.com/features/the-screener): a cold seller or a wrong number is put away once, for everybody, and stays quiet. Nothing is thrown
// away: what they write is kept, and one press lets them back.
import type { Box } from '../base/box.ts'
import type { Thread, Turn } from '../base/model.ts'
import { talksWith } from './mail.ts'

/** Every talk of whoever writes here, on this wire: each subject of an email is a talk of its own. */
const theirs = (box: Pick<Box, 'all'>, thread: Thread) => [thread, ...talksWith(box, thread.wire, thread.who).filter((one) => one.id !== thread.id)]
/** They wrote, nobody here answered yet, and they are nobody we know. An automatic answer is not one of ours. */
export const firstTime = (thread: Thread, turns: readonly Turn[]) => !thread.row && !thread.unwanted && turns.some((one) => one.way === 'in') && !turns.some((one) => one.way === 'out' && !one.via)
/** A customer we have a page of is never put away: first say that it is not them. */
export const mayPutAway = (thread: Thread) => !thread.row && !thread.unwanted && !thread.giftQuote

/** Out of the way for everybody. Gives back what takes it back, as long as nobody changed it since. */
export function sendAway(box: Box, thread: Thread): (() => boolean) | undefined {
  if (box.still || !mayPutAway(thread)) return
  const was = theirs(box, thread).filter(mayPutAway), at = Date.now()
  box.quietly(() => { for (const one of was) box.patch('thread', one.id, { unwanted: { by: box.me, at }, state: 'done', until: undefined, putAsideBy: undefined, returnedByReply: undefined }) })
  return () => {
    if (box.still || was.some((one) => box.one('thread', one.id)?.unwanted?.at !== at)) return false
    box.quietly(() => { for (const one of was) box.patch('thread', one.id, { unwanted: undefined, state: one.state, until: one.until, putAsideBy: one.putAsideBy, returnedByReply: one.returnedByReply }) })
    return true
  }
}
/** Back among the customers: what they wrote in the meantime waits for an answer. */
export function letBack(box: Box, thread: Thread): boolean {
  if (box.still || !thread.unwanted) return false
  box.quietly(() => { for (const one of theirs(box, thread)) if (one.unwanted) box.patch('thread', one.id, { unwanted: undefined, state: one.since ? 'open' : 'done' }) })
  return true
}
