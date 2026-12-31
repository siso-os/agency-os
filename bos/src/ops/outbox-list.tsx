// uihub: siso:bos-outbox-list
// Everything waiting to leave the system (AGENTS.md: anything that leaves goes through the outbox): one row per job,
// its channel, who it goes to, when it was made and its JobStatus. A state filter on top; 10.000 jobs a page at a time.
import { useMemo, useState } from 'react'
import { SegmentedControl, StateNotice, formatNumber, formatVnDateTime } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { maskEmail } from './guards.ts'
import { JobStatus, type JobState } from './job-status.tsx'
import './ops.css'

export type OutboxChannel = 'zalo' | 'email' | 'sms' | 'einvoice'

export interface OutboxJob {
  id: string
  channel: OutboxChannel
  /** Who it goes to: a name, a phone, an email (masked when refused or maskTarget), a tax code. */
  target: string
  /** ISO time it was made. */
  createdAt: string
  state: JobState
  attempts?: number
  maxAttempts?: number
  nextAt?: string
  error?: string
  /** Provider explicitly refused this recipient: stops auto-retry and masks email address. */
  refused?: boolean
  refusalReason?: string
  /** Hide full email addresses even before refusal. */
  maskTarget?: boolean
  /** Safety flags passed through to JobStatus so non-idempotent sends do not auto-retry blindly. */
  idempotent?: boolean
  lookupSupported?: boolean
  idempotencyKey?: string
  lastReceivedAt?: string
}

export interface OutboxListProps extends BosCommon {
  jobs: OutboxJob[]
  /** Show only failing/stuck/unclear jobs with their reason inline (for Home widgets). */
  failingOnly?: boolean
  /** Send one again (failed or dead). */
  onResend?: (job: OutboxJob) => void
  /** Check provider status before resending (unclear jobs). */
  onCheckStatus?: (job: OutboxJob) => void
}

const BASE_STATES: JobState[] = ['queued', 'sending', 'failed', 'dead', 'sent']
const EXTRA_STATES: JobState[] = ['stopping', 'slow', 'unclear', 'blocked', 'unknown']
const FAILING_STATES = new Set<JobState>(['failed', 'dead', 'unclear', 'blocked', 'unknown'])

export function OutboxList({ jobs, failingOnly, onResend, onCheckStatus, readOnly, status, why, onRetry, className }: OutboxListProps) {
  const t = useBosT()
  const [filter, setFilter] = useState<'all' | JobState>('all')
  const baseJobs = useMemo(() => (failingOnly ? jobs.filter((job) => FAILING_STATES.has(job.state) || job.refused) : jobs), [jobs, failingOnly])
  const counts = useMemo(() => {
    const out: Record<string, number> = {}
    for (const job of baseJobs) out[job.state] = (out[job.state] ?? 0) + 1
    return out
  }, [baseJobs])
  const visibleStates = useMemo(
    () => (failingOnly ? [...BASE_STATES, ...EXTRA_STATES].filter((s) => counts[s]) : [...BASE_STATES, ...EXTRA_STATES.filter((s) => counts[s])]),
    [counts, failingOnly],
  )
  const shownJobs = useMemo(() => (filter === 'all' ? baseJobs : baseJobs.filter((job) => job.state === filter)), [baseJobs, filter])
  const win = useWindow(shownJobs, 50)
  const effective = (status ?? 'ready') === 'ready' && !baseJobs.length && !failingOnly ? 'empty' : status
  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('outbox.label')} height={260}>
      {() => (
        <div className={['bos bos-outbox', className].filter(Boolean).join(' ')}>
          {!failingOnly || visibleStates.length > 1 ? (
            <SegmentedControl
              label={t('outbox.filter')}
              value={filter}
              onValueChange={(next) => setFilter(next as 'all' | JobState)}
              options={[{ value: 'all', label: `${t(failingOnly ? 'outbox.failing' : 'outbox.all')} ${formatNumber(baseJobs.length)}` },
                ...visibleStates.map((state) => ({ value: state, label: `${t(`job.${state}`)} ${formatNumber(counts[state] ?? 0)}` }))]}
            />
          ) : null}
          {!shownJobs.length ? <StateNotice kind="no-results" title={t(failingOnly ? 'outbox.allGood' : 'outbox.none')} /> : (
            <ul className="bos-list" aria-label={t('outbox.caption')}>
              {win.shown.map((job) => {
                const target = (job.maskTarget || job.refused) ? maskEmail(job.target) : job.target
                const reason = job.refusalReason ?? (FAILING_STATES.has(job.state) ? job.error : undefined)
                const allowResend = !job.refused && onResend ? () => onResend(job) : undefined
                return (
                  <li key={job.id} className="bos-outbox-row" data-failing={FAILING_STATES.has(job.state) || job.refused || undefined}>
                    <span className="bos-outbox-channel">{t(`outbox.${job.channel}`)}</span>
                    <span className="bos-outbox-main">
                      <span className="bos-outbox-target"><Trunc>{target}</Trunc></span>
                      {reason ? <span className="bos-outbox-reason" data-tone={job.state === 'dead' ? 'crit' : 'warn'}><Trunc>{reason}</Trunc></span> : null}
                    </span>
                    <span className="bos-sub bos-num bos-outbox-time">{formatVnDateTime(job.createdAt)}</span>
                    <span className="bos-outbox-state">
                      <JobStatus state={job.state} attempts={job.attempts} maxAttempts={job.maxAttempts} nextAt={job.nextAt} error={job.error}
                        idempotent={job.idempotent} lookupSupported={job.lookupSupported} idempotencyKey={job.idempotencyKey}
                        lastReceivedAt={job.lastReceivedAt} refusalReason={job.refusalReason}
                        readOnly={readOnly} onResend={allowResend} onCheckStatus={onCheckStatus ? () => onCheckStatus(job) : undefined} />
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
          {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
        </div>
      )}
    </BosFrame>
  )
}
