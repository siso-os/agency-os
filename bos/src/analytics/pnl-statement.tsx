// uihub: siso:bos-pnl-statement
// A profit and loss statement as rows a CEO reads top to bottom: income, costs, subtotals and the result, each with its
// amount, its share of revenue and a waterfall bar that starts where the running total stood. The kit's Waterfall is a
// chart for a dashboard tile; this is the statement itself. Loss in the crit ink. Costs are CEO-only: `hidden` masks
// cost lines and the subtotals they would reveal with the kit's <Money hidden>.
// Also exports exact BigInt string ledger helpers (no 2^53 overflow), strict reconciliation guards, payout balance
// conservation, and per-entry dual-source reconciliation.
import { Money } from '@siso-blocks/ui'
import { BosFrame, Trunc, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './analytics.css'

export interface PnlLine {
  id: string
  label: string
  /** Whole minor units of the host currency. Income and cost positive (cost is subtracted); subtotal/total signed. */
  value: number
  kind: 'income' | 'cost' | 'subtotal' | 'total'
}

export interface PnlStatementProps extends BosCommon {
  lines: PnlLine[]
  /** The viewer may not see costs: cost lines and subtotals are masked, never zero. */
  hidden?: boolean
}

const STRICT_INT = /^-?\d+$/

function parseExactBigInt(value: unknown, label: string): bigint {
  if (typeof value === 'bigint') return value
  if (typeof value === 'string') {
    if (!STRICT_INT.test(value)) throw new RangeError(`${label}: expected a strict integer string, got '${value}'`)
    return BigInt(value)
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value) || !Number.isSafeInteger(value)) {
      throw new RangeError(`${label}: expected a safe integer, got ${String(value)}`)
    }
    return BigInt(value)
  }
  throw new RangeError(`${label}: expected an integer string or bigint, got ${String(value)}`)
}

/** Sums ledger entries using BigInt and returns an exact decimal string so totals past 2^53 never lose precision. */
export function sumBigIntLedger(entries: readonly (string | bigint | number)[]): string {
  let sum = 0n
  for (let i = 0; i < entries.length; i++) sum += parseExactBigInt(entries[i], `entries[${i}]`)
  return sum.toString()
}

/** Computes running cash-book balances from an exact opening balance string and signed deltas using BigInt. */
export function runningBalanceStrings(opening: string | bigint | number, deltas: readonly (string | bigint | number)[]): string[] {
  let bal = parseExactBigInt(opening, 'opening')
  return deltas.map((delta, i) => {
    bal += parseExactBigInt(delta, `deltas[${i}]`)
    return bal.toString()
  })
}

/**
 * Reconciles two aggregate totals given as strict integer strings.
 * Throws immediately on missing, invalid, NaN or fractional values rather than reporting false zero drift.
 */
export function reconcileTotals(expected: unknown, actual: unknown): { drift: string; ok: boolean } {
  const e = parseExactBigInt(expected, 'expected')
  const a = parseExactBigInt(actual, 'actual')
  const drift = a - e
  return { drift: drift.toString(), ok: drift === 0n }
}

/**
 * Exact BigInt payout breakdown: remaining = gross - deductions + adjustments - paid.
 * Reports whether the business owes the person or vice versa, never positive owed both ways.
 */
export function payoutBalance(input: {
  gross: string | bigint | number
  deductions?: string | bigint | number
  adjustments?: string | bigint | number
  paid?: string | bigint | number
}): { remaining: string; owedBy: 'business' | 'person' | 'none'; owedToPerson: string; owedToBusiness: string } {
  const gross = parseExactBigInt(input.gross, 'gross')
  const deductions = parseExactBigInt(input.deductions ?? 0n, 'deductions')
  const adjustments = parseExactBigInt(input.adjustments ?? 0n, 'adjustments')
  const paid = parseExactBigInt(input.paid ?? 0n, 'paid')
  const remaining = gross - deductions + adjustments - paid
  return {
    remaining: remaining.toString(),
    owedBy: remaining > 0n ? 'business' : remaining < 0n ? 'person' : 'none',
    owedToPerson: remaining > 0n ? remaining.toString() : '0',
    owedToBusiness: remaining < 0n ? (-remaining).toString() : '0',
  }
}

export interface ReconEntry {
  id: string
  amount: string | bigint | number
  kind?: 'payment' | 'refund'
}

/**
 * Dual-source reconciliation per entry ID before summing, so offsetting +10 / -10 errors are BOTH flagged
 * and duplicate refund IDs are caught.
 */
export function reconcileEntries(sourceA: readonly ReconEntry[], sourceB: readonly ReconEntry[]): {
  ok: boolean
  mismatches: { id: string; a: string | null; b: string | null; drift: string | null }[]
  duplicateRefundIds: string[]
} {
  const duplicateRefundIds = new Set<string>()
  const index = (rows: readonly ReconEntry[], label: string) => {
    const map = new Map<string, bigint>()
    for (const row of rows) {
      const amount = parseExactBigInt(row.amount, `${label}[${row.id}]`)
      if (map.has(row.id)) {
        if (row.kind === 'refund') duplicateRefundIds.add(row.id)
      } else {
        map.set(row.id, amount)
      }
    }
    return map
  }
  const mapA = index(sourceA, 'sourceA')
  const mapB = index(sourceB, 'sourceB')
  const allIds = new Set([...mapA.keys(), ...mapB.keys()])
  const mismatches: { id: string; a: string | null; b: string | null; drift: string | null }[] = []
  for (const id of allIds) {
    const a = mapA.get(id)
    const b = mapB.get(id)
    if (a === undefined || b === undefined) {
      mismatches.push({ id, a: a?.toString() ?? null, b: b?.toString() ?? null, drift: null })
    } else if (a !== b) {
      mismatches.push({ id, a: a.toString(), b: b.toString(), drift: (b - a).toString() })
    }
  }
  return { ok: mismatches.length === 0 && duplicateRefundIds.size === 0, mismatches, duplicateRefundIds: [...duplicateRefundIds] }
}

interface Bar { start: number; end: number }

/** Where each line's bar starts and ends on the running total (subtotals and totals start at 0). */
export function waterfall(lines: readonly PnlLine[]): Bar[] {
  let running = 0
  return lines.map((line) => {
    if (line.kind === 'income') { const bar = { start: running, end: running + line.value }; running = bar.end; return bar }
    if (line.kind === 'cost') { const bar = { start: running, end: running - line.value }; running = bar.end; return bar }
    running = line.value
    return { start: 0, end: line.value }
  })
}

export function PnlStatement({ lines, hidden, status, why, onRetry, className }: PnlStatementProps) {
  const t = useBosT()
  const effective = status == null || status === 'ready' ? (lines.length ? status : 'empty') : status
  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('pnl.label')} height={40 * Math.min(8, Math.max(lines.length, 4)) + 36}>
      {() => {
        const bars = waterfall(lines)
        const lo = Math.min(0, ...bars.flatMap((bar) => [bar.start, bar.end]))
        const hi = Math.max(0, ...bars.flatMap((bar) => [bar.start, bar.end]))
        const span = hi - lo || 1
        const revenue = lines.filter((line) => line.kind === 'income').reduce((sum, line) => sum + line.value, 0)
        return (
          <div className={['bos bos-pnl', className].filter(Boolean).join(' ')}>
            <table className="bos-table">
              <caption className="sr-only">{t('pnl.caption')}</caption>
              <thead><tr><th scope="col">{t('pnl.line')}</th><th scope="col" data-num="">{t('pnl.amount')}</th><th scope="col" data-num="" className="bos-pnl-share">{t('pnl.share')}</th><th scope="col" className="bos-pnl-barcol"><span className="sr-only">{t('pnl.caption')}</span></th></tr></thead>
              <tbody>
                {lines.map((line, i) => {
                  const masked = hidden && (line.kind === 'cost' || line.kind === 'subtotal')
                  const bar = bars[i]!
                  const from = (Math.min(bar.start, bar.end) - lo) / span
                  const size = Math.abs(bar.end - bar.start) / span
                  const signed = line.kind === 'cost' ? -line.value : line.value
                  const loss = (line.kind === 'total' || line.kind === 'subtotal') && line.value < 0
                  return (
                    <tr key={line.id} data-kind={line.kind} data-loss={loss || undefined}>
                      <th scope="row"><Trunc>{line.label}</Trunc>{line.kind === 'total' ? <span className="sr-only"> {loss ? t('pnl.loss') : t('pnl.profit')}</span> : null}</th>
                      <td data-num="">{masked ? <Money value={0} hidden /> : <Money value={signed} tone={loss ? 'auto' : line.kind === 'cost' ? 'muted' : 'plain'} />}</td>
                      <td data-num="" className="bos-muted bos-pnl-share">{masked || !revenue ? '—' : formatPct(signed / Math.abs(revenue), 1)}</td>
                      <td className="bos-pnl-barcol" aria-hidden="true">
                        {masked ? null : <span className="bos-pnl-track"><span className="bos-pnl-bar" data-kind={line.kind} data-loss={loss || undefined} style={{ insetInlineStart: `${from * 100}%`, inlineSize: `${Math.max(size * 100, 0.5)}%` }} /></span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
      }}
    </BosFrame>
  )
}
