// origin: workspace. The next customer comes from the list the operator can see, before it changes.
import type { Box } from '../base/box.ts'
import type { Thread } from '../base/model.ts'
import { mineFor, putLater } from './later.ts'
import { heapOf } from './heap.ts'

export function neighbour(list: readonly Thread[], id: string, step: number) {
  const index = list.findIndex(one => one.id === id)
  return index < 0 ? undefined : list[index + step]
}

export function sameTurn(before: Thread, now?: Thread): now is Thread {
  return !!now && before.id === now.id && before.at === now.at && before.heard === now.heard &&
    before.state === now.state && before.until === now.until && before.putAsideBy === now.putAsideBy && before.since === now.since &&
    before.whose === now.whose && before.stop === now.stop && before.who.phone === now.who.phone && before.who.handle === now.who.handle
}

/** Keep the real waiting time. Read receipts may change during Undo, but a new reply takes precedence. */
export function moveThread(box: Box, before: Thread, until?: number, mine = false) {
  const now = box.one('thread', before.id)
  if (box.still || !sameTurn(before, now) || box.source.line?.since() != null || box.saving.state === 'waiting') return
  if (until !== undefined && (!Number.isSafeInteger(until) || until <= Date.now())) return
  const me = box.me
  if (mine && until) {
    const prior = mineFor(box, now.id)
    box.quietly(() => putLater(box, now, { until, mine }))
    const saved = mineFor(box, now.id)
    return () => {
      if (!saved || box.still || me !== box.me || mineFor(box, now.id) !== saved || !sameTurn(now, box.one('thread', now.id))) return false
      box.quietly(() => prior ? box.put('notice', prior) : box.drop('notice', saved.id))
      return true
    }
  }
  box.quietly(() => {
    if (until) putLater(box, now, { until, mine: false })
    else box.patch('thread', now.id, { state: heapOf(now) === 'done' ? 'open' : 'done', until: undefined, putAsideBy: undefined, returnedByReply: undefined })
  })
  const after = box.one('thread', now.id)!
  return () => {
    if (box.still || me !== box.me || !sameTurn(after, box.one('thread', now.id))) return false
    box.quietly(() => box.patch('thread', now.id, { state: before.state, until: before.until, putAsideBy: before.putAsideBy, returnedByReply: before.returnedByReply }))
    return true
  }
}
