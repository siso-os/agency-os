// origin: siso build. The wire that needs no account: a phone drawn beside the talk (`phone.tsx`), on which you are the customer. What is
// written on it arrives, and what we send reaches it. In a workspace that lives in this browser it is the other end of every wire.
import type { Box } from '../base/box.ts'
import { newId, type Thread, type Turn } from '../base/model.ts'
import { forward, heardFrom } from '../inbox/mail.ts'

export const plays = (box: Pick<Box, 'source'>, thread: Thread) => thread.wire === 'pretend' || !box.source.rules
/** They write to us. */
export function writeAs(box: Box, thread: Thread, part: Pick<Turn, 'words'> & Partial<Turn>): Turn {
  const turn: Turn = { id: newId(), thread: thread.id, way: 'in', by: '', at: Date.now(), ...part }
  box.quietly(() => { const now = box.one('thread', thread.id) ?? thread; heardFrom(box, now, turn); box.put('turn', turn) })
  return turn
}
export const newCustomer = (box: Box, name: string): Thread => box.put('thread', { id: newId(), wire: 'pretend', who: { name }, state: 'open', read: { [box.me]: Date.now() }, at: Date.now(), made: Date.now() })
/** What we sent, one step further: it left, it arrived, it was looked at. */
export function further(box: Box, turns: Turn[], state: 'sent' | 'delivered' | 'read') {
  const some = turns.filter((one) => one.way === 'out' && forward(one.state, state))
  if (some.length) box.quietly(() => { for (const one of some) box.patch('turn', one.id, { state }) })
}
/** Takes what is on its way to the other end, as long as the page is open. A server does that itself (`inbox/post.ts`). */
export function carryMail(box: Box): () => void {
  const timers = new Set<ReturnType<typeof setTimeout>>(), busy = new Set<string>()
  const later = (ms: number, run: () => void) => { const timer = setTimeout(() => { timers.delete(timer); run() }, ms); timers.add(timer) }
  const look = () => {
    for (const one of box.all('turn')) if ((one.state === 'sending' || one.state === 'sent') && !busy.has(one.id)) {
      const thread = box.one('thread', one.thread)
      if (!thread || !plays(box, thread)) continue
      busy.add(one.id)
      const now = () => box.all('turn').filter((turn) => turn.id === one.id)
      later(500, () => further(box, now(), 'sent')); later(1_200, () => { further(box, now(), 'delivered'); busy.delete(one.id) })
    }
  }
  look()
  const stop = box.subscribe(look)
  return () => { stop(); for (const timer of timers) clearTimeout(timer) }
}
