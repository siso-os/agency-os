// The approval gate is read on startup. Keep its checks independent of the profile editor and role screens.
import type { World } from '../base/line.ts'
import type { Change, Row } from '../base/model.ts'

export const papers = ['order', 'bill', 'openingDebt', 'accord', 'offset', 'repeat'] as const
/** What goes over to the page that stays. An agreement does not: it stays with the one who signed it, so nobody gets terms they never agreed. */
export const moving = ['order', 'bill', 'openingDebt', 'offset', 'repeat', 'thread', 'wait'] as const
type Edit = Pick<Change, 'of' | 'item' | 'was' | 'now'>
export function financial(box: World, id: string) {
  return papers.filter(of => box.all(of).some(one => one.row === id))
}
export const pair = (change: Edit) => change.of === 'row' && !(change.was as Row | null)?.joined && (change.now as Row | null)?.joined?.to
export const needsJoinApproval = (box: World, changes: Edit[]) => changes.some(change => pair(change) && financial(box, change.item).length > 0)
