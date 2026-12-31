// uihub: siso:bos-action-card
// A helper asks to do one thing: plain business words (unmatched numbers marked, not hidden), before & after via
// ChangeApproval, who it reaches, whether it can be undone, visible expiry countdown (disabled once expired),
// then done with a counting undo window, partly undone when some items have moved on, refused, or conflict.
import { useMemo, useState, type ReactNode } from 'react'
import { useNow } from '../hooks/time.ts'
import { Bot, Check, Clock, TriangleAlert, Undo2, X } from 'lucide-react'
import { Button, StatusBadge } from '@siso-blocks/ui'
import { ChangeApproval, type FieldChange } from '../ai/change-approval.tsx'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import {
  actionExpiryState,
  actionUndoState,
  checkNumbers,
  computePartialUndo,
  type ActionAffectedItem,
} from './engine.ts'
import './handover.css'

export type ActionCardPhase = 'proposed' | 'acting' | 'done' | 'undone' | 'partial' | 'blocked' | 'refused' | 'conflict'

export interface ActionCardProps extends BosCommon {
  /** Helper name, e.g. "Returns helper". */
  helper: string
  /** Plain sentence in the business's own words. Checked by checkNumbers(sentence, facts). */
  sentence: string
  /** Structured facts behind the sentence (numbers compared deterministically). */
  facts: Record<string, unknown> | readonly number[]
  /** Before & after changes rendered via existing ChangeApproval (readOnly). */
  changes?: FieldChange[]
  /** Who or what this reaches, e.g. "3 customers by email". */
  reaches: string
  /** Whether the action can be undone once run. */
  reversible: boolean
  /** Current lifecycle phase. */
  phase?: ActionCardPhase
  /** Epoch ms when the proposal expires and can no longer be pressed. */
  expiresAtMs?: number
  /** Epoch ms when the undo window closes after done. */
  undoUntilMs?: number
  /** Optional deterministic clock override (for tests & showroom). */
  nowMs?: number
  /** Items affected (used to show partial undo honestly when some moved on). */
  items?: readonly ActionAffectedItem[]
  /** Callbacks returning promises so the card shows waiting, done, refused, conflict. */
  onApprove?: () => void | 'ok' | 'refused' | 'conflict' | Promise<'ok' | 'refused' | 'conflict'>
  onRefuse?: () => void | Promise<void>
  onUndo?: () => void | readonly ActionAffectedItem[] | Promise<readonly ActionAffectedItem[] | void>
}

function MarkedSentence({ text, facts, flagLabel }: { text: string; facts: Record<string, unknown> | readonly number[]; flagLabel: string }) {
  const check = useMemo(() => checkNumbers(text, facts), [text, facts])
  if (check.ok || !check.tokens.length) return <>{text}</>
  const parts: ReactNode[] = []
  let cursor = 0
  for (const tok of check.tokens) {
    if (tok.start > cursor) parts.push(text.slice(cursor, tok.start))
    if (tok.matched) {
      parts.push(tok.raw)
    } else {
      parts.push(
        <mark
          key={`${tok.start}-${tok.raw}`}
          className="bos-ho-num-warn"
          data-unmatched="true"
          title={flagLabel}
        >
          {tok.raw}
        </mark>,
      )
    }
    cursor = tok.end
  }
  if (cursor < text.length) parts.push(text.slice(cursor))
  return <>{parts}</>
}

const PHASE_TONE: Record<ActionCardPhase, 'next' | 'ok' | 'warn' | 'crit' | 'quiet'> = {
  proposed: 'next',
  acting: 'next',
  done: 'ok',
  undone: 'quiet',
  partial: 'warn',
  blocked: 'crit',
  refused: 'crit',
  conflict: 'warn',
}

export function ActionCard({
  helper,
  sentence,
  facts,
  changes,
  reaches,
  reversible,
  phase: controlledPhase,
  expiresAtMs,
  undoUntilMs,
  nowMs: fixedNowMs,
  items = [],
  onApprove,
  onRefuse,
  onUndo,
  readOnly,
  status,
  why,
  onRetry,
  className,
}: ActionCardProps) {
  const t = useBosT()
  const [localPhase, setLocalPhase] = useState<ActionCardPhase>(controlledPhase ?? 'proposed')
  const [localUndoItems, setLocalUndoItems] = useState<readonly ActionAffectedItem[]>(items)

  const phase = controlledPhase ?? localPhase
  const ticking = fixedNowMs == null && (phase === 'proposed' || phase === 'done') && (expiresAtMs != null || undoUntilMs != null)
  const tickNow = useNow(500, ticking), now = fixedNowMs ?? tickNow

  const expiry = useMemo(() => actionExpiryState(expiresAtMs, now), [expiresAtMs, now])
  const undo = useMemo(() => actionUndoState(undoUntilMs, now), [undoUntilMs, now])
  const numCheck = useMemo(() => checkNumbers(sentence, facts), [sentence, facts])
  const undoSummary = useMemo(
    () => (phase === 'partial' || phase === 'blocked' || phase === 'undone' ? computePartialUndo(localUndoItems) : null),
    [localUndoItems, phase],
  )

  const handleApprove = async () => {
    if (readOnly || expiry.expired || phase !== 'proposed' || !onApprove) return
    setLocalPhase('acting')
    try {
      const outcome = await onApprove()
      if (outcome === 'conflict') setLocalPhase('conflict')
      else if (outcome === 'refused') setLocalPhase('refused')
      else setLocalPhase('done')
    } catch {
      setLocalPhase('refused')
    }
  }

  const handleRefuse = async () => {
    if (readOnly || expiry.expired || phase !== 'proposed' || !onRefuse) return
    await onRefuse()
    setLocalPhase('refused')
  }

  const handleUndo = async () => {
    if (readOnly || !undo.canUndo || !onUndo) return
    const updated = await onUndo()
    const target = updated ?? localUndoItems
    setLocalUndoItems(target)
    const outcome = computePartialUndo(target)
    if (outcome.status === 'partial') setLocalPhase('partial')
    else if (outcome.status === 'blocked') setLocalPhase('blocked')
    else setLocalPhase('undone')
  }

  const isExpiredProposed = phase === 'proposed' && expiry.expired
  const badgeTone = isExpiredProposed ? 'quiet' : PHASE_TONE[phase]
  const badgeText = isExpiredProposed
    ? t('ho.log.outcome.stale')
    : phase === 'proposed'
      ? t('ho.act.label')
      : phase === 'acting'
        ? t('ho.act.waiting')
        : t(`ho.act.${phase}`)

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('ho.act.label')} height={240}>
      {() => (
        <article
          className={['bos bos-ho', className].filter(Boolean).join(' ')}
          aria-label={t('ho.act.label')}
          data-phase={isExpiredProposed ? 'expired' : phase}
        >
          <header className="bos-ho-head">
            <div className="bos-ho-banner-text">
              <Bot size={16} aria-hidden="true" />
              <strong className="bos-ho-title"><Trunc>{helper}</Trunc></strong>
            </div>
            <StatusBadge tone={badgeTone}>{badgeText}</StatusBadge>
          </header>

          <div className="bos-ho-act-body">
            <p className="bos-ho-act-sentence" dir="auto">
              <MarkedSentence text={sentence} facts={facts} flagLabel={t('ho.act.numFlag')} />
            </p>

            {!numCheck.ok ? (
              <div className="bos-ho-banner" data-tone="warn" role="alert" style={{ borderRadius: 10, border: 0 }}>
                <span className="bos-ho-banner-text">
                  <TriangleAlert size={14} aria-hidden="true" />
                  <span>{t('ho.act.unmatchedNum', { nums: numCheck.unmatched.join(', ') })}</span>
                </span>
              </div>
            ) : null}

            {phase === 'conflict' ? (
              <div className="bos-ho-banner" data-tone="warn" role="alert" style={{ borderRadius: 10, border: 0 }}>
                <span className="bos-ho-banner-text">{t('ho.act.conflict')}</span>
              </div>
            ) : null}

            {undoSummary && (phase === 'partial' || phase === 'blocked' || phase === 'undone') ? (
              <div className="bos-ho-banner" data-tone={phase === 'partial' ? 'warn' : phase === 'blocked' ? 'crit' : 'ok'} role="status" style={{ borderRadius: 10, border: 0 }}>
                <span className="bos-ho-banner-text">
                  {undoSummary.reverted.length > 0 ? t('ho.act.revertedNote', { count: undoSummary.reverted.length }) : null}
                  {undoSummary.skipped.length > 0 ? (
                    <> {t('ho.act.skippedNote', { count: undoSummary.skipped.length, reason: undoSummary.skipped[0]!.reason })}</>
                  ) : null}
                </span>
              </div>
            ) : null}

            <dl className="bos-ho-act-facts">
              <div>
                <dt>{t('ho.act.reaches')}</dt>
                <dd><Trunc>{reaches}</Trunc></dd>
              </div>
              <div>
                <dt>{t('ho.act.ifWrong')}</dt>
                <dd>{reversible ? t('ho.act.reversible') : t('ho.act.irreversible')}</dd>
              </div>
            </dl>

            {changes && changes.length > 0 ? (
              <div className="bos-ho-act-changes">
                <ChangeApproval changes={changes} readOnly />
              </div>
            ) : null}
          </div>

          <footer className="bos-ho-act-foot">
            {phase === 'proposed' && expiresAtMs == null ? <span /> : <span
              className="bos-ho-act-timer"
              data-urgent={phase === 'proposed' && expiry.urgent || undefined}
              data-expired={isExpiredProposed || undefined}
            >
              <Clock size={14} aria-hidden="true" />
              {phase === 'proposed'
                ? isExpiredProposed
                  ? t('ho.act.expired')
                  : t('ho.act.expiresIn', { time: expiry.label })
                : phase === 'done'
                  ? undo.canUndo
                    ? t('ho.act.undoWindow', { time: undo.label })
                    : t('ho.act.undoClosed')
                  : badgeText}
            </span>}

            {!readOnly ? (
              <div className="bos-ho-btn-row">
                {phase === 'proposed' && (onApprove || onRefuse) ? (
                  <>
                    {onRefuse ? (
                      <Button size="sm" variant="outline" disabled={isExpiredProposed} onClick={() => void handleRefuse()}>
                        <X size={14} aria-hidden="true" />
                        {t('ho.act.refuse')}
                      </Button>
                    ) : null}
                    {onApprove ? (
                      <Button size="sm" disabled={isExpiredProposed} onClick={() => void handleApprove()}>
                        <Check size={14} aria-hidden="true" />
                        {t('ho.act.approve')}
                      </Button>
                    ) : null}
                  </>
                ) : null}
                {phase === 'done' && undo.canUndo && onUndo ? (
                  <Button size="sm" variant="outline" onClick={() => void handleUndo()}>
                    <Undo2 size={14} aria-hidden="true" />
                    {t('ho.act.undoWindow', { time: undo.label })}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </footer>
        </article>
      )}
    </BosFrame>
  )
}
