// origin: siso build. Tests for owed outside-account closeouts when someone leaves or comes back.
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Login, Person } from '../workspace/src/base/model.ts'
import { comeBack, handOver } from '../workspace/src/people/leaving.ts'
import { approveOutsideClose, MAX_OUTSIDE_ATTEMPTS, outsideHealth, OUTSIDE_STUCK_MS, OUTSIDE_UNSWEPT_MS, purgeSafeOutside, settleOutsideClose, sweepOutsideCloseouts } from '../workspace/src/people/outside.ts'

const NOW = Date.parse('2026-04-10T12:00:00Z')
const person = (id: string, access: Person['access'] = 'member'): Person => ({ id, name: id, role: '', team: '', email: `${id}@x.example`, access, presence: 'here' })
const login = (id: string, who: string[], url: string): Login => ({ id, name: url, url, kind: 'other', who, by: who[0]!, at: NOW })

describe('outside account closeouts on leave', () => {
  it('queues closeouts in the same step as leaving, closes only on confirmation, and blocks purge while pending', () => {
    const box = new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'USD' }), person: [person('owner', 'owner'), person('sam')], login: [login('l1', ['sam'], 'mail.example')] })
    box.me = 'owner'
    handOver(box, 'sam', {}, NOW, NOW)
    const outside = box.one('stay', 'sam')?.outside ?? []
    expect(outside).toHaveLength(1)
    expect(outside[0]).toMatchObject({ service: 'mail.example', state: 'pending', attempts: 0 })
    expect(purgeSafeOutside(outside)).toBe(false)
    expect(outsideHealth(box, NOW + OUTSIDE_UNSWEPT_MS + 1)).toMatchObject({ pending: 1, unswept: 1, stuck: 0 })
    expect(outsideHealth(box, NOW + OUTSIDE_STUCK_MS + 1)).toMatchObject({ pending: 1, stuck: 1 })
    // Failed reply keeps it pending and increments attempts.
    const failed = settleOutsideClose(outside[0]!, { ok: false, error: '503 unavailable' }, NOW + 1000)
    expect(failed).toMatchObject({ state: 'pending', attempts: 1, lastError: '503 unavailable' })
    expect(purgeSafeOutside([failed])).toBe(false)
    // Explicit confirmation closes it.
    const closed = settleOutsideClose(failed, { ok: true, outcome: 'closed' }, NOW + 2000)
    expect(closed).toMatchObject({ state: 'closed', outcome: 'closed', attempts: 2 })
    expect(purgeSafeOutside([closed])).toBe(true)
  })

  it('cancels pending closeouts when the person comes back before the outside call lands', () => {
    const box = new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'USD' }), person: [person('owner', 'owner'), person('sam')], login: [login('l1', ['sam'], 'chat.example')] })
    box.me = 'owner'
    handOver(box, 'sam', {}, NOW, NOW)
    comeBack(box, 'sam', '2026-04-12', 'returned', NOW + 86_400_000)
    const outside = box.one('stay', 'sam')?.outside ?? []
    expect(outside[0]).toMatchObject({ state: 'cancelled', outcome: 'cancelled' })
    expect(purgeSafeOutside(outside)).toBe(true)
  })

  it('never ends an outside account without an explicit yes, retries failures, and asks an owner by name at attempt 3', async () => {
    const owner = { ...person('owner', 'owner'), name: 'Nora' }
    const box = new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'USD' }), person: [owner, person('sam')], login: [login('l1', ['sam'], 'mail.example')] })
    box.me = 'owner'
    handOver(box, 'sam', {}, NOW, NOW)
    const id = box.one('stay', 'sam')!.outside![0]!.id
    let calls = 0
    const sender = async () => { calls++; return { ok: false as const, error: 'timeout' } }

    // Without a yes, the outside service is never called.
    const unapproved = await sweepOutsideCloseouts(box, sender, NOW + 1000)
    expect(unapproved).toEqual({ closed: 0, retried: 0, escalated: 0, skippedUnapproved: 1 })
    expect(calls).toBe(0)

    // After explicit yes, attempts 1 and 2 retry and mark lastError without escalating.
    expect(approveOutsideClose(box, 'owner', id, NOW + 2000)).toBe(true)
    expect(await sweepOutsideCloseouts(box, sender, NOW + 3000)).toMatchObject({ retried: 1, escalated: 0 })
    expect(await sweepOutsideCloseouts(box, sender, NOW + 4000)).toMatchObject({ retried: 1, escalated: 0 })
    expect(box.all('notice')).toHaveLength(0)

    // Attempt 3 escalates with a notice naming the owner, and stops automatic retries.
    expect(await sweepOutsideCloseouts(box, sender, NOW + 5000)).toMatchObject({ retried: 1, escalated: 1 })
    const entry = box.one('stay', 'sam')!.outside![0]!
    expect(entry.attempts).toBe(MAX_OUTSIDE_ATTEMPTS)
    expect(entry.escalateTo).toBe('owner')
    expect(entry.escalatedAt).toBe(NOW + 5000)
    expect(box.all('notice')[0]?.words).toContain('Nora')
    expect(box.all('notice')[0]?.words).toContain('mail.example')
    expect(await sweepOutsideCloseouts(box, sender, NOW + 6000)).toMatchObject({ closed: 0, retried: 0, escalated: 0 })
    expect(calls).toBe(3)
  })
})
