// uihub: siso:bos-approval-card
// One request in the approval book: what, how much, who asked and when, why, and Duyệt / Từ chối. The creator never
// approves their own request (AGENTS.md rule 2: the card explains and hides the buttons). Rejecting needs a reason the
// sender will read. Once decided it says who decided, when, and the note.
import { useId, useState } from 'react'
import { Check, X } from 'lucide-react'
import { Button, Money, StatusBadge, Textarea, formatNumber, formatVnDateTime } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './people.css'

export interface ApprovalLine {
  id: string
  /** What changes on this line: "Giá sỉ Nồi cơm 1,8L". */
  label: string
  /** Integer đồng for the line, if it is money. */
  amount?: number
}

export interface ApprovalDecision {
  verdict: 'approved' | 'rejected' | 'revoked'
  by: string
  /** ISO time of the decision. */
  at: string
  note?: string
}

/** Strict precedence: restrictive verdicts (revoked / rejected) always beat an in-flight approval. */
export function resolveDecisionPrecedence(
  current: ApprovalDecision | null | undefined,
  incoming: ApprovalDecision,
): ApprovalDecision {
  if (!current) return incoming
  const rank = (v: ApprovalDecision['verdict']) => (v === 'revoked' ? 3 : v === 'rejected' ? 2 : 1)
  if (rank(incoming.verdict) > rank(current.verdict)) return incoming
  if (rank(incoming.verdict) < rank(current.verdict)) return current
  return Date.parse(incoming.at) >= Date.parse(current.at) ? incoming : current
}

/** Segregation of duties: creator and any prior step approver cannot approve again. */
export function canApproveRequest(opts: { requestedBy: string; me: string; priorApprovers?: readonly string[] }): { allowed: boolean; reason?: 'self' | 'duplicate-approver' } {
  if (opts.me === opts.requestedBy) return { allowed: false, reason: 'self' }
  if (opts.priorApprovers?.includes(opts.me)) return { allowed: false, reason: 'duplicate-approver' }
  return { allowed: true }
}

/** Days since an ISO payout-account change, evaluated live at approval time (warns within 30 days). */
export function recentAccountChangeDays(changedAt: string | null | undefined, now: Date = new Date(), windowDays = 30): number | null {
  if (!changedAt) return null
  const ms = Date.parse(changedAt)
  if (!Number.isFinite(ms)) return null
  const days = Math.floor((now.getTime() - ms) / 86_400_000)
  return days >= 0 && days <= windowDays ? days : null
}

/** Compare only the decision-relevant keys so unrelated edits do not falsely stale an approval. */
export function hasRelevantChange<T extends Record<string, unknown>>(before: T, after: T, keys: readonly (keyof T)[]): boolean {
  return keys.some((k) => !Object.is(before[k], after[k]))
}

/** Strip fields tagged personal before projecting a workflow record into approval summaries or AI prompts. */
export function stripPersonalFields<T extends { personal?: boolean }>(fields: readonly T[]): T[] {
  return fields.filter((f) => !f.personal)
}

/** Sum only approved claims with required evidence in an open period (minor units, integer). */
export function payableClaimTotal(claims: readonly { amount: number; approved?: boolean; hasEvidence?: boolean; periodOpen?: boolean }[]): number {
  return claims.reduce((sum, c) => (c.approved && c.hasEvidence && c.periodOpen !== false ? sum + Math.trunc(c.amount) : sum), 0)
}

export interface ApprovalCardProps extends BosCommon {
  /** What is asked: "Chi 12.500.000 ₫ tiền vận chuyển". */
  title: string
  /** The kind of request in words: Phiếu chi, Đổi giá, Huỷ hoá đơn. */
  kind?: string
  /** Owning team or module name shown plainly instead of internal keys. */
  owningTeam?: string
  /** Plain overdue flag ("Overdue for review", never "SLA"). */
  overdue?: boolean
  /** Integer minor units at stake, if any. */
  amount?: number
  /** Who asked (the creator). */
  requestedBy: string
  /** ISO time it was asked. */
  requestedAt: string
  /** Optional ISO time the payee's bank account last changed; warns live if within 30 days. */
  bankChangedAt?: string
  /** Optional fixed clock for deterministic live bank-change warning evaluation. */
  now?: Date
  /** True when decision-relevant fields changed after submission (distinct from already decided). */
  stale?: boolean
  /** Audited system close for outdated requests (never recorded as a human decision). */
  onCloseOutdated?: () => void
  reason?: string
  /** Who is looking: when it is the creator, the card explains and shows no buttons. */
  me: string
  /** Optional prior approvers to prevent one person approving two steps. */
  priorApprovers?: readonly string[]
  /** The lines the request changes (drawn 50 at a time). */
  lines?: ApprovalLine[]
  /** Set once decided: who, when, approved/rejected/revoked, the note. */
  decision?: ApprovalDecision
  onApprove?: () => void
  /** Rejection with the reason typed (required). */
  onReject?: (reason: string) => void
  /** A decision is being sent. */
  busy?: boolean
}

export function ApprovalCard({
  title, kind, owningTeam, overdue, amount, requestedBy, requestedAt, bankChangedAt, now, stale, onCloseOutdated, reason, me, priorApprovers, lines = [], decision, onApprove, onReject, busy, status, why, onRetry, readOnly, className,
}: ApprovalCardProps) {
  const t = useBosT()
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')
  const win = useWindow(lines, 50)
  const hintId = useId()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('approval.label')} height={176}>
      {() => {
        const sod = canApproveRequest({ requestedBy, me, priorApprovers })
        const own = !sod.allowed
        const bankDays = !decision ? recentAccountChangeDays(bankChangedAt, now) : null
        const canDecide = !decision && !stale && !own && !readOnly && (onApprove || onReject)
        return (
          <article className={['bos bos-panel bos-approval', className].filter(Boolean).join(' ')} aria-label={title} data-verdict={decision?.verdict}>
            <header className="bos-head">
              <div className="bos-approval-what">
                {(kind || owningTeam) ? <span className="bos-sub" dir="auto">{[kind, owningTeam].filter(Boolean).join(' · ')}</span> : null}
                <h3 className="bos-title"><Trunc lines={2}>{title}</Trunc></h3>
              </div>
              {amount != null ? <Money value={amount} tone={amount < 0 ? 'auto' : 'plain'} className="bos-approval-amount" /> : null}
            </header>
            <p className="bos-sub" dir="auto">
              {t('approval.by', { who: requestedBy, when: formatVnDateTime(requestedAt) })}
              {overdue && !decision ? <> {' · '}<StatusBadge tone="warn">{t('approval.overdue')}</StatusBadge></> : null}
            </p>
            {bankDays != null ? (
              <p className="bos-approval-warn" role="alert"><StatusBadge tone="warn">{t('approval.bankChanged', { days: bankDays })}</StatusBadge></p>
            ) : null}
            {reason ? <p className="bos-approval-reason"><span className="bos-muted">{t('approval.reason')}: </span><span dir="auto">{reason}</span></p> : null}
            {lines.length ? (
              <div className="bos-approval-lines">
                <p className="bos-sub">{t('approval.lines', { count: lines.length, shown: formatNumber(lines.length) })}</p>
                <ul className="bos-list">
                  {win.shown.map((line) => (
                    <li key={line.id} className="bos-approval-line">
                      <Trunc>{line.label}</Trunc>
                      {line.amount != null ? <Money value={line.amount} tone="auto" /> : null}
                    </li>
                  ))}
                </ul>
                {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
              </div>
            ) : null}
            {decision ? (
              <div className="bos-approval-decision">
                <StatusBadge tone={decision.verdict === 'approved' ? 'ok' : 'crit'}>
                  {t(decision.verdict === 'approved' ? 'approval.approved' : 'approval.rejected', { who: decision.by, when: formatVnDateTime(decision.at) })}
                </StatusBadge>
                {decision.note ? <p className="bos-sub" dir="auto">{t('approval.note', { note: decision.note })}</p> : null}
              </div>
            ) : stale ? (
              <div className="bos-approval-decision">
                <StatusBadge tone="warn">{t('approval.stale')}</StatusBadge>
                {onCloseOutdated && !readOnly ? (
                  <Button size="sm" variant="outline" disabled={busy} onClick={onCloseOutdated}>{t('approval.closeOutdated')}</Button>
                ) : null}
              </div>
            ) : own ? (
              <p className="bos-sub bos-approval-own">{t('approval.own')}</p>
            ) : readOnly ? (
              <p className="bos-sub">{t('approval.readOnly')}</p>
            ) : canDecide ? (
              rejecting ? (
                <form className="bos-approval-reject" onSubmit={(event) => { event.preventDefault(); if (note.trim()) onReject?.(note.trim()) }}>
                  <label className="bos-approval-label">
                    <span>{t('approval.rejectReason')}</span>
                    <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} required aria-describedby={hintId} />
                  </label>
                  <p className="bos-sub" id={hintId}>{t('approval.rejectHint')}</p>
                  <div className="bos-actions">
                    <Button type="button" size="sm" variant="ghost" onClick={() => setRejecting(false)}>{t('approval.back')}</Button>
                    <Button type="submit" size="sm" variant="destructive" disabled={!note.trim() || busy}>{t('approval.rejectSend')}</Button>
                  </div>
                </form>
              ) : (
                <div className="bos-actions">
                  {onReject ? <Button size="sm" variant="outline" disabled={busy} onClick={() => setRejecting(true)}><X aria-hidden="true" />{t('approval.reject')}</Button> : null}
                  {onApprove ? <Button size="sm" disabled={busy} onClick={onApprove} aria-busy={busy || undefined}><Check aria-hidden="true" />{busy ? t('approval.busy') : t('approval.approve')}</Button> : null}
                </div>
              )
            ) : null}
          </article>
        )
      }}
    </BosFrame>
  )
}
