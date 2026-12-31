// origin: siso build. What is done on the shift desk. Each is one act, so undo takes all of it back. A button, a drag and a tool do the same.
import type { Box } from '../base/box.ts'
import { newId, type Desk, type Handover, type HandoverItem, type Thread } from '../base/model.ts'
import { give } from '../inbox/threads.ts'
import { slotId, type Put } from './fields.ts'
import { drafted, overId, takersOf } from './over.ts'
import { partAfter, type At } from './shifts.ts'
import type { T } from './words.ts'

export const setSlot = (box: Box, at: Pick<At, 'day' | 'shift'>, desk: string, who: string | undefined) => { const id = slotId(at.day, at.shift, desk); if (!who) { if (box.one('cover', id)) box.drop('cover', id) } else box.put('cover', { id, day: at.day, shift: at.shift, desk, who, by: box.me, at: Date.now() }) }
/** From one field to another; whoever was there changes places with them, where that is possible. */
export const moveSlot = (box: Box, from: { at: At; desk: string; who: string }, to: { at: At; desk: string }) => box.together(() => { setSlot(box, from.at, from.desk, undefined); setSlot(box, to.at, to.desk, from.who) })
export const takePuts = (box: Box, puts: Put[]) => box.together(() => { for (const one of puts) setSlot(box, one, one.desk, one.who) })

/** The draft as it was kept, with what happened since: what somebody wrote in it stands, new talks come in, and what is settled goes out. */
export function draftOf(box: Box, at: At, now: number): Handover {
  const id = overId(at.day, at.shift, box.me), had = box.one('handover', id); if (had?.sent) return had
  const fresh = drafted(box, box.me, at, now), was = new Map((had?.open ?? []).map((one) => [one.id, one]))
  return { id, day: at.day, shift: at.shift, from: box.me, note: had?.note ?? '', by: box.me, at: had?.at ?? now, ...fresh, open: fresh.open.map((one) => { const own = was.get(one.id); return own ? { ...one, ...('owner' in own ? { owner: own.owner } : {}), ...(own.promised ? { promised: own.promised } : {}), ...(own.said ? { said: own.said } : {}), ...(own.kept ? { kept: true } : {}) } : one }) }
}
export const keepDraft = (box: Box, one: Handover) => box.put('handover', { ...one, at: Date.now() })
export const changeItem = (box: Box, one: Handover, id: string, part: Partial<HandoverItem>) => keepDraft(box, { ...one, open: one.open.map((each) => (each.id === id ? { ...each, ...part } : each)) })
/** It goes out, and every talk in it goes to whoever has it from now on. */
export function sendOver(box: Box, one: Handover, now = Date.now()) {
  const next = partAfter(box, one)
  box.together(() => {
    for (const each of one.open) { const thread = box.one('thread', each.thread); if (thread && each.owner && !each.kept && thread.whose !== each.owner) give(box, thread, each.owner) }
    box.put('handover', { ...one, to: takersOf(box, one.accounts, one.open, next), sent: now, at: now })
  })
}
export const tick = (box: Box, one: Handover, id: string, on = true) => { const { [id]: _was, ...rest } = one.read?.[box.me] ?? {}; box.patch('handover', one.id, { read: { ...one.read, [box.me]: on ? { ...rest, [id]: Date.now() } : rest } }) }
/** One press to help somebody: whoever waits longest with them is mine. */
export const help = (box: Box, thread: Thread) => box.patch('thread', thread.id, { whose: box.me })
export const sortTo = (box: Box, thread: Thread, desk: string | undefined) => box.patch('thread', thread.id, { desk })
/** It has a name from the start: nobody may write down an account without one (`may.ts`). */
export const newDesk = (box: Box, t: T): Desk => box.put('desk', { id: newId(), name: t.newAccount, channels: [], voice: '', never: [], lead: box.me, hours: { days: [1, 2, 3, 4, 5, 6, 7], from: '09:00', until: '21:00', soon: 5 }, knows: [box.me], by: box.me, at: Date.now() })
