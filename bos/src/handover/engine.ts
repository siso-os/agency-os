// origin: siso build (handover). Pure engines for handing work to AI helpers:
// queue ranking, dry-run splits, limit-change diffs, expiry & partial undo, number fact-checking, log filtering.
// All money amounts are whole minor units (integers).

export type HandoverTier = 'auto' | 'manager' | 'owner'

// ---------------- 1. Owner queue ("Only you can") ----------------

export interface QueueItem {
  id: string
  title: string
  /** What kind of decision: refund, invoice, clause, lease, etc. */
  kind: string
  /** Who or what is waiting on this decision. */
  blocks: string
  /** Whole days waited (0 = today, 3 = 3 days). */
  daysWaiting: number
  /** Past its due date/time. */
  overdue?: boolean
  /** Money at stake in whole minor units (integer, >= 0). */
  amountMinor?: number | null
  /** Optional trade or source label. */
  source?: string
  /** Optional version for optimistic conflict detection. */
  version?: string
  /** Optional one-line reason it needs the owner. */
  note?: string
}

export interface UnreadableSource {
  id: string
  name: string
  reason: string
}

export interface HandoverMeterWeek {
  manualCount: number
  helperCount: number
  /** Previous week counts for honest delta comparison. */
  prevManualCount?: number
  prevHelperCount?: number
  /** The single job most worth handing over next. */
  nextCandidate?: {
    id: string
    name: string
    weeklyCount: number
    minutesSaved?: number
  }
}

/** Rank owner queue: overdue first, then oldest (highest daysWaiting), then dearest (highest amountMinor), then id. */
export function rankOwnerQueue<T extends QueueItem>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const overdueDiff = (a.overdue ? 0 : 1) - (b.overdue ? 0 : 1)
    if (overdueDiff !== 0) return overdueDiff
    if (b.daysWaiting !== a.daysWaiting) return b.daysWaiting - a.daysWaiting
    const aAmt = a.amountMinor ?? -1
    const bAmt = b.amountMinor ?? -1
    if (bAmt !== aAmt) return bAmt - aAmt
    return a.id.localeCompare(b.id)
  })
}

/** Honest queue totals. Returns null (never 0) when the queue itself is unreadable. */
export function ownerQueueSummary(
  items: readonly QueueItem[] | null | undefined,
  unreadableSources: readonly UnreadableSource[] = [],
): {
  knownCount: number | null
  overdueCount: number | null
  totalAtStakeMinor: number | null
  hasBlindSpots: boolean
  isTrulyClear: boolean
} {
  if (items == null) {
    return {
      knownCount: null,
      overdueCount: null,
      totalAtStakeMinor: null,
      hasBlindSpots: true,
      isTrulyClear: false,
    }
  }
  const hasBlindSpots = unreadableSources.length > 0
  let totalMinor = 0
  let hasMoney = false
  let overdueCount = 0
  for (const item of items) {
    if (item.overdue) overdueCount++
    if (typeof item.amountMinor === 'number' && Number.isFinite(item.amountMinor)) {
      totalMinor += Math.round(item.amountMinor)
      hasMoney = true
    }
  }
  return {
    knownCount: items.length,
    overdueCount,
    totalAtStakeMinor: hasMoney ? totalMinor : null,
    hasBlindSpots,
    isTrulyClear: !hasBlindSpots && items.length === 0,
  }
}

/** Manual vs helper work share for the week, plus delta vs previous week. */
export function handoverMeterSummary(week: HandoverMeterWeek): {
  total: number
  manualCount: number
  helperCount: number
  helperShare: number | null
  prevHelperShare: number | null
  deltaPctPoints: number | null
} {
  const manual = Math.max(0, Math.round(week.manualCount))
  const helper = Math.max(0, Math.round(week.helperCount))
  const total = manual + helper
  const helperShare = total > 0 ? helper / total : null
  const prevHas = week.prevManualCount != null && week.prevHelperCount != null
  const prevTotal = prevHas ? Math.max(0, Math.round(week.prevManualCount!)) + Math.max(0, Math.round(week.prevHelperCount!)) : 0
  const prevHelperShare = prevHas && prevTotal > 0 ? Math.max(0, Math.round(week.prevHelperCount!)) / prevTotal : null
  const deltaPctPoints = helperShare != null && prevHelperShare != null
    ? Math.round((helperShare - prevHelperShare) * 100)
    : null
  return { total, manualCount: manual, helperCount: helper, helperShare, prevHelperShare, deltaPctPoints }
}

// ---------------- 2. Dry run ("What would have happened") ----------------

export interface DryRunLimits {
  /** Max amount per action in whole minor units (integer). */
  perActionMinor: number
  /** Max daily total in whole minor units (integer). */
  dailyMinor?: number
  /** Max % drift from usual price (0..100). */
  priceDriftPct?: number
}

export type DryRunVerdict = 'done' | 'ask' | 'inactive'

export interface DryRunJudgement {
  outcome: DryRunVerdict
  /** Why it would ask (or why inactive). */
  reason?: string
  /** What a human actually did on this historical row, for accuracy comparison. */
  actual?: DryRunVerdict
}

export interface DryRunRow {
  id: string
  label: string
  amountMinor?: number
  date?: string
  /** Human ground truth if known. */
  actual?: DryRunVerdict
  detail?: string
}

export interface DryRunReasonGroup<R extends DryRunRow = DryRunRow> {
  reason: string
  count: number
  rows: R[]
}

export interface DryRunResult<R extends DryRunRow = DryRunRow> {
  total: number
  activeTotal: number
  done: R[]
  ask: R[]
  inactive: R[]
  wrong: R[]
  reasons: DryRunReasonGroup<R>[]
  /** Rounded integer percent of active rows finished alone (null when 0 active rows). */
  autoDonePct: number | null
  /** Count of rows that had human ground truth for comparison. */
  comparedCount: number
}

/** Pure dry-run evaluator: runs judge(row, limits) across historical rows and groups outcomes. */
export function splitDryRun<R extends DryRunRow>(
  rows: readonly R[],
  limits: DryRunLimits,
  judge: (row: R, limits: DryRunLimits) => DryRunJudgement,
): DryRunResult<R> {
  const done: R[] = []
  const ask: R[] = []
  const inactive: R[] = []
  const wrong: R[] = []
  const reasonMap = new Map<string, R[]>()
  let comparedCount = 0

  for (const row of rows) {
    const verdict = judge(row, limits)
    if (verdict.outcome === 'done') done.push(row)
    else if (verdict.outcome === 'inactive') inactive.push(row)
    else {
      ask.push(row)
      const key = (verdict.reason ?? 'unspecified').trim() || 'unspecified'
      const list = reasonMap.get(key)
      if (list) list.push(row)
      else reasonMap.set(key, [row])
    }
    const truth = verdict.actual ?? row.actual
    if (truth != null) {
      comparedCount++
      if (truth !== verdict.outcome) wrong.push(row)
    }
  }

  const reasons: DryRunReasonGroup<R>[] = [...reasonMap.entries()]
    .map(([reason, grouped]) => ({ reason, count: grouped.length, rows: grouped }))
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason))

  const activeTotal = done.length + ask.length
  const autoDonePct = activeTotal > 0 ? Math.round((done.length / activeTotal) * 100) : null

  return {
    total: rows.length,
    activeTotal,
    done,
    ask,
    inactive,
    wrong,
    reasons,
    autoDonePct,
    comparedCount,
  }
}

// ---------------- 3. AI limits ("Who decides") ----------------

export interface LimitRule {
  id: string
  /** Work kind name in the business's own words, e.g. "Refunds", "Draft reminders". */
  name: string
  /** Unit noun for plain-language impact, e.g. "refunds", "invoices". */
  unit: string
  tier: HandoverTier
  /** True when the rule moves money and exposes per-action/daily/drift bounds. */
  isMoney?: boolean
  perActionMinor?: number
  dailyMinor?: number
  priceDriftPct?: number
  /** When set, the owner may NEVER hand this over — shown locked with this reason. */
  lockedReason?: string
  /** Last week's count for plain-language preview. */
  sampleTotal?: number
}

export interface LimitImpact {
  newlyAuto: number
  newlyManual: number
  total: number
  unchanged: number
}

/** Compare how many historical rows shift between auto and asking when a rule's limits change. */
export function compareLimitChange<R extends DryRunRow>(
  rows: readonly R[],
  before: DryRunLimits,
  after: DryRunLimits,
  judge: (row: R, limits: DryRunLimits) => DryRunJudgement,
): LimitImpact {
  let newlyAuto = 0
  let newlyManual = 0
  let unchanged = 0
  for (const row of rows) {
    const prev = judge(row, before).outcome
    const next = judge(row, after).outcome
    if (prev !== 'done' && next === 'done') newlyAuto++
    else if (prev === 'done' && next !== 'done') newlyManual++
    else unchanged++
  }
  return { newlyAuto, newlyManual, total: rows.length, unchanged }
}

/** The same for a whole rule: work that is not left to the helper stops to ask, whatever its limits say. */
export function compareRuleChange<R extends DryRunRow>(rows: readonly R[], before: LimitRule, after: LimitRule, judge: (row: R, limits: DryRunLimits) => DryRunJudgement): LimitImpact {
  const alone = (row: R, rule: LimitRule) => rule.tier === 'auto' && judge(row, { perActionMinor: rule.perActionMinor ?? 0, dailyMinor: rule.dailyMinor, priceDriftPct: rule.priceDriftPct }).outcome === 'done'
  let newlyAuto = 0, newlyManual = 0
  for (const row of rows) { const was = alone(row, before), is = alone(row, after); if (!was && is) newlyAuto++; else if (was && !is) newlyManual++ }
  return { newlyAuto, newlyManual, total: rows.length, unchanged: rows.length - newlyAuto - newlyManual }
}

/** Format whole-second duration as m:ss (e.g. 9:05, 0:08). */
export function formatCountdownMs(ms: number): string {
  const safe = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

// ---------------- 4. Action card (expiry, partial undo, checkNumbers) ----------------

export interface ActionExpiryState {
  remainingMs: number
  expired: boolean
  urgent: boolean
  label: string
}

/** Deterministic expiry calculation for a helper's proposal card. */
export function actionExpiryState(expiresAtMs: number | undefined, nowMs: number): ActionExpiryState {
  if (expiresAtMs == null || !Number.isFinite(expiresAtMs)) {
    return { remainingMs: Infinity, expired: false, urgent: false, label: '—' }
  }
  const remainingMs = Math.max(0, expiresAtMs - nowMs)
  const expired = nowMs >= expiresAtMs
  return {
    remainingMs,
    expired,
    urgent: !expired && remainingMs <= 60_000,
    label: expired ? '0:00' : formatCountdownMs(remainingMs),
  }
}

export interface ActionUndoState {
  remainingMs: number
  canUndo: boolean
  label: string
}

/** Deterministic undo window state after an action is executed. */
export function actionUndoState(undoUntilMs: number | undefined, nowMs: number): ActionUndoState {
  if (undoUntilMs == null || !Number.isFinite(undoUntilMs)) {
    return { remainingMs: 0, canUndo: false, label: '0:00' }
  }
  const remainingMs = Math.max(0, undoUntilMs - nowMs)
  const canUndo = remainingMs > 0
  return { remainingMs, canUndo, label: canUndo ? formatCountdownMs(remainingMs) : '0:00' }
}

export interface ActionAffectedItem {
  id: string
  label: string
  /** If someone else changed this item since the helper acted, set the reason. */
  movedReason?: string
}

export interface PartialUndoResult<I extends ActionAffectedItem = ActionAffectedItem> {
  status: 'undone' | 'partial' | 'blocked' | 'empty'
  reverted: I[]
  skipped: { item: I; reason: string }[]
}

/** Pure split of which items can be reverted vs skipped because they moved on. */
export function computePartialUndo<I extends ActionAffectedItem>(items: readonly I[]): PartialUndoResult<I> {
  if (!items.length) return { status: 'empty', reverted: [], skipped: [] }
  const reverted: I[] = []
  const skipped: { item: I; reason: string }[] = []
  for (const item of items) {
    if (item.movedReason && item.movedReason.trim()) {
      skipped.push({ item, reason: item.movedReason.trim() })
    } else {
      reverted.push(item)
    }
  }
  const status = skipped.length === 0 ? 'undone' : reverted.length === 0 ? 'blocked' : 'partial'
  return { status, reverted, skipped }
}

export interface NumberCheckToken {
  raw: string
  start: number
  end: number
  value: number
  matched: boolean
}

export interface NumberCheckResult {
  ok: boolean
  tokens: NumberCheckToken[]
  unmatched: string[]
}

const NUMBER_TOKEN_RE = /(?:[$€£₫]\s*)?\d[\d.,]*(?:\s*(?:%|k|m|đ|₫|vnd|usd))?/gi
const DATE_KEY_RE = /(date|time|at|day|month|year|id|version|phone|zip|postcode|code)$/i

function parseNumericToken(raw: string): number[] {
  const trimmed = raw.trim().toLowerCase()
  const isPct = trimmed.endsWith('%')
  const cleaned = trimmed
    .replace(/^[$€£₫]\s*/, '')
    .replace(/\s*(?:%|vnd|usd|đ|₫)$/, '')
  const mult = cleaned.endsWith('m') ? 1_000_000 : cleaned.endsWith('k') ? 1_000 : 1
  const body = cleaned.replace(/[km]$/, '')
  const candidates = new Set<number>()

  // Handle dot-thousands like 450.000 or comma-thousands like 1,250.50
  if (/^\d{1,3}(?:\.\d{3})+$/.test(body)) {
    const n = Number(body.replace(/\./g, '')) * mult
    if (Number.isFinite(n)) candidates.add(n)
  } else if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(body)) {
    const n = Number(body.replace(/,/g, '')) * mult
    if (Number.isFinite(n)) candidates.add(n)
  } else {
    const dot = Number(body.replace(/,/g, '.')) * mult
    if (Number.isFinite(dot)) candidates.add(dot)
    const stripped = Number(body.replace(/[.,]/g, '')) * mult
    if (Number.isFinite(stripped)) candidates.add(stripped)
  }

  // Also allow minor-units matching (e.g., $12.50 -> 1250 minor units) when decimals exist
  const out: number[] = []
  for (const n of candidates) {
    out.push(n)
    if (!isPct && body.includes('.') && !/^\d{1,3}(?:\.\d{3})+$/.test(body)) {
      out.push(Math.round(n * 100))
    }
  }
  return out
}

function collectFactNumbers(facts: unknown, target: Set<number>, depth = 0): void {
  if (depth > 6 || facts == null) return
  if (typeof facts === 'number' && Number.isFinite(facts)) {
    target.add(Math.abs(facts))
    target.add(facts)
    return
  }
  if (Array.isArray(facts)) {
    for (const item of facts) collectFactNumbers(item, target, depth + 1)
    return
  }
  if (typeof facts === 'object') {
    for (const [k, v] of Object.entries(facts as Record<string, unknown>)) {
      if (DATE_KEY_RE.test(k)) continue
      collectFactNumbers(v, target, depth + 1)
    }
  }
}

/**
 * Deterministic number checker: verifies every number in a helper's sentence against structured facts.
 * Unmatched numbers are returned with exact character offsets so the UI marks them rather than hiding them.
 */
export function checkNumbers(text: string, facts: Record<string, unknown> | readonly number[]): NumberCheckResult {
  const known = new Set<number>()
  collectFactNumbers(facts, known)

  const tokens: NumberCheckToken[] = []
  const unmatched: string[] = []
  const re = new RegExp(NUMBER_TOKEN_RE.source, 'gi')
  let match: RegExpExecArray | null
  while ((match = re.exec(text)) !== null) {
    const raw = match[0]
    const start = match.index
    const end = start + raw.length
    // Ignore digits embedded directly inside word/code tokens like "ORD-1042" or "v2"
    const prev = start > 0 ? text[start - 1]! : ' '
    const next = end < text.length ? text[end]! : ' '
    if (/[A-Za-z_-]/.test(prev) || /[A-Za-z]/.test(next)) continue

    const parsed = parseNumericToken(raw)
    if (!parsed.length) continue
    const matched = parsed.some((n) => known.has(n) || known.has(Math.abs(n)))
    tokens.push({ raw, start, end, value: parsed[0]!, matched })
    if (!matched) unmatched.push(raw)
  }

  return { ok: unmatched.length === 0, tokens, unmatched }
}

// ---------------- 5. Helper log ("What my helper did") ----------------

export type HelperLogOutcome = 'done' | 'undone' | 'partial' | 'refused' | 'failed' | 'stale'

export interface HelperLogEntry {
  id: string
  /** Helper name, e.g. "Returns helper". */
  helper: string
  /** ISO date YYYY-MM-DD (used for day grouping). */
  day: string
  /** Time string "14:20". */
  time: string
  /** One-line summary of the act. */
  summary: string
  outcome: HelperLogOutcome
  /** Cost in whole minor units (integer, >= 0). */
  costMinor: number
  /** Confidence 0..1 (optional). */
  confidence?: number | null
  /** Who allowed it: "Auto rule", "Owner", manager name. */
  allowedBy: string
  /** ISO or ms timestamp when undo expires. */
  undoUntilMs?: number
  /** Optional items affected for partial undo. */
  items?: ActionAffectedItem[]
}

export interface StaleProposal {
  id: string
  title: string
  helper: string
  reason: string
  canClose: boolean
  cannotCloseReason?: string
}

export interface HelperLogFilter {
  helper?: string
  outcome?: HelperLogOutcome | 'all'
}

export function filterHelperLog<E extends HelperLogEntry>(entries: readonly E[], filter: HelperLogFilter): E[] {
  return entries.filter((entry) => {
    if (filter.helper && filter.helper !== 'all' && entry.helper !== filter.helper) return false
    if (filter.outcome && filter.outcome !== 'all' && entry.outcome !== filter.outcome) return false
    return true
  })
}

export interface HelperLogDayGroup<E extends HelperLogEntry = HelperLogEntry> {
  day: string
  totalCostMinor: number
  entries: E[]
}

export function groupHelperLogByDay<E extends HelperLogEntry>(entries: readonly E[]): HelperLogDayGroup<E>[] {
  const byDay = new Map<string, E[]>()
  for (const entry of entries) {
    const list = byDay.get(entry.day)
    if (list) list.push(entry)
    else byDay.set(entry.day, [entry])
  }
  return [...byDay.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([day, list]) => ({
      day,
      totalCostMinor: list.reduce((sum, e) => sum + Math.round(e.costMinor), 0),
      entries: list,
    }))
}

export interface CloseStaleResult {
  closedIds: string[]
  remaining: StaleProposal[]
  firstReason: string | null
}

/** Deterministic bulk close outcome for stale proposals: reports honestly which stayed and why. */
export function closeStaleProposals(items: readonly StaleProposal[]): CloseStaleResult {
  const closedIds: string[] = []
  const remaining: StaleProposal[] = []
  for (const item of items) {
    if (item.canClose) closedIds.push(item.id)
    else remaining.push(item)
  }
  return {
    closedIds,
    remaining,
    firstReason: remaining[0]?.cannotCloseReason ?? remaining[0]?.reason ?? null,
  }
}
