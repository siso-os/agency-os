// origin: siso build. Pure pre-delivery site-readiness photo check rules and dispatch gate.
// Switch (`house.siteCheck.on`) is OFF by default; turning it off releases all waiting orders.
import { same } from '../base/merge.ts'
import type { World } from '../base/line.ts'
import { newId, type Lang } from '../base/model.ts'
import type { SiteCheck, SiteCheckItem, SiteCheckSlot } from './kinds.ts'

export const DEFAULT_LINK_DAYS = 7
export const DEFAULT_APPROVAL_DAYS = 14
const DAY_MS = 86_400_000

export type SiteCheckState = 'none' | 'ready' | 'needs_photos' | 'needs_approval' | 'expired'

export interface SiteCheckEval {
  state: SiteCheckState
  check?: SiteCheck
  missing: string[]
}

/** Default installation photo slots when staff open a site-readiness check on an order. */
export function defaultSiteSlots(lang: Lang): SiteCheckSlot[] {
  return lang === 'vi'
    ? [
        { id: 'cutout', label: 'Vị trí lắp / kích thước khoét', hint: 'Chụp rõ kèm thước đo' },
        { id: 'power', label: 'Nguồn điện / aptomat', hint: 'Thấy rõ dây nguồn hoặc thông số aptomat' },
        { id: 'space', label: 'Không gian xung quanh', hint: 'Chụp toàn cảnh khu vực lắp đặt' },
      ]
    : [
        { id: 'cutout', label: 'Opening / cutout dimensions', hint: 'Include a measuring tape' },
        { id: 'power', label: 'Power / utility connection', hint: 'Show the breaker, outlet, or pipe' },
        { id: 'space', label: 'Installation space', hint: 'Wide view of the surrounding area' },
      ]
}

export function newSiteCheck(here: Pick<World, 'one'>, orderId: string, by: string, items?: SiteCheckItem[], now = Date.now()): SiteCheck {
  const house = here.one('house', 'house')
  const lang = house?.lang ?? 'en'
  const linkDays = house?.siteCheck?.linkDays ?? DEFAULT_LINK_DAYS
  const order = here.one('order', orderId)
  const list: SiteCheckItem[] = items?.length
    ? items
    : [{
        id: newId(),
        label: order?.lines[0]?.words?.trim() || (lang === 'vi' ? 'Thiết bị lắp đặt' : 'Installation item'),
        slots: defaultSiteSlots(lang),
      }]
  return {
    id: newId(),
    order: orderId,
    items: list,
    gen: 1,
    linkUntil: now + Math.max(1, linkDays) * DAY_MS,
    by,
    at: now,
  }
}

export function siteCheckFor(here: Pick<World, 'all'>, orderId: string): SiteCheck | undefined {
  return here.all('siteCheck').find((one) => one.order === orderId)
}

export function allPhotosIn(check: Pick<SiteCheck, 'items'>): string[] {
  const missing: string[] = []
  for (const item of check.items) {
    for (const slot of item.slots) {
      if (!slot.photo?.trim()) missing.push(`${item.label}: ${slot.label}`)
    }
  }
  return missing
}

/** Evaluate whether an order's pre-delivery site check holds dispatch. */
export function siteCheckEvaluation(here: Pick<World, 'one' | 'all'>, orderId: string, now = Date.now()): SiteCheckEval {
  if (!here.one('house', 'house')?.siteCheck?.on) return { state: 'none', missing: [] }
  const check = siteCheckFor(here, orderId)
  if (!check) return { state: 'none', missing: [] }
  const missing = allPhotosIn(check)
  if (missing.length) return { state: 'needs_photos', check, missing }
  if (!check.approved) return { state: 'needs_approval', check, missing: [] }
  if (check.approved.until <= now) return { state: 'expired', check, missing: [] }
  return { state: 'ready', check, missing: [] }
}

/** True iff the order currently has an active unapproved / incomplete / expired site check blocking dispatch. */
export function siteCheckBlocks(here: Pick<World, 'one' | 'all'>, orderId: string, now = Date.now()): boolean {
  const { state } = siteCheckEvaluation(here, orderId, now)
  return state === 'needs_photos' || state === 'needs_approval' || state === 'expired'
}

export function approvalPatch(here: Pick<World, 'one'>, by: string, note?: string, now = Date.now()): Pick<SiteCheck, 'approved' | 'rejected'> {
  const days = Math.max(1, here.one('house', 'house')?.siteCheck?.approvalDays ?? DEFAULT_APPROVAL_DAYS)
  return {
    approved: { by, at: now, until: now + days * DAY_MS, ...(note?.trim() ? { note: note.trim() } : {}) },
    rejected: undefined,
  }
}

export function rejectionPatch(by: string, why: string, now = Date.now()): Pick<SiteCheck, 'approved' | 'rejected'> {
  return {
    approved: undefined,
    rejected: { by, at: now, why: why.trim() },
  }
}

const validItems = (items: SiteCheckItem[] | undefined): boolean =>
  Array.isArray(items) && items.length >= 1 && items.length <= 20 && items.every((item) =>
    item && typeof item.id === 'string' && item.id.trim().length > 0 &&
    typeof item.label === 'string' && item.label.trim().length > 0 &&
    Array.isArray(item.slots) && item.slots.length >= 1 && item.slots.length <= 10 &&
    item.slots.every((slot) => slot && typeof slot.id === 'string' && slot.id.trim().length > 0 && typeof slot.label === 'string' && slot.label.trim().length > 0))

/** Server-side write validation for `siteCheck`. */
export function wrongSiteCheck(here: Pick<World, 'one' | 'all'>, was: SiteCheck | null, now: SiteCheck | null, me: string): 'fixed' | 'name' | 'unfilled' | 'unready' | undefined {
  if (!now) return 'fixed'
  if (!validItems(now.items)) return 'unfilled'
  if (!Number.isSafeInteger(now.gen) || now.gen < 1 || !Number.isFinite(now.linkUntil) || now.linkUntil <= 0) return 'fixed'

  if (!was) {
    if (now.by !== me) return 'name'
    if (now.gen !== 1 || now.approved !== undefined || now.rejected !== undefined) return 'fixed'
    const order = here.one('order', now.order)
    if (!order || order.state === 'cancelled') return 'fixed'
    if (here.all('siteCheck').some((one) => one.order === now.order && one.id !== now.id)) return 'fixed'
    return undefined
  }

  if (was.order !== now.order || was.by !== now.by || was.at !== now.at || now.gen < was.gen) return 'fixed'

  // Approval requires all photos to be present and must be signed by the current actor.
  if (!same(was.approved, now.approved)) {
    if (now.approved) {
      if (now.approved.by !== me) return 'name'
      if (!Number.isFinite(now.approved.at) || !Number.isFinite(now.approved.until) || now.approved.until <= now.approved.at) return 'fixed'
      if (allPhotosIn(now).length > 0) return 'unready'
      if (now.rejected) return 'fixed'
    }
  }

  // Rejection must carry a non-empty reason signed by the current actor and clear any approval.
  if (!same(was.rejected, now.rejected)) {
    if (now.rejected) {
      if (now.rejected.by !== me) return 'name'
      if (typeof now.rejected.why !== 'string' || !now.rejected.why.trim() || !Number.isFinite(now.rejected.at)) return 'unfilled'
      if (now.approved) return 'fixed'
    }
  }

  return undefined
}

const WRONG: Record<'photos' | 'why' | 'closed' | 'twice', [en: string, vi: string]> = {
  photos: ['Not all the photos are in yet. Wait for them, or send the customer the link again.', 'Khách chưa gửi đủ ảnh. Hãy chờ, hoặc gửi lại link cho khách.'],
  why: ['Say what is wrong with the photos. The customer reads it when they open the link.', 'Hãy ghi ảnh chưa đạt chỗ nào. Khách sẽ đọc khi mở link.'],
  closed: ['This order was called off, so there is nothing to check.', 'Đơn này đã huỷ nên không cần kiểm tra.'],
  twice: ['This order has a check already. Load the page again to see it.', 'Đơn này đã có lần kiểm tra. Hãy tải lại trang để xem.'],
}
/** What the server says of a site check it refused, when these rules are what refused it. Asked only then. */
export function siteCheckRefuses(here: Pick<World, 'one' | 'all'>, who: string, { of, was, now }: { of: string; was: unknown; now: unknown }, lang: string): string | undefined {
  if (of !== 'siteCheck') return undefined
  const had = was as SiteCheck | null, check = now as SiteCheck | null, stop = check ? wrongSiteCheck(here, had, check, who) : undefined
  if (!check || !stop) return undefined
  const order = here.one('order', check.order)
  const is = stop === 'unready' ? 'photos' : stop === 'unfilled' ? 'why' : had ? undefined : !order || order.state === 'cancelled' ? 'closed' : here.all('siteCheck').some((one) => one.order === check.order) ? 'twice' : undefined
  return is && WRONG[is][lang === 'vi' ? 1 : 0]
}
