// After-sale care rules (category rules default OFF, done-date clock restart, visit fee worth)
// and repair quote controls (price-list locking, SLA overdue pause, customer quote yes/no).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { careDone, careOf, tidyGroupRules } from '../workspace/src/after/care.ts'
import { isClaimLate, offer, open, step, wrongClaim, type ClaimStop } from '../workspace/src/after/claim.ts'
import type { Box } from '../workspace/src/base/box.ts'
import type { Claim, Order, OrderLine } from '../workspace/src/base/model.ts'
import { bring, comeBack } from '../workspace/src/order-rules/acts.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { answer } from '../workspace/src/outside/answer.ts'
import type { Ctx } from '../workspace/src/outside/draw.ts'
import { shop } from './workspace-deliver-kit.ts'

beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2026-01-10T10:00:00') }) })
const on = (day: string) => vi.setSystemTime(new Date(`${day}T10:00:00`))
const buy = (box: Box, lines: OrderLine[], part: Partial<Order> = {}): Order => {
  const one = box.put('order', newOrder(box, { who: 'Ada Moss', lines, ...part }))
  for (const to of ['confirmed', 'ready', 'over'] as const) bring(box, one.id, to)
  return box.one('order', one.id)!
}
const pan = (count = 1) => newLine({ words: 'Pan', count, price: 3500, stock: 'pan' }, '20')
const isClaim = (one: Claim | ClaimStop): Claim => { if (typeof one === 'string') throw new Error(one); return one }
const ctx = (box: Box, key: string): Ctx => ({ box, now: Date.now(), key, zone: 'Europe/London', href: (to) => `/o/${to}`, pic: (ref) => ref, file: (id) => `/f/${id}`, known: () => false, slow: () => false })
const sent = (values: Record<string, string>) => ({ values: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, [v]])), files: {} })

describe('category care rules and done-date clock restart', () => {
  it('stays off by default, opens only the latest cycle when enabled late, and adds visitFee only on visit rules', () => {
    const { box } = shop()
    buy(box, [pan(2)])
    // Seed a 4-month category rule OFF by default
    box.patch('house', 'house', {
      care: {
        visitFee: 5000,
        rules: tidyGroupRules([
          { id: 'r1', group: '*', words: 'Descale check', months: 4, good: 'mug', visit: true, source: 'Manual p.12', on: false },
          { id: 'r2', group: '*', words: 'Self wipe', months: 4, source: 'Manual p.4', on: false },
        ]),
      },
    })
    on('2027-03-10') // 14 months later
    expect(careOf(box)).toEqual([])

    // Owner enables both rules late: opens ONLY the latest cycle (month 12 -> 2027-01-10), never a backlog of 3 cycles
    const rules = box.one('house', 'house')!.care!.rules!.map((r) => ({ ...r, on: true }))
    box.patch('house', 'house', { care: { ...box.one('house', 'house')!.care!, rules } })
    const due = careOf(box)
    expect(due.map((d) => [d.rule.id, d.round, d.day, d.worth])).toEqual([
      ['r1', 3, '2027-01-10', 240_000 + 5000],
      ['r2', 3, '2027-01-10', undefined],
    ])
  })

  it('restarts the next cycle from the real doneOn date and rejects future dates', () => {
    const { box } = shop()
    box.patch('row', 'pan', { after: { again: [{ id: 'f', words: 'Filter', months: 4 }] } })
    buy(box, [pan()])
    on('2026-05-10')
    const [first] = careOf(box)
    expect(first).toMatchObject({ round: 1, day: '2026-05-10' })
    // Reject future date
    expect(() => careDone(box, first!, 'bought', 'Done', 'me', '2026-12-30')).toThrow('doneOn')
    // Mark done on 2026-05-20 -> next cycle anchors on 2026-05-20 (+4 months = 2026-09-20, NOT 2026-09-10!)
    on('2026-05-20')
    careDone(box, first!, 'bought', 'Serviced on site', 'me', '2026-05-20')
    on('2026-09-10')
    expect(careOf(box)).toEqual([])
    on('2026-09-20')
    expect(careOf(box)).toMatchObject([{ round: 2, day: '2026-09-20', is: 'due' }])
  })

  it('stops care automatically when the order line is fully returned', () => {
    const { box } = shop()
    box.patch('house', 'house', { care: { rules: [{ id: 'r1', group: '*', words: 'Check', months: 4, on: true }] } })
    const order = buy(box, [pan()])
    comeBack(box, order.id, [{ line: order.lines[0]!.id, count: 1 }])
    on('2026-05-10')
    expect(careOf(box)).toEqual([])
  })
})

describe('repair quote price-list locking and SLA overdue pause', () => {
  it('pauses SLA overdue while waiting on customer quote answer or pickup', () => {
    const { box } = shop()
    const order = buy(box, [pan()])
    const claim = isClaim(open(box, { who: '', order: order.id, line: order.lines[0]!.id, words: 'No heat', here: true, day: '2026-01-17' }))
    step(box, claim.id, 'seen')
    // Past due while in 'seen' without quote -> overdue
    expect(isClaimLate(box.one('claim', claim.id)!, '2026-01-22')).toBe(true)
    // Offer quote -> now waiting on customer -> NOT overdue
    expect(offer(box, claim.id, [{ id: 'q1', words: 'Heater coil', count: 1, price: 2500 }])).toBeUndefined()
    expect(isClaimLate(box.one('claim', claim.id)!, '2026-01-22')).toBe(false)
    // Customer says yes on their own page -> shop holds the ball again -> overdue
    const c = box.one('claim', claim.id)!
    const res = answer(ctx(box, c.key), [c.key, 'yes'], {}, sent({ say: 'yes', of: String(c.quote!.at) }))
    expect(res.status).toBe(200)
    expect(isClaimLate(box.one('claim', claim.id)!, '2026-01-22')).toBe(true)
    // Ready for customer pickup -> paused again
    expect(step(box, claim.id, 'ready', { end: 'mended' })).toBeUndefined()
    expect(isClaimLate(box.one('claim', claim.id)!, '2026-01-22')).toBe(false)
  })

  it('enforces price-list-locked repair quotes both in offer() and in server guard wrongClaim()', () => {
    const { box } = shop()
    box.patch('house', 'house', {
      care: {
        lockQuote: true,
        rates: [
          { id: 'r-seal', name: 'Replace seal', price: 1500, kind: 'part' },
          { id: 'r-labour', name: 'Bench labour', price: 2000, kind: 'labour' },
        ],
      },
    })
    const order = buy(box, [pan()])
    const claim = isClaim(open(box, { who: '', order: order.id, line: order.lines[0]!.id, words: 'Leaks', here: true }))
    step(box, claim.id, 'seen')
    // Custom free-typed quote refused
    expect(offer(box, claim.id, [{ id: 'l1', words: 'Custom guess', count: 1, price: 999 }])).toBe('quote')
    // Tampered price on a real rate refused
    expect(offer(box, claim.id, [{ id: 'l1', words: 'Replace seal', count: 1, price: 100, rate: 'r-seal' }])).toBe('quote')
    // Direct server write with tampered quote price also refused by wrongClaim
    const cur = box.one('claim', claim.id)!
    expect(wrongClaim(box, cur, { ...cur, quote: { lines: [{ id: 'l1', words: 'Replace seal', count: 1, price: 100, rate: 'r-seal' }], currency: 'GBP', by: 'me', at: Date.now() } }, 'me')).toBe('fixed')
    // Exact price-list lines accepted
    expect(offer(box, claim.id, [
      { id: 'l1', words: 'Replace seal', count: 1, price: 1500, rate: 'r-seal' },
      { id: 'l2', words: 'Bench labour', count: 1, price: 2000, rate: 'r-labour' },
    ])).toBeUndefined()
    expect(box.one('claim', claim.id)!.quote!.lines).toHaveLength(2)
  })
})
