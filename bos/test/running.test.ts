// @vitest-environment jsdom
// origin: siso build (kit2-running). Regression tests for ops fixes and control parts.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import {
  IdempotencyKeyStore,
  JobStatus,
  OutboxList,
  RetryBudget,
  SessionTimerGuard,
  SlaTimer,
  acceptStopConfirmation,
  checkReportCutoff,
  classifyProbeStatus,
  formatWaitingCount,
  hlcEncode,
  hlcParse,
  hlcReceive,
  hlcTick,
  isShutdownProof,
  localDateKey,
  maskEmail,
  parseRetryAfter,
  pollUntilState,
  shouldRaiseAlert,
  shouldRunDeferredCommand,
  stepKey,
  transitionState,
  type TransitionTable,
  withBoundedLock,
} from '../src/ops/index.ts'
import {
  AlertCard,
  ChecksPanel,
  HealthPage,
  Ledger,
  OfflineBanner,
  SpendMeter,
  Timesheet,
  appendAudit,
  checkAudioLevelDb,
  checkEntryBalance,
  checkSpendCap,
  checkTimesheetDays,
  computePeriodPay,
  effectivePayTotal,
  evaluateChecks,
  isCheckGreen,
  ledgerTotals,
  nextReconnectDelayMs,
  postLedgerEntry,
  refuseLedgerMutation,
  rejectPayPeriod,
  reverseLedgerEntry,
  runIsolatedChecks,
  shouldPageHuman,
  shouldStartReconnect,
  sortHealthParts,
  summarizeHealth,
  submitPayPeriod,
  validateAlertSink,
  validateDayHours,
  verifyAudit,
  type PayPeriod,
} from '../src/control/index.ts'

function render(node: React.ReactElement): string {
  setLocale('en')
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  act(() => { root.render(node) })
  const html = host.innerHTML
  act(() => { root.unmount() })
  host.remove()
  return html
}

describe('ops guards', () => {
  it('fences stop confirmations against pre-action polls (n=87)', () => {
    const req = { sessionId: 's1', generation: 2, requestedAtMs: 1000 }
    expect(acceptStopConfirmation(req, { sessionId: 's1', startedAtMs: 900, state: 'idle', confirmed: true })).toBe(false)
    expect(acceptStopConfirmation(req, { sessionId: 's1', generation: 1, startedAtMs: 1100, state: 'stopped', confirmed: true })).toBe(false)
    expect(acceptStopConfirmation(req, { sessionId: 's2', generation: 2, startedAtMs: 1100, state: 'stopped', confirmed: true })).toBe(false)
    expect(acceptStopConfirmation(req, { sessionId: 's1', generation: 2, startedAtMs: 1100, state: 'stopped', confirmed: true })).toBe(true)
  })

  it('rejects empty, partial, unknown, or timed-out shutdown proofs (n=89)', () => {
    expect(isShutdownProof(null)).toBe(false)
    expect(isShutdownProof([])).toBe(false)
    expect(isShutdownProof({})).toBe(false)
    expect(isShutdownProof({ state: 'unknown', confirmed: true })).toBe(false)
    expect(isShutdownProof({ state: 'idle', confirmed: false })).toBe(false)
    expect(isShutdownProof({ state: 'stopped', confirmed: true, timedOut: true })).toBe(false)
    expect(isShutdownProof({ state: 'stopped', confirmed: true })).toBe(true)
  })

  it('cancels stale stop timers on restart (n=88)', () => {
    vi.useFakeTimers()
    const guard = new SessionTimerGuard()
    const fired: string[] = []
    guard.startSession('s1')
    guard.schedule('s1', 100, () => fired.push('s1'))
    guard.acknowledge('s1')
    guard.startSession('s2')
    vi.advanceTimersByTime(500)
    expect(fired).toEqual([])
    vi.useRealTimers()
  })

  it('scopes deferred commands and delayed alerts to current generation (n=171, n=200)', () => {
    expect(shouldRunDeferredCommand({ sessionId: 's1', generation: 1 }, { sessionId: 's1', generation: 2, active: true })).toBe(false)
    expect(shouldRunDeferredCommand({ sessionId: 's1', generation: 2 }, { sessionId: 's1', generation: 2, active: true })).toBe(true)
    expect(shouldRaiseAlert({ generation: 2, faultActive: false }, { generation: 2 })).toBe(false)
    expect(shouldRaiseAlert({ generation: 3, faultActive: true }, { generation: 2 })).toBe(false)
    expect(shouldRaiseAlert({ generation: 2, faultActive: true }, { generation: 2 })).toBe(true)
  })

  it('distinguishes challenge/unknown, empty, unreadable, and unreachable probes (n=122, n=415)', () => {
    expect(classifyProbeStatus(403, 'Just a moment')).toBe('unknown')
    expect(classifyProbeStatus(200, 'cf-challenge detected')).toBe('unknown')
    expect(classifyProbeStatus(200, { items: [] })).toBe('empty')
    expect(classifyProbeStatus(200, 'not-json')).toBe('unreadable')
    expect(classifyProbeStatus(503, '')).toBe('unreachable')
    expect(classifyProbeStatus(200, { items: ['m1'] })).toBe('ok')
  })

  it('reports poll errors without swallowing and clears timers (n=133)', async () => {
    vi.useFakeTimers()
    const calls = ['active', 'throw', 'off']
    const onError = vi.fn()
    let idx = 0
    const promise = pollUntilState({
      intervalMs: 50,
      deadlineMs: 500,
      onError,
      read: async () => {
        const next = calls[idx++] ?? 'off'
        if (next === 'throw') throw new Error('503')
        return next
      },
      isDone: (v) => v === 'off',
    })
    await vi.advanceTimersByTimeAsync(150)
    const res = await promise
    expect(res.done).toBe(true)
    expect(res.errors).toBe(1)
    expect(onError).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('frees users when a prior action lock hangs (n=229)', async () => {
    vi.useFakeTimers()
    const onTimeout = vi.fn()
    const pending = withBoundedLock(() => new Promise(() => {}), 100, onTimeout)
    await vi.advanceTimersByTimeAsync(120)
    const res = await pending
    expect(res).toEqual({ ok: false, timedOut: true })
    expect(onTimeout).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('keeps one idempotency key per retry until ack, then rotates (n=95, n=74)', () => {
    const store = new IdempotencyKeyStore()
    const k1 = store.keyFor('stop-live')
    const k2 = store.keyFor('stop-live')
    expect(k1).toBe(k2)
    store.ack('stop-live')
    const k3 = store.keyFor('stop-live')
    expect(k3).not.toBe(k1)

    const sk1 = stepKey({ tenant: 't1', entity: 'user@example.com', workflow: 'pay', attempt: 1 })
    const sk2 = stepKey({ tenant: 't1', entity: 'user@example.com', workflow: 'pay', attempt: 1 })
    const sk3 = stepKey({ tenant: 't1', entity: 'other@example.com', workflow: 'pay', attempt: 1 })
    expect(sk1).toBe(sk2)
    expect(sk1).not.toBe(sk3)
    expect(sk1).not.toContain('user@example.com')
    expect(/\d/.test(sk1)).toBe(false)
  })

  it('enforces shared retry budget and parses Retry-After (n=125, n=227)', () => {
    const budget = new RetryBudget({ maxTries: 2, windowMs: 1000, baseDelayMs: 100, random: () => 0 })
    expect(budget.take(100)).toEqual({ ok: true, delayMs: 100, remaining: 1 })
    expect(budget.take(200)).toEqual({ ok: true, delayMs: 200, remaining: 0 })
    expect(budget.take(300)).toEqual({ ok: false, refillAt: 1100 })
    expect(parseRetryAfter('12', 1000)).toBe(13_000)
    expect(parseRetryAfter('invalid', 1000)).toBeNull()
  })

  it('orders HLC clocks across backward jumps and hyphenated IDs (n=446)', () => {
    const a = hlcTick(undefined, 5000, 'till-north-1')
    const b = hlcTick(a, 1000, 'till-north-1')
    expect(b > a).toBe(true)
    expect(hlcParse(b)).toEqual({ ms: 5000, c: 1, deviceId: 'till-north-1' })
    const remote = hlcEncode(9000, 0, 'till-2')
    expect(hlcReceive(b, remote, 1000, 'till-north-1') > remote).toBe(true)
  })

  it('masks emails, preserves unknown counts, respects timezone days and cutoffs (n=308, n=315, n=319, n=339)', () => {
    expect(maskEmail('lan.tran@harbourcafe.example')).toBe('l***@harbourcafe.example')
    expect(formatWaitingCount(null)).toBe('—')
    expect(formatWaitingCount(0)).toBe('0')
    expect(localDateKey('2026-11-08T23:00:00Z', 'Asia/Ho_Chi_Minh')).toBe('2026-11-09')
    expect(checkReportCutoff({ day: '2026-11-10', today: '2026-11-09', cutoffTime: '18:00', nowTime: '10:00' })).toEqual({ allowed: false, reason: 'future' })
    expect(checkReportCutoff({ day: '2026-11-09', today: '2026-11-09', sentAt: '2026-11-09T17:00:00Z', cutoffTime: '18:00', nowTime: '19:00' })).toEqual({ allowed: false, reason: 'locked' })
    expect(checkReportCutoff({ day: '2026-11-09', today: '2026-11-09', sentAt: null, cutoffTime: '18:00', nowTime: '19:00' })).toEqual({ allowed: true, late: true })
  })

  it('rejects illegal state transitions with 409 (n=76)', () => {
    const table: TransitionTable<'open' | 'paid' | 'cancelled', 'pay'> = { cancelled: {}, open: { pay: 'paid' } }
    expect(transitionState(table, 'cancelled', 'pay')).toMatchObject({ ok: false, code: 409 })
    expect(transitionState(table, 'open', 'pay')).toEqual({ ok: true, state: 'paid' })
  })
})

describe('ops components', () => {
  it('blocks blind resend for non-idempotent failed jobs and renders unknown/blocked states (n=122, n=222, n=360)', () => {
    const html = render(h(JobStatus, { state: 'failed', idempotent: false, lookupSupported: false, onResend: () => {} }))
    expect(html).toContain('Check provider before resending')
    expect(html).not.toContain('aria-label="Send again"')
    expect(render(h(JobStatus, { state: 'unknown' }))).toContain('Unknown')
    expect(render(h(JobStatus, { state: 'blocked' }))).toContain('Blocked')
    expect(render(h(JobStatus, { state: 'stopping' }))).toContain('Stopping…')
  })

  it('filters OutboxList to failingOnly and masks refused email targets (n=339, n=432)', () => {
    const html = render(h(OutboxList, {
      failingOnly: true,
      jobs: [
        { id: '1', channel: 'zalo', target: 'OK', createdAt: '2026-11-09T10:00:00Z', state: 'sent' },
        { id: '2', channel: 'email', target: 'buyer@oakwood.example', createdAt: '2026-11-09T10:01:00Z', state: 'dead', refused: true, refusalReason: 'Refused 550' },
      ],
    }))
    expect(html).not.toContain('>OK<')
    expect(html).toContain('b***@oakwood.example')
    expect(html).toContain('Refused 550')
  })

  it('draws unknown SLA dates as em dash instead of NaN (n=315, n=345)', () => {
    const html = render(h(SlaTimer, { due: 'not-a-date', now: '2026-11-09T10:00:00Z' }))
    expect(html).toContain('—')
    expect(html).not.toContain('NaN')
    const late = render(h(SlaTimer, { due: '2026-11-09T09:00:00Z', now: '2026-11-09T10:00:00Z', owner: 'An' }))
    expect(late).toContain('An')
  })
})

describe('control core & components', () => {
  it('validates alert sinks, checks audio silence, isolates failing checks, and never marks unknown green (n=84, n=99, n=102, n=146)', async () => {
    expect(validateAlertSink({ url: 'https://pager.example:9/hook', pollIntervalMs: 10_000 }).ok).toBe(false)
    expect(validateAlertSink({ url: 'http://0.0.0.0:8080/hook', pollIntervalMs: 10_000 }).ok).toBe(false)
    expect(validateAlertSink({ url: 'https://pager.example/hook', pollIntervalMs: 90_000 }).ok).toBe(false)
    expect(validateAlertSink({ url: 'https://pager.example/hook', pollIntervalMs: 30_000 }).ok).toBe(true)

    expect(checkAudioLevelDb([-91, -92]).status).toBe('silent')
    expect(checkAudioLevelDb([-65, -62]).status).toBe('low')
    expect(checkAudioLevelDb([-24, -18]).status).toBe('ok')
    expect(checkAudioLevelDb([]).status).toBe('unknown')

    expect(isCheckGreen('ok')).toBe(true)
    expect(isCheckGreen('unknown')).toBe(false)
    expect(isCheckGreen('skipped')).toBe(false)
    expect(isCheckGreen('neutral')).toBe(false)
    expect(isCheckGreen('blocked')).toBe(false)

    const isolated = await runIsolatedChecks([
      { name: 'bad', run: () => { throw new Error('boom') } },
      { name: 'good', run: () => ({ id: 'g', name: 'Good', state: 'ok', lastProofAt: '2026-11-09T10:00:00Z' }) },
    ])
    expect(isolated.broken).toEqual(['bad'])
    expect(isolated.results).toHaveLength(2)
    expect(isolated.results[1]!.state).toBe('ok')

    const sorted = sortHealthParts([
      { id: 'ok', name: 'OK', state: 'ok' },
      { id: 'unk', name: 'UNK', state: 'unknown' },
      { id: 'down', name: 'DOWN', state: 'down' },
    ])
    expect(sorted.map((p) => p.id)).toEqual(['down', 'unk', 'ok'])
    expect(summarizeHealth([{ id: 'u', name: 'U', state: 'unknown' }]).overall).toBe('unknown')

    const html = render(h(HealthPage, { parts: sorted }))
    expect(html).toContain('data-green="false"')
  })

  it('refuses >24h days, freezes pay rate on submit, and unlocks on reject with reason (n=23, n=26)', () => {
    expect(validateDayHours(24).ok).toBe(true)
    expect(validateDayHours(24.01).ok).toBe(false)
    expect(validateDayHours(199.98).ok).toBe(false)
    expect(checkTimesheetDays([{ id: 'a', day: '2026-11-09', hours: 15 }, { id: 'b', day: '2026-11-09', hours: 10 }]).length).toBeGreaterThan(0)

    const base: PayPeriod = {
      id: 'pp1', personId: 'p1', personName: 'Lê Thị Hồng', weekStart: '2026-11-09', state: 'draft',
      days: [{ id: 'd1', day: '2026-11-09', hours: 10 }],
    }
    const sub = submitPayPeriod(base, 100_000, 0, '2026-11-15T18:00:00Z')
    expect(sub.ok).toBe(true)
    if (!sub.ok) return
    expect(effectivePayTotal(sub.period, 150_000, 0).totalMinor).toBe(1_000_000)

    expect(rejectPayPeriod(sub.period, '   ', '2026-11-16T08:00:00Z').ok).toBe(false)
    const rej = rejectPayPeriod(sub.period, 'Wrong day', '2026-11-16T08:00:00Z')
    expect(rej.ok).toBe(true)
    if (!rej.ok) return
    expect(effectivePayTotal(rej.period, 150_000, 0).totalMinor).toBe(1_500_000)
    expect(computePeriodPay([{ id: 'd1', day: '2026-11-09', hours: 1 }], 101, 0).totalMinor).toBe(101)

    const badSheetHtml = render(h(Timesheet, {
      period: { ...base, days: [{ id: 'd1', day: '2026-11-09', hours: 25 }] },
      liveRatePerHour: 100_000,
      onSubmit: () => {},
    }))
    expect(badSheetHtml).toContain('Over 24 hours in a day')
  })

  it('enforces append-only balanced ledger and detects hash-chain tampering (n=7, n=236, n=478)', async () => {
    expect(checkEntryBalance([{ account: 'Cash', side: 'debit', amount: 100 }, { account: 'Rev', side: 'credit', amount: 90 }]).balanced).toBe(false)
    expect(postLedgerEntry([], { id: 'e1', at: '2026-11-09T09:00:00Z', actor: 'An', description: 'Bad', lines: [{ account: 'Cash', side: 'debit', amount: 100.5 }, { account: 'Rev', side: 'credit', amount: 100.5 }] }).ok).toBe(false)
    expect(refuseLedgerMutation('update').code).toBe(409)
    expect(refuseLedgerMutation('delete').code).toBe(409)
    expect(refuseLedgerMutation('truncate').code).toBe(409)

    const p1 = postLedgerEntry([], { id: 'e1', at: '2026-11-09T09:00:00Z', actor: 'An', description: 'Sale', lines: [{ account: 'Cash', side: 'debit', amount: 1000 }, { account: 'Rev', side: 'credit', amount: 1000 }] })
    expect(p1.ok).toBe(true)
    if (!p1.ok) return
    const p2 = reverseLedgerEntry(p1.entries, 'e1', { id: 'e2', at: '2026-11-09T09:05:00Z', actor: 'An', reason: 'Duplicate' })
    expect(p2.ok).toBe(true)
    if (!p2.ok) return
    expect(ledgerTotals(p2.entries)).toEqual({ debit: 2000, credit: 2000, diff: 0, balanced: true })
    expect(reverseLedgerEntry(p2.entries, 'e1', { id: 'e3', at: '2026-11-09T09:10:00Z', actor: 'An' }).ok).toBe(false)

    let chain = await appendAudit([], { at: '2026-11-09T09:00:00Z', actor: 'An', action: 'post', entity: 'ledger', entityId: 'e1' })
    chain = await appendAudit(chain, { at: '2026-11-09T09:05:00Z', actor: 'An', action: 'reverse', entity: 'ledger', entityId: 'e2' })
    expect((await verifyAudit(chain)).ok).toBe(true)
    const tampered = [chain[0]!, { ...chain[1]!, actor: 'Mallory' }]
    expect(await verifyAudit(tampered)).toMatchObject({ ok: false, brokenAt: 1 })

    const html = render(h(Ledger, { entries: p2.entries, chainStatus: { ok: false, brokenAt: 1, reason: 'hash_mismatch' }, onReverse: () => {} }))
    expect(html).toContain('Tamper detected at record #1')
    expect(html).not.toContain('Delete')
  })

  it('never pages humans for self-heal alerts, respects reconnect grace & wake lock, checks rules, and blocks spend at cap 0 (n=116, n=126, n=204, n=258, n=479)', () => {
    expect(shouldPageHuman('self')).toBe(false)
    expect(shouldPageHuman('person')).toBe(true)
    expect(shouldStartReconnect(500, 1500, false)).toBe(false)
    expect(shouldStartReconnect(2000, 1500, false)).toBe(true)
    expect(shouldStartReconnect(2000, 1500, true)).toBe(false)
    expect(nextReconnectDelayMs({ attempt: 3, baseMs: 1000, maxMs: 5000 })).toBe(5000)

    expect(checkSpendCap({ spent: 0, cap: 0, estimate: 1 })).toMatchObject({ allowed: false, reason: 'cap_zero' })
    expect(checkSpendCap({ spent: 90, cap: 100, estimate: 15 })).toMatchObject({ allowed: false, reason: 'cap_reached' })
    expect(checkSpendCap({ spent: 40, cap: 100, estimate: 20 })).toMatchObject({ allowed: true, remaining: 60 })

    const checked = evaluateChecks(
      [{ code: 'EMPTY', severity: 'block', text: 'Need {n} items', source: 'Rule', fixLabel: 'Add item' }],
      { count: 0 },
      { EMPTY: (c) => c.count === 0 ? { n: 1 } : false },
    )
    expect(checked.ok).toBe(false)
    expect(checked.blocks[0]!.text).toBe('Need 1 items')

    expect(render(h(AlertCard, { alert: { id: '1', owner: 'self', title: 'Auto retry', returned: true, occurrences: 2 } }))).toContain('Does not page anyone')
    expect(render(h(OfflineBanner, { connection: 'offline', queuedCount: 2, wakeLock: 'refused' }))).toContain('auto-lock')
    expect(render(h(ChecksPanel, { result: checked, onFix: () => {} }))).toContain('Add item')
    expect(render(h(SpendMeter, { title: 'AI', spent: 0, cap: 0, atCapAction: 'Stops immediately' }))).toContain('Cap is 0')
  })
})
