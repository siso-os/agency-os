// Synthetic only: RFC 2606 example.com addresses and synthetic IDs.
// Covers pure Approval Friction Meter math/classification/trending + real HTTP /api/deeds/meter RBAC and zero-leak guarantees.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import {
  newId,
  type Bill,
  type Deed,
  type Gate,
  type Held,
  type Payment,
  type Person,
  type Role,
  type Row,
  type Table,
} from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { CARE, COST, CREDIT, JOINS, REVERSAL } from '../workspace/src/yes/gate.ts'
import {
  buildApprovalMeter,
  classifyDeedKind,
  DAY_MS,
  decisionModeOf,
  medianMs,
  p90Ms,
  ratioBps,
  ratioPct,
  STALE_WAITING_MS,
  utcWeekStartMs,
  WEEK_MS,
} from '../workspace/src/yes/meter.ts'

const NOW = Date.UTC(2027, 0, 2, 12, 0, 0) // Saturday 2027-01-02T12:00:00Z
const HOUR_MS = 3_600_000
const folders: string[] = []
const opened: Served[] = []

afterEach(async () => {
  for (const os of opened.splice(0)) await os.close().catch(() => {})
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const DEPUTY_ROLE: Role = {
  id: 'role-deputy',
  name: 'Operations Deputy',
  icon: 'Shield',
  order: 1,
  deputy: true,
  opens: ['yes', 'tables'],
  parts: {},
  tables: { notes: { sees: 'all', add: true, change: true } },
  by: 'owner-1',
  at: NOW - 60 * DAY_MS,
}

const STAFF_ROLE: Role = {
  id: 'role-staff',
  name: 'Store Staff',
  icon: 'User',
  order: 2,
  opens: ['yes', 'tables'],
  parts: {},
  tables: { notes: { sees: 'all', add: true, change: true } },
  by: 'owner-1',
  at: NOW - 60 * DAY_MS,
}

const NOTES_TABLE: Table = {
  id: 'notes',
  name: 'Catalog Notes',
  one: 'note',
  icon: 'Table2',
  order: 1,
  by: 'owner-1',
  at: NOW - 60 * DAY_MS,
  views: [],
  fields: [
    { id: 'title', name: 'Title', type: 'text' },
    { id: 'cost', name: 'Unit Cost', type: 'money', currency: 'USD' },
  ],
}

const NOTE_ROW: Row = {
  id: 'note-1',
  table: 'notes',
  order: 1,
  values: { title: 'Lamp Shade', cost: 4200 },
  by: 'staff-1',
  at: NOW - 40 * DAY_MS,
  made: NOW - 40 * DAY_MS,
}

const PERSON = (id: string, part: Partial<Person> = {}): Person => ({
  id,
  name: id,
  role: '',
  team: '',
  email: `${id}@example.com`,
  access: 'member',
  ...part,
})

function makeWorld(deeds: Deed[], gates: Gate[] = []): Held {
  const base = bare({ name: 'Sample Studio', currency: 'USD' }, { id: 'owner-1', name: 'Owner One' })
  return {
    ...base,
    role: [DEPUTY_ROLE, STAFF_ROLE],
    person: [
      { ...base.person![0]!, email: 'owner-1@example.com' },
      PERSON('deputy-1', { name: 'Deputy One', roles: ['role-deputy'] }),
      PERSON('manager-1', { name: 'Manager One', roles: ['role-staff'] }),
      PERSON('staff-1', { name: 'Staff One', roles: ['role-staff'], boss: 'manager-1' }),
      PERSON('guest-1', { name: 'Guest One', access: 'guest' }),
      PERSON('bot-1', { name: 'Helper Bot', agent: true, boss: 'owner-1' }),
    ],
    table: [NOTES_TABLE],
    row: [NOTE_ROW],
    gate: gates,
    deed: deeds,
  }
}

function makeDeed(id: string, part: Partial<Deed> = {}): Deed {
  return {
    id,
    by: 'staff-1',
    at: NOW - 2 * DAY_MS,
    tool: 'step',
    state: 'done',
    changes: [
      {
        id: `ch-${id}`,
        of: 'row',
        item: 'note-1',
        was: NOTE_ROW,
        now: { ...NOTE_ROW, values: { ...NOTE_ROW.values, title: `Updated ${id}` } },
        by: 'staff-1',
        at: NOW - 2 * DAY_MS,
      },
    ],
    told: `Edit ${id}`,
    ...part,
  }
}

describe('approval friction meter pure engine', () => {
  it('handles empty state cleanly with deterministic zero metrics and weekly buckets', () => {
    const box = new Box(memorySource(), makeWorld([]))
    const report = buildApprovalMeter(box, { window: '30d', now: NOW })

    expect(report.window).toBe('30d')
    expect(report.kindFilter).toBeNull()
    expect(report.availableKinds).toEqual([])
    expect(report.kinds).toEqual([])
    expect(report.weeklyTrend).toHaveLength(6)
    expect(report.weeklyTrend.every((b) => b.total === 0 && b.ownerHandled === 0 && b.deputyOrAuto === 0 && b.waiting === 0)).toBe(true)
    expect(report.summary).toEqual({
      totalCount: 0,
      waitingCount: 0,
      approvedCount: 0,
      rejectedCount: 0,
      withdrawnCount: 0,
      autoOrDirectCount: 0,
      ownerApprovedCount: 0,
      deputyApprovedCount: 0,
      delegatedApprovedCount: 0,
      ownerHandledCount: 0,
      deputyHandledCount: 0,
      humanApprovalRatePct: 0,
      humanApprovalRateBps: 0,
      autoDirectRatePct: 0,
      deputyHandledSharePct: 0,
      deputyHandledShareBps: 0,
      medianTurnaroundMs: null,
      p90TurnaroundMs: null,
      oldestWaitingAgeMs: 0,
      staleWaitingCount: 0,
    })
  })

  it('computes exact median, p90, integer basis points/percentages, and UTC Monday week starts', () => {
    expect(medianMs([])).toBeNull()
    expect(medianMs([100, 500, 300])).toBe(300)
    expect(medianMs([100, 200, 500, 900])).toBe(350)
    expect(p90Ms([])).toBeNull()
    expect(p90Ms([10, 20, 30, 40, 50, 60, 70, 80, 90, 100])).toBe(90)
    expect(p90Ms([10, 50, 1000])).toBe(1000)
    expect(ratioBps(1, 3)).toBe(3333)
    expect(ratioPct(1, 3)).toBe(33)
    expect(ratioBps(0, 10)).toBe(0)
    expect(ratioBps(5, 5)).toBe(10_000)
    // 2027-01-02 is Saturday -> Monday was 2026-12-28T00:00:00Z
    expect(new Date(utcWeekStartMs(NOW)).toISOString()).toBe('2026-12-28T00:00:00.000Z')
  })

  it('aggregates multi-kind volume, turnaround latency, stale boundary (>24h), and owner/deputy/auto split', () => {
    const titleGate: Gate = { id: 'g-title', on: 'row', table: 'notes', does: 'change', fields: ['title'], who: 'owner', by: 'owner-1', at: NOW - 50 * DAY_MS }
    const deeds: Deed[] = [
      // 1) Owner approved in 1h
      makeDeed('d-1', { at: NOW - 3 * DAY_MS, gates: ['g-title'], said: { by: 'owner-1', at: NOW - 3 * DAY_MS + 1 * HOUR_MS } }),
      // 2) Deputy approved in 3h
      makeDeed('d-2', { at: NOW - 3 * DAY_MS, gates: ['g-title'], said: { by: 'deputy-1', at: NOW - 3 * DAY_MS + 3 * HOUR_MS } }),
      // 3) Delegated manager approved in 5h
      makeDeed('d-3', { at: NOW - 2 * DAY_MS, gates: ['g-title'], said: { by: 'manager-1', at: NOW - 2 * DAY_MS + 5 * HOUR_MS } }),
      // 4) Owner rejected in 20h
      makeDeed('d-4', { at: NOW - 2 * DAY_MS, state: 'no', gates: ['g-title'], said: { by: 'owner-1', at: NOW - 2 * DAY_MS + 20 * HOUR_MS, words: 'Fix typo' } }),
      // 5) Autonomous/direct agent execution (done without said/gates/yes)
      makeDeed('d-5', { by: 'bot-1', at: NOW - 1 * DAY_MS, state: 'done', gates: undefined, said: undefined }),
      // 6) Withdrawn by requester
      makeDeed('d-6', { at: NOW - 1 * DAY_MS, state: 'back', gates: ['g-title'], said: { by: 'staff-1', at: NOW - 1 * DAY_MS + 60_000 } }),
      // 7) Waiting exactly 24h (NOT stale, since stale is strictly > 24h)
      makeDeed('d-7', { at: NOW - STALE_WAITING_MS, state: 'asks', gates: ['g-title'] }),
      // 8) Waiting 30h (STALE > 24h, oldest waiting)
      makeDeed('d-8', { at: NOW - 30 * HOUR_MS, state: 'asks', gates: [REVERSAL] }),
      // 9) Outside 30d window (45d ago) -> excluded in 30d, included in 90d/all
      makeDeed('d-old', { at: NOW - 45 * DAY_MS, gates: ['g-title'], said: { by: 'owner-1', at: NOW - 45 * DAY_MS + HOUR_MS } }),
    ]

    const box = new Box(memorySource(), makeWorld(deeds, [titleGate]))
    const report30 = buildApprovalMeter(box, { window: '30d', now: NOW })

    expect(report30.summary.totalCount).toBe(8)
    expect(report30.summary.waitingCount).toBe(2)
    expect(report30.summary.approvedCount).toBe(3)
    expect(report30.summary.rejectedCount).toBe(1)
    expect(report30.summary.withdrawnCount).toBe(1)
    expect(report30.summary.autoOrDirectCount).toBe(1)
    expect(report30.summary.ownerApprovedCount).toBe(1)
    expect(report30.summary.deputyApprovedCount).toBe(1)
    expect(report30.summary.delegatedApprovedCount).toBe(1)
    expect(report30.summary.ownerHandledCount).toBe(2) // 1 owner approve + 1 owner reject
    expect(report30.summary.deputyHandledCount).toBe(2) // 1 deputy approve + 1 manager approve

    // Human approval load: 7 of 8 required human gate (8750 bps -> 88%), auto = 12%
    expect(report30.summary.humanApprovalRateBps).toBe(8750)
    expect(report30.summary.humanApprovalRatePct).toBe(88)
    expect(report30.summary.autoDirectRatePct).toBe(12)
    // Deputy/delegated share: 2 of 4 human decisions = 50% (5000 bps)
    expect(report30.summary.deputyHandledShareBps).toBe(5000)
    expect(report30.summary.deputyHandledSharePct).toBe(50)

    // Turnarounds = [1h, 3h, 5h, 20h] -> median = (3h+5h)/2 = 4h, p90 = index ceil(3.6)-1 = 3 -> 20h
    expect(report30.summary.medianTurnaroundMs).toBe(4 * HOUR_MS)
    expect(report30.summary.p90TurnaroundMs).toBe(20 * HOUR_MS)
    expect(report30.summary.oldestWaitingAgeMs).toBe(30 * HOUR_MS)
    expect(report30.summary.staleWaitingCount).toBe(1)

    // Per-kind sorted by volume desc: row_change (7) before reversal (1)
    expect(report30.kinds.map((k) => [k.kind, k.total, k.protected])).toEqual([
      ['row_change', 7, false],
      ['reversal', 1, true],
    ])

    // 90d includes the 45-day-old deed; kind filter narrows cleanly
    const report90 = buildApprovalMeter(box, { window: '90d', now: NOW })
    expect(report90.summary.totalCount).toBe(9)

    const reportFiltered = buildApprovalMeter(box, { window: '30d', kind: 'reversal', now: NOW })
    expect(reportFiltered.summary.totalCount).toBe(1)
    expect(reportFiltered.summary.waitingCount).toBe(1)
    expect(reportFiltered.availableKinds).toEqual(['reversal', 'row_change'])
  })

  it('flags high-volume low-rejection non-financial gates as delegation candidates while keeping all high-risk walls protected', () => {
    const rightsGate: Gate = { id: 'g-rights', on: 'rights', who: 'owner', by: 'owner-1', at: NOW - 40 * DAY_MS }
    const refundGate: Gate = { id: 'g-refund', on: 'refund', who: 'owner', by: 'owner-1', at: NOW - 40 * DAY_MS }
    const costFieldGate: Gate = { id: 'g-cost-col', on: 'row', table: 'notes', does: 'change', fields: ['cost'], who: 'owner', by: 'owner-1', at: NOW - 40 * DAY_MS }

    const deeds: Deed[] = [
      // 6 non-financial label proposals approved by owner (0% rejected) -> delegate_or_threshold
      ...Array.from({ length: 6 }, (_, i) =>
        makeDeed(`lbl-${i}`, {
          at: NOW - (i + 1) * DAY_MS,
          changes: [],
          labelProposal: { kind: 'brand', code: `B${i}`, label: `Brand ${i}` },
          said: { by: 'owner-1', at: NOW - (i + 1) * DAY_MS + 30 * 60_000 },
        }),
      ),
      // 6 refund approvals approved by owner (0% rejected) -> STILL protected_owner_wall!
      ...Array.from({ length: 6 }, (_, i) =>
        makeDeed(`ref-${i}`, {
          at: NOW - (i + 1) * DAY_MS,
          gates: ['g-refund'],
          said: { by: 'owner-1', at: NOW - (i + 1) * DAY_MS + 30 * 60_000 },
        }),
      ),
      // 4 doc edits with 2 rejected (50% rejected) -> high_rejection_review
      ...Array.from({ length: 4 }, (_, i) =>
        makeDeed(`doc-${i}`, {
          at: NOW - (i + 1) * DAY_MS,
          state: i < 2 ? 'no' : 'done',
          changes: [{ id: `dc-${i}`, of: 'doc', item: `doc-${i}`, was: null, now: { id: `doc-${i}` } as never, by: 'bot-1', at: NOW - (i + 1) * DAY_MS }],
          said: { by: 'owner-1', at: NOW - (i + 1) * DAY_MS + 20 * 60_000 },
        }),
      ),
      // 1 non-financial content draft waiting > 24h -> slow_bottleneck
      makeDeed('content-slow', {
        at: NOW - 36 * HOUR_MS,
        state: 'asks',
        changes: [{ id: 'cc-1', of: 'copy', item: 'copy-1', was: null, now: { id: 'copy-1' } as never, by: 'bot-1', at: NOW - 36 * HOUR_MS }],
      }),
    ]

    const box = new Box(memorySource(), makeWorld(deeds, [rightsGate, refundGate, costFieldGate]))
    const report = buildApprovalMeter(box, { window: '30d', now: NOW })
    const byKind = new Map(report.kinds.map((k) => [k.kind, k]))

    expect(byKind.get('label_proposal')).toMatchObject({ protected: false, frictionHint: 'delegate_or_threshold', ownerOnlyCount: 6, rejectionRatePct: 0 })
    expect(byKind.get('refund')).toMatchObject({ protected: true, frictionHint: 'protected_owner_wall', ownerOnlyCount: 6 })
    expect(byKind.get('doc_edit')).toMatchObject({ protected: false, frictionHint: 'high_rejection_review', rejectionRatePct: 50 })
    expect(byKind.get('content')).toMatchObject({ protected: false, frictionHint: 'slow_bottleneck', staleWaiting: 1 })

    // Verify all built-in safety walls & money/permission/deletion/outbound/settings classifications stay protected
    for (const gate of [REVERSAL, COST, JOINS, CREDIT, CARE, 'g-rights', 'g-cost-col']) {
      expect(classifyDeedKind(box, makeDeed('check', { gates: [gate] })).protected, gate).toBe(true)
    }
    expect(classifyDeedKind(box, makeDeed('set', { settingsRequest: { file: {} as never }, changes: [] })).protected).toBe(true)
    expect(classifyDeedKind(box, makeDeed('out', { changes: [{ id: 't', of: 'turn', item: 't1', was: null, now: { id: 't1', way: 'out' } as never, by: 'bot-1', at: NOW }] })).protected).toBe(true)
    expect(classifyDeedKind(box, makeDeed('del', { changes: [{ id: 'r', of: 'row', item: 'note-1', was: NOTE_ROW, now: null, by: 'staff-1', at: NOW }] })).protected).toBe(true)
    expect(decisionModeOf(box, makeDeed('auto', { state: 'done', gates: undefined, said: undefined }))).toBe('auto_direct')
  })

  it('tracks weekly trend buckets across 4-8 weeks showing owner load dropping as deputy/auto grows', () => {
    const thisWeek = utcWeekStartMs(NOW) + 2 * HOUR_MS
    const deeds: Deed[] = [
      // 3 weeks ago: 3 owner-handled
      makeDeed('w3-a', { at: thisWeek - 3 * WEEK_MS, said: { by: 'owner-1', at: thisWeek - 3 * WEEK_MS + HOUR_MS } }),
      makeDeed('w3-b', { at: thisWeek - 3 * WEEK_MS, said: { by: 'owner-1', at: thisWeek - 3 * WEEK_MS + HOUR_MS } }),
      makeDeed('w3-c', { at: thisWeek - 3 * WEEK_MS, said: { by: 'owner-1', at: thisWeek - 3 * WEEK_MS + HOUR_MS } }),
      // 1 week ago: 1 owner, 2 deputy/auto
      makeDeed('w1-a', { at: thisWeek - 1 * WEEK_MS, said: { by: 'owner-1', at: thisWeek - 1 * WEEK_MS + HOUR_MS } }),
      makeDeed('w1-b', { at: thisWeek - 1 * WEEK_MS, said: { by: 'deputy-1', at: thisWeek - 1 * WEEK_MS + HOUR_MS } }),
      makeDeed('w1-c', { at: thisWeek - 1 * WEEK_MS, state: 'done', gates: undefined, said: undefined }),
      // Current week: 0 owner, 2 deputy/auto, 1 waiting
      makeDeed('w0-a', { at: thisWeek, said: { by: 'deputy-1', at: thisWeek + HOUR_MS } }),
      makeDeed('w0-b', { at: thisWeek, state: 'done', gates: undefined, said: undefined }),
      makeDeed('w0-c', { at: thisWeek, state: 'asks' }),
    ]
    const box = new Box(memorySource(), makeWorld(deeds))
    const report = buildApprovalMeter(box, { window: '30d', weeks: 4, now: NOW })

    expect(report.weeklyTrend).toHaveLength(4)
    expect(report.weeklyTrend[0]).toMatchObject({ total: 3, ownerHandled: 3, deputyOrAuto: 0, waiting: 0 })
    expect(report.weeklyTrend[1]).toMatchObject({ total: 0, ownerHandled: 0, deputyOrAuto: 0, waiting: 0 })
    expect(report.weeklyTrend[2]).toMatchObject({ total: 3, ownerHandled: 1, deputyOrAuto: 2, waiting: 0 })
    expect(report.weeklyTrend[3]).toMatchObject({ total: 3, ownerHandled: 0, deputyOrAuto: 2, waiting: 1 })
  })
})

describe('GET /api/deeds/meter HTTP API, RBAC, and zero-leak enforcement', () => {
  async function openServer() {
    const data = mkdtempSync(join(tmpdir(), 'os-yes-meter-'))
    folders.push(data)
    const now = Date.now()
    const secretBill: Bill = {
      id: 'bill-secret-1',
      way: 'out',
      number: 'INV-SECRET-999',
      who: 'Confidential Vendor',
      lines: [{ id: 'l1', words: 'Executive Payroll Bonus', count: 1, price: 999_999 }],
      tax: '0',
      currency: 'USD',
      sent: '2027-01-01',
      due: '2027-01-10',
      state: 'sent',
      by: 'owner-1',
      at: now - HOUR_MS,
    }
    const secretRefund: Payment = {
      id: 'pay-secret-1',
      dir: 'back',
      way: 'transfer',
      for: 'rest',
      amount: 777_777,
      currency: 'USD',
      at: now - HOUR_MS,
      by: 'owner-1',
    }
    const deeds: Deed[] = [
      // Visible to both owner & deputy (label proposal)
      makeDeed('m-visible-1', {
        at: now - 2 * HOUR_MS,
        changes: [],
        told: 'PRIVATE_NOTE_SHOULD_NEVER_LEAK',
        why: 'SECRET_REASON_SHOULD_NEVER_LEAK',
        labelProposal: { kind: 'brand', code: 'BR1', label: 'Brand One' },
        said: { by: 'deputy-1', at: now - HOUR_MS, words: 'SECRET_COMMENT_NEVER_LEAK' },
      }),
      // Owner-only settings request (hidden from deputy via sees())
      makeDeed('m-owner-only-settings', {
        by: 'bot-1',
        at: now - 3 * HOUR_MS,
        state: 'asks',
        to: 'owner',
        changes: [],
        told: 'SETTINGS_SECRET_PAYLOAD',
        settingsRequest: { file: {} as never, report: 'SECRET_MARGIN_REPORT' },
      }),
      // Owner-only financial bill deed (deputy has no bill sight)
      makeDeed('m-owner-only-bill', {
        by: 'owner-1',
        at: now - 4 * HOUR_MS,
        state: 'done',
        changes: [{ id: newId(), of: 'bill', item: secretBill.id, was: null, now: secretBill, by: 'owner-1', at: now - 4 * HOUR_MS }],
        said: { by: 'owner-1', at: now - 3 * HOUR_MS },
      }),
      // Owner-only refund deed (deputy has no payment sight)
      makeDeed('m-owner-only-refund', {
        by: 'owner-1',
        at: now - 5 * HOUR_MS,
        state: 'done',
        to: 'owner',
        changes: [{ id: newId(), of: 'payment', item: secretRefund.id, was: null, now: secretRefund, by: 'owner-1', at: now - 5 * HOUR_MS }],
        said: { by: 'owner-1', at: now - 4 * HOUR_MS },
      }),
      // Owner-only payroll deed (deputy never sees payroll)
      makeDeed('m-owner-only-payrun', {
        by: 'owner-1',
        at: now - 6 * HOUR_MS,
        state: 'done',
        to: 'owner',
        changes: [{ id: newId(), of: 'payrun', item: 'payrun-secret-1', was: null, now: { id: 'payrun-secret-1', lines: [{ person: 'owner-1', net: 888_888 }] } as never, by: 'owner-1', at: now - 6 * HOUR_MS }],
        said: { by: 'owner-1', at: now - 5 * HOUR_MS },
      }),
    ]
    const held = { ...makeWorld(deeds), bill: [secretBill], payment: [secretRefund] }
    const os = await serve({ keep: sqliteKeep(data), first: () => held })
    opened.push(os)

    const cookieFor = async (who: string): Promise<string> => {
      const link = (await os.link(who)).split('/').at(-1)!
      const door = await os.fetch(new Request('http://local/api/door', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'http://local' },
        body: JSON.stringify({ link }),
      }))
      expect(door.status).toBe(200)
      return door.headers.get('set-cookie')!.split(';')[0]!
    }
    return { os, cookieFor }
  }

  it('rejects unauthenticated (401), regular member (403), guest (403), and bad params (400)', async () => {
    const { os, cookieFor } = await openServer()

    const anon = await os.fetch(new Request('http://local/api/deeds/meter'))
    expect(anon.status).toBe(401)

    const staffCookie = await cookieFor('staff-1')
    const staffRes = await os.fetch(new Request('http://local/api/deeds/meter', { headers: { cookie: staffCookie } }))
    expect(staffRes.status).toBe(403)

    const guestCookie = await cookieFor('guest-1')
    const guestRes = await os.fetch(new Request('http://local/api/deeds/meter', { headers: { cookie: guestCookie } }))
    expect(guestRes.status).toBe(403)

    const ownerCookie = await cookieFor('owner-1')
    expect((await os.fetch(new Request('http://local/api/deeds/meter?window=1y', { headers: { cookie: ownerCookie } }))).status).toBe(400)
    expect((await os.fetch(new Request('http://local/api/deeds/meter?kind=unknown_kind', { headers: { cookie: ownerCookie } }))).status).toBe(400)
    expect((await os.fetch(new Request('http://local/api/deeds/meter?weeks=12', { headers: { cookie: ownerCookie } }))).status).toBe(400)
  })

  it('returns full leak-free aggregates to owner and strictly sees-scoped aggregates to deputy', async () => {
    const { os, cookieFor } = await openServer()
    const ownerCookie = await cookieFor('owner-1')
    const deputyCookie = await cookieFor('deputy-1')

    const ownerRes = await os.fetch(new Request('http://local/api/deeds/meter?window=30d&weeks=4', { headers: { cookie: ownerCookie } }))
    expect(ownerRes.status).toBe(200)
    const ownerText = await ownerRes.text()
    const ownerBody = JSON.parse(ownerText)

    expect(ownerBody.window).toBe('30d')
    expect(ownerBody.weeklyTrend).toHaveLength(4)
    expect(ownerBody.summary.totalCount).toBe(5)
    expect(ownerBody.summary.waitingCount).toBe(1)
    expect(ownerBody.summary.approvedCount).toBe(4)
    expect(ownerBody.summary.ownerApprovedCount).toBe(3)
    expect(ownerBody.summary.deputyApprovedCount).toBe(1)
    expect(ownerBody.kinds.map((k: { kind: string }) => k.kind).sort()).toEqual(['bill', 'label_proposal', 'payroll', 'refund', 'settings'])

    // Deputy must NOT see owner-only settings/refund/payroll deeds in their counts (only visible label_proposal + deputy-payable bill)
    const deputyRes = await os.fetch(new Request('http://local/api/deeds/meter?window=30d&weeks=4', { headers: { cookie: deputyCookie } }))
    expect(deputyRes.status).toBe(200)
    const deputyText = await deputyRes.text()
    const deputyBody = JSON.parse(deputyText)

    expect(deputyBody.summary.totalCount).toBe(2)
    expect(deputyBody.summary.deputyApprovedCount).toBe(1)
    expect(deputyBody.kinds.map((k: { kind: string }) => k.kind).sort()).toEqual(['bill', 'label_proposal'])
    expect(deputyBody.kinds.some((k: { kind: string }) => ['settings', 'payroll', 'refund'].includes(k.kind))).toBe(false)

    // Zero leakage of raw payloads, costs, salaries, reasons, comments, or emails in either response
    for (const payload of [ownerText, deputyText]) {
      expect(payload).not.toContain('PRIVATE_NOTE_SHOULD_NEVER_LEAK')
      expect(payload).not.toContain('SECRET_REASON_SHOULD_NEVER_LEAK')
      expect(payload).not.toContain('SECRET_COMMENT_NEVER_LEAK')
      expect(payload).not.toContain('SETTINGS_SECRET_PAYLOAD')
      expect(payload).not.toContain('SECRET_MARGIN_REPORT')
      expect(payload).not.toContain('INV-SECRET-999')
      expect(payload).not.toContain('Executive Payroll Bonus')
      expect(payload).not.toContain('999999')
      expect(payload).not.toContain('777777')
      expect(payload).not.toContain('example.com')
    }

    // Kind filter over HTTP works cleanly
    const filteredRes = await os.fetch(new Request('http://local/api/deeds/meter?window=7d&kind=label_proposal', { headers: { cookie: ownerCookie } }))
    expect(filteredRes.status).toBe(200)
    const filtered = await filteredRes.json()
    expect(filtered.kindFilter).toBe('label_proposal')
    expect(filtered.summary.totalCount).toBe(1)
  })
})
