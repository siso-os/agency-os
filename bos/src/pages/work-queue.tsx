// uihub: siso:bos-work-queue
// One list for everything that needs a person: late first, then today, then the days ahead. The day stands at the front of
// each row as a tear-off leaf, so the eye runs down the dates. Tabs with counts cut the list to one bucket.
import { useMemo, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { formatNumber, getLocale, intlLocale } from '@siso-blocks/ui'
import { Scene } from '../art/scenes.tsx'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import './pages.css'

export interface WorkRow {
  id: string
  title: string
  /** Under the title: a code, a customer, which date this is. */
  note?: string
  icon?: ReactNode
  /** "2026-12-24". */
  day: string
  /** Days from today: -2 is two days late, 0 today. */
  days: number
  /** Passed its hour today, or an earlier day. */
  late?: boolean
  /** "14:30", when the hour matters. */
  time?: string
  /** Where it stands: a StageMark, a badge. */
  state?: ReactNode
  href?: string
  onOpen?: () => void
  /** One button at the end of the row. */
  action?: ReactNode
  /** Optional operations state so blocked/rejected/paused rank first. */
  opsState?: 'blocked' | 'rejected' | 'paused' | 'healthy'
}
export interface WorkQueueProps extends BosCommon {
  rows: WorkRow[]
  /** Said when nothing is left. */
  clear?: string
}
type Bucket = 'all' | 'late' | 'today' | 'ahead'
const bucketOf = (row: WorkRow): Exclude<Bucket, 'all'> => (row.late || row.days < 0 ? 'late' : row.days === 0 ? 'today' : 'ahead')
const OPS_RANK = { blocked: 0, rejected: 1, paused: 2, healthy: 3 } as const

/** Rank operations rows so blocked/rejected/paused items surface before healthy ones. */
export function rankWorkRows<T extends Pick<WorkRow, 'opsState'>>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => (a.opsState ? OPS_RANK[a.opsState] : 3) - (b.opsState ? OPS_RANK[b.opsState] : 3))
}

/** Single shared validation check driving both readiness pills and submit guards. */
export function readinessOf(checks: readonly { ok: boolean; reason: string }[]): { ready: boolean; reason: string | null } {
  const first = checks.find((c) => !c.ok)
  return first ? { ready: false, reason: first.reason } : { ready: true, reason: null }
}

export function WorkQueue({ rows, clear, status, why, onRetry, readOnly, className }: WorkQueueProps) {
  const t = useBosT(), [bucket, setBucket] = useState<Bucket>('all')
  const counts = useMemo(() => { const n = { all: rows.length, late: 0, today: 0, ahead: 0 }; for (const row of rows) n[bucketOf(row)]++; return n }, [rows])
  const open: Bucket = counts[bucket] ? bucket : 'all'
  const those = useMemo(() => (open === 'all' ? rows : rows.filter((row) => bucketOf(row) === open)), [rows, open])
  const { shown, total, step, showMore, hasMore } = useWindow(those, 8)
  const locale = intlLocale(getLocale()), leaf = (day: string) => new Date(`${day}T12:00:00Z`)
  const short = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }), month = (date: Date) => (getLocale() === 'vi' ? `Th ${date.getUTCMonth() + 1}` : short.format(date))
  const say = (row: WorkRow) => row.days < 0 ? t('queue.late', { count: -row.days }) : row.late ? t('queue.lateNow') : row.time ?? (row.days === 0 ? t('queue.today') : row.days === 1 ? t('queue.tomorrow') : t('queue.in', { count: row.days }))
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('queue.label')} height={320}>{() => (
      <div className={['bos bos-queue', className].filter(Boolean).join(' ')}>
        {!rows.length ? <div className="bos-queue-clear"><Scene name="calm" width={132} /><p>{clear ?? t('queue.clear')}</p></div> : <>
          <div className="bos-queue-tabs" role="group" aria-label={t('queue.show')}>{(['all', 'late', 'today', 'ahead'] as const).filter((one) => one === 'all' || counts[one]).map((one) => (
            <button key={one} type="button" data-bucket={one} aria-pressed={open === one} onClick={() => setBucket(one)}>{t(`queue.${one === 'late' ? 'lateTab' : one === 'today' ? 'today' : one === 'ahead' ? 'aheadTab' : 'allTab'}`)} <span>{formatNumber(counts[one])}</span></button>
          ))}</div>
          <ul>{shown.map((row) => {
            const kind = bucketOf(row), date = leaf(row.day)
            const inside = <>
              <span className="bos-leaf" data-kind={kind} aria-hidden="true"><i>{month(date)}</i><b>{date.getUTCDate()}</b></span>
              <span className="bos-queue-what"><Trunc>{row.title}</Trunc>{row.note ? <small>{row.icon}<Trunc>{row.note}</Trunc></small> : null}</span>
              {row.state ? <span className="bos-queue-state">{row.state}</span> : null}
              <span className="bos-queue-when" data-kind={kind}>{say(row)}</span>
            </>
            return <li key={row.id} data-row={row.id} data-late={kind === 'late' || undefined}>
              {row.href ? <a className="bos-queue-row" href={row.href}>{inside}<ChevronRight aria-hidden="true" /></a> : row.onOpen ? <button type="button" className="bos-queue-row" onClick={row.onOpen}>{inside}<ChevronRight aria-hidden="true" /></button> : <div className="bos-queue-row">{inside}</div>}
              {row.action && !readOnly ? <span className="bos-queue-act">{row.action}</span> : null}
            </li>
          })}</ul>
          {hasMore ? <MoreRow shown={shown.length} total={total} step={step} onMore={showMore} /> : null}
        </>}
      </div>
    )}</BosFrame>
  )
}
