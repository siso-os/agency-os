// @vitest-environment node
// origin: siso build. Single-use coupon codes: catalogue minting, frozen terms, owner free grants, discount math, and single-use server race guards.
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Change, Coupon, Held, House, Order, PointPlan, Row, Table } from '../workspace/src/base/model.ts'
import {
  cancelCoupon,
  checkCoupon,
  couponOff,
  grantCoupon,
  mintFromGift,
  usableCouponsOf,
  useCoupon,
  wrongCoupon,
} from '../workspace/src/customers/coupons.ts'
import { pointsOf } from '../workspace/src/customers/points.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { refused } from '../workspace/src/people/refused.ts'
import { AT, came, open, shutAll, team } from './workspace-ways-kit.ts'

afterEach(shutAll)

const DAY = 86_400_000
const T0 = Date.UTC(2026, 11, 1, 9, 0, 0)
const base = { by: 'ann', at: 1 }
const PEOPLE: Table = {
  ...base,
  id: 'people',
  name: 'Customers',
  one: 'customer',
  icon: 'Users',
  order: 1,
  views: [],
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }],
}

function makeBox(plan: PointPlan): { box: Box; rowA: string; rowB: string; ownerId: string; staffId: string } {
  const held = bare({ name: 'Shop', currency: 'USD' }, { id: 'ann', name: 'Ann' })
  const box = new Box(
    { read: async () => ({}), write: async () => {} },
    {
      ...held,
      house: [{ ...held.house![0]!, points: plan }],
      person: [
        ...held.person!,
        { id: 'bob', name: 'Bob', role: '', team: '', email: 'bob@team.test', access: 'member' },
      ],
      table: [PEOPLE],
      row: [
        { ...base, id: 'cust_a', table: 'people', order: 1, made: 1, values: { name: 'Alpha' } } satisfies Row,
        { ...base, id: 'cust_b', table: 'people', order: 2, made: 1, values: { name: 'Beta' } } satisfies Row,
      ],
    },
  )
  return { box, rowA: 'cust_a', rowB: 'cust_b', ownerId: 'ann', staffId: 'bob' }
}

function earnPoints(box: Box, row: string, cents: number, id: string, at: number) {
  const order: Order = newOrder(box, {
    id,
    number: `O-${id}`,
    who: 'Alpha',
    row,
    currency: 'USD',
    state: 'over',
    at,
    steps: [{ id: `${id}-s`, to: 'over', by: box.me, at }],
    lines: [newLine({ id: `${id}-l1`, words: 'Widget', count: 1, price: cents })],
  })
  box.put('order', order)
  box.put('payment', {
    id: `pay_${id}`,
    dir: 'in',
    way: 'cash',
    for: 'rest',
    amount: cents,
    currency: 'USD',
    order: id,
    by: box.me,
    at,
  })
}

describe('Single-use coupons (Item 8)', () => {
  it('mints from catalogue, deducts FIFO points, and freezes terms against later reward edits', () => {
    const plan: PointPlan = {
      per: 100, // $1 = 1 point
      gifts: [
        { id: 'g1', name: '15% VIP', points: 50, off: { percent: '15' }, most: 2000, least: 10000, days: 30 },
        { id: 'g2', name: 'Paused', points: 10, off: { cents: 500 }, offNow: true },
      ],
    }
    const { box, rowA } = makeBox(plan)
    earnPoints(box, rowA, 12000, 'ord1', T0) // 120 points
    expect(pointsOf(box, rowA, plan, T0).has).toBe(120)

    // Paused reward is refused
    expect(mintFromGift(box, rowA, 'g2', T0)).toEqual({ ok: false, why: 'paused' })

    // Minting g1 deducts 50 points immediately
    const minted = mintFromGift(box, rowA, 'g1', T0)
    expect(minted.ok).toBe(true)
    if (!minted.ok) return
    expect(minted.coupon.code).toBe('CP-000001')
    expect(minted.coupon.state).toBe('new')
    expect(minted.coupon.until).toBe('2026-12-31')
    expect(pointsOf(box, rowA, plan, T0 + 1000).has).toBe(70)

    // Owner later edits the catalogue reward to 5% off (max $5) — minted coupon MUST keep frozen 15% (max $20)
    box.patch('house', 'house', {
      points: {
        per: 100,
        gifts: [{ id: 'g1', name: '5% cut', points: 50, off: { percent: '5' }, most: 500, least: 10000 }],
      },
    })

    // On a $200 bill (20000 cents): frozen 15% = 3000, capped at frozen most = 2000 ($20)
    const checked = checkCoupon(box, 'cp-000001', { row: rowA, goods: 20000, today: '2026-12-10' })
    expect(checked.ok).toBe(true)
    if (!checked.ok) return
    expect(checked.less).toBe(2000)

    // Below minimum bill ($99.99) is refused
    expect(checkCoupon(box, 'CP-000001', { row: rowA, goods: 9999, today: '2026-12-10' })).toEqual({ ok: false, why: 'min_bill' })

    // Expired the day after until
    expect(checkCoupon(box, 'CP-000001', { row: rowA, goods: 20000, today: '2027-01-01' })).toEqual({ ok: false, why: 'expired' })

    // Locked to rowA: rowB cannot use it
    expect(checkCoupon(box, 'CP-000001', { row: 'cust_b', goods: 20000, today: '2026-12-10' })).toEqual({ ok: false, why: 'wrong_customer' })

    // Insufficient points for a third 50-pt mint once balance drops to 20
    const second = mintFromGift(box, rowA, 'g1', T0 + 2000)
    expect(second.ok).toBe(true)
    expect(pointsOf(box, rowA, plan, T0 + 3000).has).toBe(20)
    expect(mintFromGift(box, rowA, 'g1', T0 + 4000)).toEqual({ ok: false, why: 'points' })
  })

  it('enforces single-use transitions, owner-only free grants, bearer codes, and cancellation rules', () => {
    const plan: PointPlan = { per: 100, gifts: [] }
    const { box, rowA, rowB, ownerId, staffId } = makeBox(plan)

    // Non-owner cannot grant a free coupon
    box.me = staffId
    expect(grantCoupon(box, { name: 'Free $10', off: { cents: 1000 }, row: rowA }, T0)).toEqual({ ok: false, why: 'owner' })

    // Owner grants a bearer coupon (no row) and a customer-locked coupon
    box.me = ownerId
    const bearer = grantCoupon(box, { name: 'Welcome $10', off: { cents: 1000 }, days: 7 }, T0)
    expect(bearer.ok).toBe(true)
    if (!bearer.ok) return
    expect(bearer.coupon.points).toBe(0)
    expect(bearer.coupon.row).toBeUndefined()

    // Clamps discount to subtotal when bill < fixed discount
    expect(couponOff(bearer.coupon, 600)).toBe(600)

    // Bearer works for rowB once, then refuses second use
    const used = useCoupon(box, bearer.coupon.code, 'ord_99', { row: rowB, goods: 5000 }, T0 + DAY)
    expect(used.ok).toBe(true)
    if (!used.ok) return
    expect(used.less).toBe(1000)
    expect(used.coupon.state).toBe('used')
    expect(used.coupon.usedOn).toBe('ord_99')

    expect(useCoupon(box, bearer.coupon.code, 'ord_100', { row: rowA, goods: 5000 }, T0 + DAY)).toEqual({ ok: false, why: 'used' })
    // Cannot cancel an already-used coupon
    expect(cancelCoupon(box, bearer.coupon.id, 'mistake')).toEqual({ ok: false, why: 'not_new' })

    // Cancel an unused coupon requires a reason, and cancelled coupon cannot be used
    const locked = grantCoupon(box, { name: 'VIP $5', off: { cents: 500 }, row: rowA, days: 10 }, T0)
    expect(locked.ok).toBe(true)
    if (!locked.ok) return
    expect(usableCouponsOf(box, rowA, '2026-12-01').map((c) => c.id)).toEqual([locked.coupon.id])
    expect(cancelCoupon(box, locked.coupon.id, '   ')).toEqual({ ok: false, why: 'need_why' })
    expect(cancelCoupon(box, locked.coupon.id, 'issued in error').ok).toBe(true)
    expect(usableCouponsOf(box, rowA, '2026-12-01')).toEqual([])
    expect(checkCoupon(box, locked.coupon.code, { row: rowA, goods: 5000, today: '2026-12-01' })).toEqual({ ok: false, why: 'cancelled' })
  })

  it('refuses double-use batches, frozen-term edits, deletes, duplicates, and non-owner free grants at the server guard', () => {
    const plan: PointPlan = { per: 100, gifts: [] }
    const { box, rowA, ownerId, staffId } = makeBox(plan)

    const granted = grantCoupon(box, { name: 'Once $15', off: { cents: 1500 }, row: rowA, code: 'CP-000042' }, T0)
    expect(granted.ok).toBe(true)
    if (!granted.ok) return
    const cp = granted.coupon

    // Two checkouts attempting to use CP-000042 in the same batch: refused!
    const doubleUse: Change[] = [
      { id: 'c1', of: 'coupon', item: cp.id, by: staffId, at: T0 + 100, was: cp, now: { ...cp, state: 'used', usedOn: 'o1', usedAt: T0 + 100 } },
      { id: 'c2', of: 'coupon', item: cp.id, by: staffId, at: T0 + 101, was: cp, now: { ...cp, state: 'used', usedOn: 'o2', usedAt: T0 + 101 } },
    ]
    expect(wrongCoupon(box, doubleUse)).toBeTruthy()
    expect(refused(box, doubleUse)).toBeTruthy()

    // Editing frozen terms after minting: refused!
    const tampered: Change[] = [
      { id: 'c3', of: 'coupon', item: cp.id, by: ownerId, at: T0 + 102, was: cp, now: { ...cp, off: { cents: 99999 } } },
    ]
    expect(refused(box, tampered)).toBeTruthy()

    // Deleting a coupon: refused!
    expect(refused(box, [{ id: 'c4', of: 'coupon', item: cp.id, by: ownerId, at: T0 + 103, was: cp, now: null }])).toBeTruthy()

    // Duplicate code: refused!
    const dup: Coupon = { ...cp, id: 'cp_dup', code: 'cp-000042' }
    expect(refused(box, [{ id: 'c5', of: 'coupon', item: dup.id, by: ownerId, at: T0 + 104, was: null, now: dup }])).toBeTruthy()

    // Non-owner trying to write a zero-point coupon: refused!
    const freeByStaff: Coupon = { ...cp, id: 'cp_free', code: 'CP-000099', points: 0, by: staffId }
    expect(refused(box, [{ id: 'c6', of: 'coupon', item: freeByStaff.id, by: staffId, at: T0 + 105, was: null, now: freeByStaff }])).toBeTruthy()

    // Single valid use passes the guard
    const okUse: Change[] = [
      { id: 'c7', of: 'coupon', item: cp.id, by: staffId, at: T0 + 106, was: cp, now: { ...cp, state: 'used', usedOn: 'o1', usedAt: T0 + 100 } },
    ]
    expect(refused(box, okUse)).toBeUndefined()
  })

  it('enforces single-use coupon writes and owner-only grants on the live HTTP server', async () => {
    const first = (): Held => {
      const held = team()
      return {
        ...held,
        house: [{ ...(held.house![0] as House), currency: 'USD' }],
        table: [PEOPLE],
        row: [{ ...base, id: 'cust_a', table: 'people', order: 1, made: 1, values: { name: 'Alpha' } } satisfies Row],
      }
    }
    const os = await open(undefined, { first, address: AT })
    const ann = await came(os, 'ann') // owner
    const bob = await came(os, 'bob') // member (non-owner)

    const freeByBob: Coupon = {
      id: 'cp_bob_free',
      code: 'CP-000888',
      name: 'Sneaky free',
      off: { cents: 500 },
      points: 0,
      state: 'new',
      by: 'bob',
      at: T0,
    }
    // Non-owner free grant refused by server
    const bobRes = await bob.put({ id: 'ch0', of: 'coupon', item: freeByBob.id, by: 'bob', at: T0, was: null, now: freeByBob })
    expect(bobRes.status).toBe(403)

    const cp: Coupon = {
      id: 'cp_srv_1',
      code: 'CP-000777',
      name: 'Server $5',
      off: { cents: 500 },
      points: 0,
      state: 'new',
      by: 'ann',
      at: T0,
    }
    // Owner creates coupon
    const createRes = await ann.put({ id: 'ch1', of: 'coupon', item: cp.id, by: 'ann', at: T0, was: null, now: cp })
    expect(createRes.status).toBe(200)

    // First use succeeds
    const used: Coupon = { ...cp, state: 'used', usedOn: 'ord_1', usedAt: T0 + 50 }
    const use1 = await ann.put({ id: 'ch2', of: 'coupon', item: cp.id, by: 'ann', at: T0 + 50, was: cp, now: used })
    expect(use1.status).toBe(200)

    // Second use of the same coupon is refused by the server!
    const use2 = await ann.put({ id: 'ch3', of: 'coupon', item: cp.id, by: 'ann', at: T0 + 60, was: cp, now: { ...cp, state: 'used', usedOn: 'ord_2', usedAt: T0 + 60 } })
    expect(use2.status).toBeGreaterThanOrEqual(400)
  })
})
