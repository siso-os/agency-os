// origin: siso build (kit2-running)
// Pure timesheet and pay-period rules: 24h daily cap, half-up integer money math, rate freeze on submit, unlock on reject.
import { transitionState, type TransitionTable } from '../ops/guards.ts'

export const MAX_DAY_HOURS = 24

export type PayPeriodState = 'draft' | 'submitted' | 'approved' | 'paid'
export type PayPeriodCommand = 'submit' | 'approve' | 'reject' | 'pay'

export const PAY_PERIOD_TRANSITIONS: TransitionTable<PayPeriodState, PayPeriodCommand> = {
  draft: { submit: 'submitted' },
  submitted: { approve: 'approved', reject: 'draft' },
  approved: { pay: 'paid' },
}

export interface TimesheetDay {
  id: string
  /** YYYY-MM-DD */
  day: string
  hours: number
  note?: string
}

export interface PaySnapshot {
  /** Whole minor units per hour (integer). */
  ratePerHour: number
  /** Commission in basis points (100 bps = 1%). */
  commissionBps: number
  /** Total hours summed across the period (e.g. 40.5). */
  totalHours: number
  /** Sales base in whole minor units (optional, for commission). */
  salesBase: number
  /** Frozen pay total in whole minor units (integer, half-up rounded). */
  totalMinor: number
  frozenAt: string
}

export interface PayPeriod {
  id: string
  personId: string
  personName: string
  /** e.g. "2026-12-21" */
  weekStart: string
  state: PayPeriodState
  days: readonly TimesheetDay[]
  /** Sales base in whole minor units (integer) for commission calculation. */
  salesBase?: number
  /** Frozen snapshot captured when submitted. Cleared only if rejected back to draft. */
  frozen?: PaySnapshot | null
  /** Last rejection reason when sent back. */
  rejectReason?: string | null
  rejectedAt?: string | null
}

/** Round half-up to nearest integer (safe for non-negative and negative numbers). */
export function roundHalfUp(numerator: number, denominator: number): number {
  if (denominator === 0) return 0
  const sign = (numerator < 0) !== (denominator < 0) ? -1 : 1
  const n = Math.abs(numerator)
  const d = Math.abs(denominator)
  return sign * Math.floor((n * 2 + d) / (d * 2))
}

/** Compute integer minor-unit pay from hours (rounded to 100ths), rate/hour, and commission bps. */
export function computePeriodPay(
  days: readonly TimesheetDay[],
  ratePerHour: number,
  commissionBps = 0,
  salesBase = 0,
): { totalHours: number; basePay: number; commissionPay: number; totalMinor: number } {
  const hundredths = days.reduce((sum, d) => sum + Math.round(d.hours * 100), 0)
  const basePay = roundHalfUp(hundredths * ratePerHour, 100)
  const commissionPay = roundHalfUp(salesBase * commissionBps, 10_000)
  return {
    totalHours: hundredths / 100,
    basePay,
    commissionPay,
    totalMinor: basePay + commissionPay,
  }
}

export type HoursCheck =
  | { ok: true }
  | { ok: false; code: 400; reason: string; day: string; hours: number }

/** Refuse any single daily line above 24 hours (including legacy rows like 199.98) or negative/NaN hours. */
export function validateDayHours(hours: number, day = ''): HoursCheck {
  if (!Number.isFinite(hours)) return { ok: false, code: 400, reason: 'Hours must be a valid number.', day, hours }
  if (hours < 0) return { ok: false, code: 400, reason: 'Hours cannot be negative.', day, hours }
  if (hours > MAX_DAY_HOURS) {
    return { ok: false, code: 400, reason: `${hours}h exceeds the 24-hour daily maximum.`, day, hours }
  }
  return { ok: true }
}

/** Validate both individual rows and combined daily totals across a timesheet. */
export function checkTimesheetDays(days: readonly TimesheetDay[]): HoursCheck[] {
  const errors: HoursCheck[] = []
  const byDay = new Map<string, number>()
  for (const row of days) {
    const check = validateDayHours(row.hours, row.day)
    if (!check.ok) errors.push(check)
    const next = (byDay.get(row.day) ?? 0) + (Number.isFinite(row.hours) ? row.hours : 0)
    byDay.set(row.day, next)
  }
  for (const [day, sum] of byDay) {
    if (sum > MAX_DAY_HOURS) {
      if (!errors.some((e) => !e.ok && e.day === day && e.hours === sum)) {
        errors.push({ ok: false, code: 400, reason: `Combined total ${sum.toFixed(2)}h on ${day} exceeds 24 hours.`, day, hours: sum })
      }
    }
  }
  return errors
}

/** Return the pay total to show/settle: frozen snapshot after submit, live rate while draft. */
export function effectivePayTotal(period: PayPeriod, liveRatePerHour: number, liveCommissionBps = 0): {
  totalMinor: number
  ratePerHour: number
  commissionBps: number
  totalHours: number
  frozen: boolean
} {
  if (period.frozen && period.state !== 'draft') {
    return {
      totalMinor: period.frozen.totalMinor,
      ratePerHour: period.frozen.ratePerHour,
      commissionBps: period.frozen.commissionBps,
      totalHours: period.frozen.totalHours,
      frozen: true,
    }
  }
  const calc = computePeriodPay(period.days, liveRatePerHour, liveCommissionBps, period.salesBase ?? 0)
  return {
    totalMinor: calc.totalMinor,
    ratePerHour: liveRatePerHour,
    commissionBps: liveCommissionBps,
    totalHours: calc.totalHours,
    frozen: false,
  }
}

export type PayPeriodResult =
  | { ok: true; period: PayPeriod }
  | { ok: false; code: 400 | 409; reason: string }

/** Submit a week: refuses any day over 24h, checks transition table, and freezes the current rate and total. */
export function submitPayPeriod(
  period: PayPeriod,
  ratePerHour: number,
  commissionBps: number,
  submittedAt: string,
): PayPeriodResult {
  const step = transitionState(PAY_PERIOD_TRANSITIONS, period.state, 'submit')
  if (!step.ok) return step
  const errors = checkTimesheetDays(period.days)
  if (errors.length) {
    const first = errors[0]!
    return { ok: false, code: 400, reason: first.ok ? 'Invalid hours.' : first.reason }
  }
  const salesBase = period.salesBase ?? 0
  const calc = computePeriodPay(period.days, ratePerHour, commissionBps, salesBase)
  return {
    ok: true,
    period: {
      ...period,
      state: step.state,
      rejectReason: null,
      rejectedAt: null,
      frozen: {
        ratePerHour,
        commissionBps,
        totalHours: calc.totalHours,
        salesBase,
        totalMinor: calc.totalMinor,
        frozenAt: submittedAt,
      },
    },
  }
}

/** Reject a submitted week back to draft with a mandatory reason, unlocking rate recalculation. */
export function rejectPayPeriod(period: PayPeriod, reason: string, rejectedAt: string): PayPeriodResult {
  const trimmed = reason.trim()
  if (!trimmed) return { ok: false, code: 400, reason: 'A rejection reason is required.' }
  const step = transitionState(PAY_PERIOD_TRANSITIONS, period.state, 'reject')
  if (!step.ok) return step
  return {
    ok: true,
    period: {
      ...period,
      state: step.state,
      frozen: null,
      rejectReason: trimmed,
      rejectedAt,
    },
  }
}

/** Approve a submitted week (keeps its frozen rate untouched). */
export function approvePayPeriod(period: PayPeriod): PayPeriodResult {
  const step = transitionState(PAY_PERIOD_TRANSITIONS, period.state, 'approve')
  if (!step.ok) return step
  const errors = checkTimesheetDays(period.days)
  if (errors.length) {
    const first = errors[0]!
    return { ok: false, code: 400, reason: first.ok ? 'Invalid hours.' : first.reason }
  }
  return { ok: true, period: { ...period, state: step.state } }
}
