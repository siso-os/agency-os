// origin: siso build. Single-use coupon codes minted from loyalty rewards (with frozen terms) or granted by an owner.
import type { Box } from '../base/box.ts'
import { isOwner, type World } from '../base/line.ts'
import { newId, type Change, type Coupon, type Lang, type Off } from '../base/model.ts'
import { giftOff, planOf, pointsOf } from './points.ts'

type Here = Pick<World, 'all' | 'one'>

const DAY_MS = 86_400_000
const MAX_VALID_DAYS = 3650

export const couponCode = (raw: string): string => raw.trim().toUpperCase()
export const couponDay = (at = Date.now()): string => new Date(at).toISOString().slice(0, 10)

function addDays(at: number, days: number): string {
  const n = Math.min(MAX_VALID_DAYS, Math.max(1, Math.round(days)))
  return couponDay(at + n * DAY_MS)
}

/** Whether an Off shape is valid: positive whole minor units or 0 < percent <= 100. */
export function validOff(off: Off | undefined): boolean {
  if (!off || typeof off !== 'object') return false
  if ('cents' in off) return Number.isInteger(off.cents) && off.cents > 0
  if ('percent' in off) {
    const n = Number(off.percent)
    return Number.isFinite(n) && n > 0 && n <= 100
  }
  return false
}

/** Next unused sequential coupon code, e.g. CP-000001. */
export function nextCouponCode(here: Here, prefix = 'CP'): string {
  const clean = prefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'CP'
  const taken = new Set<string>()
  let max = 0
  const rx = new RegExp(`^${clean}-(\\d+)$`)
  for (const one of here.all('coupon')) {
    const code = couponCode(one.code)
    taken.add(code)
    const m = rx.exec(code)
    if (m) max = Math.max(max, Number(m[1]))
  }
  let n = max + 1
  let code = `${clean}-${String(n).padStart(6, '0')}`
  while (taken.has(code)) {
    n += 1
    code = `${clean}-${String(n).padStart(6, '0')}`
  }
  return code
}

/** Discount in whole minor units for a coupon against a subtotal (`goods`). */
export const couponOff = (coupon: Pick<Coupon, 'off' | 'most'>, goods: number): number => giftOff(coupon, goods)

export type MintFail = 'no_plan' | 'no_gift' | 'paused' | 'points'
/** Mint a single-use coupon from a catalogue reward for one customer, freezing all terms at mint time. */
export function mintFromGift(
  box: Box,
  row: string,
  giftId: string,
  now = Date.now(),
): { ok: true; coupon: Coupon } | { ok: false; why: MintFail } {
  const plan = planOf(box)
  if (!plan) return { ok: false, why: 'no_plan' }
  const gift = plan.gifts.find((one) => one.id === giftId)
  if (!gift) return { ok: false, why: 'no_gift' }
  if (gift.offNow) return { ok: false, why: 'paused' }
  const bal = pointsOf(box, row, plan, now)
  if (bal.has < gift.points) return { ok: false, why: 'points' }
  const off: Off = 'cents' in gift.off ? { cents: gift.off.cents } : { percent: gift.off.percent }
  const coupon: Coupon = {
    id: newId(),
    code: nextCouponCode(box),
    row,
    gift: gift.id,
    name: gift.name,
    off,
    ...(gift.most && 'percent' in off ? { most: gift.most } : {}),
    ...(gift.least ? { least: gift.least } : {}),
    points: gift.points,
    ...(gift.days && gift.days > 0 ? { until: addDays(now, gift.days) } : {}),
    state: 'new',
    by: box.me,
    at: now,
  }
  box.put('coupon', coupon)
  return { ok: true, coupon }
}

export interface GrantCouponInput {
  name: string
  off: Off
  row?: string
  most?: number
  least?: number
  until?: string
  days?: number
  code?: string
}

export type GrantFail = 'owner' | 'bad_terms' | 'taken'
/** Owner-only free single-use coupon grant (0 points spent; customer-locked or bearer). */
export function grantCoupon(
  box: Box,
  input: GrantCouponInput,
  now = Date.now(),
): { ok: true; coupon: Coupon } | { ok: false; why: GrantFail } {
  if (!isOwner(box.one('person', box.me))) return { ok: false, why: 'owner' }
  const name = input.name.trim()
  if (!name || !validOff(input.off)) return { ok: false, why: 'bad_terms' }
  const code = input.code ? couponCode(input.code) : nextCouponCode(box)
  if (!code) return { ok: false, why: 'bad_terms' }
  if (box.all('coupon').some((one) => couponCode(one.code) === code)) return { ok: false, why: 'taken' }
  const off: Off = 'cents' in input.off ? { cents: input.off.cents } : { percent: input.off.percent }
  const until = input.until?.trim() || (input.days && input.days > 0 ? addDays(now, input.days) : undefined)
  const coupon: Coupon = {
    id: newId(),
    code,
    ...(input.row ? { row: input.row } : {}),
    name,
    off,
    ...(input.most && input.most > 0 && 'percent' in off ? { most: Math.round(input.most) } : {}),
    ...(input.least && input.least > 0 ? { least: Math.round(input.least) } : {}),
    points: 0,
    ...(until ? { until } : {}),
    state: 'new',
    by: box.me,
    at: now,
  }
  box.put('coupon', coupon)
  return { ok: true, coupon }
}

export type CheckCouponFail = 'not_found' | 'used' | 'cancelled' | 'expired' | 'wrong_customer' | 'min_bill' | 'zero'
export function checkCoupon(
  here: Here,
  rawCode: string,
  cart: { row?: string; goods: number; today?: string },
): { ok: true; coupon: Coupon; less: number } | { ok: false; why: CheckCouponFail } {
  const code = couponCode(rawCode)
  if (!code) return { ok: false, why: 'not_found' }
  const coupon = here.all('coupon').find((one) => couponCode(one.code) === code)
  if (!coupon) return { ok: false, why: 'not_found' }
  if (coupon.state === 'used') return { ok: false, why: 'used' }
  if (coupon.state === 'cancelled') return { ok: false, why: 'cancelled' }
  const today = cart.today ?? couponDay()
  if (coupon.until && today > coupon.until) return { ok: false, why: 'expired' }
  if (coupon.row && (!cart.row || cart.row !== coupon.row)) return { ok: false, why: 'wrong_customer' }
  if (cart.goods < (coupon.least ?? 0)) return { ok: false, why: 'min_bill' }
  const less = couponOff(coupon, cart.goods)
  if (less <= 0) return { ok: false, why: 'zero' }
  return { ok: true, coupon, less }
}

/** Redeem a single-use coupon on an order, transitioning `new -> used`. */
export function useCoupon(
  box: Box,
  rawCode: string,
  orderId: string,
  cart: { row?: string; goods: number; today?: string },
  now = Date.now(),
): { ok: true; coupon: Coupon; less: number } | { ok: false; why: CheckCouponFail } {
  const checked = checkCoupon(box, rawCode, { ...cart, today: cart.today ?? couponDay(now) })
  if (!checked.ok) return checked
  const next: Coupon = { ...checked.coupon, state: 'used', usedOn: orderId, usedAt: now }
  box.put('coupon', next)
  return { ok: true, coupon: next, less: checked.less }
}

/** Cancel an unused coupon with a required reason. Already-used coupons cannot be cancelled. */
export function cancelCoupon(
  box: Box,
  id: string,
  why: string,
): { ok: true; coupon: Coupon } | { ok: false; why: 'not_found' | 'not_new' | 'need_why' } {
  const coupon = box.one('coupon', id)
  if (!coupon) return { ok: false, why: 'not_found' }
  if (coupon.state !== 'new') return { ok: false, why: 'not_new' }
  const reason = why.trim()
  if (!reason) return { ok: false, why: 'need_why' }
  const next: Coupon = { ...coupon, state: 'cancelled', why: reason }
  box.put('coupon', next)
  return { ok: true, coupon: next }
}

/** Unused, non-expired coupons belonging to one customer, soonest-expiring first. */
export function usableCouponsOf(here: Here, row: string, today = couponDay()): Coupon[] {
  return here
    .all('coupon')
    .filter((one) => one.row === row && one.state === 'new' && (!one.until || one.until >= today))
    .sort((a, z) => (a.until ?? '9999-99-99').localeCompare(z.until ?? '9999-99-99') || a.at - z.at)
}

/** All coupons belonging to one customer, newest first. */
export function couponsOf(here: Here, row: string): Coupon[] {
  return here.all('coupon').filter((one) => one.row === row).sort((a, z) => z.at - a.at)
}

const SAME_OFF = (a: Off, b: Off) =>
  ('cents' in a && 'cents' in b && a.cents === b.cents) || ('percent' in a && 'percent' in b && a.percent === b.percent)

const SAME_FROZEN = (a: Coupon, b: Coupon) =>
  couponCode(a.code) === couponCode(b.code) &&
  a.row === b.row &&
  a.gift === b.gift &&
  a.name === b.name &&
  SAME_OFF(a.off, b.off) &&
  a.most === b.most &&
  a.least === b.least &&
  a.points === b.points &&
  a.until === b.until &&
  a.by === b.by &&
  a.at === b.at

const COUPON_SAYS: Record<Lang, Record<'fixed' | 'duplicate' | 'terms' | 'owner' | 'used' | 'state' | 'why', string>> = {
  en: {
    fixed: 'Coupons are kept for the record and cannot be deleted.',
    duplicate: 'That coupon code already exists.',
    terms: 'A coupon keeps the terms it was minted with.',
    owner: 'Only an owner can grant a free coupon.',
    used: 'This coupon has already been used or cancelled.',
    state: 'A coupon can only move from ready to used or cancelled.',
    why: 'Write why the coupon is cancelled.',
  },
  vi: {
    fixed: 'Mã giảm giá được giữ lại để đối chiếu và không thể xoá.',
    duplicate: 'Mã giảm giá này đã tồn tại.',
    terms: 'Điều kiện của mã giảm giá được giữ nguyên từ lúc tạo.',
    owner: 'Chỉ chủ mới được tặng mã giảm giá miễn phí.',
    used: 'Mã giảm giá này đã được dùng hoặc đã huỷ.',
    state: 'Mã giảm giá chỉ chuyển được từ chưa dùng sang đã dùng hoặc đã huỷ.',
    why: 'Hãy ghi lý do huỷ mã giảm giá.',
  },
}

/** Server & browser batch guard for single-use coupons: blocks double-use, frozen-term edits, duplicates, and non-owner free grants. */
export function wrongCoupon(here: World, changes: Change[]): string | undefined {
  if (!changes.some((one) => one.of === 'coupon')) return
  const say = COUPON_SAYS[here.one('house', 'house')?.lang ?? 'en']
  const live = new Map(here.all('coupon').map((one) => [one.id, one]))
  const codes = new Map<string, string>()
  for (const one of live.values()) codes.set(couponCode(one.code), one.id)

  for (const change of changes) {
    if (change.of !== 'coupon') continue
    const was = live.get(change.item) ?? null
    const now = change.now as Coupon | null
    if (!now) return say.fixed
    if (!was) {
      if (now.state !== 'new' || now.usedOn || now.usedAt) return say.state
      const code = couponCode(now.code)
      if (!code || !now.name.trim() || !validOff(now.off)) return say.terms
      if (codes.has(code)) return say.duplicate
      if (!Number.isInteger(now.points) || now.points < 0) return say.terms
      if (now.points === 0 && !isOwner(here.one('person', change.by))) return say.owner
      if (now.points > 0) {
        if (!now.row) return say.terms
        const plan = planOf(here)
        const gift = plan?.gifts.find((one) => one.id === now.gift && !one.offNow)
        if (!plan || !gift) return say.terms
        const expectedMost = 'percent' in gift.off ? gift.most : undefined
        const expectedUntil = gift.days && gift.days > 0 ? addDays(now.at, gift.days) : undefined
        if (
          now.points !== gift.points ||
          !SAME_OFF(now.off, gift.off) ||
          now.most !== expectedMost ||
          now.least !== gift.least ||
          now.until !== expectedUntil
        ) return say.terms
        const overlay: Here = {
          one: (of, id) => (of === 'coupon' ? (live.get(id ?? '') as never) : here.one(of, id)),
          all: (of) => (of === 'coupon' ? ([...live.values()] as never) : here.all(of)),
        }
        if (pointsOf(overlay, now.row, plan, now.at).has < now.points) return say.terms
      }
      live.set(change.item, now)
      codes.set(code, change.item)
      continue
    }
    if (!SAME_FROZEN(was, now)) return say.terms
    if (was.state !== 'new') return say.used
    if (now.state === 'new') {
      if (now.usedOn || now.usedAt || now.why) return say.state
    } else if (now.state === 'used') {
      if (!now.usedOn?.trim() || typeof now.usedAt !== 'number' || !Number.isFinite(now.usedAt)) return say.state
    } else if (now.state === 'cancelled') {
      if (!now.why?.trim()) return say.why
      if (now.usedOn || now.usedAt) return say.state
      if (was.points === 0 && !isOwner(here.one('person', change.by))) return say.owner
    } else {
      return say.state
    }
    live.set(change.item, now)
  }
}
