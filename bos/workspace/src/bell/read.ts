// origin: siso build. A sweep is never an acknowledgement. Even a failed phone delivery waits on this bit.
import type { Box } from '../base/box.ts'
import { noticeUnread, type Notice } from '../base/model.ts'
import { unsaid } from '../calendar/api.ts'

export function routine(box: Box, one: Notice): boolean {
  if (one.to !== box.me || one.alarm || one.backup || one.wrong?.length) return false
  if (one.on?.of !== 'day') return true
  const day = box.one('day', one.on.id.split('~')[0]!)
  return !!day && !unsaid(day, box.me)
}

type State = Pick<Notice, 'read' | 'remindAt'>
export type Edit = { one: Notice; next: State }
export type Receipt = { before: Notice; after: Notice }
const state = ({ read, remindAt }: Notice): State => ({ read, remindAt })

/** Keep only the rows we really changed. A replacement from another device, even at the same ID, is no longer ours to undo. */
export function changeNews(box: Box, edits: readonly Edit[]): Receipt[] {
  const changed: Receipt[] = []
  if (box.still || box.source.line?.since() != null) return changed
  box.quietly(() => {
    for (const { one, next } of edits) {
      if (box.one('notice', one.id) !== one || !routine(box, one)) continue
      if (!!one.read === !!next.read && one.remindAt === next.remindAt) continue
      box.patch('notice', one.id, next)
      changed.push({ before: one, after: box.one('notice', one.id)! })
    }
  })
  return changed
}
export const reverseNews = (changes: readonly Receipt[]): Edit[] => changes.map(({ before, after }) => ({ one: after, next: state(before) }))
export const markShown = (box: Box, shown: readonly Notice[], now = Date.now()) => changeNews(box, shown.filter(one => noticeUnread(one, now)).map(one => ({ one, next: { read: true, remindAt: undefined } })))
