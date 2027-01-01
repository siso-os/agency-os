// origin: siso build. Role and audience resolution for shop daily jobs.
// Reuses existing workspace rights helpers so agents never leak hidden costs,
// supplier details, or money records to staff who may not see them.
import type { Box } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import type { Person } from '../base/model.ts'
import { seesCosts } from '../profit/door.ts'
import { holds, limitsOf } from '../roles/api.ts'
import { canRelease, canReview } from '../supply/door.ts'
import type { ShopAudience } from './spec.ts'

const activeHumans = (box: Pick<Box, 'all'>): Person[] =>
  box.all('person').filter((one) => !one.agent && !one.left && one.access !== 'guest')

/** Returns human owners (active, non-agent). */
export const ownersOf = (box: Pick<Box, 'all'>): Person[] =>
  activeHumans(box).filter((one) => isOwner(one))

/** Deputies: active non-owners who can review/release supplier lists or hold deputy role/access. */
export function deputiesOf(box: Pick<Box, 'all' | 'one'>): Person[] {
  return activeHumans(box).filter((one) => {
    if (isOwner(one)) return false
    return (
      canReview(box, one) ||
      canRelease(box, one) ||
      holds(box, one, 'deputy') ||
      holds(box, one, 'manager') ||
      /phó|quản lý|deputy|manager/i.test(one.role)
    )
  })
}

/** Accountants: active non-owners explicitly designated as accountant/bookkeeper (never deputies). */
export function accountantsOf(box: Pick<Box, 'all' | 'one'>): Person[] {
  const house = box.one('house', 'house')
  const deputies = new Set(deputiesOf(box).map((p) => p.id))
  return activeHumans(box).filter((one) => {
    if (isOwner(one) || deputies.has(one.id)) return false
    if (house?.exceptionKeeper === one.id || house?.courierChief === one.id) return true
    return holds(box, one, 'accountant') || /kế toán|accountant|bookkeeper/i.test(one.role)
  })
}

/** Sales/warehouse staff who manage products/orders without being owner, deputy, or accountant. */
export function salesStaffOf(box: Pick<Box, 'all' | 'one'>): Person[] {
  const deputies = new Set(deputiesOf(box).map((p) => p.id))
  const accountants = new Set(accountantsOf(box).map((p) => p.id))
  return activeHumans(box).filter((one) => {
    if (isOwner(one) || deputies.has(one.id) || accountants.has(one.id)) return false
    if (holds(box, one, 'sales') || holds(box, one, 'warehouse') || /bán hàng|kho|sales|warehouse|nhân viên|staff/i.test(one.role)) return true
    const limits = limitsOf(box, one)
    return limits.length > 0 && limits.every(({ roles }) => roles.some((r) => (r.parts.orders?.sees ?? 'none') !== 'none'))
  })
}

/** Marketing/content staff who draft product articles (excludes owners and deputies). */
export function marketingStaffOf(box: Pick<Box, 'all' | 'one'>): Person[] {
  const deputies = new Set(deputiesOf(box).map((p) => p.id))
  return activeHumans(box).filter((one) => {
    if (isOwner(one) || deputies.has(one.id)) return false
    if (holds(box, one, 'marketing') || holds(box, one, 'content') || /marketing|nội dung|content/i.test(one.role)) return true
    const limits = limitsOf(box, one)
    return limits.length > 0 && limits.every(({ roles }) => roles.some((r) => (r.parts.marketing?.sees ?? 'none') !== 'none'))
  })
}

/** Who can see money job cards: owners and accountants ONLY. */
export const canSeeMoneyJob = (box: Pick<Box, 'all' | 'one'>, person: Person | undefined): boolean => {
  if (!person || person.agent || person.left || person.access === 'guest') return false
  if (isOwner(person)) return true
  return accountantsOf(box).some((one) => one.id === person.id)
}

/** Who can see cost findings (no cost, price under cost, sold without cost). */
export const canSeeCostFindings = (box: Pick<Box, 'all' | 'one'>, personId: string): boolean => {
  const person = box.one('person', personId)
  if (!person || person.agent || person.left || person.access === 'guest') return false
  if (isOwner(person)) return true
  return seesCosts(box, personId)
}

/** Resolve unique recipients for an audience list, preserving priority order. */
export function audienceFor(box: Pick<Box, 'all' | 'one'>, audience: readonly ShopAudience[]): Person[] {
  const out: Person[] = []
  const seen = new Set<string>()
  const pushAll = (list: readonly Person[]) => {
    for (const p of list) if (!seen.has(p.id)) { seen.add(p.id); out.push(p) }
  }
  for (const slot of audience) {
    if (slot === 'owner') pushAll(ownersOf(box))
    else if (slot === 'deputy') pushAll(deputiesOf(box))
    else if (slot === 'accountant') pushAll(accountantsOf(box))
    else if (slot === 'sales') pushAll(salesStaffOf(box))
    else if (slot === 'marketing') pushAll(marketingStaffOf(box))
    else if (slot === 'cost_viewers') pushAll(activeHumans(box).filter((p) => canSeeCostFindings(box, p.id)))
  }
  return out
}

/** Ensure there is a consistent non-human sender id for shop-job notices/deeds. */
export function shopAgentSender(box: Pick<Box, 'all'>): string {
  const existing = box.all('person').find((one) => one.agent && !one.left && !one.off)
  return existing?.id ?? ownersOf(box)[0]?.id ?? 'server'
}
