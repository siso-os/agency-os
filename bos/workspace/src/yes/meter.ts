// origin: siso build. Pure deterministic Approval Friction Meter & Bottleneck Breakdown over existing
// approval/decision records (`deed`, `gate`, `person`, `role`). Strictly read-only: never mutates
// records or weakens any approval gate, and returns only safe aggregates (never raw payloads, costs,
// salaries, or private record fields).
import { isDeputy, isOwner, type World } from '../base/line.ts'
import type { Change, Deed, Gate, Payment, Row, Table, Turn } from '../base/model.ts'
import { CARE, COST, CREDIT, JOINS, REVERSAL } from './gate.ts'

export const METER_WINDOWS = ['7d', '30d', '90d', 'all'] as const
export type MeterWindow = (typeof METER_WINDOWS)[number]

export const APPROVAL_KINDS = [
  'reversal',
  'cost',
  'joins',
  'credit',
  'care',
  'rights',
  'refund',
  'send',
  'cancel',
  'off',
  'payroll',
  'settings',
  'outbound',
  'bill',
  'payment',
  'order',
  'undo',
  'row_gone',
  'row_change',
  'row_new',
  'label_proposal',
  'catalog_match',
  'doc_edit',
  'content',
  'owner_rule',
  'agent_action',
] as const
export type ApprovalKind = (typeof APPROVAL_KINDS)[number]

export type FrictionHint =
  | 'protected_owner_wall'
  | 'delegate_or_threshold'
  | 'slow_bottleneck'
  | 'high_rejection_review'
  | 'healthy'

export type DecisionMode = 'waiting' | 'owner' | 'deputy' | 'delegated' | 'auto_direct' | 'withdrawn'

export interface KindFrictionRow {
  kind: ApprovalKind
  protected: boolean
  total: number
  waiting: number
  staleWaiting: number
  approved: number
  rejected: number
  withdrawn: number
  autoOrDirect: number
  ownerOnlyCount: number
  deputyCount: number
  medianTurnaroundMs: number | null
  p90TurnaroundMs: number | null
  rejectionRatePct: number
  frictionHint: FrictionHint
}

export interface WeeklyTrendBucket {
  weekStart: string
  weekStartMs: number
  total: number
  ownerHandled: number
  deputyOrAuto: number
  waiting: number
}

export interface ApprovalMeterSummary {
  totalCount: number
  waitingCount: number
  approvedCount: number
  rejectedCount: number
  withdrawnCount: number
  autoOrDirectCount: number
  ownerApprovedCount: number
  deputyApprovedCount: number
  delegatedApprovedCount: number
  ownerHandledCount: number
  deputyHandledCount: number
  humanApprovalRatePct: number
  humanApprovalRateBps: number
  autoDirectRatePct: number
  deputyHandledSharePct: number
  deputyHandledShareBps: number
  medianTurnaroundMs: number | null
  p90TurnaroundMs: number | null
  oldestWaitingAgeMs: number
  staleWaitingCount: number
}

export interface ApprovalMeterReport {
  window: MeterWindow
  kindFilter: ApprovalKind | null
  generatedAt: number
  availableKinds: ApprovalKind[]
  summary: ApprovalMeterSummary
  kinds: KindFrictionRow[]
  weeklyTrend: WeeklyTrendBucket[]
}

export interface ApprovalMeterOptions {
  window?: MeterWindow
  kind?: ApprovalKind | null
  now?: number
  weeks?: number
  /** Optional caller-scoped deed list (e.g., server RBAC-filtered deeds). */
  deeds?: readonly Deed[]
}

export const DAY_MS = 86_400_000
export const WEEK_MS = 7 * DAY_MS
export const STALE_WAITING_MS = DAY_MS
export const SLOW_TURNAROUND_MS = 12 * 3_600_000

const WINDOW_DAYS: Record<Exclude<MeterWindow, 'all'>, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
}

const DEFAULT_WEEKS: Record<MeterWindow, number> = {
  '7d': 4,
  '30d': 6,
  '90d': 8,
  all: 8,
}

const PROTECTED_FIELD_RE = /(?:cost|price|salary|wage|margin|pay|budget|bank|account|tax|credit|limit|commission|gia|von|luong|tien)/i
const FINANCIAL_OR_RIGHTS_CHANGE_KINDS = new Set(['bill', 'payment', 'payrun', 'share', 'role', 'person', 'gate'])
const KIND_SET = new Set<string>(APPROVAL_KINDS)

export function isMeterWindow(value: string | null | undefined): value is MeterWindow {
  return value === '7d' || value === '30d' || value === '90d' || value === 'all'
}

export function isApprovalKind(value: string | null | undefined): value is ApprovalKind {
  return !!value && KIND_SET.has(value)
}

function gateTouchesProtectedField(world: Pick<World, 'one'>, gate: Gate): boolean {
  if (gate.noSelf) return true
  if (!gate.table) return false
  const table = world.one('table', gate.table) as Table | undefined
  if (!table) return false
  const fields = gate.fields?.length
    ? table.fields.filter((f) => gate.fields!.includes(f.id))
    : table.fields
  return fields.some((f) => f.type === 'money' || PROTECTED_FIELD_RE.test(f.id) || PROTECTED_FIELD_RE.test(f.name))
}

function changesTouchProtected(changes: readonly Change[]): boolean {
  return changes.some((ch) => {
    if (FINANCIAL_OR_RIGHTS_CHANGE_KINDS.has(ch.of)) return true
    if (ch.of === 'turn' && (ch.now as Turn | null)?.way === 'out') return true
    if (ch.of === 'row' && !!ch.was && (!ch.now || !!(ch.now as Row).bin)) return true
    return false
  })
}

/** Deterministic classification of an approval/decision record into a safe canonical kind and protection flag. */
export function classifyDeedKind(
  world: Pick<World, 'one'>,
  deed: Pick<Deed, 'gates' | 'changes' | 'settingsRequest' | 'labelProposal' | 'undoes' | 'to'>,
): { kind: ApprovalKind; protected: boolean } {
  const gates = deed.gates ?? []
  if (gates.includes(REVERSAL)) return { kind: 'reversal', protected: true }
  if (gates.includes(COST)) return { kind: 'cost', protected: true }
  if (gates.includes(JOINS)) return { kind: 'joins', protected: true }
  if (gates.includes(CREDIT)) return { kind: 'credit', protected: true }
  if (gates.includes(CARE)) return { kind: 'care', protected: true }

  for (const id of gates) {
    const gate = world.one('gate', id)
    if (!gate) continue
    if (gate.on === 'rights') return { kind: 'rights', protected: true }
    if (gate.on === 'refund') return { kind: 'refund', protected: true }
    if (gate.on === 'send') return { kind: 'send', protected: true }
    if (gate.on === 'cancel') return { kind: 'cancel', protected: true }
    if (gate.on === 'off') return { kind: 'off', protected: true }
    if (gate.on === 'row') {
      if (gate.does === 'gone') return { kind: 'row_gone', protected: true }
      const isProtected = gateTouchesProtectedField(world, gate) || changesTouchProtected(deed.changes)
      return { kind: gate.does === 'new' ? 'row_new' : 'row_change', protected: isProtected }
    }
  }

  if (deed.settingsRequest) return { kind: 'settings', protected: true }
  if (deed.labelProposal) return { kind: 'label_proposal', protected: false }
  if (deed.undoes?.length) return { kind: 'undo', protected: true }

  const changes = deed.changes ?? []
  if (changes.some((ch) => ch.of === 'turn' && (ch.now as Turn | null)?.way === 'out')) {
    return { kind: 'outbound', protected: true }
  }
  if (changes.some((ch) => ch.of === 'payrun' || ch.of === 'share')) {
    return { kind: 'payroll', protected: true }
  }
  if (changes.some((ch) => ch.of === 'role' || ch.of === 'person' || ch.of === 'gate')) {
    return { kind: 'rights', protected: true }
  }
  if (changes.some((ch) => ch.of === 'payment' && (ch.now as Payment | null)?.dir === 'back')) {
    return { kind: 'refund', protected: true }
  }
  if (changes.some((ch) => ch.of === 'bill')) return { kind: 'bill', protected: true }
  if (changes.some((ch) => ch.of === 'payment')) return { kind: 'payment', protected: true }
  if (changes.some((ch) => ch.of === 'order')) return { kind: 'order', protected: true }
  if (changes.some((ch) => ch.of === 'row' && !!ch.was && (!ch.now || !!(ch.now as Row).bin))) {
    return { kind: 'row_gone', protected: true }
  }
  if (changes.length > 0 && changes.every((ch) => ch.of === 'pair')) {
    return { kind: 'catalog_match', protected: false }
  }
  if (changes.length > 0 && changes.every((ch) => ch.of === 'doc')) {
    return { kind: 'doc_edit', protected: false }
  }
  if (changes.length > 0 && changes.every((ch) => ch.of === 'copy' || ch.of === 'pitch')) {
    return { kind: 'content', protected: false }
  }
  if (changes.length > 0 && changes.every((ch) => ch.of === 'row')) {
    const allNew = changes.every((ch) => !ch.was && !!ch.now)
    return { kind: allNew ? 'row_new' : 'row_change', protected: deed.to === 'owner' }
  }
  if (deed.to === 'owner' || gates.length > 0) return { kind: 'owner_rule', protected: true }
  return { kind: 'agent_action', protected: false }
}

/** Whether a completed deed ran autonomously / directly without stopping for human approval. */
export function isAutoOrDirect(deed: Pick<Deed, 'state' | 'said' | 'gates' | 'yes'>): boolean {
  return deed.state === 'done' && !deed.said && !(deed.gates?.length) && !(deed.yes?.length)
}

/** Attribute a deed's decision actor mode from real record fields (`said`, `yes`, `person`, `role`). */
export function decisionModeOf(world: Pick<World, 'one'>, deed: Pick<Deed, 'state' | 'said' | 'gates' | 'yes'>): DecisionMode {
  if (deed.state === 'asks') return 'waiting'
  if (deed.state === 'back') return 'withdrawn'
  if (isAutoOrDirect(deed)) return 'auto_direct'

  const approverIds = [
    ...(deed.yes ?? []).map((entry) => entry.by),
    ...(deed.said?.by ? [deed.said.by] : []),
  ].filter((id, index, list) => !!id && list.indexOf(id) === index)

  if (!approverIds.length) return 'owner'

  let hasDeputy = false
  let hasNonOwner = false
  for (const id of approverIds) {
    const person = world.one('person', id)
    if (isDeputy(world, person)) {
      hasDeputy = true
      hasNonOwner = true
    } else if (!isOwner(person)) {
      hasNonOwner = true
    }
  }
  if (hasDeputy) return 'deputy'
  if (hasNonOwner) return 'delegated'
  return 'owner'
}

/** Exact integer median in ms (`null` on empty input). */
export function medianMs(values: readonly number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1
    ? Math.round(sorted[mid]!)
    : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2)
}

/** Exact nearest-rank 90th percentile in ms (`null` on empty input). */
export function p90Ms(values: readonly number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * 0.9) - 1))
  return Math.round(sorted[idx]!)
}

/** Exact integer basis points (`0..10000`, zero float drift). */
export function ratioBps(numerator: number, denominator: number): number {
  if (denominator <= 0 || numerator <= 0) return 0
  if (numerator >= denominator) return 10_000
  return Math.round((numerator * 10_000) / denominator)
}

/** Exact integer percentage (`0..100`) rounded cleanly from integer counts. */
export function ratioPct(numerator: number, denominator: number): number {
  if (denominator <= 0 || numerator <= 0) return 0
  if (numerator >= denominator) return 100
  return Math.round((numerator * 100) / denominator)
}

/** UTC Monday 00:00:00.000Z start of the ISO week containing `timestampMs`. */
export function utcWeekStartMs(timestampMs: number): number {
  const date = new Date(timestampMs)
  const utcMidnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  const dow = new Date(utcMidnight).getUTCDay() // 0 = Sun, 1 = Mon, ...
  const daysSinceMonday = (dow + 6) % 7
  return utcMidnight - daysSinceMonday * DAY_MS
}

function isoDateUtc(timestampMs: number): string {
  return new Date(timestampMs).toISOString().slice(0, 10)
}

function effectiveTimestamp(deed: Pick<Deed, 'at' | 'said'>): number {
  return deed.said?.at ?? deed.at
}

function frictionHintFor(row: {
  protected: boolean
  approved: number
  rejected: number
  ownerOnlyCount: number
  staleWaiting: number
  medianTurnaroundMs: number | null
}): FrictionHint {
  if (row.protected) return 'protected_owner_wall'
  const decided = row.approved + row.rejected
  const rejectBps = ratioBps(row.rejected, decided)
  if (decided >= 3 && rejectBps >= 3000) return 'high_rejection_review'
  if (decided >= 5 && rejectBps <= 1000 && row.ownerOnlyCount >= Math.ceil(decided / 2)) {
    return 'delegate_or_threshold'
  }
  if (row.staleWaiting > 0 || (row.medianTurnaroundMs !== null && row.medianTurnaroundMs > SLOW_TURNAROUND_MS)) {
    return 'slow_bottleneck'
  }
  return 'healthy'
}

interface ClassifiedDeed {
  deed: Deed
  kind: ApprovalKind
  protected: boolean
  mode: DecisionMode
  effectiveAt: number
  turnaroundMs: number | null
  waitingAgeMs: number | null
}

/** Pure deterministic aggregation for the Approval Friction Meter. */
export function buildApprovalMeter(
  world: Pick<World, 'all' | 'one'>,
  options: ApprovalMeterOptions = {},
): ApprovalMeterReport {
  const window: MeterWindow = options.window ?? '30d'
  const kindFilter: ApprovalKind | null = options.kind ?? null
  const now = options.now ?? Date.now()
  const weekCount = Math.min(8, Math.max(4, Math.trunc(options.weeks ?? DEFAULT_WEEKS[window])))
  const cutoff = window === 'all' ? -Infinity : now - WINDOW_DAYS[window] * DAY_MS

  const rawDeeds = options.deeds ?? world.all('deed')
  const classifiedAll: ClassifiedDeed[] = rawDeeds.map((deed) => {
    const { kind, protected: isProtected } = classifyDeedKind(world, deed)
    const mode = decisionModeOf(world, deed)
    const effectiveAt = effectiveTimestamp(deed)
    const isHumanDecision = (deed.state === 'done' || deed.state === 'no') && mode !== 'auto_direct' && typeof deed.said?.at === 'number'
    const turnaroundMs = isHumanDecision ? Math.max(0, deed.said!.at - deed.at) : null
    const waitingAgeMs = deed.state === 'asks' ? Math.max(0, now - deed.at) : null
    return { deed, kind, protected: isProtected, mode, effectiveAt, turnaroundMs, waitingAgeMs }
  })

  const inWindowAllKinds = classifiedAll.filter((item) => window === 'all' || (item.effectiveAt >= cutoff && item.deed.at <= now))
  const availableKinds = [...new Set(inWindowAllKinds.map((item) => item.kind))].sort()
  const scoped = kindFilter ? inWindowAllKinds.filter((item) => item.kind === kindFilter) : inWindowAllKinds

  let waitingCount = 0
  let approvedCount = 0
  let rejectedCount = 0
  let withdrawnCount = 0
  let autoOrDirectCount = 0
  let ownerApprovedCount = 0
  let deputyApprovedCount = 0
  let delegatedApprovedCount = 0
  let ownerHandledCount = 0
  let deputyHandledCount = 0
  let oldestWaitingAgeMs = 0
  let staleWaitingCount = 0
  const turnarounds: number[] = []

  interface KindAccumulator {
    kind: ApprovalKind
    protected: boolean
    total: number
    waiting: number
    staleWaiting: number
    approved: number
    rejected: number
    withdrawn: number
    autoOrDirect: number
    ownerOnlyCount: number
    deputyCount: number
    turnarounds: number[]
  }
  const byKind = new Map<ApprovalKind, KindAccumulator>()

  for (const item of scoped) {
    let acc = byKind.get(item.kind)
    if (!acc) {
      acc = {
        kind: item.kind,
        protected: item.protected,
        total: 0,
        waiting: 0,
        staleWaiting: 0,
        approved: 0,
        rejected: 0,
        withdrawn: 0,
        autoOrDirect: 0,
        ownerOnlyCount: 0,
        deputyCount: 0,
        turnarounds: [],
      }
      byKind.set(item.kind, acc)
    } else if (item.protected) {
      // Conservative safety: if any record of this kind carries a protected gate, keep the row protected.
      acc.protected = true
    }

    acc.total += 1
    if (item.turnaroundMs !== null) {
      turnarounds.push(item.turnaroundMs)
      acc.turnarounds.push(item.turnaroundMs)
    }

    if (item.deed.state === 'asks') {
      waitingCount += 1
      acc.waiting += 1
      const age = item.waitingAgeMs ?? 0
      if (age > oldestWaitingAgeMs) oldestWaitingAgeMs = age
      if (age > STALE_WAITING_MS) {
        staleWaitingCount += 1
        acc.staleWaiting += 1
      }
    } else if (item.mode === 'auto_direct') {
      autoOrDirectCount += 1
      acc.autoOrDirect += 1
    } else if (item.deed.state === 'done') {
      approvedCount += 1
      acc.approved += 1
      if (item.mode === 'owner') {
        ownerApprovedCount += 1
        ownerHandledCount += 1
        acc.ownerOnlyCount += 1
      } else if (item.mode === 'deputy') {
        deputyApprovedCount += 1
        deputyHandledCount += 1
        acc.deputyCount += 1
      } else {
        delegatedApprovedCount += 1
        deputyHandledCount += 1
        acc.deputyCount += 1
      }
    } else if (item.deed.state === 'no') {
      rejectedCount += 1
      acc.rejected += 1
      if (item.mode === 'owner') {
        ownerHandledCount += 1
        acc.ownerOnlyCount += 1
      } else {
        deputyHandledCount += 1
        acc.deputyCount += 1
      }
    } else {
      withdrawnCount += 1
      acc.withdrawn += 1
    }
  }

  const totalCount = scoped.length
  const humanRequiredCount = totalCount - autoOrDirectCount
  const humanDecidedCount = approvedCount + rejectedCount
  const humanApprovalRateBps = ratioBps(humanRequiredCount, totalCount)
  const humanApprovalRatePct = ratioPct(humanRequiredCount, totalCount)
  const autoDirectRatePct = totalCount > 0 ? 100 - humanApprovalRatePct : 0
  const deputyHandledShareBps = ratioBps(deputyHandledCount, humanDecidedCount)
  const deputyHandledSharePct = ratioPct(deputyHandledCount, humanDecidedCount)

  const kinds: KindFrictionRow[] = [...byKind.values()]
    .map((acc): KindFrictionRow => {
      const medianTurnaroundMs = medianMs(acc.turnarounds)
      const p90TurnaroundMs = p90Ms(acc.turnarounds)
      const decided = acc.approved + acc.rejected
      return {
        kind: acc.kind,
        protected: acc.protected,
        total: acc.total,
        waiting: acc.waiting,
        staleWaiting: acc.staleWaiting,
        approved: acc.approved,
        rejected: acc.rejected,
        withdrawn: acc.withdrawn,
        autoOrDirect: acc.autoOrDirect,
        ownerOnlyCount: acc.ownerOnlyCount,
        deputyCount: acc.deputyCount,
        medianTurnaroundMs,
        p90TurnaroundMs,
        rejectionRatePct: ratioPct(acc.rejected, decided),
        frictionHint: frictionHintFor({
          protected: acc.protected,
          approved: acc.approved,
          rejected: acc.rejected,
          ownerOnlyCount: acc.ownerOnlyCount,
          staleWaiting: acc.staleWaiting,
          medianTurnaroundMs,
        }),
      }
    })
    .sort((a, b) => b.total - a.total || b.waiting - a.waiting || a.kind.localeCompare(b.kind))

  // Build weekly trend buckets (always 4..8 consecutive UTC weeks ending on the week of `now`).
  const currentWeekStart = utcWeekStartMs(now)
  const firstWeekStart = currentWeekStart - (weekCount - 1) * WEEK_MS
  const weeklyTrend: WeeklyTrendBucket[] = Array.from({ length: weekCount }, (_, idx) => {
    const startMs = firstWeekStart + idx * WEEK_MS
    return {
      weekStart: isoDateUtc(startMs),
      weekStartMs: startMs,
      total: 0,
      ownerHandled: 0,
      deputyOrAuto: 0,
      waiting: 0,
    }
  })
  const bucketByStart = new Map(weeklyTrend.map((b) => [b.weekStartMs, b]))
  const trendSource = kindFilter ? classifiedAll.filter((item) => item.kind === kindFilter) : classifiedAll
  for (const item of trendSource) {
    if (item.effectiveAt < firstWeekStart || item.effectiveAt > now) continue
    const bucket = bucketByStart.get(utcWeekStartMs(item.effectiveAt))
    if (!bucket) continue
    bucket.total += 1
    if (item.deed.state === 'asks') {
      bucket.waiting += 1
    } else if (item.mode === 'auto_direct' || item.mode === 'deputy' || item.mode === 'delegated') {
      bucket.deputyOrAuto += 1
    } else if (item.mode === 'owner') {
      bucket.ownerHandled += 1
    }
  }

  return {
    window,
    kindFilter,
    generatedAt: now,
    availableKinds,
    summary: {
      totalCount,
      waitingCount,
      approvedCount,
      rejectedCount,
      withdrawnCount,
      autoOrDirectCount,
      ownerApprovedCount,
      deputyApprovedCount,
      delegatedApprovedCount,
      ownerHandledCount,
      deputyHandledCount,
      humanApprovalRatePct,
      humanApprovalRateBps,
      autoDirectRatePct,
      deputyHandledSharePct,
      deputyHandledShareBps,
      medianTurnaroundMs: medianMs(turnarounds),
      p90TurnaroundMs: p90Ms(turnarounds),
      oldestWaitingAgeMs,
      staleWaitingCount,
    },
    kinds,
    weeklyTrend,
  }
}
