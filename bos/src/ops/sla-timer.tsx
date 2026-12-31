// uihub: siso:bos-sla-timer
// Time left on a promise (a warranty ticket, a quote reply, a delivery window) as one chip: green while there is time,
// amber in the last quarter, red once it is late. Ticks every 30 s; a paused clock says so and stops; missing or unreadable
// due dates render as "—" instead of NaN or 0.
import { useNow } from '../hooks/time.ts'
import { CircleHelp, Clock3, Pause } from 'lucide-react'
import { formatVnDateTime } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { bosT, useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './ops.css'

export interface SlaTimerProps extends BosCommon {
  /** When it is due, ISO time. Missing or invalid draws "—", never NaN. */
  due?: string | null
  /** When the clock started, ISO time: sets the amber band (last 25%). Without it, amber is the last 2 hours. */
  startedAt?: string
  /** Now, ISO time. Pass it for stable tests and screenshots; without it the chip ticks every 30 s. */
  now?: string
  /** The clock is stopped (waiting on the customer). */
  paused?: boolean
  /** Who this step is currently waiting on (shown when late or paused). */
  owner?: string
  /** Workflow stage name (e.g. "Counter", "Tech", "Refund"). */
  stage?: string
}

/** 2 giờ 15 phút / 3 ngày 4 giờ: the two largest units of a duration. */
export function formatSpan(ms: number): string {
  const minutes = Math.floor(Math.abs(ms) / 60_000)
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const mins = minutes % 60
  const parts: string[] = []
  if (days) parts.push(bosT('sla.days', { count: days }))
  if (hours && parts.length < 2) parts.push(bosT('sla.hours', { count: hours }))
  if (!days && (mins || !parts.length)) parts.push(bosT('sla.minutes', { count: mins }))
  return parts.join(' ')
}

export function SlaTimer({ due, startedAt, now, paused, owner, stage, status, why, onRetry, className }: SlaTimerProps) {
  const t = useBosT()
  const tick = useNow(30_000, !now && !paused && Boolean(due))
  const parsedNow = now ? Date.parse(now) : tick
  const at = Number.isFinite(parsedNow) ? parsedNow : tick
  return (
    <BosFrame inline status={status} why={why} onRetry={onRetry} label={t('sla.label')} width={120}>
      {() => {
        const dueMs = due ? Date.parse(due) : Number.NaN
        if (!Number.isFinite(dueMs)) {
          return (
            <span className={['bos-chip bos-num', className].filter(Boolean).join(' ')} data-tone="quiet" title={why ?? t('sla.unknown')}>
              <CircleHelp size={12} aria-hidden="true" />
              <span>—</span>
              <span className="sr-only">{t('sla.unknown')}</span>
            </span>
          )
        }
        const left = dueMs - at
        const startMs = startedAt ? Date.parse(startedAt) : Number.NaN
        const total = Number.isFinite(startMs) ? dueMs - startMs : 0
        const warnAt = total > 0 ? total * 0.25 : 2 * 3_600_000
        const tone = paused ? (left < 0 ? 'crit' : 'quiet') : left < 0 ? 'crit' : left <= warnAt ? 'warn' : 'ok'
        const text = paused
          ? (left < 0 ? t('sla.late', { time: formatSpan(left) }) : t('sla.paused', { time: formatSpan(left) }))
          : Math.abs(left) < 60_000 ? t('sla.now')
          : left < 0 ? t('sla.late', { time: formatSpan(left) }) : t('sla.left', { time: formatSpan(left) })
        const Icon = paused ? Pause : Clock3
        const who = owner ? t('sla.waitingOn', { who: stage ? `${stage} · ${owner}` : owner }) : stage
        const title = [t('sla.dueAt', { at: formatVnDateTime(due!) }), who].filter(Boolean).join(' · ')
        return (
          <span className={['bos-chip bos-num', className].filter(Boolean).join(' ')} data-tone={tone} title={title}>
            <Icon size={12} aria-hidden="true" />
            <span>{text}</span>
            {owner && left < 0 ? <span className="bos-muted">· {owner}</span> : null}
            <span className="sr-only">{title}</span>
          </span>
        )
      }}
    </BosFrame>
  )
}
