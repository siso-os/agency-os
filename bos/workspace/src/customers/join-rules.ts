import { isAbove, isDeputyOrOwner, isOwner, type World } from '../base/line.ts'
import { same } from '../base/merge.ts'
import type { Change, Deed, Person, Row } from '../base/model.ts'
import { blind, limitsOf, stopped } from '../roles/rights.ts'
import { keepersOf } from './who.ts'

import { financial, pair, moving } from './financial.ts'
export { financial, moving }
type Edit = Pick<Change, 'of' | 'item' | 'was' | 'now'>

export function pendingJoin(box: World, keep: string, gone: string, except?: string) {
  return box.all('deed').some(deed => deed.state === 'asks' && deed.id !== except && deed.changes.some(change => {
    const to = pair(change)
    return to && (to === keep || to === gone || change.item === keep || change.item === gone)
  }))
}

/** Their role lets them put this page away, which is what becomes of one of the two. */
export const mayPutAway = (box: World, me: Person, row: Row) => !stopped(box, me, limitsOf(box, me), 'row', row, { ...row, bin: 1 }, () => true)
export function canJoinPage(box: World, who: string, row: Row) {
  const table = box.one('table', row.table)
  const me = box.one('person', who)
  if (!table || !me || me.left || me.access === 'guest') return false
  if (isOwner(me)) return true
  const limits = limitsOf(box, me)
  if (blind(box, limits, table.id, row)?.size || !limits.every(({ roles }) => roles.some(role => role.parts.customers?.change && role.parts.customers.sees !== 'none'))) return false
  const keepers = keepersOf({ table, row })
  if (!keepers.length && row.maker) keepers.push(row.maker)
  return !keepers.length || keepers.some(id => id === who || isAbove(box, who, id))
}

// Re-read both pages and every business link inside the server's write turn. A concurrent sale invalidates the proposal.
export function wrongCustomerJoin(box: World, who: string, changes: Edit[], agreed?: Deed) {
  const vi = box.one('house', 'house')?.lang === 'vi'
  const stale = vi ? 'Hồ sơ đã thay đổi. Hãy so sánh lại.' : 'The records changed. Compare them again.'
  for (const change of changes) {
    if (change.of !== 'row') continue
    const was = change.was as Row | null, now = change.now as Row | null
    if (!was || !now || (!was.joined && !now.joined)) continue
    if (!was.joined?.customer && !now.joined?.customer && !box.one('table', was.table)?.fields.some(f => f.type === 'email' || f.type === 'phone')) continue
    if (was.joined && now.joined) {
      if (!now.bin || !same(was.joined, now.joined)) return stale
      continue
    }
    const join = (was.joined ?? now.joined)!, keep = box.one('row', join.to), actor = agreed?.by ?? who
    if (!keep || keep.bin || keep.id === was.id || keep.table !== was.table || !canJoinPage(box, actor, keep) || !canJoinPage(box, actor, was)) return stale
    if (pendingJoin(box, keep.id, was.id, agreed?.id)) return vi ? 'Đã có yêu cầu gộp đang chờ.' : 'A join is already waiting for approval.'
    if (was.joined) {
      if (join.customer?.final || now.bin) return vi ? 'Không thể tách lần gộp đã duyệt.' : 'An approved join is final.'
      continue
    }
    const trail = join.customer, money = financial(box, was.id).length > 0
    if (was.bin || !now.bin || !trail || trail.keep !== keep.at || trail.gone !== was.at || trail.final !== money) return stale
    if (money && !agreed && changes.some(c => c.of === 'deed' && (c.was as Deed | null)?.gates)) return stale
    if (agreed && (!agreed.gates?.includes('joins') || who === agreed.by || !isDeputyOrOwner(box, box.one('person', who)) ||
        !agreed.changes.some(step => step.item === was.id && pair(step) === keep.id && same((step.now as Row).joined, join)))) return stale
    for (const of of moving) for (const item of box.all(of)) {
      if (item.row !== was.id) continue
      if (!changes.some(c => c.of === of && c.item === item.id && (c.now as { row?: string } | null)?.row === keep.id)) return stale
    }
  }
}

// A browser may never invent attribution. For this one edit the server verifies the donor and the matching join in the same batch.
export function joinedAttribution(box: World, changes: Edit[], before: Row, after: Row) {
  if (same(before.came, after.came)) return false
  return changes.some(c => {
    if (c.of !== 'row' || !c.now || !c.was) return false
    const donor = box.one('row', c.item), next = c.now as Row
    if (!donor?.came || donor.table !== before.table) return false
    if (!before.came && !donor.joined && next.joined?.to === before.id && next.joined.customer?.copied.includes('came')) return same(donor.came, after.came)
    return !after.came && !next.joined && donor.joined?.to === before.id && donor.joined.customer?.copied.includes('came') && same(before.came, donor.came)
  })
}
