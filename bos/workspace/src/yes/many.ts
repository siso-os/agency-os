// origin: siso build. Several questions answered in one go, each with its own yes or no and its own reason, and what became of each: one that
// somebody else answered first is said and is no failure, and one whose thing is gone can only be closed.
import type { Box } from '../base/box.ts'
import { newId, type Deed } from '../base/model.ts'
import { agree, refuse } from '../hands/answer.ts'
import { deedSays } from '../hands/told.ts'
import { isFresh, isGone } from './gate.ts'
import type { Item } from './queue.ts'

export interface Say { item: Item; say: 'yes' | 'no'; why?: string }
/** `went`: as it was said. `closed`: its thing is gone. `before`: somebody was first, and what they said. `moved`: it is not what was asked any more. `stuck`: it did not
 *  reach the others. */
export type Fate = { is: 'went' | 'closed' | 'moved' | 'stuck' } | { is: 'before'; by?: string; yes?: boolean }
/** A question about something that is not there any more: nobody says yes or no to it, and whoever asked is told that. */
export function close(box: Box, deed: Deed, words: string): void {
  const to = box.one('person', deed.by), vi = box.one('house', 'house')?.lang === 'vi'
  box.quietly(() => {
    box.patch('deed', deed.id, { state: 'no', said: { by: box.me, at: Date.now(), words } })
    if (to && !to.agent && to.id !== box.me) box.put('notice', { id: newId(), to: to.id, by: box.me, at: Date.now(), words: `${vi ? 'đã đóng' : 'closed'}: ${deedSays(box, deed, vi ? 'vi' : 'en')}. ${words}`, on: { of: 'deed', id: deed.id } })
  })
}
const first = (box: Box, deed: Deed | undefined): Fate | undefined => (!deed || deed.state === 'asks' ? undefined : { is: 'before', ...(deed.said ? { by: deed.said.by } : {}), ...(deed.state === 'back' ? {} : { yes: deed.state === 'done' }) })
/** `asked`: whether a question that is no deed still stands. `gone`: what is said of one that is closed. */
export async function answerMany(box: Box, all: readonly Say[], { asked, gone }: { asked: (id: string) => boolean; gone: string }): Promise<Map<string, Fate>> {
  const fates = new Map<string, Fate>()
  for (const { item, say, why } of all) {
    const words = why?.trim() || undefined, deed = item.deed ? box.one('deed', item.id) : undefined
    if (!item.deed) {
      if (!asked(item.id)) fates.set(item.id, { is: 'before' })
      else { if (say === 'yes') item.yes?.run(); else if (item.refuse) item.refuse(words ?? ''); else item.no?.run(); fates.set(item.id, { is: 'went' }) }
      continue
    }
    const before = first(box, deed)
    if (!deed) fates.set(item.id, { is: 'before' })
    else if (before) fates.set(item.id, before)
    else if (isGone(box, deed)) { close(box, deed, gone); fates.set(item.id, { is: 'closed' }) }
    else if (say === 'no') { refuse(box, deed, words); fates.set(item.id, { is: 'went' }) }
    else fates.set(item.id, isFresh(box, deed) && ['done', 'some'].includes(agree(box, deed, words)) ? { is: 'went' } : { is: 'moved' })
  }
  await box.settled()
  // What the others have by now: an answer that came a moment after somebody's was turned back, and theirs stands there.
  for (const [id, fate] of fates) {
    const deed = fate.is === 'went' || fate.is === 'closed' ? box.one('deed', id) : undefined; if (!deed) continue
    if (deed.state !== 'asks' && deed.said && deed.said.by !== box.me) fates.set(id, first(box, deed)!)
    else if (deed.state === 'asks' && !deed.yes?.some((one) => one.by === box.me)) fates.set(id, { is: 'stuck' })
  }
  return fates
}
