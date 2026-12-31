// uihub: siso:bos-job-status
// One outbox job as a chip: queued, sending, stopping, slow, sent, failed, unclear, blocked, unknown, or given up.
// Unknown and blocked are never green or collapsed into offline. Non-idempotent failed jobs refuse blind resend.
import { CheckCircle2, CircleDashed, CircleHelp, CircleSlash, Clock3, Loader2, RotateCcw, Search, TriangleAlert, XCircle } from 'lucide-react'
import { formatVnDateTime } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './ops.css'

export type JobState = 'queued' | 'sending' | 'stopping' | 'slow' | 'sent' | 'failed' | 'unclear' | 'blocked' | 'unknown' | 'dead'

export interface JobStatusProps extends BosCommon {
  state: JobState
  /** Tries so far. */
  attempts?: number
  /** Tries before it gives up. */
  maxAttempts?: number
  /** Next retry, ISO time (failed jobs). */
  nextAt?: string
  /** The last error, shown on hover and for screen readers. */
  error?: string
  /** Whether retrying this job cannot double-bill or duplicate side effects (default true unless explicitly false). */
  idempotent?: boolean
  /** Whether the provider lets us look up the outcome before resending. */
  lookupSupported?: boolean
  /** Last webhook/event received time (ISO) for integration diagnostics. */
  lastReceivedAt?: string
  /** Human-readable refusal reason (never raw secrets). */
  refusalReason?: string
  /** Idempotency key held across retries for this logical action. */
  idempotencyKey?: string
  /** Send it again now (failed or dead jobs, blocked when non-idempotent without lookup). */
  onResend?: () => void
  /** Check provider status before resending (unclear jobs). */
  onCheckStatus?: () => void
}

const ICONS = {
  queued: CircleDashed,
  sending: Loader2,
  stopping: Loader2,
  slow: Clock3,
  sent: CheckCircle2,
  failed: TriangleAlert,
  unclear: CircleHelp,
  blocked: CircleSlash,
  unknown: CircleHelp,
  dead: XCircle,
}
const TONES = {
  queued: 'quiet',
  sending: 'info',
  stopping: 'info',
  slow: 'warn',
  sent: 'ok',
  failed: 'warn',
  unclear: 'warn',
  blocked: 'warn',
  unknown: 'quiet',
  dead: 'crit',
} as const

export function JobStatus({
  state, attempts, maxAttempts, nextAt, error, idempotent, lookupSupported,
  lastReceivedAt, refusalReason, idempotencyKey, onResend, onCheckStatus,
  readOnly, status, why, onRetry, className,
}: JobStatusProps) {
  const t = useBosT()
  return (
    <BosFrame inline status={status} why={why} onRetry={onRetry} label={t('job.label')} width={96}>
      {() => {
        const Icon = ICONS[state]
        const blindResendBlocked = (state === 'failed' || state === 'dead' || state === 'unclear') && idempotent === false && lookupSupported !== true
        const details = [
          attempts != null && maxAttempts ? t('job.attempts', { n: attempts, max: maxAttempts }) : '',
          state === 'failed' && nextAt ? t('job.next', { at: formatVnDateTime(nextAt) }) : '',
          lastReceivedAt ? t('job.received', { at: formatVnDateTime(lastReceivedAt) }) : '',
          refusalReason ? t('job.refused', { reason: refusalReason }) : '',
          error ? t('job.lastError', { error }) : '',
          idempotencyKey ? t('job.retryKey', { key: idempotencyKey }) : '',
          blindResendBlocked ? t('job.checkFirst') : '',
        ].filter(Boolean).join(' · ')
        const canResend = (state === 'failed' || state === 'dead') && onResend && !readOnly && !blindResendBlocked
        const canCheck = (state === 'unclear' || (state === 'failed' && lookupSupported) || state === 'unknown') && onCheckStatus && !readOnly
        const spinning = state === 'sending' || state === 'stopping'
        return (
          <span className={['bos-job', className].filter(Boolean).join(' ')} data-state={state}>
            <span className="bos-chip" data-tone={TONES[state]} title={details || undefined}>
              <Icon size={12} aria-hidden="true" className={spinning ? 'bos-job-spin' : undefined} />
              <span>{t(`job.${state}`)}</span>
              {attempts != null && maxAttempts && state !== 'sent' ? <span className="bos-num bos-job-tries">{attempts}/{maxAttempts}</span> : null}
              {details ? <span className="sr-only">{details}</span> : null}
            </span>
            {canCheck ? (
              <button type="button" className="bos-icon-btn" onClick={onCheckStatus} aria-label={t('job.check')} title={t('job.check')}><Search size={14} aria-hidden="true" /></button>
            ) : null}
            {canResend ? (
              <button type="button" className="bos-icon-btn" onClick={onResend} aria-label={t('job.retry')} title={t('job.retry')}><RotateCcw size={14} aria-hidden="true" /></button>
            ) : null}
            {blindResendBlocked ? <span className="bos-job-warn">{t('job.checkFirst')}</span> : null}
          </span>
        )
      }}
    </BosFrame>
  )
}
