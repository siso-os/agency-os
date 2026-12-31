// uihub: siso:bos-agent-proposal
// An agent proposes one action and a person decides. Shows who proposed what and when, why, how sure it is
// (ConfidenceMeter), what records it will touch, what it changes (ChangeApproval, read-only), money moved, hidden
// cost/debt count, expiry & live-snapshot check, undo after approval, and "Run again" if an approved action failed.
// Shape from ai-elements:confirmation (Apache-2.0) and OracleActionCard pattern.
import { Bot, Check, Copy, EyeOff, Pencil, RotateCcw, Undo2, X } from 'lucide-react'
import { Button, Money, StatusBadge, formatVnDateTime } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { ConfidenceMeter } from './confidence-meter.tsx'
import { ChangeApproval, type FieldChange } from './change-approval.tsx'
import { canConfirmProposal } from './guards.ts'
import './ai.css'

export interface ProposalDecision {
  verdict: 'approved' | 'rejected' | 'expired' | 'approved_failed'
  /** The person who decided (absent for expired). */
  by?: string
  /** ISO time. */
  at: string
  note?: string
}

export interface AgentProposalProps extends BosCommon {
  /** The agent's name: Trợ lý kho, Trợ lý giá. */
  agent: string
  /** The action in a few words: "Đặt thêm 40 nồi cơm điện". */
  title: string
  /** Why the agent proposes it, one or two lines. */
  reason: string
  /** 0 to 1; leave out when the agent gave none (the meter row is then not drawn). */
  confidence?: number | null
  /** What the confidence rests on. */
  basis?: string
  /** Money the action moves, integer đồng (negative: money out). */
  impact?: number
  /** Records or areas this proposal will touch. */
  touches?: string[]
  changes?: FieldChange[]
  /** ISO time it was proposed. */
  createdAt: string
  /** Optional ISO expiry timestamp; blocks Approve once passed. (#91) */
  expiresAt?: string
  /** Snapshot version when proposed; blocks Approve if liveSnapshotVersion differs. (#91) */
  snapshotVersion?: string
  liveSnapshotVersion?: string
  /** Optional reference epoch ms for deterministic expiry checks. */
  nowMs?: number
  /** Number of sensitive cost/debt values withheld from the assistant. (#362) */
  hiddenValuesCount?: number
  /** Optional undo callback after approval. (#91) */
  onUndo?: () => void
  /** Retry an approved action whose downstream execution failed. (#402) */
  onRunAgain?: () => void
  /** Draft routing mode: self-chat only lets the owner copy/send manually, never direct auto-send. (#504) */
  draftRouting?: 'self-chat' | 'direct-disabled'
  onCopyDraft?: () => void
  /** Set once a person decided or it expired. */
  decision?: ProposalDecision
  onApprove?: () => void
  onReject?: () => void
  onEdit?: () => void
  /** A decision is being saved. */
  busy?: boolean
}

const TONES = { approved: 'ok', rejected: 'crit', expired: 'quiet', approved_failed: 'crit' } as const

export function AgentProposal({
  agent,
  title,
  reason,
  confidence,
  basis,
  impact,
  touches,
  changes,
  createdAt,
  expiresAt,
  snapshotVersion,
  liveSnapshotVersion,
  nowMs,
  hiddenValuesCount,
  onUndo,
  onRunAgain,
  draftRouting,
  onCopyDraft,
  decision,
  onApprove,
  onReject,
  onEdit,
  busy,
  readOnly,
  status,
  why,
  onRetry,
  className,
}: AgentProposalProps) {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('prop.label')} height={220}>
      {() => {
        const refNow = nowMs ?? Date.now()
        const expiresAtMs = expiresAt ? new Date(expiresAt).getTime() : undefined
        const gate = canConfirmProposal(
          {
            expiresAtMs: expiresAtMs != null && Number.isFinite(expiresAtMs) ? expiresAtMs : undefined,
            snapshotVersion,
            decided: Boolean(decision),
          },
          { snapshotVersion: liveSnapshotVersion, nowMs: refNow },
        )
        const expiredByTime = !decision && !gate.ok && gate.reason === 'expired'
        const staleSnapshot = !decision && !gate.ok && gate.reason === 'stale-snapshot'
        const verdictWord = decision
          ? t(`prop.${decision.verdict}`)
          : expiredByTime
            ? t('prop.expired')
            : t('prop.pending')
        const canDecide = !decision && !readOnly && (onApprove || onReject)
        const badgeTone = decision ? TONES[decision.verdict] : expiredByTime ? 'quiet' : staleSnapshot ? 'warn' : 'next'

        return (
          <article
            className={['bos bos-panel bos-proposal', className].filter(Boolean).join(' ')}
            aria-label={title}
            data-decided={decision?.verdict ?? (expiredByTime ? 'expired' : undefined)}
          >
            <header className="bos-head">
              <div className="bos-proposal-who">
                <Bot size={16} aria-hidden="true" />
                <span className="bos-sub"><Trunc>{t('prop.by', { agent, at: formatVnDateTime(createdAt) })}</Trunc></span>
              </div>
              <StatusBadge tone={badgeTone}>{verdictWord}</StatusBadge>
            </header>

            <h3 className="bos-title"><Trunc lines={2}>{title}</Trunc></h3>

            <dl className="bos-proposal-facts">
              <div><dt>{t('prop.why')}</dt><dd dir="auto">{reason}</dd></div>
              {confidence != null ? <div><dt>{t('conf.label')}</dt><dd><ConfidenceMeter value={confidence} basis={basis} /></dd></div> : null}
              {impact != null ? <div><dt>{t('prop.impact')}</dt><dd><Money value={impact} tone="auto" sign /></dd></div> : null}
              {touches?.length ? (
                <div>
                  <dt>{t('prop.touches')}</dt>
                  <dd className="bos-proposal-touches">
                    {touches.map((item) => <span key={item} className="bos-proposal-chip">{item}</span>)}
                  </dd>
                </div>
              ) : null}
              {expiresAt && !decision ? (
                <div><dt>{t('prop.expires')}</dt><dd className="bos-num">{formatVnDateTime(expiresAt)}</dd></div>
              ) : null}
            </dl>

            {hiddenValuesCount != null && hiddenValuesCount > 0 ? (
              <p className="bos-proposal-notice" role="status">
                <EyeOff size={14} aria-hidden="true" />
                <span>{t('prop.hiddenValues', { count: hiddenValuesCount })}</span>
              </p>
            ) : null}

            {staleSnapshot ? (
              <p className="bos-proposal-warn" role="alert">{t('prop.staleSnapshot')}</p>
            ) : expiredByTime ? (
              <p className="bos-proposal-warn" role="alert">{t('prop.expiredRefused')}</p>
            ) : null}

            {draftRouting === 'self-chat' ? (
              <p className="bos-proposal-notice" role="status">
                <span>{t('prop.selfChatDraft')}</span>
                {onCopyDraft && !readOnly ? (
                  <Button size="sm" variant="ghost" onClick={onCopyDraft}>
                    <Copy size={12} aria-hidden="true" />{t('prop.copyDraft')}
                  </Button>
                ) : null}
              </p>
            ) : null}

            {changes?.length ? (
              <details className="bos-proposal-changes" open={changes.length <= 5}>
                <summary>{t('prop.changes', { count: changes.length })}</summary>
                <ChangeApproval changes={changes} readOnly />
              </details>
            ) : null}

            {decision ? (
              <div className="bos-proposal-decided-row">
                <p className="bos-sub bos-proposal-decided">
                  {decision.verdict === 'expired' ? t('prop.expiredAt', { at: formatVnDateTime(decision.at) })
                    : t('prop.decided', { verdict: verdictWord, by: decision.by ?? '—', at: formatVnDateTime(decision.at) })}
                  {decision.note ? ` · ${t('prop.note', { note: decision.note })}` : ''}
                </p>
                {!readOnly && decision.verdict === 'approved_failed' && onRunAgain ? (
                  <Button size="sm" variant="outline" disabled={busy} onClick={onRunAgain}>
                    <RotateCcw size={13} aria-hidden="true" />{t('prop.runAgain')}
                  </Button>
                ) : null}
                {!readOnly && decision.verdict === 'approved' && onUndo ? (
                  <Button size="sm" variant="ghost" disabled={busy} onClick={onUndo}>
                    <Undo2 size={13} aria-hidden="true" />{t('prop.undo')}
                  </Button>
                ) : null}
              </div>
            ) : null}

            {canDecide ? (
              <footer className="bos-proposal-actions">
                <p className="bos-sub">{t('prop.humanOnly')}</p>
                <div className="bos-actions">
                  {onEdit ? <Button size="sm" variant="ghost" disabled={busy} onClick={onEdit}><Pencil aria-hidden="true" />{t('prop.edit')}</Button> : null}
                  {onReject ? <Button size="sm" variant="outline" disabled={busy} onClick={onReject}><X aria-hidden="true" />{t('prop.reject')}</Button> : null}
                  {onApprove ? <Button size="sm" disabled={busy || !gate.ok} onClick={onApprove}><Check aria-hidden="true" />{t('prop.approve')}</Button> : null}
                </div>
              </footer>
            ) : null}
          </article>
        )
      }}
    </BosFrame>
  )
}
