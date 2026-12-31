// @vitest-environment jsdom
// Pure engine tests and component guard tests for the handover lane (owner-queue, dry-run, ai-limits, action-card, helper-log).
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import {
  ActionCard,
  AiLimits,
  DryRun,
  HelperLog,
  OwnerQueue,
  actionExpiryState,
  actionUndoState,
  checkNumbers,
  closeStaleProposals,
  compareLimitChange,
  computePartialUndo,
  filterHelperLog,
  groupHelperLogByDay,
  handoverMeterSummary,
  ownerQueueSummary,
  rankOwnerQueue,
  splitDryRun,
  type DryRunJudgement,
  type DryRunLimits,
  type DryRunRow,
} from '../src/handover/index.ts'

setLocale('en')

function mount(node: ReturnType<typeof h>) {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  act(() => root.render(node))
  return {
    host,
    cleanup: () => {
      act(() => root.unmount())
      host.remove()
    },
  }
}

const judgeByCap = (row: DryRunRow, limits: DryRunLimits): DryRunJudgement => {
  if (row.detail === 'skip') return { outcome: 'inactive', reason: 'out of scope', actual: row.actual }
  if ((row.amountMinor ?? 0) <= limits.perActionMinor) return { outcome: 'done', actual: row.actual }
  return { outcome: 'ask', reason: row.detail ?? 'over cap', actual: row.actual }
}

describe('owner-queue pure engine', () => {
  it('ranks overdue first, then oldest (daysWaiting desc), then dearest (amountMinor desc)', () => {
    const ranked = rankOwnerQueue([
      { id: 'a', title: 'New cheap', kind: 'k', blocks: 'b', daysWaiting: 1, amountMinor: 100 },
      { id: 'b', title: 'Old cheap', kind: 'k', blocks: 'b', daysWaiting: 5, amountMinor: 200 },
      { id: 'c', title: 'Old dear', kind: 'k', blocks: 'b', daysWaiting: 5, amountMinor: 900 },
      { id: 'd', title: 'Overdue', kind: 'k', blocks: 'b', daysWaiting: 2, amountMinor: 50, overdue: true },
    ])
    expect(ranked.map((r) => r.id)).toEqual(['d', 'c', 'b', 'a'])
  })

  it('never reports knownCount 0 or trulyClear when unreadable or blind spots exist', () => {
    expect(ownerQueueSummary(null)).toMatchObject({ knownCount: null, hasBlindSpots: true, isTrulyClear: false })
    expect(ownerQueueSummary([], [{ id: 's1', name: 'Ledger', reason: 'timeout' }])).toMatchObject({
      knownCount: 0,
      hasBlindSpots: true,
      isTrulyClear: false,
    })
    expect(ownerQueueSummary([], [])).toMatchObject({
      knownCount: 0,
      hasBlindSpots: false,
      isTrulyClear: true,
    })
  })

  it('computes weekly manual vs helper share and delta vs previous week', () => {
    const summary = handoverMeterSummary({ manualCount: 25, helperCount: 75, prevManualCount: 50, prevHelperCount: 50 })
    expect(summary.total).toBe(100)
    expect(summary.helperShare).toBe(0.75)
    expect(summary.deltaPctPoints).toBe(25)
    expect(handoverMeterSummary({ manualCount: 0, helperCount: 0 }).helperShare).toBeNull()
  })
})

describe('dry-run & ai-limits pure engines', () => {
  const rows: DryRunRow[] = [
    { id: '1', label: 'Small', amountMinor: 100, actual: 'done' },
    { id: '2', label: 'Medium', amountMinor: 300, actual: 'ask' },
    { id: '3', label: 'Large', amountMinor: 800, detail: 'needs receipt', actual: 'ask' },
    { id: '4', label: 'Skip', amountMinor: 50, detail: 'skip', actual: 'inactive' },
  ]

  it('splits done, ask (grouped by reason), inactive, and wrong vs actual', () => {
    const result = splitDryRun(rows, { perActionMinor: 300 }, judgeByCap)
    expect(result.done.map((r) => r.id)).toEqual(['1', '2'])
    expect(result.ask.map((r) => r.id)).toEqual(['3'])
    expect(result.inactive.map((r) => r.id)).toEqual(['4'])
    expect(result.wrong.map((r) => r.id)).toEqual(['2'])
    expect(result.reasons).toEqual([{ reason: 'needs receipt', count: 1, rows: [rows[2]!] }])
    expect(result.autoDonePct).toBe(67)
  })

  it('compares what changes when limits move', () => {
    const up = compareLimitChange(rows, { perActionMinor: 100 }, { perActionMinor: 300 }, judgeByCap)
    expect(up).toEqual({ newlyAuto: 1, newlyManual: 0, unchanged: 3, total: 4 })
    const down = compareLimitChange(rows, { perActionMinor: 300 }, { perActionMinor: 100 }, judgeByCap)
    expect(down).toEqual({ newlyAuto: 0, newlyManual: 1, unchanged: 3, total: 4 })
  })
})

describe('action-card pure engines', () => {
  it('computes expiry and undo countdown states accurately', () => {
    expect(actionExpiryState(10_000, 5_000)).toMatchObject({ expired: false, urgent: true, label: '0:05' })
    expect(actionExpiryState(10_000, 10_000)).toMatchObject({ expired: true, remainingMs: 0, label: '0:00' })
    expect(actionUndoState(18_000, 10_000)).toMatchObject({ canUndo: true, label: '0:08' })
    expect(actionUndoState(10_000, 10_000)).toMatchObject({ canUndo: false, label: '0:00' })
  })

  it('splits partial undo honestly when some items have moved on', () => {
    const res = computePartialUndo([
      { id: '1', label: 'A' },
      { id: '2', label: 'B', movedReason: 'Edited by clerk' },
    ])
    expect(res.status).toBe('partial')
    expect(res.reverted.map((i) => i.id)).toEqual(['1'])
    expect(res.skipped).toHaveLength(1)
    expect(res.skipped[0]!.reason).toBe('Edited by clerk')
  })

  it('checkNumbers matches exact facts and flags invented numbers without hiding them', () => {
    const ok = checkNumbers('Refund 420,000 for 2 orders.', { amountMinor: 420_000, count: 2 })
    expect(ok.ok).toBe(true)
    expect(ok.unmatched).toEqual([])

    const bad = checkNumbers('Refund 420,000 for 2 orders (total 999,000).', { amountMinor: 420_000, count: 2 })
    expect(bad.ok).toBe(false)
    expect(bad.unmatched).toEqual(['999,000'])
  })

  it('checkNumbers ignores code digits and date keys', () => {
    const res = checkNumbers('Order ORD-1042 refund 150.', { amount: 150, createdDate: 20261223 })
    expect(res.ok).toBe(true)
    const leak = checkNumbers('Order refund 20261223.', { amount: 150, createdDate: 20261223 })
    expect(leak.ok).toBe(false)
  })
})

describe('helper-log pure engines', () => {
  it('filters by helper and outcome, groups by day descending with summed integer cost', () => {
    const entries = [
      { id: '1', helper: 'A', day: '2026-12-22', time: '09:00', summary: 'x', outcome: 'done' as const, costMinor: 100, allowedBy: 'Owner' },
      { id: '2', helper: 'A', day: '2026-12-23', time: '10:00', summary: 'y', outcome: 'done' as const, costMinor: 250, allowedBy: 'Owner' },
      { id: '3', helper: 'B', day: '2026-12-23', time: '11:00', summary: 'z', outcome: 'undone' as const, costMinor: 50, allowedBy: 'Auto' },
    ]
    const filtered = filterHelperLog(entries, { helper: 'A', outcome: 'done' })
    expect(filtered.map((e) => e.id)).toEqual(['1', '2'])
    const grouped = groupHelperLogByDay(filtered)
    expect(grouped.map((g) => g.day)).toEqual(['2026-12-23', '2026-12-22'])
    expect(grouped[0]!.totalCostMinor).toBe(250)
  })

  it('closeStaleProposals reports honestly which stayed open and why', () => {
    const res = closeStaleProposals([
      { id: '1', title: 'Old 1', helper: 'H', reason: 'stale', canClose: true },
      { id: '2', title: 'Old 2', helper: 'H', reason: 'locked', canClose: false, cannotCloseReason: 'Needs accountant' },
    ])
    expect(res.closedIds).toEqual(['1'])
    expect(res.remaining.map((r) => r.id)).toEqual(['2'])
    expect(res.firstReason).toBe('Needs accountant')
  })
})

describe('handover components', () => {
  it('OwnerQueue shows blind-spot warning and never says clear when a source failed', () => {
    const { host, cleanup } = mount(h(OwnerQueue, { items: [], unreadableSources: [{ id: 's1', name: 'Payroll', reason: '503' }] }))
    try {
      expect(host.textContent).not.toContain('Nothing is stuck on you')
      expect(host.querySelector('[role="alert"]')?.textContent).toContain('Payroll')
    } finally {
      cleanup()
    }
  })

  it('ActionCard marks unmatched numbers and disables buttons once expired', () => {
    const onApprove = vi.fn()
    const { host, cleanup } = mount(
      h(ActionCard, {
        helper: 'Returns helper',
        sentence: 'Refund 500 instead of 250.',
        facts: { amount: 250 },
        reaches: '1 customer',
        reversible: true,
        expiresAtMs: 1000,
        nowMs: 2000,
        onApprove,
      }),
    )
    try {
      const marked = host.querySelector('mark[data-unmatched="true"]')
      expect(marked?.textContent).toBe('500')
      const buttons = [...host.querySelectorAll('button')]
      const approveBtn = buttons.find((b) => /Go ahead/i.test(b.textContent ?? ''))
      expect(approveBtn?.disabled).toBe(true)
      act(() => approveBtn?.click())
      expect(onApprove).not.toHaveBeenCalled()
    } finally {
      cleanup()
    }
  })

  it('DryRun keeps switch disabled until user slides the limit, then updates counts live', () => {
    const rows: DryRunRow[] = [
      { id: '1', label: 'A', amountMinor: 100, actual: 'done' },
      { id: '2', label: 'B', amountMinor: 500, actual: 'ask' },
    ]
    const { host, cleanup } = mount(
      h(DryRun, {
        title: 'Returns',
        rows,
        judge: judgeByCap,
        initialLimits: { perActionMinor: 100 },
        minMinor: 0,
        maxMinor: 600,
        stepMinor: 100,
        onToggle: () => 'ok' as const,
      }),
    )
    try {
      const toggle = host.querySelector('[role="switch"]')
      expect(toggle?.getAttribute('aria-disabled') === 'true' || toggle?.hasAttribute('disabled') || toggle?.getAttribute('data-disabled') !== null).toBe(true)
      const slider = host.querySelector('input[type="range"]') as HTMLInputElement
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      act(() => {
        setter.call(slider, '500')
        slider.dispatchEvent(new Event('input', { bubbles: true }))
        slider.dispatchEvent(new Event('change', { bubbles: true }))
      })
      expect(host.textContent).toContain('100%')
    } finally {
      cleanup()
    }
  })

  it('AiLimits locks forbidden kinds with reason and hides tier selector', () => {
    const { host, cleanup } = mount(
      h(AiLimits, {
        rules: [{ id: 'r1', name: 'Waivers', unit: 'waivers', tier: 'owner', lockedReason: 'Partner only' }],
      }),
    )
    try {
      expect(host.textContent).toContain('Partner only')
      expect(host.querySelector('[role="radiogroup"]')).toBeNull()
    } finally {
      cleanup()
    }
  })

  it('AiLimits saves nothing while a figure or a tier is being chosen, says what it would change, then saves on Save', async () => {
    const saved: unknown[] = [], rows = [100, 200, 300].map((amountMinor, i) => ({ id: `${i}`, amountMinor }))
    const { host, cleanup } = mount(h(AiLimits, {
      rules: [{ id: 'r', name: 'Refunds', unit: 'refunds', tier: 'auto', isMoney: true, perActionMinor: 250 }], samplesByRule: { r: rows as never }, judge: judgeByCap as never,
      onSaveRule: (rule: unknown) => { saved.push(rule); return 'ok' as const },
    }))
    try {
      const pick = [...host.querySelectorAll<HTMLElement>('button, [role="radio"], label')].find((one) => /^(Chỉ chủ|Owner only)$/.test(one.textContent?.trim() ?? ''))!
      await act(async () => pick.click())
      expect(saved).toEqual([]); expect(host.textContent).toMatch(/2 trong 3 refunds|2 of last week’s 3 refunds/)
      await act(async () => [...host.querySelectorAll('button')].find((one) => /Lưu giới hạn|Save limit/.test(one.textContent ?? ''))!.click())
      expect(saved).toEqual([expect.objectContaining({ id: 'r', tier: 'owner' })]); expect(host.textContent).toMatch(/Đã lưu giới hạn|Limits saved/); expect(host.textContent).not.toMatch(/2 trong 3|2 of last week/)
    } finally { cleanup() }
  })

  it('HelperLog closes stale proposals and reports which stayed open', async () => {
    const { host, cleanup } = mount(
      h(HelperLog, {
        entries: [],
        staleProposals: [
          { id: '1', title: 'Stale A', helper: 'H', reason: 'old', canClose: true },
          { id: '2', title: 'Stale B', helper: 'H', reason: 'held', canClose: false, cannotCloseReason: 'Audit hold' },
        ],
      }),
    )
    try {
      const btn = [...host.querySelectorAll('button')].find((b) => /Close all/i.test(b.textContent ?? ''))
      await act(async () => {
        btn?.click()
      })
      expect(host.textContent).toContain('Audit hold')
    } finally {
      cleanup()
    }
  })
})
